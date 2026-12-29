"use server";

import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { authEmail, emailCode, emailLink, loginPassword, newPassword, type AuthFeedback, type AuthMode } from "@/lib/auth/contracts";
import { clearPendingEmailCode, getPendingEmailCode, rememberEmailCode } from "@/lib/auth/pending-code";
import { authorizePasswordSetup, clearPasswordSetup, passwordSetupSource } from "@/lib/auth/recovery";
import { guestCaptchaRequired, guestCaptchaSiteKey } from "@/lib/deployment";
import { getConfiguredAppOrigin, isSameOriginRequest } from "@/lib/http/origin";
import { getProfileAccess } from "@/lib/supabase/profiles";
import { createClient, createSessionlessClient } from "@/lib/supabase/server";

function feedback(message: string, success = false): AuthFeedback {
  return { message, success, attempt: Date.now() };
}

const unavailable = "Account services are temporarily unavailable. Try again shortly.";
const denied = "Open this form from ScrollSensei and try again.";

/** Nobody knows this password. It holds the account closed until the owner of the inbox chooses one. */
function placeholderPassword() {
  return `Aa1!${randomBytes(32).toString("base64url")}`;
}

export async function submitAccountForm(mode: AuthMode, _previous: AuthFeedback, form: FormData): Promise<AuthFeedback> {
  if (!isSameOriginRequest(await headers())) return feedback(denied);
  const supabase = await createClient();
  if (!supabase) return feedback(unavailable);
  let destination: string;
  try {
    if (mode === "reset-password") {
      const source = await passwordSetupSource(supabase);
      if (!source) return feedback("Request a new code to set your password.");
      const password = newPassword.safeParse(form.get("password"));
      if (!password.success) return feedback("Choose a password with at least 8 characters and at most 72 bytes.");
      if (password.data !== form.get("confirmPassword")) return feedback("The passwords do not match.");
      const { error } = await supabase.auth.updateUser({ password: password.data });
      if (error) return feedback("Could not set this password. Choose a different password or request a new code.");
      await clearPasswordSetup();
      if (source === "link") {
        const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
        if (signOutError) return feedback("Your password is set. Sign out on this device if it isn’t yours.", true);
      }
      destination = source === "link" ? "/auth/login?notice=password-set" : "/profile";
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
        await rememberEmailCode("recovery", email.data);
        return feedback("", true);
      }

      const access = await getProfileAccess();
      if (access.status === "unavailable" || access.status === "unconfigured") return feedback(unavailable);
      if (access.status === "authenticated" && !access.anonymous) return feedback("You are already signed in.");
      if (access.status === "authenticated" && (mode === "signup" || form.get("switchGuest") !== "yes")) {
        return feedback("Open your guest profile to keep its progress, or confirm that you want to switch accounts.");
      }

      if (mode === "signup") {
        const origin = getConfiguredAppOrigin();
        if (!origin) return feedback(unavailable);
        const { error } = await supabase.auth.signUp({
          email: email.data, password: placeholderPassword(), options: { ...options, emailRedirectTo: `${origin}/auth/confirm` },
        });
        if (error?.code === "captcha_failed") return feedback("Complete a fresh security check and try again.");
        if (error?.code === "signup_disabled" || error?.code === "email_provider_disabled") return feedback(unavailable);
        await rememberEmailCode("email", email.data);
        return feedback("", true);
      }

      const password = loginPassword.safeParse(form.get("password"));
      if (!password.success) return feedback("Enter your password.");
      const { error } = await supabase.auth.signInWithPassword({ email: email.data, password: password.data, options });
      if (error) return feedback(error.code === "captcha_failed"
        ? "Complete a fresh security check and try again."
        : "Could not sign in. Check your email and password and confirm your email address.");
      await clearPasswordSetup();
      await clearPendingEmailCode();
      destination = "/profile";
    }
  } catch {
    return feedback(unavailable);
  }
  redirect(destination);
}

/** Checks a code on the device that asked for it. The address comes from that device's own pending request. */
export async function verifyEmailCode(_previous: AuthFeedback, form: FormData): Promise<AuthFeedback> {
  if (!isSameOriginRequest(await headers())) return feedback(denied);
  const pending = await getPendingEmailCode();
  if (!pending) return feedback("This request has expired. Send a new code.");
  const code = emailCode.safeParse(form.get("code"));
  if (!code.success) return feedback("Enter the code from your email, numbers only.");
  const access = await getProfileAccess();
  if (access.status === "unavailable" || access.status === "unconfigured") return feedback(unavailable);
  const guestId = access.status === "authenticated" && access.anonymous ? access.userId : null;
  if (pending.type === "email_change" && !guestId) return feedback("Open this form from your active guest profile.");
  if (pending.type !== "email_change" && guestId && form.get("switchGuest") !== "yes") {
    return feedback("Confirm that you want to switch accounts on this device.");
  }
  const supabase = await createClient();
  const checker = createSessionlessClient();
  if (!supabase || !checker) return feedback(unavailable);
  try {
    // Checked away from this browser's cookies, so a code for another account can never replace the current session.
    const { data, error } = await checker.auth.verifyOtp({ email: pending.email, token: code.data, type: pending.type });
    if (error?.status === 429) return feedback("Too many attempts. Wait a few minutes and try again.");
    if (error?.status && error.status >= 500) return feedback(unavailable);
    const wrongCode = "This code is wrong or has expired. Check it or send a new one.";
    if (error || !data.session || !data.user) return feedback(wrongCode);
    if (pending.type === "email_change" && data.user.id !== guestId) {
      await checker.auth.signOut({ scope: "global" });
      return feedback(wrongCode);
    }
    if (pending.type === "email") {
      // Someone else may have registered this address first with a password they know.
      const { error: resetError } = await checker.auth.updateUser({ password: placeholderPassword() });
      if (resetError) {
        await checker.auth.signOut({ scope: "global" });
        return feedback(unavailable);
      }
    }
    const { data: { session } } = await checker.auth.getSession();
    if (!session) return feedback(unavailable);
    const { error: sessionError } = await supabase.auth.setSession(session);
    if (sessionError || !await authorizePasswordSetup(supabase, "code")) return feedback(unavailable);
    await clearPendingEmailCode();
  } catch {
    return feedback(unavailable);
  }
  redirect("/auth/reset-password");
}

export async function restartEmailCode() {
  if (isSameOriginRequest(await headers())) await clearPendingEmailCode();
}

export async function confirmEmailLink(_previous: AuthFeedback, form: FormData): Promise<AuthFeedback> {
  if (!isSameOriginRequest(await headers())) return feedback(denied);
  const link = emailLink.safeParse({ type: form.get("type"), token_hash: form.get("token_hash") });
  const expired = "This link is invalid or expired. Request a fresh link and try again.";
  if (!link.success) return feedback(expired);
  const supabase = await createClient();
  if (!supabase) return feedback(unavailable);
  try {
    const access = await getProfileAccess();
    if (access.status === "unavailable") return feedback(unavailable);
    if (access.status === "authenticated" && access.anonymous && form.get("switchGuest") !== "yes") {
      return feedback("Confirm that you want to continue with the account linked in this email.");
    }
    const { data, error } = await supabase.auth.verifyOtp(link.data);
    if (error || !data.session) return feedback(expired);
    if (link.data.type === "email") {
      const { error: resetError } = await supabase.auth.updateUser({ password: placeholderPassword() });
      if (resetError) {
        await supabase.auth.signOut({ scope: "global" });
        return feedback(unavailable);
      }
    }
    if (!await authorizePasswordSetup(supabase, "link")) return feedback(unavailable);
  } catch {
    return feedback(unavailable);
  }
  redirect("/auth/reset-password");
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
    if (error?.status === 429) return feedback("Wait a moment before requesting another code.");
    if (error?.status && error.status >= 500) return feedback(unavailable);
    await rememberEmailCode("email_change", email.data);
    return feedback("", true);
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
    await clearPendingEmailCode();
  } catch {
    return feedback(unavailable);
  }
  redirect("/");
}
