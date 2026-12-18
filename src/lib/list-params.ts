import { z } from "zod";
import { addDays, today } from "@/lib/format";

export const PAGE_SIZE = 50;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Lee filtros de la URL; todo valor inválido cae a su valor por defecto. */
export async function listParams(searchParams: SearchParams) {
  const raw = await searchParams;
  const to = z.iso.date().catch(today()).parse(raw.hasta);
  const from = z.iso.date().catch(addDays(to, -29)).parse(raw.desde);
  const page = z.coerce.number().int().min(1).max(10000).catch(1).parse(raw.pagina);
  const editId = z.guid().optional().catch(undefined).parse(raw.editar);
  return { from, to, page, editId, offset: (page - 1) * PAGE_SIZE };
}
