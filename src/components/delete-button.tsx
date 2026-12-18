"use client";

import { useState, useTransition } from "react";
import { remove } from "@/app/actions";

export function DeleteButton({ entity, id }: { entity: "sale" | "expense"; id: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  if (!asking) return <button className="link" onClick={() => setAsking(true)}>Borrar</button>;
  return (
    <span className="inline-flex items-center gap-2 text-sm">
      {error ?? "¿Borrar?"}
      <button
        className="link"
        disabled={pending}
        onClick={() => start(async () => setError((await remove(entity, id))?.error))}
      >
        Sí
      </button>
      <button className="link" disabled={pending} onClick={() => setAsking(false)}>No</button>
    </span>
  );
}
