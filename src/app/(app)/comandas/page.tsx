import type { Metadata } from "next";
import Link from "next/link";
import { StatusButton } from "@/components/order-buttons";
import { OrderBuilder } from "@/components/order-builder";
import { requirePage } from "@/lib/auth";
import { loadCatalog } from "@/lib/catalog";
import { money, personName, startOfDay, time, today } from "@/lib/format";
import { dishStock, ORDER_STATUS } from "@/lib/inventory";
import { PAYMENT_METHODS } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import type { Order } from "@/lib/types";

export const metadata: Metadata = { title: "Comandas" };

export default async function OrdersPage() {
  const isAdmin = (await requirePage("/comandas")).role === "admin";
  const supabase = await createClient();
  const [{ products, recipe, ingredientMap }, ordersRes] = await Promise.all([
    loadCatalog(),
    supabase
      .from("orders")
      .select("id, number, table_label, note, status, payment_method, total, created_at, operator:profiles(full_name, email), items:order_items(id, quantity, unit_price, note, done, product:products(name))")
      .gte("created_at", startOfDay(today()))
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  if (ordersRes.error) throw new Error(ordersRes.error.message);
  const orders = ordersRes.data as unknown as Order[];

  const dishes = products
    .filter((p) => p.active)
    .map((p) => ({ id: p.id, name: p.name, category: p.category, price: p.price, portions: dishStock(p.id, recipe, ingredientMap).portions }));

  return (
    <>
      <div>
        <h1 className="page-title">Comandas</h1>
        <p className="page-sub">Elige los platos de la carta y envía la comanda a cocina. Los insumos se descuentan al enviarla.</p>
      </div>
      <OrderBuilder dishes={dishes} />

      <section className="card">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="section-title mb-0">Comandas de hoy</h2>
          <Link className="link" href="/cocina">Ver cocina</Link>
        </div>
        <div className="overflow-x-auto">
          <table className="data-table">
            <thead>
              <tr><th>#</th><th>Hora</th><th>Mesa</th><th>Platos</th><th>Pago</th><th>Mozo</th><th>Estado</th><th className="num">Total</th><th><span className="sr-only">Acciones</span></th></tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id} className={o.status === "cancelado" ? "text-stone-400" : ""}>
                  <td className="font-semibold">#{o.number}</td>
                  <td className="whitespace-nowrap">{time(o.created_at)}</td>
                  <td>{o.table_label || "—"}</td>
                  <td>{o.items.map((i) => `${i.quantity}× ${i.product?.name ?? "?"}`).join(", ")}</td>
                  <td>{PAYMENT_METHODS[o.payment_method as keyof typeof PAYMENT_METHODS]}</td>
                  <td>{personName(o.operator)}</td>
                  <td><span className={`badge ${ORDER_STATUS[o.status].badge}`}>{ORDER_STATUS[o.status].label}</span></td>
                  <td className="num">{money(o.total)}</td>
                  <td className="num">
                    {(o.status === "pendiente" || (isAdmin && o.status !== "entregado" && o.status !== "cancelado")) && (
                      <StatusButton id={o.id} status="cancelado" label="Anular" className="link" confirm="¿Anular y devolver insumos?" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!orders.length && <p className="py-6 text-center text-sm text-stone-500">Todavía no hay comandas hoy.</p>}
        </div>
      </section>
    </>
  );
}
