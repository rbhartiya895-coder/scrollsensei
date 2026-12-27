"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { AuthFeedback } from "@/lib/auth/contracts";
import { isSameOriginRequest } from "@/lib/http/origin";
import { onboardingSchema } from "@/lib/schemas/profile";
import { getProfileAccess, profileDatabaseMessage } from "@/lib/supabase/profiles";

export async function completeOnboarding(previous: AuthFeedback, form: FormData): Promise<AuthFeedback> {
  const fail = (message: string): AuthFeedback => ({ message, attempt: previous.attempt + 1 });
  if (!isSameOriginRequest(await headers())) return fail("Open onboarding from ScrollSensei and try again.");
  const access = await getProfileAccess();
  if (access.status === "guest") redirect("/auth/login");
  if (access.status !== "authenticated" || access.anonymous) return fail("Sign in to a permanent account first.");

  const profile = onboardingSchema.safeParse({
    nickname: form.get("nickname"), preferred_language: form.get("preferred_language"), avatar: form.get("avatar"),
  });
  if (!profile.success) return fail(profile.error.issues.find(({ path }) => path[0] === "nickname")?.message ||
    "Choose a supported language and an avatar.");
  const failure = "Could not finish your profile. Check your connection and try again.";
  try {
    const { error } = await access.supabase.rpc("complete_player_onboarding", {
      p_nickname: profile.data.nickname, p_language: profile.data.preferred_language, p_avatar: profile.data.avatar,
    });
    if (error) return fail(profileDatabaseMessage(error, failure));
  } catch {
    return fail(failure);
  }
  revalidatePath("/", "layout");
  redirect("/profile");
}
