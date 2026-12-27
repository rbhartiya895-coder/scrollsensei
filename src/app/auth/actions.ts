"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { authEmail, emailLink, loginPassword, newPassword, type AuthFeedback, type AuthMode } from "@/lib/auth/contracts";
import { authorizePasswordSetup, canSetPassword, clearPasswordSetup } from "@/lib/auth/recovery";
import { guestCaptchaRequired, guestCaptchaSiteKey } from "@/lib/deployment";
import { getConfiguredAppOrigin, isSameOriginRequest } from "@/lib/http/origin";
import { getProfileAccess } from "@/lib/supabase/profiles";
import { createClient } from "@/lib/supabase/server";

function feedback(message: string, success = false): AuthFeedback {
  return { message, success, attempt: Date.now() };
}

const unavailable = "Account services are temporarily unavailable. Try again shortly.";
const denied = "Open this form from ScrollSensei and try again.";

export async function submitAccountForm(mode: AuthMode, _previous: AuthFeedback, form: FormData): Promise<AuthFeedback> {
  if (!isSameOriginRequest(await headers())) return feedback(denied);
  const supabase = await createClient();
  if (!supabase) return feedback(unavailable);
  let destination: string;
  try {
    if (mode === "reset-password") {
      if (!await canSetPassword(supabase)) return feedback("Open a fresh password setup link from your email.");
      const password = newPassword.safeParse(form.get("password"));
      if (!password.success) return feedback("Choose a password with at least 8 characters and at most 72 bytes.");
      if (password.data !== form.get("confirmPassword")) return feedback("The passwords do not match.");
      const { error } = await supabase.auth.updateUser({ password: password.data });
      if (error) return feedback("Could not set this password. Choose a different password or request a new link.");
      await clearPasswordSetup();
      destination = "/profile";
    } else {
      if (!["login", "signup", "forgot-password"].includes(mode)) return feedback(denied);
      const email = authEmail.safeParse(form.get("email"));
      if (!email.success) return feedback("Enter a valid email address.");
      const siteKey = guestCaptchaSiteKey();
      if (guestCaptchaRequired() && !siteKey) return feedback(unavailable);
      const token = form.get("captchaToken");
      if (siteKey && (typeof token !== "string" || !token || token.length > 2048)) {
        return feedback("Complete the security check and try again.");
      }
      const options = siteKey && typeof token === "string" ? { captchaToken: token } : {};

      if (mode === "forgot-password") {
        const origin = getConfiguredAppOrigin();
        if (!origin) return feedback(unavailable);
        const { error } = await supabase.auth.resetPasswordForEmail(email.data, {
          ...options, redirectTo: `${origin}/auth/confirm`,
        });
        if (error?.code === "captcha_failed") return feedback("Complete a fresh security check and try again.");
        return feedback("If this email belongs to an account, check its inbox for a password reset link.", true);
      }

      const access = await getProfileAccess();
      if (access.status === "unavailable" || access.status === "unconfigured") return feedback(unavailable);
      if (access.status === "authenticated" && !access.anonymous) return feedback("You are already signed in.");
      if (access.status === "authenticated" && (mode === "signup" || form.get("switchGuest") !== "yes")) {
        return feedback("Open your guest profile to keep its progress, or confirm that you want to switch accounts.");
      }

      const password = (mode === "signup" ? newPassword : loginPassword).safeParse(form.get("password"));
      if (!password.success) return feedback(mode === "signup"
        ? "Choose a password with at least 8 characters and at most 72 bytes." : "Enter your password.");

      if (mode === "signup") {
        if (password.data !== form.get("confirmPassword")) return feedback("The passwords do not match.");
        const origin = getConfiguredAppOrigin();
        if (!origin) return feedback(unavailable);
        const { error } = await supabase.auth.signUp({
          email: email.data, password: password.data, options: { ...options, emailRedirectTo: `${origin}/auth/confirm` },
        });
        if (error?.code === "captcha_failed") return feedback("Complete a fresh security check and try again.");
        if (error?.code === "weak_password") return feedback("Choose a stronger password and try again.");
        if (error?.code === "signup_disabled" || error?.code === "email_provider_disabled") return feedback(unavailable);
        return feedback("Check your inbox for a verification link. If you already have an account, try signing in.", true);
      }

      const { error } = await supabase.auth.signInWithPassword({ email: email.data, password: password.data, options });
      if (error) return feedback(error.code === "captcha_failed"
        ? "Complete a fresh security check and try again."
        : "Could not sign in. Check your email and password and confirm your email address.");
      await clearPasswordSetup();
      destination = "/profile";
    }
  } catch {
    return feedback(unavailable);
  }
  redirect(destination);
}

export async function confirmEmailLink(_previous: AuthFeedback, form: FormData): Promise<AuthFeedback> {
  if (!isSameOriginRequest(await headers())) return feedback(denied);
  const link = emailLink.safeParse({ type: form.get("type"), token_hash: form.get("token_hash") });
  const expired = "This link is invalid or expired. Request a fresh link and try again.";
  if (!link.success) return feedback(expired);
  const supabase = await createClient();
  if (!supabase) return feedback(unavailable);
  let destination = "/profile";
  try {
    const access = await getProfileAccess();
    if (access.status === "unavailable") return feedback(unavailable);
    if (access.status === "authenticated" && access.anonymous && form.get("switchGuest") !== "yes") {
      return feedback("Confirm that you want to continue with the account linked in this email.");
    }
    const { data, error } = await supabase.auth.verifyOtp(link.data);
    if (error || !data.session) return feedback(expired);
    if (link.data.type === "recovery" || link.data.type === "email_change") {
      if (!await authorizePasswordSetup(supabase)) return feedback(unavailable);
      destination = "/auth/reset-password";
    } else {
      await clearPasswordSetup();
    }
  } catch {
    return feedback(unavailable);
  }
  redirect(destination);
}

export async function requestGuestUpgrade(_previous: AuthFeedback, form: FormData): Promise<AuthFeedback> {
  if (!isSameOriginRequest(await headers())) return feedback(denied);
  const email = authEmail.safeParse(form.get("email"));
  if (!email.success) return feedback("Enter a valid email address.");
  const origin = getConfiguredAppOrigin();
  const access = await getProfileAccess();
  if (!origin || access.status === "unconfigured" || access.status === "unavailable") return feedback(unavailable);
  if (access.status !== "authenticated" || !access.anonymous) return feedback("Open this form from your active guest profile.");
  try {
    const { error } = await access.supabase.auth.updateUser({ email: email.data }, { emailRedirectTo: `${origin}/auth/confirm` });
    if (error?.status === 429) return feedback("Wait a moment before requesting another link.");
    if (error?.status && error.status >= 500) return feedback(unavailable);
    return feedback("If this address can be linked, check its inbox to verify it and set a password.", true);
  } catch {
    return feedback(unavailable);
  }
}

export async function startGoogleLogin(_previous: AuthFeedback, form: FormData): Promise<AuthFeedback> {
  if (!isSameOriginRequest(await headers())) return feedback(denied);
  if (process.env.ENABLE_GOOGLE_AUTH !== "true") return feedback("Google sign-in is unavailable.");
  const origin = getConfiguredAppOrigin();
  const access = await getProfileAccess();
  if (!origin || access.status === "unconfigured" || access.status === "unavailable") return feedback(unavailable);
  if (access.status === "authenticated" && (!access.anonymous || form.get("switchGuest") !== "yes")) {
    return feedback("Confirm that you want to switch from your guest profile before continuing.");
  }
  const supabase = access.status === "authenticated" ? access.supabase : await createClient();
  if (!supabase) return feedback(unavailable);
  let url: string;
  try {
    const result = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${origin}/auth/callback` } });
    if (result.error || !result.data.url) return feedback("Google sign-in is unavailable.");
    url = result.data.url;
  } catch {
    return feedback(unavailable);
  }
  redirect(url);
}

export async function logOut(): Promise<AuthFeedback> {
  if (!isSameOriginRequest(await headers())) return feedback(denied);
  const supabase = await createClient();
  if (!supabase) return feedback(unavailable);
  try {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) return feedback("Could not sign out. Try again.");
    await clearPasswordSetup();
  } catch {
    return feedback(unavailable);
  }
  redirect("/");
}
