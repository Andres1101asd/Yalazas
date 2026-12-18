"use client";

import { useState, useTransition } from "react";
import { setRole } from "@/app/actions";
import { ROLE_KEYS, ROLES } from "@/lib/roles";
import type { Role } from "@/lib/types";

/** Cambia el cargo de un usuario directamente desde la tabla. */
export function RoleSelect({ id, role, label }: { id: string; role: Role; label: string }) {
  const [value, setValue] = useState(role);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();

  function change(next: Role) {
    const previous = value;
    setValue(next);
    setError(undefined);
    start(async () => {
      const result = await setRole(id, next);
      if (result?.error) {
        setValue(previous);
        setError(result.error);
      }
    });
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <select
        aria-label={`Cargo de ${label}`}
        className="input w-auto py-1.5"
        value={value}
        disabled={pending}
        onChange={(e) => change(e.target.value as Role)}
      >
        {ROLE_KEYS.map((key) => <option key={key} value={key}>{ROLES[key]}</option>)}
      </select>
      {error && <span role="alert" className="text-xs text-red-700">{error}</span>}
    </span>
  );
}
