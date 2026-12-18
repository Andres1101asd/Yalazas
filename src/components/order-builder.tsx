"use client";

import { useMemo, useState, useSyncExternalStore, useTransition } from "react";
import { createOrder } from "@/app/actions";
import { Icon } from "@/components/icons";
import { money } from "@/lib/format";
import { PAYMENT_METHODS } from "@/lib/schemas";

export type Dish = { id: string; name: string; category: string; price: number; portions: number | null };
type Line = { quantity: number; note: string };
type View = "lista" | "cuadricula";

// Vista de platos (lista por defecto), recordada en este navegador.
const VIEW_KEY = "comandas-vista";
const viewListeners = new Set<() => void>();
const readView = (): View => {
  try { return localStorage.getItem(VIEW_KEY) === "cuadricula" ? "cuadricula" : "lista"; } catch { return "lista"; }
};
function saveView(v: View) {
  try { localStorage.setItem(VIEW_KEY, v); } catch {}
  viewListeners.forEach((l) => l());
}
function subscribeView(l: () => void) {
  viewListeners.add(l);
  return () => { viewListeners.delete(l); };
}

export function OrderBuilder({ dishes }: { dishes: Dish[] }) {
  const [cart, setCart] = useState<Record<string, Line>>({});
  const [table, setTable] = useState("");
  const [note, setNote] = useState("");
  const [payment, setPayment] = useState<keyof typeof PAYMENT_METHODS>("efectivo");
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<{ error?: string; ok?: string }>({});
  const [pending, start] = useTransition();
  const view = useSyncExternalStore(subscribeView, readView, (): View => "lista");

  const categories = useMemo(() => [...new Set(dishes.map((d) => d.category || "Otros"))].sort(), [dishes]);
  const byId = useMemo(() => new Map(dishes.map((d) => [d.id, d])), [dishes]);
  const visible = dishes.filter(
    (d) =>
      (!category || (d.category || "Otros") === category) &&
      d.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const lines = Object.entries(cart).flatMap(([id, l]) => {
    const dish = byId.get(id);
    return dish ? [{ dish, ...l }] : [];
  });
  const total = lines.reduce((s, l) => s + l.dish.price * l.quantity, 0);
  const count = lines.reduce((s, l) => s + l.quantity, 0);

  function change(id: string, delta: number) {
    setStatus({});
    setCart((c) => {
      const dish = byId.get(id);
      const current = c[id]?.quantity ?? 0;
      const max = Math.min(100, dish?.portions ?? 100);
      const quantity = Math.max(0, Math.min(max, current + delta));
      const next = { ...c };
      if (quantity === 0) delete next[id];
      else next[id] = { note: c[id]?.note ?? "", quantity };
      return next;
    });
  }

  function send() {
    start(async () => {
      const result = await createOrder({
        items: lines.map((l) => ({ product_id: l.dish.id, quantity: l.quantity, note: l.note })),
        table,
        note,
        payment,
      });
      if (result.error) return setStatus({ error: result.error });
      setCart({});
      setTable("");
      setNote("");
      setStatus({ ok: `Comanda #${result.number ?? ""} enviada a cocina.` });
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_22rem]">
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <input
            type="search"
            placeholder="Buscar plato…"
            aria-label="Buscar plato"
            className="input max-w-xs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div role="group" aria-label="Vista de platos" className="flex shrink-0 rounded-xl border border-stone-300 bg-surface p-0.5">
            {(["lista", "cuadricula"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                aria-label={v === "lista" ? "Ver en filas" : "Ver en cuadrícula"}
                title={v === "lista" ? "Ver en filas" : "Ver en cuadrícula"}
                onClick={() => saveView(v)}
                className="grid size-8 place-items-center rounded-lg text-stone-500 transition-colors hover:text-ink aria-pressed:bg-stone-100 aria-pressed:text-ink"
              >
                <Icon name={v} className="size-[18px]" />
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {["", ...categories].map((c) => (
            <button
              key={c || "todas"}
              type="button"
              aria-pressed={category === c}
              onClick={() => setCategory(c)}
              className="rounded-full border border-stone-300 bg-surface px-3 py-1.5 text-sm hover:bg-stone-100 aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-surface"
            >
              {c || "Todo"}
            </button>
          ))}
        </div>

        {!dishes.length && (
          <p className="card text-sm text-stone-600">Todavía no hay platos disponibles. Agrégalos en Carta y recetas.</p>
        )}
        {view === "lista" ? (
          <ul className="divide-y divide-stone-200 overflow-hidden rounded-2xl border border-stone-200 bg-surface">
            {visible.map((d) => {
              const inCart = cart[d.id]?.quantity ?? 0;
              const out = d.portions !== null && d.portions <= inCart;
              return (
                <li key={d.id}>
                  <button
                    type="button"
                    disabled={out}
                    onClick={() => change(d.id, 1)}
                    className={`flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-stone-50 disabled:opacity-50 disabled:hover:bg-transparent ${inCart ? "bg-brand-soft/60" : ""}`}
                  >
                    <span className={`grid size-7 shrink-0 place-items-center rounded-full text-sm font-semibold tabular-nums ${inCart ? "bg-brand text-white dark:text-night" : "border border-stone-300 text-stone-400"}`}>
                      {inCart || "+"}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{d.name}</span>
                      <span className="block text-xs text-stone-500">{d.category || "Otros"}</span>
                    </span>
                    {d.portions === null ? null : d.portions === 0 ? (
                      <span className="badge badge-out">Agotado</span>
                    ) : (
                      <span className={`badge ${d.portions <= 5 ? "badge-low" : "badge-ok"}`}>Quedan {d.portions}</span>
                    )}
                    <span className="w-24 shrink-0 text-right font-semibold text-brand tabular-nums">{money(d.price)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {visible.map((d) => {
              const inCart = cart[d.id]?.quantity ?? 0;
              const out = d.portions !== null && d.portions <= inCart;
              return (
                <button
                  key={d.id}
                  type="button"
                  disabled={out}
                  onClick={() => change(d.id, 1)}
                  className={`group relative flex min-h-28 flex-col justify-between rounded-2xl border bg-surface p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md disabled:translate-y-0 disabled:opacity-50 disabled:shadow-none ${inCart ? "border-brand ring-2 ring-brand/20" : "border-stone-200"}`}
                >
                  <span className="font-semibold leading-snug">{d.name}</span>
                  <span className="mt-2 flex items-end justify-between gap-2">
                    <span className="text-lg font-semibold text-brand tabular-nums">{money(d.price)}</span>
                    {d.portions === null ? null : d.portions === 0 ? (
                      <span className="badge badge-out">Agotado</span>
                    ) : (
                      <span className={`badge ${d.portions <= 5 ? "badge-low" : "badge-ok"}`}>Quedan {d.portions}</span>
                    )}
                  </span>
                  {inCart > 0 && (
                    <span className="absolute -top-2 -right-2 grid size-7 place-items-center rounded-full bg-brand text-sm font-bold text-white shadow dark:text-night">
                      {inCart}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {dishes.length > 0 && !visible.length && <p className="text-sm text-stone-500">Ningún plato coincide con la búsqueda.</p>}
      </section>

      <aside className="card h-fit space-y-4 lg:sticky lg:top-6">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-medium">Comanda</h2>
          <span className="badge badge-neutral">{count} {count === 1 ? "plato" : "platos"}</span>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="mesa">Mesa / cliente</label>
            <input id="mesa" className="input" value={table} maxLength={40} placeholder="Mesa 4" onChange={(e) => setTable(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="pago">Pago</label>
            <select id="pago" className="input" value={payment} onChange={(e) => setPayment(e.target.value as keyof typeof PAYMENT_METHODS)}>
              {Object.entries(PAYMENT_METHODS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
        </div>

        {!lines.length && <p className="rounded-xl bg-stone-50 p-4 text-center text-sm text-stone-500">Toca un plato para agregarlo.</p>}
        <ul className="divide-y divide-stone-100">
          {lines.map((l) => (
            <li key={l.dish.id} className="space-y-2 py-3">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate font-medium">{l.dish.name}</span>
                <button type="button" aria-label={`Quitar uno de ${l.dish.name}`} className="grid size-7 place-items-center rounded-lg border border-stone-300 hover:bg-stone-100" onClick={() => change(l.dish.id, -1)}>−</button>
                <span className="w-6 text-center tabular-nums">{l.quantity}</span>
                <button type="button" aria-label={`Agregar uno de ${l.dish.name}`} className="grid size-7 place-items-center rounded-lg border border-stone-300 hover:bg-stone-100 disabled:opacity-40" disabled={l.dish.portions !== null && l.quantity >= l.dish.portions} onClick={() => change(l.dish.id, 1)}>+</button>
                <span className="w-20 text-right tabular-nums">{money(l.dish.price * l.quantity)}</span>
              </div>
              <input
                className="input py-1.5 text-xs"
                placeholder="Nota para cocina (sin ají, para llevar…)"
                aria-label={`Nota para ${l.dish.name}`}
                maxLength={200}
                value={l.note}
                onChange={(e) => setCart((c) => ({ ...c, [l.dish.id]: { ...c[l.dish.id], note: e.target.value } }))}
              />
            </li>
          ))}
        </ul>

        <div>
          <label className="label" htmlFor="nota">Nota general (opcional)</label>
          <input id="nota" className="input" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />
        </div>
        <div className="flex items-baseline justify-between border-t border-stone-200 pt-3">
          <span className="text-stone-600">Total</span>
          <span className="font-display text-3xl font-medium tabular-nums">{money(total)}</span>
        </div>
        <button type="button" className="btn w-full py-3 text-base" disabled={!lines.length || pending} onClick={send}>
          {pending ? "Enviando…" : "Enviar a cocina"}
        </button>
        <p role="status" className={`text-sm ${status.error ? "text-red-700" : "text-green-800"}`}>{status.error ?? status.ok ?? ""}</p>
      </aside>
    </div>
  );
}
