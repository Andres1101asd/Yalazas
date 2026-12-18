import type { Metadata } from "next";
import Link from "next/link";
import { DeleteButton } from "@/components/delete-button";
import { EntityForm } from "@/components/entity-form";
import { DateFilter, Pager } from "@/components/list-controls";
import { requirePage } from "@/lib/auth";
import { addDays, dateTime, money, personName, startOfDay } from "@/lib/format";
import { listParams, PAGE_SIZE } from "@/lib/list-params";
import { PAYMENT_METHODS } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import type { Product, Sale } from "@/lib/types";

export const metadata: Metadata = { title: "Ingresos" };

const COLUMNS =
  "id, product_id, quantity, amount, payment_method, note, sold_at, product:products(name), operator:profiles(full_name, email)";

export default async function SalesPage({ searchParams }: PageProps<"/ventas">) {
  const isAdmin = (await requirePage("/ventas")).role === "admin";
  const { from, to, page, offset, editId } = await listParams(searchParams);
  const supabase = await createClient();

  const [productsRes, salesRes, editRes] = await Promise.all([
    supabase.from("products").select("id, name, category, price, active").order("name"),
    supabase
      .from("sales")
      .select(COLUMNS, { count: "exact" })
      .gte("sold_at", startOfDay(from))
      .lt("sold_at", startOfDay(addDays(to, 1)))
      .order("sold_at", { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1),
    isAdmin && editId ? supabase.from("sales").select(COLUMNS).eq("id", editId).maybeSingle() : null,
  ]);
  const error = productsRes.error ?? salesRes.error ?? editRes?.error;
  if (error) throw new Error(error.message);

  const products = productsRes.data as Product[];
  const sales = salesRes.data as unknown as Sale[];
  const editing = (editRes?.data ?? null) as unknown as Sale | null;
  const choices = products.filter((p) => p.active || p.id === editing?.product_id);
  const query = { desde: from, hasta: to };
  const backHref = `/ventas?${new URLSearchParams({ ...query, pagina: String(page) })}`;

  return (
    <>
      <div><h1 className="page-title">Ingresos</h1><p className="page-sub">Las comandas se registran aquí solas. Usa el formulario para ventas sueltas.</p></div>
      <section className="card">
        <h2 className="mb-4 font-medium">{editing ? "Editar ingreso" : "Registrar venta suelta"}</h2>
        <EntityForm
          key={editing?.id ?? "nueva"}
          entity="sale"
          id={editing?.id}
          backHref={backHref}
          prices={Object.fromEntries(choices.map((p) => [p.id, p.price]))}
          defaults={{
            product_id: editing?.product_id ?? "",
            quantity: String(editing?.quantity ?? 1),
            amount: editing ? editing.amount.toFixed(2) : "",
            payment_method: editing?.payment_method ?? "efectivo",
            note: editing?.note ?? "",
          }}
          fields={[
            {
              name: "product_id",
              label: "Producto",
              type: "select",
              options: [
                { value: "", label: "Sin producto (monto libre)" },
                ...choices.map((p) => ({ value: p.id, label: `${p.name} · ${money(p.price)}` })),
              ],
            },
            { name: "quantity", label: "Cantidad", type: "number" },
            { name: "amount", label: "Monto total", type: "money" },
            {
              name: "payment_method",
              label: "Método de pago",
              type: "select",
              options: Object.entries(PAYMENT_METHODS).map(([value, label]) => ({ value, label })),
            },
            { name: "note", label: "Nota (opcional)" },
          ]}
        />
      </section>

      <section className="card">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-medium">{isAdmin ? "Ingresos registrados" : "Tus ingresos"}</h2>
          <DateFilter from={from} to={to} />
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr>
                <th>Fecha</th><th>Producto</th><th className="num">Cant.</th><th>Pago</th><th>Operador</th>
                <th className="num">Monto</th>{isAdmin && <th><span className="sr-only">Acciones</span></th>}
              </tr>
            </thead>
            <tbody>
              {sales.map((s) => (
                <tr key={s.id}>
                  <td className="whitespace-nowrap">{dateTime(s.sold_at)}</td>
                  <td>{s.product?.name ?? "Monto libre"}{s.note && <div className="text-stone-500">{s.note}</div>}</td>
                  <td className="num">{s.quantity}</td>
                  <td>{PAYMENT_METHODS[s.payment_method as keyof typeof PAYMENT_METHODS]}</td>
                  <td>{personName(s.operator)}</td>
                  <td className="num">{money(s.amount)}</td>
                  {isAdmin && (
                    <td className="num space-x-3">
                      <Link className="link" href={`${backHref}&editar=${s.id}`}>Editar</Link>
                      <DeleteButton entity="sale" id={s.id} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {!sales.length && <p className="py-6 text-center text-sm text-stone-500">No hay ingresos en estas fechas.</p>}
        </div>
        <Pager page={page} count={salesRes.count ?? 0} query={query} />
      </section>
    </>
  );
}
