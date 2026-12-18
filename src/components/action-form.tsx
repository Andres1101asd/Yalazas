"use client";

import { useActionState } from "react";
import type { FormState } from "@/app/actions";

type Props = {
  action: (state: FormState, data: FormData) => Promise<FormState>;
  submitLabel: string;
  className?: string;
  buttonClassName?: string;
  children: React.ReactNode;
};

/** Formulario simple sobre una Server Action. Se vacía cuando guarda bien. */
export function ActionForm({ action, submitLabel, className = "grid gap-4", buttonClassName = "btn", children }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form key={state.at} action={formAction} className={className}>
      {children}
      <div className="flex flex-wrap items-center gap-3">
        <button className={buttonClassName} disabled={pending}>{pending ? "Guardando…" : submitLabel}</button>
        <p role="status" className={`text-sm ${state.error ? "text-red-700" : "text-green-800"}`}>{state.error ?? state.ok ?? ""}</p>
      </div>
    </form>
  );
}
