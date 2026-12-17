import { createBrowserClient } from "@supabase/ssr";
import { publicEnv } from "@/lib/env";
import { cookieOptions } from "./cookie-options";
import type { Database } from "@/types/database";

export function createClient() {
  return createBrowserClient<Database>(publicEnv.supabaseUrl, publicEnv.supabasePublishableKey, {
    cookieOptions,
  });
}
