import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { profileSchema, type ProfileState } from "@/lib/schemas/profile";
import { createClient } from "./server";

export const profileColumns =
  "nickname,elo,streak_days,longest_streak,streak_shields,preferred_language,selected_theme";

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

    return { status: "authenticated", supabase, userId: data.claims.sub } as const;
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

export async function getProfileState(): Promise<ProfileState> {
  const access = await getProfileAccess();
  if (access.status === "unconfigured" || access.status === "guest") return { status: access.status };

  const message = "Could not load the player profile. Check your connection and try again.";
  if (access.status === "unavailable") return { status: "unavailable", message };

  try {
    const { data, error } = await access.supabase.from("profiles").select(profileColumns)
      .eq("id", access.userId).maybeSingle();
    if (error) return { status: "unavailable", message: profileDatabaseMessage(error, message) };
    if (!data) return { status: "pending" };
    const parsed = profileSchema.safeParse(data);
    if (parsed.success) return { status: "ready", profile: parsed.data };
  } catch {
    // Treat transport failures as an unavailable profile rather than a new guest.
  }
  return { status: "unavailable", message };
}
