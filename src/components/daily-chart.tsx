"use client";

import { useState } from "react";
import { day, money } from "@/lib/format";
import type { DailyTotal } from "@/lib/types";

const SERIES = [
  { key: "income", label: "Ingresos", color: "bg-income" },
  { key: "expense", label: "Egresos", color: "bg-expense" },
] as const;

/** Redondea el máximo a un número cómodo para el eje. */
function niceMax(v: number) {
  const unit = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 4, 5, 10].map((n) => n * unit).find((n) => n >= v) ?? v;
}

export function DailyChart({ data }: { data: DailyTotal[] }) {
  const [active, setActive] = useState<number | null>(null);
  const max = niceMax(Math.max(1, ...data.flatMap((d) => [d.income, d.expense])));
  const every = Math.ceil(data.length / 5);
  const current = active === null ? null : data[active];

  return (
    <div>
      <div className="mb-4 flex gap-4 text-sm text-stone-600">
        {SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5"><i className={`size-2.5 rounded-sm ${s.color}`} />{s.label}</span>
        ))}
      </div>
      <div className="relative ml-20 h-56" onPointerLeave={() => setActive(null)}>
        {[0, 0.5, 1].map((t) => (
          <div key={t} className="absolute inset-x-0 border-t border-stone-200" style={{ bottom: `${t * 100}%` }}>
            <span className="absolute right-full -translate-y-1/2 pr-2 text-xs whitespace-nowrap text-stone-500 tabular-nums">{money(max * t)}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex">
          {data.map((d, i) => (
            <button
              key={d.day}
              type="button"
              aria-label={`${day(d.day)}: ingresos ${money(d.income)}, egresos ${money(d.expense)}`}
              className={`flex h-full flex-1 cursor-default items-end justify-center gap-0.5 px-px ${active === i ? "bg-stone-500/10" : ""}`}
              onPointerEnter={() => setActive(i)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
            >
              {SERIES.map((s) => (
                <span key={s.key} className={`w-full max-w-6 rounded-t ${s.color}`} style={{ height: `${(d[s.key] / max) * 100}%` }} />
              ))}
            </button>
          ))}
        </div>
        {current && active !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 rounded-lg border border-stone-200 bg-surface p-2 text-xs whitespace-nowrap shadow-md"
            style={
              active < data.length / 2
                ? { left: `calc(${((active + 1) / data.length) * 100}% + 4px)` }
                : { right: `calc(${(1 - active / data.length) * 100}% + 4px)` }
            }
          >
            <p className="mb-1 font-medium">{day(current.day)}</p>
            {SERIES.map((s) => (
              <p key={s.key} className="flex items-center gap-1.5"><i className={`size-2 rounded-sm ${s.color}`} />{s.label}: {money(current[s.key])}</p>
            ))}
          </div>
        )}
      </div>
      <div className="mt-2 ml-20 flex text-xs text-stone-500">
        {data.map((d, i) => (
          <span key={d.day} className="flex w-0 flex-1 justify-center whitespace-nowrap">{i % every === 0 ? day(d.day) : ""}</span>
        ))}
      </div>
      <details className="mt-4 text-sm">
        <summary className="cursor-pointer text-stone-600">Ver como tabla</summary>
        <table className="data-table mt-2">
          <thead><tr><th>Día</th><th className="num">Ingresos</th><th className="num">Egresos</th></tr></thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.day}><td>{day(d.day)}</td><td className="num">{money(d.income)}</td><td className="num">{money(d.expense)}</td></tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
