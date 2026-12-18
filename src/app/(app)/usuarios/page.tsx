import type { Metadata } from "next";
import Link from "next/link";
import { createUser } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { ActiveToggle } from "@/components/active-toggle";
import { EntityForm } from "@/components/entity-form";
import { RoleSelect } from "@/components/role-select";
import { requireAdmin } from "@/lib/auth";
import { listParams } from "@/lib/list-params";
import { ROLE_KEYS, ROLES } from "@/lib/roles";
import { canCreateUsers } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";

export const metadata: Metadata = { title: "Usuarios" };

const roleOptions = ROLE_KEYS.map((value) => ({ value, label: ROLES[value] }));

export default async function UsersPage({ searchParams }: PageProps<"/usuarios">) {
  const me = await requireAdmin();
  const { editId } = await listParams(searchParams);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, active")
    .order("active")
    .order("email");
  if (error) throw new Error(error.message);
  const profiles = data as Profile[];
  const editing = profiles.find((p) => p.id === editId && p.id !== me.id);

  return (
    <>
      <h1 className="page-title">Usuarios</h1>
      <p className="text-sm text-stone-600">
        Da de alta al personal y cambia su cargo desde aquí. Mesero toma y entrega comandas y ve la cocina; Cocinero prepara en cocina; Cajero además registra ingresos, egresos y compras; Administrador hace todo. El personal también puede crear su cuenta desde la pantalla de entrada: aparece aquí como Mesero, Por activar, hasta que pulses Activar.
      </p>

      {editing ? (
        <section className="card">
          <h2 className="mb-4 font-medium">Editar {editing.email}</h2>
          <EntityForm
            key={editing.id}
            entity="profile"
            id={editing.id}
            backHref="/usuarios"
            defaults={{ full_name: editing.full_name, role: editing.role, active: editing.active }}
            fields={[
              { name: "full_name", label: "Nombre" },
              { name: "role", label: "Cargo", type: "select", options: roleOptions },
              { name: "active", label: "Cuenta activa", type: "checkbox" },
            ]}
          />
        </section>
      ) : (
        <section className="card">
          <h2 className="mb-4 font-medium">Nuevo usuario</h2>
          {canCreateUsers ? (
            <ActionForm action={createUser} submitLabel="Crear usuario" className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="label" htmlFor="u-name">Nombre</label>
                <input id="u-name" name="full_name" className="input" autoComplete="off" required maxLength={120} />
              </div>
              <div>
                <label className="label" htmlFor="u-email">Correo</label>
                <input id="u-email" name="email" type="email" className="input" autoComplete="off" required />
              </div>
              <div>
                <label className="label" htmlFor="u-pass">Contraseña inicial</label>
                <input id="u-pass" name="password" type="password" className="input" autoComplete="new-password" required minLength={8} />
                <p className="mt-1 text-xs text-stone-500">Mínimo 8 caracteres. Entrégasela a la persona.</p>
              </div>
              <div>
                <label className="label" htmlFor="u-role">Cargo</label>
                <select id="u-role" name="role" className="input" defaultValue="mesero">
                  {roleOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm sm:pt-8">
                <input type="checkbox" name="active" defaultChecked /> Cuenta activa
              </label>
            </ActionForm>
          ) : (
            <div className="grid gap-2 text-sm text-stone-600">
              <p>
                Para crear usuarios desde aquí falta la clave secreta de Supabase. Cópiala en Supabase, en Project
                Settings, API Keys, sección Secret keys, y añade esta línea a <code>.env.local</code>:
              </p>
              <pre className="overflow-x-auto rounded-xl bg-stone-100 px-3 py-2 text-xs text-ink">SUPABASE_SECRET_KEY=sb_secret_...</pre>
              <p>Después reinicia el servidor (<code>npm run dev</code>).</p>
            </div>
          )}
        </section>
      )}

      <section className="card overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr><th>Nombre</th><th>Correo</th><th>Cargo</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr>
          </thead>
          <tbody>
            {profiles.map((p) => (
              <tr key={p.id}>
                <td>{p.full_name || "—"}</td>
                <td>{p.email}</td>
                <td>
                  {p.id === me.id
                    ? ROLES[p.role]
                    : <RoleSelect key={`${p.id}-${p.role}`} id={p.id} role={p.role} label={p.full_name || p.email || "usuario"} />}
                </td>
                <td>
                  <span className="inline-flex flex-wrap items-center gap-3">
                    <span className={`badge ${p.active ? "badge-ok" : "badge-low"}`}>{p.active ? "Activa" : "Por activar"}</span>
                    {p.id !== me.id && <ActiveToggle key={`${p.id}-${p.active}`} id={p.id} active={p.active} />}
                  </span>
                </td>
                <td className="num">
                  {p.id === me.id ? "Tú" : <Link className="link" href={`/usuarios?editar=${p.id}`}>Editar</Link>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
