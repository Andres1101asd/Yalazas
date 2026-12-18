import "server-only";
import { createClient } from "@supabase/supabase-js";
import { SUPABASE_URL } from "@/lib/config";

// Clave secreta de Supabase (sb_secret_... o service_role). Solo existe en el
// servidor: nunca lleva NEXT_PUBLIC_ y solo se usa para crear cuentas.
const SECRET_KEY = process.env.SUPABASE_SECRET_KEY ?? "";
export const canCreateUsers = Boolean(SUPABASE_URL && SECRET_KEY);

export function createAdminClient() {
  if (!canCreateUsers) throw new Error("Falta SUPABASE_SECRET_KEY en .env.local");
  return createClient(SUPABASE_URL, SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
