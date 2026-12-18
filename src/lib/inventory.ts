import type { Ingredient, RecipeItem, Unit } from "@/lib/types";

export const UNITS: Record<Unit, string> = {
  unidad: "unidades",
  kg: "kg",
  g: "g",
  l: "litros",
  ml: "ml",
  porcion: "porciones",
};

const qtyFmt = new Intl.NumberFormat("es-PE", { maximumFractionDigits: 3 });
export const qty = (v: number, unit?: Unit) => `${qtyFmt.format(v)}${unit ? ` ${UNITS[unit]}` : ""}`;

export type Level = "ok" | "bajo" | "agotado";

export function stockLevel(i: Pick<Ingredient, "stock" | "min_stock">): Level {
  if (i.stock <= 0) return "agotado";
  if (i.stock <= i.min_stock) return "bajo";
  return "ok";
}

export const LEVELS: Record<Level, { label: string; badge: string; bar: string }> = {
  ok: { label: "Bien", badge: "badge-ok", bar: "bg-leaf" },
  bajo: { label: "Stock bajo", badge: "badge-low", bar: "bg-sun" },
  agotado: { label: "Agotado", badge: "badge-out", bar: "bg-brand" },
};

/** Lo que falta para volver al mínimo. */
export const shortfall = (i: Pick<Ingredient, "stock" | "min_stock">) => Math.max(0, i.min_stock - i.stock);

export type DishStock = {
  /** null: el plato no tiene receta, así que no depende del inventario. */
  portions: number | null;
  limiting: Ingredient | null;
  /** Insumos que no alcanzan para una porción, con lo que falta. */
  missing: { ingredient: Ingredient; need: number }[];
  /** Insumos de la receta que están en stock bajo o agotados. */
  low: Ingredient[];
  /** Costo de los insumos de una porción. */
  cost: number;
};

export function dishStock(productId: string, recipe: RecipeItem[], ingredients: Map<string, Ingredient>): DishStock {
  const lines = recipe
    .filter((r) => r.product_id === productId)
    .map((r) => ({ r, ing: ingredients.get(r.ingredient_id) }))
    .filter((x): x is { r: RecipeItem; ing: Ingredient } => !!x.ing);
  if (!lines.length) return { portions: null, limiting: null, missing: [], low: [], cost: 0 };

  let portions = Infinity;
  let limiting: Ingredient | null = null;
  for (const { r, ing } of lines) {
    const p = Math.floor(ing.stock / r.quantity + 1e-9);
    if (p < portions) [portions, limiting] = [p, ing];
  }
  return {
    portions,
    limiting,
    missing: lines.filter(({ r, ing }) => ing.stock < r.quantity).map(({ r, ing }) => ({ ingredient: ing, need: r.quantity - ing.stock })),
    low: lines.map((x) => x.ing).filter((ing) => stockLevel(ing) !== "ok"),
    cost: lines.reduce((s, { r, ing }) => s + r.quantity * ing.cost, 0),
  };
}

export const ORDER_STATUS = {
  pendiente: { label: "Pendiente", badge: "badge-out" },
  preparando: { label: "En preparación", badge: "badge-low" },
  listo: { label: "Listo", badge: "badge-ok" },
  entregado: { label: "Entregado", badge: "badge-neutral" },
  cancelado: { label: "Anulado", badge: "badge-neutral" },
} as const;
