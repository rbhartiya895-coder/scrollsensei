"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import { createGuestProfile, updatePlayerProfile } from "@/app/profile/actions";
import { nicknameSchema, type ProfileActionResult, type ProfileState, type ProfileUpdate } from "@/lib/schemas/profile";
import type { getSupabaseConfig } from "@/lib/supabase/config";

type ProfileContextValue = {
  state: ProfileState;
  saving: boolean;
  captchaSiteKey: string | null;
  startJourney: (nickname: string, captchaToken: string | null) => Promise<string | null>;
  saveProfile: (changes: ProfileUpdate) => Promise<string | null>;
};

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function ProfileProvider({
  children,
  initialState,
  config,
  captchaSiteKey,
  captchaRequired,
}: {
  children: ReactNode;
  initialState: ProfileState;
  config: ReturnType<typeof getSupabaseConfig>;
  captchaSiteKey: string | null;
  captchaRequired: boolean;
}) {
  const [state, setState] = useState(initialState);
  const [serverState, setServerState] = useState(initialState);
  if (initialState !== serverState) {
    setServerState(initialState);
    setState(initialState);
  }
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);

  async function run(operation: () => Promise<ProfileActionResult>) {
    if (inFlight.current) return "A profile request is already in progress.";

    inFlight.current = true;
    setSaving(true);
    try {
      const result = await operation();
      if (result.status === "ready") {
        setState(result);
        return null;
      }
      if (result.status === "session-required") {
        if (state.status === "ready" && !state.anonymous) {
          setState({ status: "guest" });
          return "Your session expired. Sign in again to continue.";
        }
        setState({ status: "guest", expired: true });
        return "Your guest session has expired. Start a new journey to create a new profile.";
      }
      return result.message;
    } catch {
      return "Could not confirm the profile request. Check your connection and try again.";
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  async function startJourney(nickname: string, captchaToken: string | null) {
    const parsed = nicknameSchema.safeParse(nickname);
    if (!parsed.success) return parsed.error.issues[0].message;
    if (!config) return "Guest profiles are unavailable until Supabase is configured.";
    const supabaseConfig = config;

    async function startOrResume(): Promise<ProfileActionResult> {
      const existing = await createGuestProfile(parsed.data);
      if (existing.status !== "session-required") return existing;

      if (captchaRequired && !captchaSiteKey) {
        return { status: "error", message: "Guest signup is unavailable. You can still try the free demo lesson." };
      }
      if (captchaSiteKey && !captchaToken) return { status: "error", message: "Complete the security check to start as a guest." };
      const { createClient } = await import("@/lib/supabase/client");
      const { error } = await createClient(supabaseConfig).auth.signInAnonymously(
        captchaToken ? { options: { captchaToken } } : undefined,
      );
      if (error?.code === "captcha_failed") {
        return { status: "error", message: "The security check could not be verified. Complete the new check and try again." };
      }
      if (error?.code === "anonymous_provider_disabled") {
        return { status: "error", message: "Guest sign-ins are disabled. Enable anonymous sign-ins in Supabase, then retry." };
      }
      if (error?.status === 429) {
        return { status: "error", message: "Too many guest sign-in attempts. Wait a moment and try again." };
      }
      if (error) {
        return { status: "error", message: "Could not sign in as a guest. Check your connection and try again." };
      }

      const result = await createGuestProfile(parsed.data);
      return result.status === "session-required"
        ? { status: "error", message: "The guest session could not be saved. Enable cookies for this site and try again." }
        : result;
    }

    // Recheck cookies inside the lock so two tabs can reuse the same new session.
    return run(() => navigator.locks
      ? navigator.locks.request("scrollsensei:guest-onboarding", startOrResume)
      : startOrResume());
  }

  function saveProfile(changes: ProfileUpdate) {
    return run(() => updatePlayerProfile(changes));
  }

  return <ProfileContext value={{ state, saving, captchaSiteKey, startJourney, saveProfile }}>{children}</ProfileContext>;
}

export function useProfile() {
  const context = useContext(ProfileContext);
  if (!context) throw new Error("useProfile requires ProfileProvider");
  return context;
}
