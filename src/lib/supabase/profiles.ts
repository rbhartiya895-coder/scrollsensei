import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { profileSchema, type ProfileState } from "@/lib/schemas/profile";
import { createClient } from "./server";

export const profileColumns =
  "nickname,elo,streak_days,longest_streak,streak_shields,last_learning_date,perfect_blitz,preferred_language,selected_theme,appearance,avatar";

export async function getProfileAccess() {
  try {
    const supabase = await createClient();
    if (!supabase) return { status: "unconfigured" } as const;

    const { data, error } = await supabase.auth.getClaims();
    if ((!data && !error) || isAuthSessionMissingError(error) || error?.code === "refresh_token_not_found" ||
        error?.code === "session_expired" || error?.code === "session_not_found") {
      return { status: "guest" } as const;
    }
    if (error || typeof data?.claims.sub !== "string") return { status: "unavailable" } as const;

    return { status: "authenticated", supabase, userId: data.claims.sub,
      anonymous: data.claims.is_anonymous === true } as const;
  } catch {
    return { status: "unavailable" } as const;
  }
}

export function profileDatabaseMessage(error: { code: string }, fallback: string) {
  if (error.code === "PGRST205" || error.code === "42P01" || error.code === "PGRST204") {
    return "Profile storage needs setup. Apply the ScrollSensei migration in Supabase, then try again.";
  }
  return fallback;
}

export const getProfileState = cache(async (): Promise<ProfileState> => {
  const access = await getProfileAccess();
  if (access.status === "unconfigured" || access.status === "guest") return { status: access.status };

  const message = "Could not load the player profile. Check your connection and try again.";
  if (access.status === "unavailable") return { status: "unavailable", message };

  try {
    const { data, error } = await access.supabase.from("profiles").select(profileColumns)
      .eq("id", access.userId).maybeSingle();
    if (error) return { status: "unavailable", message: profileDatabaseMessage(error, message) };
    if (!data) return { status: access.anonymous ? "pending" : "onboarding" };
    const parsed = profileSchema.safeParse(data);
    if (parsed.success) {
      if (!access.anonymous && !parsed.data.avatar) {
        return { status: "onboarding", draft: { nickname: parsed.data.nickname, preferred_language: parsed.data.preferred_language } };
      }
      return { status: "ready", profile: parsed.data, anonymous: access.anonymous };
    }
  } catch {
    // Treat transport failures as an unavailable profile rather than a new guest.
  }
  return { status: "unavailable", message };
});

export async function getLearningAccess() {
  const access = await getProfileAccess();
  if (access.status !== "authenticated") return access;
  try {
    const { data, error } = await access.supabase.from("profiles").select("avatar").eq("id", access.userId).maybeSingle();
    if (error) return { status: "unavailable" } as const;
    if (!data || (!access.anonymous && !data.avatar)) return { status: "onboarding" } as const;
    return access;
  } catch {
    return { status: "unavailable" } as const;
  }
}
import "server-only";

import { cache } from "react";
