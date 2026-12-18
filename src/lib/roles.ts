import type { Role } from "@/lib/types";

// Cargos y lo que puede hacer cada uno. La base de datos aplica las mismas
// reglas (migración 20261217000002), esto solo decide qué se muestra.
export const ROLES: Record<Role, string> = {
  admin: "Administrador",
  cajero: "Cajero",
  mesero: "Mesero",
  cocinero: "Cocinero",
};
export const ROLE_KEYS = ["mesero", "cocinero", "cajero", "admin"] as const satisfies readonly Role[];

const ALL: Role[] = ["admin", "cajero", "mesero", "cocinero"];
const CASH: Role[] = ["admin", "cajero"];

/** Páginas y quién entra en cada una. */
export const PAGE_ACCESS: Record<string, Role[]> = {
  "/": CASH,
  "/comandas": ["admin", "cajero", "mesero"],
  "/cocina": ALL,
  "/inventario": CASH,
  "/carta": ALL,
  "/ventas": CASH,
  "/gastos": CASH,
  "/categorias": ["admin"],
  "/usuarios": ["admin"],
  "/auditoria": ["admin"],
  "/cuenta": ALL,
};

export const canOpen = (role: Role, href: string) => (PAGE_ACCESS[href] ?? ["admin"]).includes(role);

/** Primera página de cada cargo al entrar. */
export const homeFor = (role: Role) => (role === "mesero" ? "/comandas" : role === "cocinero" ? "/cocina" : "/");

/** Preparar platos: marcar, empezar y terminar. */
export const canCook = (role: Role) => ["admin", "cajero", "cocinero"].includes(role);
/** Tomar, entregar y anular comandas. */
export const canServe = (role: Role) => ["admin", "cajero", "mesero"].includes(role);
/** Ingresos, egresos y compras de insumos. */
export const canHandleCash = (role: Role) => CASH.includes(role);
