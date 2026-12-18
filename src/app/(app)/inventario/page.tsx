import type { Metadata } from "next";
import Link from "next/link";
import { adjustStock, restock } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { EntityForm } from "@/components/entity-form";
import { Icon } from "@/components/icons";
import { requirePage } from "@/lib/auth";
import { loadCatalog } from "@/lib/catalog";
import { dateTime, money } from "@/lib/format";
import { dishStock, LEVELS, qty, shortfall, stockLevel, UNITS } from "@/lib/inventory";
import { listParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";
import type { StockMovement } from "@/lib/types";

export const metadata: Metadata = { title: "Inventario" };

const REASONS = { compra: "Compra", comanda: "Comanda", anulacion: "Anulación", ajuste: "Ajuste" };

export default async function InventoryPage({ searchParams }: PageProps<"/inventario">) {
  const isAdmin = (await requirePage("/inventario")).role === "admin";
  const { editId } = await listParams(searchParams);
  const supabase = await createClient();
  const [{ products, ingredients, ingredientMap, recipe }, movesRes] = await Promise.all([
    loadCatalog(),
    supabase
      .from("stock_movements")
      .select("id, delta, reason, note, created_at, ingredient:ingredients(name, unit)")
      .order("id", { ascending: false })
      .limit(15),
  ]);
  if (movesRes.error) throw new Error(movesRes.error.message);
  const moves = movesRes.data as unknown as StockMovement[];

  const active = ingredients.filter((i) => i.active);
  const alerts = active.filter((i) => stockLevel(i) !== "ok").sort((a, b) => a.stock / (a.min_stock || 1) - b.stock / (b.min_stock || 1));
  const editing = isAdmin ? ingredients.find((i) => i.id === editId) : undefined;
  const value = active.reduce((s, i) => s + i.stock * i.cost, 0);
  const dishes = products
    .filter((p) => p.active)
    .map((p) => ({ product: p, stock: dishStock(p.id, recipe, ingredientMap) }))
    .filter((d) => d.stock.portions !== null)
    .sort((a, b) => (a.stock.portions ?? 0) - (b.stock.portions ?? 0));
  const unitOptions = Object.entries(UNITS).map(([value, label]) => ({ value, label }));

  return (
    <>
      <div>
        <h1 className="page-title">Inventario</h1>
        <p className="page-sub">Stock de insumos. Las comandas lo descuentan según la receta de cada plato.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Insumos activos", value: String(active.length), tone: "text-ink" },
          { label: "Con stock bajo", value: String(alerts.filter((i) => stockLevel(i) === "bajo").length), tone: "text-amber-700" },
          { label: "Agotados", value: String(alerts.filter((i) => stockLevel(i) === "agotado").length), tone: "text-brand" },
          { label: "Valor del inventario", value: money(value), tone: "text-leaf" },
        ].map((k) => (
          <div key={k.label} className="card">
            <p className="text-sm text-stone-500">{k.label}</p>
            <p className={`mt-2 font-display text-3xl font-medium tabular-nums ${k.tone}`}>{k.value}</p>
          </div>
        ))}
      </div>

      {alerts.length > 0 && (
        <section className="card border-sun/60 bg-sun-soft/50">
          <h2 className="section-title flex items-center gap-2"><Icon name="alerta" className="size-5 text-amber-700" />Reponer pronto</h2>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {alerts.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-2 rounded-xl bg-surface px-3 py-2 text-sm">
                <span><span className="font-semibold">{i.name}</span> · quedan {qty(i.stock, i.unit)}</span>
                <span className={`badge ${LEVELS[stockLevel(i)].badge}`}>faltan {qty(shortfall(i) || i.min_stock || 1, i.unit)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="section-title">Registrar compra</h2>
          <ActionForm action={restock} submitLabel="Sumar al stock" className="grid gap-4 sm:grid-cols-2" buttonClassName="btn-leaf">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="r-ing">Insumo</label>
              <select id="r-ing" name="ingredient_id" className="input" required defaultValue="">
                <option value="" disabled>Elige uno…</option>
                {active.map((i) => <option key={i.id} value={i.id}>{i.name} ({UNITS[i.unit]})</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="r-qty">Cantidad que entra</label>
              <input id="r-qty" name="quantity" className="input" inputMode="decimal" autoComplete="off" required />
            </div>
            <div>
              <label className="label" htmlFor="r-cost">Costo total (opcional)</label>
              <input id="r-cost" name="cost" className="input" inputMode="decimal" autoComplete="off" placeholder="Se anota como egreso" />
            </div>
            <div className="sm:col-span-2">
              <label className="label" htmlFor="r-note">Nota (proveedor, factura…)</label>
              <input id="r-note" name="note" className="input" maxLength={200} autoComplete="off" />
            </div>
          </ActionForm>
        </section>

        {isAdmin && (
          <section className="card">
            <h2 className="section-title">{editing ? `Editar ${editing.name}` : "Nuevo insumo"}</h2>
            <EntityForm
              key={editing?.id ?? "nuevo"}
              entity="ingredient"
              id={editing?.id}
              backHref="/inventario"
              defaults={{
                name: editing?.name ?? "",
                unit: editing?.unit ?? "kg",
                ...(editing ? {} : { stock: "0" }),
                min_stock: String(editing?.min_stock ?? 0),
                cost: (editing?.cost ?? 0).toFixed(2),
                active: editing?.active ?? true,
              }}
              fields={[
                { name: "name", label: "Nombre" },
                { name: "unit", label: "Unidad", type: "select", options: unitOptions },
                ...(editing ? [] : [{ name: "stock", label: "Stock inicial", type: "money" as const }]),
                { name: "min_stock", label: "Stock mínimo (alerta)", type: "money" },
                { name: "cost", label: "Costo por unidad", type: "money" },
                { name: "active", label: "Activo", type: "checkbox" },
              ]}
            />
            {editing && (
              <div className="mt-6 border-t border-stone-200 pt-4">
                <h3 className="mb-3 text-sm font-semibold">Corregir stock tras un conteo</h3>
                <ActionForm action={adjustStock} submitLabel="Corregir stock" className="grid gap-4 sm:grid-cols-2" buttonClassName="btn-light">
                  <input type="hidden" name="ingredient_id" value={editing.id} />
                  <div>
                    <label className="label" htmlFor="a-stock">Stock real ({UNITS[editing.unit]})</label>
                    <input id="a-stock" name="stock" className="input" inputMode="decimal" defaultValue={String(editing.stock)} required />
                  </div>
                  <div>
                    <label className="label" htmlFor="a-note">Motivo</label>
                    <input id="a-note" name="note" className="input" maxLength={200} placeholder="Merma, conteo…" />
                  </div>
                </ActionForm>
              </div>
            )}
          </section>
        )}
      </div>

      <section className="card overflow-x-auto">
        <h2 className="section-title">Stock por insumo</h2>
        <table className="data-table">
          <thead>
            <tr>
              <th>Insumo</th><th className="num">Stock</th><th className="num">Mínimo</th><th className="num">Falta</th>
              <th className="w-40">Nivel</th><th>Estado</th>{isAdmin && <th><span className="sr-only">Acciones</span></th>}
            </tr>
          </thead>
          <tbody>
            {ingredients.map((i) => {
              const level = stockLevel(i);
              const pct = Math.min(100, (i.stock / Math.max(i.min_stock * 2, i.stock, 0.001)) * 100);
              return (
                <tr key={i.id} className={i.active ? "" : "text-stone-400"}>
                  <td className="font-medium">{i.name}</td>
                  <td className="num">{qty(i.stock, i.unit)}</td>
                  <td className="num">{qty(i.min_stock, i.unit)}</td>
                  <td className="num">{shortfall(i) > 0 ? qty(shortfall(i), i.unit) : "—"}</td>
                  <td>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-stone-100">
                      <div className={`h-full rounded-full ${LEVELS[level].bar}`} style={{ width: `${pct}%` }} />
                    </div>
                  </td>
                  <td>{i.active ? <span className={`badge ${LEVELS[level].badge}`}>{LEVELS[level].label}</span> : "Inactivo"}</td>
                  {isAdmin && <td className="num"><Link className="link" href={`/inventario?editar=${i.id}`}>Editar</Link></td>}
                </tr>
              );
            })}
          </tbody>
        </table>
        {!ingredients.length && <p className="py-6 text-center text-sm text-stone-500">Todavía no hay insumos.</p>}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card overflow-x-auto">
          <h2 className="section-title">Stock por plato</h2>
          <p className="mb-3 text-sm text-stone-600">Cuántas porciones salen con lo que hay, y qué insumo se acaba primero.</p>
          <table className="data-table">
            <thead><tr><th>Plato</th><th className="num">Porciones</th><th>Se acaba primero</th><th>Qué falta</th></tr></thead>
            <tbody>
              {dishes.map(({ product, stock }) => (
                <tr key={product.id}>
                  <td className="font-medium"><Link className="hover:underline" href={`/carta?plato=${product.id}`}>{product.name}</Link></td>
                  <td className="num">
                    <span className={`badge ${stock.portions === 0 ? "badge-out" : (stock.portions ?? 0) <= 5 ? "badge-low" : "badge-ok"}`}>{stock.portions}</span>
                  </td>
                  <td>{stock.limiting?.name}</td>
                  <td className="text-stone-600">
                    {stock.missing.length
                      ? stock.missing.map((m) => `${m.ingredient.name}: ${qty(m.need, m.ingredient.unit)}`).join(", ")
                      : stock.low.length
                        ? `Bajo: ${stock.low.map((i) => i.name).join(", ")}`
                        : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!dishes.length && <p className="py-6 text-center text-sm text-stone-500">Ningún plato tiene receta todavía. Agrégala en Carta y recetas.</p>}
        </section>

        <section className="card overflow-x-auto">
          <h2 className="section-title">Últimos movimientos</h2>
          <table className="data-table">
            <thead><tr><th>Fecha</th><th>Insumo</th><th>Motivo</th><th className="num">Cambio</th></tr></thead>
            <tbody>
              {moves.map((m) => (
                <tr key={m.id}>
                  <td className="whitespace-nowrap">{dateTime(m.created_at)}</td>
                  <td>{m.ingredient?.name}{m.note && <div className="text-stone-500">{m.note}</div>}</td>
                  <td>{REASONS[m.reason]}</td>
                  <td className={`num font-medium ${m.delta < 0 ? "text-brand" : "text-leaf"}`}>
                    {m.delta > 0 ? "+" : "−"}{qty(Math.abs(m.delta), m.ingredient?.unit)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!moves.length && <p className="py-6 text-center text-sm text-stone-500">Sin movimientos todavía.</p>}
        </section>
      </div>
    </>
  );
}
