import Link from "next/link";
import { logout } from "@/app/actions";
import { Icon } from "@/components/icons";
import { Sidebar } from "@/components/sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireProfile } from "@/lib/auth";
import { personName } from "@/lib/format";
import { ROLES } from "@/lib/roles";

// Datos privados: nunca se prerenderizan, ni aunque falten las claves al compilar.
export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile();
  const footer = (
    <div className="flex items-center gap-1 text-sm">
      <Link href="/cuenta" title="Mi cuenta" className="min-w-0 flex-1 rounded-lg px-1 transition-colors hover:bg-white/[0.06]">
        <p className="truncate font-medium">{personName(profile)}</p>
        <p className="text-xs text-white/50">{ROLES[profile.role]}</p>
      </Link>
      <div className="hidden lg:block"><ThemeToggle className="text-white/60 hover:bg-white/10 hover:text-white" /></div>
      <form action={logout}>
        <button aria-label="Salir" title="Salir" className="grid size-9 place-items-center rounded-xl text-white/60 transition-colors hover:bg-white/10 hover:text-white">
          <Icon name="salir" className="size-[18px]" />
        </button>
      </form>
    </div>
  );
  return (
    <>
      <Sidebar role={profile.role} footer={footer} />
      <div className="min-w-0 lg:pl-60">
        <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 lg:px-10 lg:py-10">{children}</main>
      </div>
    </>
  );
}
