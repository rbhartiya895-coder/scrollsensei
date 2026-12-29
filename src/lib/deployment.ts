import "server-only";

import { getConfiguredAppOrigin } from "./http/origin";

export function guestCaptchaSiteKey() {
  return process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || null;
}

export function guestCaptchaRequired() {
  return process.env.VERCEL === "1" ||
    (process.env.NODE_ENV === "production" && getConfiguredAppOrigin()?.startsWith("https://") === true);
}

export function secureSessionCookies() {
  return process.env.VERCEL === "1" || getConfiguredAppOrigin()?.startsWith("https://") === true;
}

export function liveAiEnabled() {
  const enabled = process.env.ENABLE_LIVE_AI?.trim();
  if (guestCaptchaRequired()) {
    return enabled === "true" && Boolean(getConfiguredAppOrigin() && guestCaptchaSiteKey());
  }
  return enabled === undefined || enabled === "" || enabled === "true";
}

/** Both features also need live AI switched on explicitly, exactly as their routes check. */
export function librarySearchEnabled() {
  return process.env.ENABLE_LIVE_AI?.trim() === "true" && liveAiEnabled() && process.env.ENABLE_LIBRARY_SEMANTIC_SEARCH === "true";
}

export function recallReviewEnabled() {
  return process.env.ENABLE_LIVE_AI?.trim() === "true" && liveAiEnabled() && process.env.ENABLE_PRISM_REVIEW === "true";
}

export function voiceCoachEnabled() {
  return process.env.ENABLE_LIVE_AI?.trim() === "true" && liveAiEnabled() && process.env.ENABLE_VOICE_COACH === "true";
}
