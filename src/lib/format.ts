import { CURRENCY, TIMEZONE } from "@/lib/config";

const moneyFmt = new Intl.NumberFormat("es-PE", { style: "currency", currency: CURRENCY });
const dateTimeFmt = new Intl.DateTimeFormat("es-PE", { dateStyle: "short", timeStyle: "short", timeZone: TIMEZONE });
const dayFmt = new Intl.DateTimeFormat("es-PE", { day: "2-digit", month: "short", timeZone: "UTC" });
// en-CA produce AAAA-MM-DD.
const isoDayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE });

const timeFmt = new Intl.DateTimeFormat("es-PE", { timeStyle: "short", timeZone: TIMEZONE });

export const time = (iso: string) => timeFmt.format(new Date(iso));
export const minutesSince = (iso: string) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
export const money = (v: number) => moneyFmt.format(v);
export const dateTime = (iso: string) => dateTimeFmt.format(new Date(iso));
export const day = (date: string) => dayFmt.format(new Date(`${date}T00:00:00Z`));
export const today = () => isoDayFmt.format(new Date());

export function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Instante UTC en que empieza ese día en la zona horaria del restaurante. */
export function startOfDay(date: string) {
  const guess = new Date(`${date}T00:00:00Z`);
  const local = new Date(`${guess.toLocaleString("sv-SE", { timeZone: TIMEZONE }).replace(" ", "T")}Z`);
  return new Date(guess.getTime() * 2 - local.getTime()).toISOString();
}

export const personName = (p: { full_name: string; email: string | null } | null) =>
  p?.full_name || p?.email || "—";
