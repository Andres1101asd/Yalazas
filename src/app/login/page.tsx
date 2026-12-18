import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";
import { LoginForm } from "@/components/login-form";
import { getProfile } from "@/lib/auth";
import { isConfigured } from "@/lib/config";

export const metadata: Metadata = { title: "Entrar" };
export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await getProfile()) redirect("/");
  return (
    <AuthShell subtitle="Gestión del restaurante">
      {isConfigured ? (
        <>
          <LoginForm />
          <p className="mt-5 text-center text-sm text-stone-600">
            ¿Eres nuevo en el equipo? <Link className="link" href="/registro">Crea tu cuenta</Link>
          </p>
        </>
      ) : (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
          Falta conectar Supabase. Copia <code>.env.example</code> como <code>.env.local</code>, completa la URL y la
          clave publishable, y reinicia el servidor.
        </p>
      )}
    </AuthShell>
  );
}
