import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { saveRecipeItem } from "@/app/actions";
import { ActionForm } from "@/components/action-form";
import { EntityForm } from "@/components/entity-form";
import { RemoveRecipeItem } from "@/components/order-buttons";
import { requirePage } from "@/lib/auth";
import { loadCatalog } from "@/lib/catalog";
import { money } from "@/lib/format";
import { dishStock, LEVELS, qty, stockLevel, UNITS } from "@/lib/inventory";

export const metadata: Metadata = { title: "Carta y recetas" };

export default async function MenuPage({ searchParams }: PageProps<"/carta">) {
  const isAdmin = (await requirePage("/carta")).role === "admin";
  const selectedId = z.guid().optional().catch(undefined).parse((await searchParams).plato);
  const { products, ingredients, ingredientMap, recipe } = await loadCatalog();
  const selected = products.find((p) => p.id === selectedId);
  const selectedRecipe = selected ? recipe.filter((r) => r.product_id === selected.id) : [];
  const selectedStock = selected ? dishStock(selected.id, recipe, ingredientMap) : null;
  const categories = [...new Set(products.map((p) => p.category || "Otros"))].sort();

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="page-title">Carta y recetas</h1>
          <p className="page-sub">Cada plato lleva los insumos que gasta una porción. Al enviar una comanda se descuentan del inventario.</p>
        </div>
        {isAdmin && selected && <Link className="btn" href="/carta">+ Nuevo plato</Link>}
      </div>

      {(isAdmin || selected) && (
        <div className="grid gap-6 lg:grid-cols-2">
          {isAdmin && (
            <section className="card">
              <h2 className="section-title">{selected ? `Editar ${selected.name}` : "Nuevo plato"}</h2>
              <EntityForm
                key={selected?.id ?? "nuevo"}
                entity="product"
                id={selected?.id}
                backHref={selected ? `/carta?plato=${selected.id}` : "/carta"}
                defaults={{
                  name: selected?.name ?? "",
                  category: selected?.category ?? "",
                  price: selected ? selected.price.toFixed(2) : "",
                  active: selected?.active ?? true,
                }}
                fields={[
                  { name: "name", label: "Nombre del plato" },
                  { name: "category", label: "Categoría" },
                  { name: "price", label: "Precio de venta", type: "money" },
                  { name: "active", label: "Disponible en la carta", type: "checkbox" },
                ]}
              />
              {!selected && <p className="mt-4 text-sm text-stone-500">Después de guardarlo, ábrelo en la lista para agregarle la receta.</p>}
            </section>
          )}

          {selected && selectedStock && (
            <section className="card">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <h2 className="section-title mb-0">Receta de {selected.name}</h2>
                {selectedStock.portions !== null && (
                  <span className={`badge ${selectedStock.portions === 0 ? "badge-out" : selectedStock.portions <= 5 ? "badge-low" : "badge-ok"}`}>
                    Alcanza para {selectedStock.portions} {selectedStock.portions === 1 ? "porción" : "porciones"}
                  </span>
                )}
              </div>
              <table className="data-table">
                <thead><tr><th>Insumo</th><th className="num">Por porción</th><th className="num">En stock</th><th className="num">Costo</th>{isAdmin && <th><span className="sr-only">Acciones</span></th>}</tr></thead>
                <tbody>
                  {selectedRecipe.map((r) => {
                    const ing = ingredientMap.get(r.ingredient_id);
                    if (!ing) return null;
                    return (
                      <tr key={r.id}>
                        <td>{ing.name} {stockLevel(ing) !== "ok" && <span className={`badge ${LEVELS[stockLevel(ing)].badge}`}>{LEVELS[stockLevel(ing)].label}</span>}</td>
                        <td className="num">{qty(r.quantity, ing.unit)}</td>
                        <td className="num">{qty(ing.stock, ing.unit)}</td>
                        <td className="num">{money(r.quantity * ing.cost)}</td>
                        {isAdmin && <td className="num"><RemoveRecipeItem id={r.id} /></td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!selectedRecipe.length && <p className="py-4 text-sm text-stone-500">Sin receta: este plato no descuenta insumos.</p>}
              {selectedRecipe.length > 0 && (
                <p className="mt-3 flex justify-between text-sm">
                  <span className="text-stone-600">Costo por porción · margen</span>
                  <span className="font-semibold tabular-nums">
                    {money(selectedStock.cost)} · {selected.price > 0 ? `${Math.round(((selected.price - selectedStock.cost) / selected.price) * 100)}%` : "—"}
                  </span>
                </p>
              )}

              {isAdmin && (
                <div className="mt-5 border-t border-stone-200 pt-4">
                  <h3 className="mb-3 text-sm font-semibold">Agregar o cambiar un ingrediente</h3>
                  {ingredients.some((i) => i.active) ? (
                    <ActionForm action={saveRecipeItem} submitLabel="Guardar ingrediente" className="grid gap-4 sm:grid-cols-2">
                      <input type="hidden" name="product_id" value={selected.id} />
                      <div>
                        <label className="label" htmlFor="ri-ing">Insumo</label>
                        <select id="ri-ing" name="ingredient_id" className="input" required defaultValue="">
                          <option value="" disabled>Elige uno…</option>
                          {ingredients.filter((i) => i.active).map((i) => <option key={i.id} value={i.id}>{i.name} ({UNITS[i.unit]})</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="label" htmlFor="ri-qty">Cantidad por porción</label>
                        <input id="ri-qty" name="quantity" className="input" inputMode="decimal" autoComplete="off" placeholder="0.25" required />
                      </div>
                    </ActionForm>
                  ) : (
                    <p className="text-sm text-stone-600">Primero crea los insumos en <Link className="link" href="/inventario">Inventario</Link>.</p>
                  )}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {categories.map((cat) => {
        const list = products.filter((p) => (p.category || "Otros") === cat);
        return (
          <section key={cat} className="card overflow-x-auto">
            <h2 className="section-title">{cat}</h2>
            <table className="data-table">
              <thead>
                <tr><th>Plato</th><th className="num">Precio</th><th className="num">Costo insumos</th><th className="num">Margen</th><th className="num">Porciones</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr>
              </thead>
              <tbody>
                {list.map((p) => {
                  const s = dishStock(p.id, recipe, ingredientMap);
                  return (
                    <tr key={p.id} className={p.id === selected?.id ? "bg-brand-soft/40" : p.active ? "" : "text-stone-400"}>
                      <td className="font-medium">{p.name}</td>
                      <td className="num">{money(p.price)}</td>
                      <td className="num">{s.portions === null ? "—" : money(s.cost)}</td>
                      <td className="num">{s.portions === null || p.price <= 0 ? "—" : `${Math.round(((p.price - s.cost) / p.price) * 100)}%`}</td>
                      <td className="num">
                        {s.portions === null ? <span className="text-stone-400">Sin receta</span> : (
                          <span className={`badge ${s.portions === 0 ? "badge-out" : s.portions <= 5 ? "badge-low" : "badge-ok"}`}>{s.portions}</span>
                        )}
                      </td>
                      <td>{p.active ? "En carta" : "Oculto"}</td>
                      <td className="num"><Link className="link" href={`/carta?plato=${p.id}`}>{isAdmin ? "Editar y receta" : "Ver receta"}</Link></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
      {!products.length && <p className="card text-center text-sm text-stone-500">Todavía no hay platos en la carta.</p>}
    </>
  );
}
