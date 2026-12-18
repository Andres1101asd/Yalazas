import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isConfigured, SUPABASE_KEY, SUPABASE_URL } from "@/lib/config";

// Renueva la sesión y manda al login a quien no la tenga.
// Es solo comodidad: la seguridad real está en las políticas RLS.
export async function proxy(request: NextRequest) {
  // Pantallas abiertas sin sesión: entrar y crear cuenta.
  const isLogin = ["/login", "/registro"].includes(request.nextUrl.pathname);
  const toLogin = () => NextResponse.redirect(new URL("/login", request.url));

  if (!isConfigured) return isLogin ? NextResponse.next() : toLogin();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(items, headers) {
        items.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  if (!data?.claims && !isLogin) return toLogin();
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|webp)$).*)"],
};
