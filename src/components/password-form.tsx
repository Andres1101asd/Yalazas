"use client";

import { useRef, useState, useTransition } from "react";
import { changeMyPassword } from "@/app/actions";

/** Cambio de contraseña con un paso de confirmación antes de guardar. */
export function PasswordForm() {
  const form = useRef<HTMLFormElement>(null);
  const [asking, setAsking] = useState(false);
  const [status, setStatus] = useState<{ error?: string; ok?: string }>({});
  const [pending, start] = useTransition();

  function review(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStatus({});
    const fd = new FormData(e.currentTarget);
    if (String(fd.get("password")).length < 8) return setStatus({ error: "La nueva contraseña debe tener al menos 8 caracteres." });
    if (fd.get("password") !== fd.get("confirm")) return setStatus({ error: "Las contraseñas nuevas no coinciden." });
    setAsking(true);
  }

  function confirm() {
    const fd = new FormData(form.current!);
    start(async () => {
      const result = await changeMyPassword({
        current: String(fd.get("current")),
        password: String(fd.get("password")),
        confirm: String(fd.get("confirm")),
      });
      setAsking(false);
      if (result.error) return setStatus({ error: result.error });
      form.current?.reset();
      setStatus({ ok: "Contraseña cambiada. Úsala la próxima vez que entres." });
    });
  }

  return (
    <form ref={form} onSubmit={review} noValidate className="grid gap-4">
      <div>
        <label className="label" htmlFor="pw-current">Contraseña actual</label>
        <input id="pw-current" name="current" type="password" className="input" autoComplete="current-password" required disabled={asking} />
      </div>
      <div>
        <label className="label" htmlFor="pw-new">Nueva contraseña</label>
        <input id="pw-new" name="password" type="password" className="input" autoComplete="new-password" required minLength={8} disabled={asking} />
        <p className="mt-1 text-xs text-stone-500">Mínimo 8 caracteres.</p>
      </div>
      <div>
        <label className="label" htmlFor="pw-confirm">Repite la nueva contraseña</label>
        <input id="pw-confirm" name="confirm" type="password" className="input" autoComplete="new-password" required disabled={asking} />
      </div>
      {asking ? (
        <div role="alertdialog" aria-labelledby="pw-ask" className="grid gap-3 rounded-xl border border-sun bg-sun-soft p-4 text-sm">
          <p id="pw-ask" className="font-medium">¿Seguro que quieres cambiar tu contraseña? La actual dejará de funcionar.</p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn" disabled={pending} onClick={confirm}>{pending ? "Cambiando…" : "Sí, cambiarla"}</button>
            <button type="button" className="btn-light" disabled={pending} onClick={() => setAsking(false)}>Cancelar</button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn">Cambiar contraseña</button>
          <p role="status" className={`text-sm ${status.error ? "text-red-700" : "text-green-800"}`}>{status.error ?? status.ok ?? ""}</p>
        </div>
      )}
    </form>
  );
}
