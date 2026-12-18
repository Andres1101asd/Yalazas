"use client";

import { useState, useTransition } from "react";
import { setActive } from "@/app/actions";

/** Activa o desactiva una cuenta desde la tabla de usuarios. */
export function ActiveToggle({ id, active }: { id: string; active: boolean }) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex flex-col gap-1">
      <button
        className={active ? "link" : "btn-leaf px-3 py-1"}
        disabled={pending}
        onClick={() => start(async () => setError((await setActive(id, !active))?.error))}
      >
        {pending ? "…" : active ? "Desactivar" : "Activar"}
      </button>
      {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
