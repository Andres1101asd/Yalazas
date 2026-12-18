import type { Metadata } from "next";
import { AutoRefresh } from "@/components/auto-refresh";
import { ItemCheck, StatusButton } from "@/components/order-buttons";
import { requirePage } from "@/lib/auth";
import { minutesSince, personName, time } from "@/lib/format";
import { canCook, canServe } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import type { Order, OrderStatus } from "@/lib/types";

export const metadata: Metadata = { title: "Cocina" };

const COLUMNS: { status: OrderStatus; title: string; accent: string; next?: { status: OrderStatus; label: string; className: string } }[] = [
  { status: "pendiente", title: "Por preparar", accent: "bg-brand", next: { status: "preparando", label: "Empezar", className: "btn-sun" } },
  { status: "preparando", title: "En preparación", accent: "bg-sun", next: { status: "listo", label: "Marcar listo", className: "btn-leaf" } },
  { status: "listo", title: "Listo para servir", accent: "bg-leaf", next: { status: "entregado", label: "Entregado", className: "btn" } },
];

export default async function KitchenPage() {
  const { role } = await requirePage("/cocina");
  const isAdmin = role === "admin";
  const cook = canCook(role);
  const serve = canServe(role);
  // Empezar y Marcar listo son de cocina; Entregado, del mesero.
  const mayAdvance = (next: OrderStatus) => (next === "entregado" ? serve : cook);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select("id, number, table_label, note, status, payment_method, total, created_at, operator:profiles(full_name, email), items:order_items(id, quantity, unit_price, note, done, product:products(name))")
    .in("status", ["pendiente", "preparando", "listo"])
    .order("created_at")
    .order("id", { referencedTable: "order_items" });
  if (error) throw new Error(error.message);
  const orders = data as unknown as Order[];

  return (
    <>
      <AutoRefresh seconds={15} />
      <div>
        <h1 className="page-title">Cocina</h1>
        <p className="page-sub">
          {cook ? "Marca cada plato al terminarlo." : "Sigue cómo va cada comanda y entrégala cuando esté lista."} La pantalla se actualiza sola cada 15 segundos.
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        {COLUMNS.map((col) => {
          const list = orders.filter((o) => o.status === col.status);
          return (
            <section key={col.status} className="space-y-3 rounded-2xl bg-stone-100/70 p-3">
              <h2 className="flex items-center gap-2 px-1 font-display text-lg font-medium">
                <i className={`size-3 rounded-full ${col.accent}`} />{col.title}
                <span className="ml-auto text-sm font-medium text-stone-500">{list.length}</span>
              </h2>
              {!list.length && <p className="rounded-xl border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">Nada por aquí.</p>}
              {list.map((o) => {
                const wait = minutesSince(o.created_at);
                const late = col.status !== "listo" && wait >= 20;
                const done = o.items.filter((i) => i.done).length;
                return (
                  <article key={o.id} className={`card space-y-3 p-4 ${late ? "border-brand ring-2 ring-brand/30" : ""}`}>
                    <header className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xl font-bold">#{o.number} <span className="font-semibold text-stone-600">{o.table_label}</span></p>
                        <p className="text-xs text-stone-500">{time(o.created_at)} · {personName(o.operator)}</p>
                      </div>
                      <span className={`badge ${late ? "badge-out" : "badge-neutral"}`}>{wait} min</span>
                    </header>
                    <ul className="-mx-2">
                      {o.items.map((i) => {
                        const dish = (
                          <>
                            <span className="font-semibold">{i.quantity}×</span> {i.product?.name}
                            {i.note && <span className="block text-sm font-medium text-tangerine">↳ {i.note}</span>}
                          </>
                        );
                        return cook ? (
                          <ItemCheck key={i.id} id={i.id} done={i.done}>{dish}</ItemCheck>
                        ) : (
                          <li key={i.id} className="flex items-start gap-3 px-2 py-1.5">
                            <span aria-hidden className={`mt-1.5 size-3 shrink-0 rounded-full ${i.done ? "bg-leaf" : "border border-stone-300"}`} />
                            <span className={i.done ? "text-stone-400 line-through" : ""}>
                              {dish}
                              <span className="sr-only">{i.done ? " (listo)" : " (pendiente)"}</span>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                    {o.note && <p className="rounded-lg bg-sun-soft px-3 py-2 text-sm">{o.note}</p>}
                    <div className="h-1.5 overflow-hidden rounded-full bg-stone-100">
                      <div className="h-full bg-leaf transition-all" style={{ width: `${(done / Math.max(1, o.items.length)) * 100}%` }} />
                    </div>
                    <footer className="flex flex-wrap items-center justify-between gap-2">
                      {col.next && mayAdvance(col.next.status) && <StatusButton id={o.id} status={col.next.status} label={col.next.label} className={col.next.className} />}
                      {((o.status === "pendiente" && serve) || isAdmin) && (
                        <StatusButton id={o.id} status="cancelado" label="Anular" className="link" confirm="¿Anular y devolver insumos?" />
                      )}
                    </footer>
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>
    </>
  );
}
