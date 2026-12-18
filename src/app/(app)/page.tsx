import type { Metadata } from "next";
import Link from "next/link";
import { DailyChart } from "@/components/daily-chart";
import { Icon } from "@/components/icons";
import { requirePage } from "@/lib/auth";
import { TIMEZONE } from "@/lib/config";
import { addDays, money, personName, startOfDay, today } from "@/lib/format";
import { LEVELS, ORDER_STATUS, qty, stockLevel } from "@/lib/inventory";
import { PAYMENT_METHODS } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";
import type { CategoryTotal, DailyTotal, Ingredient, PaymentTotal, TopProduct } from "@/lib/types";

export const metadata: Metadata = { title: "Panel" };

const RANGES = { hoy: "Hoy", semana: "7 días", mes: "Este mes", treinta: "30 días" };
const LIVE = ["pendiente", "preparando", "listo"] as const;
// Etiqueta corta y color de cada estado para la tarjeta "Ahora en cocina".
const LIVE_STYLE = {
  pendiente: { label: "Pendiente", dot: "bg-brand" },
  preparando: { label: "Preparando", dot: "bg-sun" },
  listo: { label: "Listo", dot: "bg-leaf" },
} as const;

function Bars({ rows, color, empty }: { rows: { label: string; value: number; hint?: string }[]; color: string; empty: string }) {
  if (!rows.length) return <p className="text-sm text-stone-500">{empty}</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="space-y-3 text-sm">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="mb-1 flex justify-between gap-2">
            <span className="truncate">{r.label}{r.hint && <span className="text-stone-500"> · {r.hint}</span>}</span>
            <span className="tabular-nums">{money(r.value)}</span>
          </div>
          <div className={`h-2 rounded-r ${color}`} style={{ width: `${(r.value / max) * 100}%` }} />
        </li>
      ))}
    </ul>
  );
}

export default async function DashboardPage({ searchParams }: PageProps<"/">) {
  const profile = await requirePage("/");
  const isAdmin = profile.role === "admin";
  const raw = String((await searchParams).rango);
  const range = (Object.hasOwn(RANGES, raw) ? raw : "hoy") as keyof typeof RANGES;
  const to = today();
  const from = { hoy: to, semana: addDays(to, -6), mes: `${to.slice(0, 8)}01`, treinta: addDays(to, -29) }[range];
  const period = { p_from: from, p_to: to, p_tz: TIMEZONE };

  const supabase = await createClient();
  let ordersQuery = supabase
    .from("orders")
    .select("id", { count: "exact", head: true })
    .neq("status", "cancelado")
    .gte("created_at", startOfDay(from))
    .lt("created_at", startOfDay(addDays(to, 1)));
  if (!isAdmin) ordersQuery = ordersQuery.eq("operator_id", profile.id);

  const [dailyRes, categoriesRes, topRes, paymentRes, ordersRes, liveRes, ingredientsRes] = await Promise.all([
    supabase.rpc("daily_totals", period),
    supabase.rpc("expenses_by_category", { p_from: from, p_to: to }),
    supabase.rpc("top_products", period),
    supabase.rpc("sales_by_payment", period),
    ordersQuery,
    supabase.from("orders").select("status").in("status", [...LIVE]),
    supabase.from("ingredients").select("id, name, unit, stock, min_stock, cost, active").eq("active", true),
  ]);
  const error = [dailyRes, categoriesRes, topRes, paymentRes, ordersRes, liveRes, ingredientsRes].find((r) => r.error)?.error;
  if (error) throw new Error(error.message);

  const daily = dailyRes.data as DailyTotal[];
  const categories = categoriesRes.data as CategoryTotal[];
  const top = topRes.data as TopProduct[];
  const payments = paymentRes.data as PaymentTotal[];
  const orderCount = ordersRes.count ?? 0;
  const live = liveRes.data as { status: (typeof LIVE)[number] }[];
  const alerts = (ingredientsRes.data as Ingredient[])
    .filter((i) => stockLevel(i) !== "ok")
    .sort((a, b) => a.stock - a.min_stock - (b.stock - b.min_stock));
  const income = daily.reduce((s, d) => s + d.income, 0);
  const expense = daily.reduce((s, d) => s + d.expense, 0);
  const balance = income - expense;

  return (
    <>
      <div className="relative overflow-hidden rounded-3xl bg-night text-white dark:ring-1 dark:ring-white/10">
        <div className="bg-yalazas absolute inset-x-0 top-0 h-[3px]" />
        <div className="flex flex-wrap items-end justify-between gap-4 px-6 py-7 sm:px-8">
          <div>
            <h1 className="font-display text-3xl font-medium tracking-tight sm:text-4xl">Hola, {personName(profile).split(" ")[0]}</h1>
            <p className="mt-1 text-sm text-white/60">
              Resumen de {RANGES[range].toLowerCase()}{!isAdmin && " · solo incluye lo que registraste tú"}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {Object.entries(RANGES).map(([key, label]) => (
              <Link
                key={key}
                href={`/?rango=${key}`}
                aria-current={key === range ? "true" : undefined}
                className="rounded-full border border-white/15 px-3 py-1.5 text-sm text-white/75 transition-colors hover:bg-white/10 aria-[current]:border-white aria-[current]:bg-white aria-[current]:font-medium aria-[current]:text-night"
              >
                {label}
              </Link>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: "Ingresos", value: money(income), tone: "text-leaf", href: "/ventas" },
          { label: "Egresos", value: money(expense), tone: "text-tangerine", href: "/gastos" },
          { label: "Balance", value: money(balance), tone: balance < 0 ? "text-brand" : "text-ink", href: undefined },
          {
            label: "Comandas",
            value: String(orderCount),
            tone: "text-ink",
            href: "/comandas",
            hint: orderCount ? `Ticket promedio ${money(income / orderCount)}` : undefined,
          },
        ].map((t) => (
          <div key={t.label} className="card relative overflow-hidden">
            <p className="text-sm text-stone-500">{t.label}</p>
            <p className={`mt-2 font-display text-3xl font-medium tabular-nums ${t.tone}`}>{t.value}</p>
            {"hint" in t && t.hint && <p className="mt-1 text-xs text-stone-500">{t.hint}</p>}
            {t.href && <Link href={t.href} className="link mt-2 inline-block text-xs">Ver detalle →</Link>}
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-title mb-0">Ahora en cocina</h2>
            <Link className="link" href="/cocina">Abrir cocina</Link>
          </div>
          <ul className="grid grid-cols-3 gap-2">
            {LIVE.map((s) => (
              <li key={s} title={ORDER_STATUS[s].label} className="relative min-w-0 overflow-hidden rounded-xl bg-stone-50 px-1 pt-4 pb-3 text-center">
                <span className={`absolute inset-x-0 top-0 h-1 ${LIVE_STYLE[s].dot}`} />
                <p className="font-display text-3xl font-medium tabular-nums">{live.filter((o) => o.status === s).length}</p>
                <span className="mt-0.5 block text-xs leading-tight break-words text-stone-500">{LIVE_STYLE[s].label}</span>
              </li>
            ))}
          </ul>
          <Link href="/comandas" className="btn mt-4 w-full">+ Nueva comanda</Link>
        </section>

        <section className="card lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="section-title mb-0">Alertas de inventario</h2>
            <Link className="link" href="/inventario">Ver inventario</Link>
          </div>
          {!alerts.length ? (
            <p className="flex items-center gap-2 rounded-xl bg-leaf-soft p-4 text-sm text-green-900"><Icon name="ok" className="size-4 shrink-0" />Todos los insumos están sobre su stock mínimo.</p>
          ) : (
            <ul className="grid gap-2 sm:grid-cols-2">
              {alerts.slice(0, 8).map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 px-3 py-2 text-sm">
                  <span className="truncate"><span className="font-medium">{i.name}</span> · {qty(i.stock, i.unit)}</span>
                  <span className={`badge ${LEVELS[stockLevel(i)].badge}`}>{LEVELS[stockLevel(i)].label}</span>
                </li>
              ))}
            </ul>
          )}
          {alerts.length > 8 && <p className="mt-2 text-xs text-stone-500">Y {alerts.length - 8} más.</p>}
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <h2 className="section-title">Ingresos y egresos por día</h2>
          {daily.length > 1 ? (
            <DailyChart data={daily} />
          ) : (
            <p className="text-sm text-stone-500">Elige 7 días o más para ver la evolución diaria.</p>
          )}
        </section>
        <section className="card">
          <h2 className="section-title">Platos más vendidos</h2>
          <Bars
            color="bg-brand"
            empty="Sin ventas en este período."
            rows={top.map((t) => ({ label: t.product, value: t.total, hint: `${t.quantity} uds.` }))}
          />
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="section-title">Ingresos por método de pago</h2>
          <Bars
            color="bg-income"
            empty="Sin ingresos en este período."
            rows={payments.map((p) => ({ label: PAYMENT_METHODS[p.payment_method as keyof typeof PAYMENT_METHODS] ?? p.payment_method, value: p.total }))}
          />
        </section>
        <section className="card">
          <h2 className="section-title">Egresos por categoría</h2>
          <Bars color="bg-expense" empty="Sin egresos en este período." rows={categories.map((c) => ({ label: c.category, value: c.total }))} />
        </section>
      </div>
    </>
  );
}
