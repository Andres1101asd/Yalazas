import type { Metadata } from "next";
import { Pager } from "@/components/list-controls";
import { requireAdmin } from "@/lib/auth";
import { dateTime, personName } from "@/lib/format";
import { listParams, PAGE_SIZE } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";
import type { AuditLog, Profile } from "@/lib/types";

export const metadata: Metadata = { title: "Auditoría" };

const ACTIONS: Record<string, string> = { INSERT: "Creó", UPDATE: "Editó", DELETE: "Borró" };
const TABLES: Record<string, string> = {
  sales: "Venta",
  expenses: "Gasto",
  products: "Producto",
  expense_categories: "Categoría",
  profiles: "Usuario",
};

function changes({ old_data, new_data }: AuditLog) {
  const row = new_data ?? old_data ?? {};
  const keys = Object.keys(row).filter((k) =>
    old_data && new_data
      ? JSON.stringify(old_data[k]) !== JSON.stringify(new_data[k])
      : ["name", "email", "description", "amount", "price"].includes(k),
  );
  return keys
    .map((k) => (old_data && new_data ? `${k}: ${old_data[k]} → ${new_data[k]}` : `${k}: ${row[k]}`))
    .join(", ");
}

export default async function AuditPage({ searchParams }: PageProps<"/auditoria">) {
  await requireAdmin();
  const { page, offset } = await listParams(searchParams);
  const supabase = await createClient();
  const [logsRes, profilesRes] = await Promise.all([
    supabase
      .from("audit_logs")
      .select("id, actor_id, action, table_name, old_data, new_data, created_at", { count: "exact" })
      .order("id", { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1),
    supabase.from("profiles").select("id, full_name, email"),
  ]);
  const error = logsRes.error ?? profilesRes.error;
  if (error) throw new Error(error.message);
  const people = new Map((profilesRes.data as Profile[]).map((p) => [p.id, p]));

  return (
    <>
      <h1 className="page-title">Auditoría</h1>
      <section className="card">
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead><tr><th>Fecha</th><th>Quién</th><th>Acción</th><th>Detalle</th></tr></thead>
            <tbody>
              {(logsRes.data as AuditLog[]).map((l) => (
                <tr key={l.id}>
                  <td className="whitespace-nowrap">{dateTime(l.created_at)}</td>
                  <td>{l.actor_id ? personName(people.get(l.actor_id) ?? null) : "Sistema"}</td>
                  <td className="whitespace-nowrap">{ACTIONS[l.action]} · {TABLES[l.table_name]}</td>
                  <td className="break-words">{changes(l)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={page} count={logsRes.count ?? 0} />
      </section>
    </>
  );
}
