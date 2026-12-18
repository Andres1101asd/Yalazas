import { redirect } from "next/navigation";
import { logout } from "@/app/actions";
import { getProfile } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function PendingPage() {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (profile.active) redirect("/");
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <div className="card w-full max-w-sm space-y-4">
        <h1 className="font-display text-2xl font-medium">Cuenta inactiva</h1>
        <p className="text-sm text-stone-600">
          Tu cuenta {profile.email} está creada. Un administrador debe activarla en Ajustes, Usuarios; cuando lo haga, vuelve a entrar.
        </p>
        <div className="flex flex-wrap gap-3">
          <a className="btn" href="/cuenta-pendiente">Comprobar de nuevo</a>
          <form action={logout}><button className="btn-light">Salir</button></form>
        </div>
      </div>
    </main>
  );
}
