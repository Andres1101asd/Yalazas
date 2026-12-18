export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
export const isConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

export const CURRENCY = process.env.NEXT_PUBLIC_CURRENCY || "PEN";
export const TIMEZONE = process.env.NEXT_PUBLIC_TIMEZONE || "America/Lima";
