"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { login } from "@/app/actions";
import { loginSchema } from "@/lib/schemas";

export function LoginForm() {
  const [error, setError] = useState<string>();
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const { errors, isSubmitting } = formState;

  return (
    <form
      method="post"
      noValidate
      className="space-y-4"
      onSubmit={handleSubmit(async (values) => setError((await login(values))?.error))}
    >
      <div>
        <label className="label" htmlFor="email">Correo</label>
        <input id="email" type="email" autoComplete="username" className="input" aria-invalid={!!errors.email} {...register("email")} />
        {errors.email && <p className="mt-1 text-sm text-red-700">{errors.email.message}</p>}
      </div>
      <div>
        <label className="label" htmlFor="password">Contraseña</label>
        <input id="password" type="password" autoComplete="current-password" className="input" aria-invalid={!!errors.password} {...register("password")} />
        {errors.password && <p className="mt-1 text-sm text-red-700">{errors.password.message}</p>}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <button className="btn w-full" disabled={isSubmitting}>{isSubmitting ? "Entrando…" : "Entrar"}</button>
    </form>
  );
}
