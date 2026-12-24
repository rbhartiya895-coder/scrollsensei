export function getSupabaseConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  if (!url || !key?.startsWith("sb_publishable_")) return null;

  try {
    const endpoint = new URL(url);
    if (endpoint.username || endpoint.password) return null;
    const localHttp = endpoint.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname);
    return endpoint.protocol === "https:" || localHttp ? { url, key } : null;
  } catch {
    return null;
  }
}
