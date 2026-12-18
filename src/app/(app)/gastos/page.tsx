import type { Metadata } from "next";
import Link from "next/link";
import { DeleteButton } from "@/components/delete-button";
import { EntityForm } from "@/components/entity-form";
import { DateFilter, Pager } from "@/components/list-controls";
import { requirePage } from "@/lib/auth";
import { day, money, personName, today } from "@/lib/format";
import { listParams, PAGE_SIZE } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";
import type { Expense, ExpenseCategory } from "@/lib/types";

export const metadata: Metadata = { title: "Egresos" };

const COLUMNS =
  "id, category_id, amount, description, spent_on, category:expense_categories(name), operator:profiles(full_name, email)";

export default async function ExpensesPage({ searchParams }: PageProps<"/gastos">) {
  const isAdmin = (await requirePage("/gastos")).role === "admin";
  const { from, to, page, offset, editId } = await listParams(searchParams);
  const supabase = await createClient();

  const [categoriesRes, expensesRes, editRes] = await Promise.all([
    supabase.from("expense_categories").select("id, name, active").order("name"),
    supabase
      .from("expenses")
      .select(COLUMNS, { count: "exact" })
      .gte("spent_on", from)
      .lte("spent_on", to)
      .order("spent_on", { ascending: false })
      .order("created_at", { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1),
    isAdmin && editId ? supabase.from("expenses").select(COLUMNS).eq("id", editId).maybeSingle() : null,
  ]);
  const error = categoriesRes.error ?? expensesRes.error ?? editRes?.error;
  if (error) throw new Error(error.message);

  const categories = categoriesRes.data as ExpenseCategory[];
  const expenses = expensesRes.data as unknown as Expense[];
  const editing = (editRes?.data ?? null) as unknown as Expense | null;
  const choices = categories.filter((c) => c.active || c.id === editing?.category_id);
  const query = { desde: from, hasta: to };
  const backHref = `/gastos?${new URLSearchParams({ ...query, pagina: String(page) })}`;

  return (
    <>
      <div><h1 className="page-title">Egresos</h1><p className="page-sub">Las compras de insumos con costo se anotan aquí solas.</p></div>
      <section className="card">
        <h2 className="mb-4 font-medium">{editing ? "Editar egreso" : "Nuevo egreso"}</h2>
        <EntityForm
          key={editing?.id ?? "nuevo"}
          entity="expense"
          id={editing?.id}
          backHref={backHref}
          defaults={{
            category_id: editing?.category_id ?? "",
            amount: editing ? editing.amount.toFixed(2) : "",
            spent_on: editing?.spent_on ?? today(),
            description: editing?.description ?? "",
          }}
          fields={[
            {
              name: "category_id",
              label: "Categoría",
              type: "select",
              options: [{ value: "", label: "Elige una…" }, ...choices.map((c) => ({ value: c.id, label: c.name }))],
            },
            { name: "amount", label: "Monto", type: "money" },
            { name: "spent_on", label: "Fecha", type: "date" },
            { name: "description", label: "Descripción" },
          ]}
        />
      </section>

      <section className="card">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-medium">{isAdmin ? "Egresos registrados" : "Tus egresos"}</h2>
          <DateFilter from={from} to={to} />
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Fecha</th><th>Categoría</th><th>Descripción</th><th>Operador</th>
                <th className="num">Monto</th>{isAdmin && <th><span className="sr-only">Acciones</span></th>}
              </tr>
            </thead>
            <tbody>
              {expenses.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap">{day(e.spent_on)}</td>
                  <td>{e.category?.name}</td>
                  <td>{e.description}</td>
                  <td>{personName(e.operator)}</td>
                  <td className="num">{money(e.amount)}</td>
                  {isAdmin && (
                    <td className="num space-x-3">
                      <Link className="link" href={`${backHref}&editar=${e.id}`}>Editar</Link>
                      <DeleteButton entity="expense" id={e.id} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {!expenses.length && <p className="py-6 text-center text-sm text-stone-500">No hay egresos en estas fechas.</p>}
        </div>
        <Pager page={page} count={expensesRes.count ?? 0} query={query} />
      </section>
    </>
  );
}
