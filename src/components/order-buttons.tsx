"use client";

import { useOptimistic, useState, useTransition } from "react";
import { removeRecipeItem, setOrderItemDone, setOrderStatus } from "@/app/actions";
import type { OrderStatus } from "@/lib/types";

type Result = Promise<{ error?: string }>;

function useAction() {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const run = (fn: () => Result) => start(async () => setError((await fn())?.error));
  return { error, pending, run };
}

export function StatusButton({
  id, status, label, className = "btn", confirm,
}: { id: string; status: OrderStatus; label: string; className?: string; confirm?: string }) {
  const { error, pending, run } = useAction();
  const [asking, setAsking] = useState(false);
  if (confirm && asking) {
    return (
      <span className="inline-flex flex-wrap items-center gap-2 text-sm">
        {error ?? confirm}
        <button className="link" disabled={pending} onClick={() => run(() => setOrderStatus(id, status))}>Sí</button>
        <button className="link" disabled={pending} onClick={() => setAsking(false)}>No</button>
      </span>
    );
  }
  return (
    <span className="inline-flex flex-col gap-1">
      <button className={className} disabled={pending} onClick={() => (confirm ? setAsking(true) : run(() => setOrderStatus(id, status)))}>
        {pending ? "…" : label}
      </button>
      {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
    </span>
  );
}

export function ItemCheck({ id, done, children }: { id: string; done: boolean; children: React.ReactNode }) {
  const { error, pending, run } = useAction();
  const [checked, setChecked] = useOptimistic(done);
  return (
    <li>
      <label className={`flex cursor-pointer items-start gap-3 rounded-xl px-2 py-1.5 hover:bg-stone-50 ${pending ? "opacity-60" : ""}`}>
        <input
          type="checkbox"
          className="mt-1 size-5 accent-leaf"
          checked={checked}
          disabled={pending}
          onChange={(e) => {
            const value = e.target.checked;
            run(() => {
              setChecked(value);
              return setOrderItemDone(id, value);
            });
          }}
        />
        <span className={checked ? "text-stone-400 line-through" : ""}>{children}</span>
      </label>
      {error && <p role="alert" className="ml-10 text-xs text-red-700">{error}</p>}
    </li>
  );
}

export function RemoveRecipeItem({ id }: { id: string }) {
  const { error, pending, run } = useAction();
  return (
    <span className="inline-flex items-center gap-2">
      <button className="link" disabled={pending} onClick={() => run(() => removeRecipeItem(id))}>Quitar</button>
      {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
