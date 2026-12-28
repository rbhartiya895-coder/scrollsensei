"use server";

import { headers } from "next/headers";
import { getRankProgress } from "@/config/rank-progress";
import { isThemeUnlocked } from "@/config/themes";
import { isSameOriginRequest } from "@/lib/http/origin";
import { nicknameSchema, profileSchema, profileUpdateSchema, type ProfileActionResult } from "@/lib/schemas/profile";
import { getLearningAccess, getProfileAccess, profileColumns, profileDatabaseMessage } from "@/lib/supabase/profiles";

const authFailure = "Could not verify your guest session. Check your connection and try again.";
const setupRequired = "Guest profiles are unavailable. Configure Supabase to get started.";
const createFailure = "Could not create your player profile. Try again to finish setting up this guest session.";
const updateFailure = "Could not confirm the profile update. Check your connection and try again.";
const originFailure = { status: "error", message: "Open your profile from ScrollSensei." } as const;

export async function createGuestProfile(nickname: unknown): Promise<ProfileActionResult> {
  if (!isSameOriginRequest(await headers())) return originFailure;
  const parsed = nicknameSchema.safeParse(nickname);
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0].message };

  const access = await getProfileAccess();
  if (access.status === "guest") return { status: "session-required" };
  if (access.status !== "authenticated") {
    return { status: "error", message: access.status === "unconfigured" ? setupRequired : authFailure };
  }
  if (!access.anonymous) return { status: "error", message: "Finish setting up your permanent account instead." };

  try {
    const { supabase, userId } = access;
    const { error } = await supabase.from("profiles")
      .upsert({ id: userId, nickname: parsed.data }, { onConflict: "id", ignoreDuplicates: true, defaultToNull: false });
    if (error) return { status: "error", message: profileDatabaseMessage(error, createFailure) };

    const result = await supabase.from("profiles").select(profileColumns).eq("id", userId).single();
    if (result.error) return { status: "error", message: profileDatabaseMessage(result.error, createFailure) };

    const profile = profileSchema.safeParse(result.data);
    if (profile.success) return { status: "ready", profile: profile.data, anonymous: true };
  } catch {
    // A subsequent attempt reuses the session and reads an already-created row.
  }
  return { status: "error", message: createFailure };
}

export async function updatePlayerProfile(input: unknown): Promise<ProfileActionResult> {
  if (!isSameOriginRequest(await headers())) return originFailure;
  const parsed = profileUpdateSchema.safeParse(input);
  if (!parsed.success) return { status: "error", message: "Check the nickname, language, theme or appearance and try again." };

  const access = await getLearningAccess();
  if (access.status === "guest") return { status: "session-required" };
  if (access.status === "onboarding") return { status: "error", message: "Finish setting up your player profile first." };
  if (access.status !== "authenticated") {
    return { status: "error", message: access.status === "unconfigured" ? setupRequired : authFailure };
  }

  try {
    const { supabase, userId } = access;
    if ("selected_theme" in parsed.data) {
      const { data, error } = await supabase.from("profiles").select("elo").eq("id", userId).maybeSingle();
      if (error) return { status: "error", message: profileDatabaseMessage(error, updateFailure) };
      if (!data) return { status: "error", message: "Finish setting up your player profile first." };
      if (!isThemeUnlocked(parsed.data.selected_theme, getRankProgress(data.elo).currentRank.rank)) {
        return { status: "error", message: "Reach the required rank to save this theme." };
      }
    }

    const { data, error } = await supabase.from("profiles").update(parsed.data)
      .eq("id", userId).select(profileColumns).single();
    if (error) return { status: "error", message: profileDatabaseMessage(error, updateFailure) };

    const profile = profileSchema.safeParse(data);
    if (profile.success) return { status: "ready", profile: profile.data, anonymous: access.anonymous };
  } catch {
    // Leave the visible profile unchanged when the save could not be confirmed.
  }
  return { status: "error", message: updateFailure };
}
