"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { save } from "@/app/actions";
import { schemas, type SchemaName } from "@/lib/schemas";

type Values = Record<string, string | boolean>;
type Field = {
  name: string;
  label: string;
  type?: "text" | "money" | "number" | "date" | "select" | "checkbox";
  options?: { value: string; label: string }[];
};

type Props = {
  entity: SchemaName;
  fields: Field[];
  defaults: Values;
  /** Al editar: id del registro y página a la que volver. */
  id?: string;
  backHref?: string;
  /** Ventas: precio de cada producto, para proponer el monto. */
  prices?: Record<string, number>;
};

export function EntityForm({ entity, fields, defaults, id, backHref, prices }: Props) {
  const router = useRouter();
  const [status, setStatus] = useState<{ error?: string; saved?: boolean }>({});
  const { register, handleSubmit, getValues, setValue, reset, formState } = useForm<Values>({
    resolver: zodResolver(schemas[entity]) as unknown as Resolver<Values>,
    defaultValues: defaults,
  });
  const { errors, isSubmitting, isSubmitted } = formState;

  function suggestAmount() {
    const price = prices?.[String(getValues("product_id"))];
    const quantity = Number(getValues("quantity"));
    if (price !== undefined && quantity > 0) {
      setValue("amount", (price * quantity).toFixed(2), { shouldValidate: isSubmitted });
    }
  }

  // Se envían los valores tal como se escribieron: el servidor los valida de nuevo.
  const submit = handleSubmit(async () => {
    setStatus({});
    const result = await save(entity, id ?? null, getValues());
    if (result?.error) return setStatus(result);
    if (id && backHref) return router.replace(backHref);
    reset(defaults);
    setStatus({ saved: true });
  }, () => setStatus({}));

  return (
    <form onSubmit={submit} method="post" noValidate className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {fields.map((f) => {
        const error = errors[f.name]?.message;
        const props = {
          id: f.name,
          "aria-invalid": !!error,
          ...register(f.name, {
            onChange: f.name === "product_id" || f.name === "quantity" ? suggestAmount : undefined,
          }),
        };
        if (f.type === "checkbox") {
          return (
            <label key={f.name} className="flex items-center gap-2 text-sm sm:pt-8">
              <input type="checkbox" {...props} /> {f.label}
            </label>
          );
        }
        return (
          <div key={f.name}>
            <label className="label" htmlFor={f.name}>{f.label}</label>
            {f.type === "select" ? (
              <select className="input" {...props}>
                {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : (
              <input
                className="input"
                type={f.type === "date" ? "date" : "text"}
                inputMode={f.type === "money" ? "decimal" : f.type === "number" ? "numeric" : undefined}
                autoComplete="off"
                {...props}
              />
            )}
            {error && <p className="mt-1 text-sm text-red-700">{String(error)}</p>}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-3 sm:col-span-2 lg:col-span-3">
        <button className="btn" disabled={isSubmitting}>
          {isSubmitting ? "Guardando…" : id ? "Guardar cambios" : "Registrar"}
        </button>
        {id && backHref && (
          <button type="button" className="btn-light" onClick={() => router.replace(backHref)}>Cancelar</button>
        )}
        <p role="status" className={`text-sm ${status.error ? "text-red-700" : "text-green-800"}`}>
          {status.error ?? (status.saved ? "Guardado." : "")}
        </p>
      </div>
    </form>
  );
}
