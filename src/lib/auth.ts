import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { isConfigured } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import { canOpen, homeFor } from "@/lib/roles";
import type { Profile, Role } from "@/lib/types";

export const getProfile = cache(async (): Promise<Profile | null> => {
  if (!isConfigured) return null;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) return null;
  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, active")
    .eq("id", auth.claims.sub)
    .maybeSingle();
  if (error) throw new Error(`No se pudo leer el perfil: ${error.message}`);
  return (
    data ?? { id: auth.claims.sub, email: null, full_name: "", role: "cajero", active: false }
  );
});

export async function requireProfile() {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (!profile.active) redirect("/cuenta-pendiente");
  return profile;
}

/** Exige uno de los cargos; si no, lleva al usuario a su página de inicio. */
export async function requireRole(...roles: Role[]) {
  const profile = await requireProfile();
  if (!roles.includes(profile.role)) redirect(homeFor(profile.role));
  return profile;
}

/** Exige poder abrir la página según PAGE_ACCESS. */
export async function requirePage(href: string) {
  const profile = await requireProfile();
  if (!canOpen(profile.role, href)) redirect(homeFor(profile.role));
  return profile;
}

export async function requireAdmin() {
  const profile = await requireProfile();
  if (profile.role !== "admin") redirect("/");
  return profile;
}
