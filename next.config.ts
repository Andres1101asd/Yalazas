import type { NextConfig } from "next";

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
