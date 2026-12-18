"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from "@/components/icons";
import { canOpen } from "@/lib/roles";
import type { Role } from "@/lib/types";

type Item = { href: string; label: string; icon: IconName };

const GROUPS: { title?: string; items: Item[] }[] = [
  { items: [{ href: "/", label: "Panel", icon: "panel" }] },
  {
    title: "Servicio",
    items: [
      { href: "/comandas", label: "Comandas", icon: "comandas" },
      { href: "/cocina", label: "Cocina", icon: "cocina" },
    ],
  },
  {
    title: "Almacén",
    items: [
      { href: "/inventario", label: "Inventario", icon: "inventario" },
      { href: "/carta", label: "Carta y recetas", icon: "carta" },
    ],
  },
  {
    title: "Finanzas",
    items: [
      { href: "/ventas", label: "Ingresos", icon: "ingresos" },
      { href: "/gastos", label: "Egresos", icon: "egresos" },
    ],
  },
  {
    title: "Ajustes",
    items: [
      { href: "/categorias", label: "Categorías", icon: "categorias" },
      { href: "/usuarios", label: "Usuarios", icon: "usuarios" },
      { href: "/auditoria", label: "Auditoría", icon: "auditoria" },
      { href: "/cuenta", label: "Mi cuenta", icon: "cuenta" },
    ],
  },
];

export function Nav({ role, onNavigate }: { role: Role; onNavigate?: () => void }) {
  const path = usePathname();
  const isCurrent = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <nav className="flex flex-col gap-6">
      {GROUPS.map((g) => ({ ...g, items: g.items.filter((l) => canOpen(role, l.href)) }))
        .filter((g) => g.items.length)
        .map((g, i) => (
        <div key={g.title ?? i} className="flex flex-col gap-0.5">
          {g.title && (
            <p className="px-3 pb-1 text-xs text-white/40">{g.title}</p>
          )}
          {g.items.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={isCurrent(l.href) ? "page" : undefined}
              onClick={onNavigate}
              className="relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm whitespace-nowrap text-white/65 transition-colors hover:bg-white/[0.06] hover:text-white aria-[current=page]:bg-white/10 aria-[current=page]:text-white"
            >
              {isCurrent(l.href) && <span className="bg-yalazas absolute inset-y-1.5 left-0 w-1 rounded-full" />}
              <Icon name={l.icon} className="size-[18px] shrink-0 opacity-80" />
              {l.label}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
