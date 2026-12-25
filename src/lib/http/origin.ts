export function isSameOriginRequest(request: Request) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "same-site" || fetchSite === "cross-site") return false;
  const origin = request.headers.get("origin");
  const url = new URL(request.url);
  // Next can construct the URL from its listener address instead of the browser host.
  return fetchSite === "same-origin" || !origin || origin === `${url.protocol}//${request.headers.get("host") ?? url.host}`;
}
