import type { Metadata } from "next";
import Link from "next/link";
import { EntityForm } from "@/components/entity-form";
import { requireAdmin } from "@/lib/auth";
import { listParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";
import type { ExpenseCategory } from "@/lib/types";

export const metadata: Metadata = { title: "Categorías de gastos" };

export default async function CategoriesPage({ searchParams }: PageProps<"/categorias">) {
  await requireAdmin();
  const { editId } = await listParams(searchParams);
  const supabase = await createClient();
  const { data, error } = await supabase.from("expense_categories").select("id, name, active").order("name");
  if (error) throw new Error(error.message);
  const categories = data as ExpenseCategory[];
  const editing = categories.find((c) => c.id === editId);

  return (
    <>
      <h1 className="page-title">Categorías de gastos</h1>
      <section className="card">
        <h2 className="mb-4 font-medium">{editing ? "Editar categoría" : "Nueva categoría"}</h2>
        <EntityForm
          key={editing?.id ?? "nueva"}
          entity="category"
          id={editing?.id}
          backHref="/categorias"
          defaults={{ name: editing?.name ?? "", active: editing?.active ?? true }}
          fields={[
            { name: "name", label: "Nombre" },
            { name: "active", label: "Activa", type: "checkbox" },
          ]}
        />
      </section>
      <section className="card overflow-x-auto">
        <table className="data-table">
          <thead><tr><th>Nombre</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr></thead>
          <tbody>
            {categories.map((c) => (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td>{c.active ? "Activa" : "Inactiva"}</td>
                <td className="num"><Link className="link" href={`/categorias?editar=${c.id}`}>Editar</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
