import "server-only";

export function getConfiguredAppOrigin() {
  const value = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (value !== url.origin && value !== `${url.origin}/`) return null;
    return url.protocol === "https:" || (url.protocol === "http:" && loopback && process.env.VERCEL !== "1")
      ? url.origin : null;
  } catch {
    return null;
  }
}

export function isSameOriginRequest(headers: Headers, { polling = false } = {}) {
  const fetchSite = headers.get("sec-fetch-site");
  if (fetchSite === "cross-site" || fetchSite === "same-site") return false;
  if (polling && headers.get("sec-fetch-mode") === "navigate") return false;

  const host = headers.get("host");
  if (!host) return false;
  const configured = getConfiguredAppOrigin();
  const origin = headers.get("origin");

  // In production trust the configured HTTPS origin, not forwarded headers or Next's listener URL.
  if (configured && new URL(configured).host === host) {
    return origin === configured || (polling && origin === null);
  }
  if (process.env.VERCEL === "1" || (process.env.NODE_ENV === "production" && configured)) return false;

  // Local development can use a different loopback port, including next start without configuration.
  if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)) return false;
  return origin === `http://${host}` || (polling && origin === null);
}
