import Link from "next/link";
import { PAGE_SIZE } from "@/lib/list-params";

export function DateFilter({ from, to }: { from: string; to: string }) {
  return (
    <form className="flex flex-wrap items-end gap-3">
      <div>
        <label className="label" htmlFor="desde">Desde</label>
        <input key={from} id="desde" name="desde" type="date" defaultValue={from} className="input" />
      </div>
      <div>
        <label className="label" htmlFor="hasta">Hasta</label>
        <input key={to} id="hasta" name="hasta" type="date" defaultValue={to} className="input" />
      </div>
      <button className="btn-light">Filtrar</button>
    </form>
  );
}

export function Pager({ page, count, query = {} }: { page: number; count: number; query?: Record<string, string> }) {
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const href = (p: number) => `?${new URLSearchParams({ ...query, pagina: String(p) })}`;
  return (
    <div className="mt-4 flex items-center gap-4 text-sm text-stone-600">
      <span>{count} registros · página {page} de {pages}</span>
      {page > 1 && <Link className="link" href={href(page - 1)}>Anterior</Link>}
      {page < pages && <Link className="link" href={href(page + 1)}>Siguiente</Link>}
    </div>
  );
}
