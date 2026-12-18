import Image from "next/image";
import { ThemeToggle } from "@/components/theme-toggle";

/** Marco de las pantallas sin sesión (entrar y crear cuenta). */
export function AuthShell({ subtitle, children }: { subtitle: string; children: React.ReactNode }) {
  return (
    <main className="relative grid min-h-screen place-items-center bg-night p-4">
      <ThemeToggle className="absolute top-4 right-4 text-white/60 hover:bg-white/10 hover:text-white" />
      <div className="w-full max-w-sm">
        <Image src="/logo.png" alt="" width={800} height={410} priority className="mx-auto mb-6 w-64" />
        <div className="relative overflow-hidden rounded-3xl border border-stone-200 bg-surface">
          <div className="bg-yalazas h-[3px]" />
          <div className="p-6">
            <h1 className="sr-only">Yalazas</h1>
            <p className="mb-6 text-center font-display text-lg text-stone-600">{subtitle}</p>
            {children}
          </div>
        </div>
      </div>
    </main>
  );
}
