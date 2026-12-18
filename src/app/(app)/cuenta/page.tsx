import type { Metadata } from "next";
import { updateMyName } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { PasswordForm } from "@/components/password-form";
import { requireProfile } from "@/lib/auth";
import { ROLES } from "@/lib/roles";

export const metadata: Metadata = { title: "Mi cuenta" };

export default async function AccountPage() {
  const me = await requireProfile();
  return (
    <>
      <div>
        <h1 className="page-title">Mi cuenta</h1>
        <p className="page-sub">{me.email} · {ROLES[me.role]}</p>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="section-title">Nombre</h2>
          <ActionForm action={updateMyName} submitLabel="Guardar nombre">
            <div>
              <label className="label" htmlFor="me-name">Nombre y apellido</label>
              <input id="me-name" name="full_name" className="input" defaultValue={me.full_name} autoComplete="name" required maxLength={120} />
            </div>
          </ActionForm>
        </section>
        <section className="card">
          <h2 className="section-title">Contraseña</h2>
          <PasswordForm />
        </section>
      </div>
    </>
  );
}
