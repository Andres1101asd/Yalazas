"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { register as signUp } from "@/app/actions";
import { registerSchema } from "@/lib/schemas";

const FIELDS = [
  { name: "full_name", label: "Nombre y apellido", type: "text", autoComplete: "name" },
  { name: "email", label: "Correo", type: "email", autoComplete: "username" },
  { name: "password", label: "Contraseña", type: "password", autoComplete: "new-password" },
  { name: "confirm", label: "Repite la contraseña", type: "password", autoComplete: "new-password" },
] as const;

export function RegisterForm() {
  const [error, setError] = useState<string>();
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { full_name: "", email: "", password: "", confirm: "" },
  });
  const { errors, isSubmitting } = formState;

  return (
    <form
      method="post"
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(async (values) => setError((await signUp(values))?.error))}
    >
      {FIELDS.map((f) => (
        <div key={f.name}>
          <label className="label" htmlFor={f.name}>{f.label}</label>
          <input id={f.name} type={f.type} autoComplete={f.autoComplete} className="input" aria-invalid={!!errors[f.name]} {...register(f.name)} />
          {errors[f.name] && <p className="mt-1 text-sm text-red-700">{errors[f.name]?.message}</p>}
        </div>
      ))}
      <p className="text-xs text-stone-500">Tu cuenta empieza como Mesero y un administrador debe activarla antes de que puedas entrar.</p>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button className="btn w-full" disabled={isSubmitting}>{isSubmitting ? "Creando…" : "Crear cuenta"}</button>
    </form>
  );
}
