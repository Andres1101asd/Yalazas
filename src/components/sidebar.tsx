"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Icon } from "@/components/icons";
import { Nav } from "@/components/nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { homeFor } from "@/lib/roles";
import type { Role } from "@/lib/types";

/*
  Barra lateral. En escritorio (lg) está fija y su menú tiene scroll propio, así se
  llega a los últimos botones aunque la ventana sea baja. En móvil y tablet se
  esconde tras el botón de 3 líneas de la barra superior y se abre como cajón.
*/
export function Sidebar({ role, footer }: { role: Role; footer: React.ReactNode }) {
  const home = homeFor(role);
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <header className="sticky top-0 z-30 bg-night text-white lg:hidden">
        <div className="bg-yalazas h-[3px]" />
        <div className="flex h-14 items-center gap-2 px-2">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Abrir menú"
            aria-expanded={open}
            aria-controls="menu-lateral"
            className="grid size-10 place-items-center rounded-xl text-white/80 transition-colors hover:bg-white/10 hover:text-white"
          >
            <Icon name="menu" className="size-6" />
          </button>
          <Link href={home} onClick={close} className="shrink-0">
            <Image src="/logo.png" alt="Yalazas" width={800} height={410} priority className="h-9 w-auto" />
          </Link>
          <ThemeToggle className="ml-auto text-white/70 hover:bg-white/10 hover:text-white" />
        </div>
      </header>

      <div
        aria-hidden
        onClick={close}
        className={`fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] transition-opacity lg:hidden ${open ? "opacity-100" : "pointer-events-none opacity-0"}`}
      />

      <aside
        id="menu-lateral"
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-72 max-w-[85vw] flex-col border-r border-white/5 bg-night text-white transition-transform duration-200 lg:z-20 lg:w-60 lg:translate-x-0 ${open ? "translate-x-0 shadow-2xl" : "-translate-x-full"}`}
      >
        <div className="bg-yalazas h-[3px] shrink-0" />
        <div className="flex shrink-0 items-start justify-between gap-2 px-5 pt-5 pb-4 lg:pt-6">
          <Link href={home} onClick={close} className="block">
            <Image src="/logo.png" alt="Yalazas" width={800} height={410} className="h-auto w-36 lg:w-44 [@media(max-height:640px)]:w-28" />
          </Link>
          <button
            type="button"
            onClick={close}
            aria-label="Cerrar menú"
            className="grid size-9 shrink-0 place-items-center rounded-xl text-white/70 transition-colors hover:bg-white/10 hover:text-white lg:hidden"
          >
            <Icon name="cerrar" className="size-5" />
          </button>
        </div>
        <div className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4">
          <Nav role={role} onNavigate={close} />
        </div>
        <div className="shrink-0 border-t border-white/10 px-4 py-3">{footer}</div>
      </aside>
    </>
  );
}
