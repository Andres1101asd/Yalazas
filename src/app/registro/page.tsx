import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { RegisterForm } from "@/components/register-form";
import { getProfile } from "@/lib/auth";
import { canCreateUsers } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Crear cuenta" };
export const dynamic = "force-dynamic";

export default async function RegisterPage() {
  if (await getProfile()) redirect("/");
  return (
    <AuthShell subtitle="Crea tu cuenta">
      {canCreateUsers ? (
        <RegisterForm />
      ) : (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          El registro todavía no está habilitado. Pide al administrador que te cree la cuenta.
        </p>
      )}
      <p className="mt-5 text-center text-sm text-stone-600">
        ¿Ya tienes cuenta? <Link className="link" href="/login">Entra aquí</Link>
      </p>
    </AuthShell>
  );
}
