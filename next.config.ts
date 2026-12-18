import type { NextConfig } from "next";

// La clave NEXT_PUBLIC_ se copia dentro de la web que descarga el navegador.
// Si alguien pone ahí la clave secreta, cualquiera podría leerla y saltarse
// las reglas RLS, así que la compilación se detiene antes de publicarla.
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
function isSecretKey(key: string) {
  if (key.startsWith("sb_secret_")) return true;
  try {
    const payload = JSON.parse(Buffer.from(key.split(".")[1] ?? "", "base64url").toString());
    return payload?.role === "service_role";
  } catch {
    return false;
  }
}
if (isSecretKey(publicKey)) {
  throw new Error(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY contiene la clave SECRETA de Supabase. " +
      "Pon ahí la clave publishable (sb_publishable_...) y deja la secreta solo en SUPABASE_SECRET_KEY.",
  );
}

// Todas las páginas son privadas y por usuario, así que no se usa cacheComponents:
// se renderizan en cada petición.
const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
