import { createBrowserClient } from "@supabase/ssr";
import type { getSupabaseConfig } from "./config";

export function createClient(config: NonNullable<ReturnType<typeof getSupabaseConfig>>) {
  return createBrowserClient(config.url, config.key, {
    cookieOptions: { secure: window.location.protocol === "https:" },
  });
}
