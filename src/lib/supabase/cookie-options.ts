import { publicEnv } from "@/lib/env";

/** O padrão do @supabase/ssr não marca `Secure`. Só em HTTPS: o dev local roda em http. */
export const cookieOptions = { secure: Boolean(publicEnv.siteUrl?.startsWith("https://")) };
