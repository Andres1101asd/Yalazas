"use server";

import { createClient as createStatelessClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireAdmin, requireProfile, requireRole } from "@/lib/auth";
import { isConfigured, SUPABASE_KEY, SUPABASE_URL } from "@/lib/config";
import { today } from "@/lib/format";
import {
  adjustSchema,
  newUserSchema,
  passwordChangeSchema,
  registerSchema,
  roleSchema,
  loginSchema,
  orderSchema,
  recipeItemSchema,
  restockSchema,
  schemas,
  type SchemaName,
} from "@/lib/schemas";
import { canCreateUsers, createAdminClient } from "@/lib/supabase/admin";
import { canCook, canServe } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

type ActionResult = { error?: string };
/** Estado de los formularios que usan useActionState. */
export type FormState = { error?: string; ok?: string; at?: number };

const TABLES = {
  sale: "sales",
  expense: "expenses",
  product: "products",
  category: "expense_categories",
  ingredient: "ingredients",
  profile: "profiles",
} as const satisfies Record<SchemaName, string>;

// Lo que puede crear un cajero; el resto, y toda edición, es del admin.
const CASHIER_CAN_CREATE: SchemaName[] = ["sale", "expense"];
const entitySchema = z.enum(["sale", "expense", "product", "category", "ingredient", "profile"]);

function explain(error: { code?: string; message: string }) {
  if (error.code === "23505") return "Ya existe un registro con ese nombre.";
  if (error.code === "42501") return "No tienes permiso para hacer esto.";
  if (error.code === "23503") return "Está en uso y no se puede quitar.";
  // Los mensajes de las funciones de la base de datos ya están escritos para el usuario.
  if (error.code === "P0001") return error.message;
  console.error(error);
  return "No se pudo guardar. Inténtalo de nuevo.";
}

export async function save(entity: SchemaName, id: string | null, values: unknown): Promise<ActionResult> {
  const name = entitySchema.parse(entity);
  if (id === null && CASHIER_CAN_CREATE.includes(name)) await requireRole("admin", "cajero");
  else await requireAdmin();
  if (id === null && name === "profile") return { error: "Usa el formulario Nuevo usuario." };

  const parsed = schemas[name].safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const row: Record<string, unknown> = parsed.data;
  // El stock de un insumo existente solo cambia con compras, comandas o ajustes.
  if (name === "ingredient" && id !== null) delete row.stock;
  const supabase = await createClient();
  if (id === null) {
    const { error } = await supabase.from(TABLES[name]).insert(row);
    if (error) return { error: explain(error) };
  } else {
    const { data, error } = await supabase
      .from(TABLES[name])
      .update(row)
      .eq("id", z.guid().parse(id))
      .select("id");
    if (error) return { error: explain(error) };
    if (!data.length) return { error: "Ese registro ya no existe o no puedes editarlo." };
  }
  revalidatePath("/", "layout");
  return {};
}

export async function remove(entity: "sale" | "expense", id: string): Promise<ActionResult> {
  await requireAdmin();
  const table = TABLES[z.enum(["sale", "expense"]).parse(entity)];
  const supabase = await createClient();
  const { data, error } = await supabase.from(table).delete().eq("id", z.guid().parse(id)).select("id");
  if (error) return { error: explain(error) };
  if (!data.length) return { error: "Ese registro ya no existe." };
  revalidatePath("/", "layout");
  return {};
}

export async function login(values: unknown): Promise<ActionResult> {
  if (!isConfigured) return { error: "Falta configurar Supabase." };
  const parsed = loginSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    return {
      error:
        error.code === "invalid_credentials"
          ? "Correo o contraseña incorrectos."
          : "No se pudo iniciar sesión. Inténtalo de nuevo.",
    };
  }
  redirect("/");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/login");
}

// Comandas y cocina ---------------------------------------------------------------

export async function createOrder(values: unknown): Promise<ActionResult & { number?: number }> {
  await requireRole("admin", "cajero", "mesero");
  const parsed = orderSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { items, table, note, payment } = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_order", {
    p_items: items,
    p_table: table,
    p_note: note,
    p_payment: payment,
  });
  if (error) return { error: explain(error) };
  const { data: order } = await supabase.from("orders").select("number").eq("id", data).single();
  revalidatePath("/", "layout");
  return { number: order?.number };
}

const STATUS = z.enum(["pendiente", "preparando", "listo", "entregado", "cancelado"]);

export async function setOrderStatus(id: string, status: string): Promise<ActionResult> {
  const { role } = await requireRole("admin", "cajero", "mesero", "cocinero");
  const next = STATUS.parse(status);
  if ((next === "preparando" || next === "listo") && !canCook(role)) return { error: "Solo cocina puede cambiar la comanda a ese estado." };
  if ((next === "entregado" || next === "cancelado") && !canServe(role)) return { error: "Solo el mesero o la caja pueden entregar o anular una comanda." };
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_order_status", { p_order: z.guid().parse(id), p_status: next });
  if (error) return { error: explain(error) };
  revalidatePath("/", "layout");
  return {};
}

export async function setOrderItemDone(id: string, done: boolean): Promise<ActionResult> {
  await requireRole("admin", "cajero", "cocinero");
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_order_item_done", { p_item: z.guid().parse(id), p_done: z.boolean().parse(done) });
  if (error) return { error: explain(error) };
  revalidatePath("/", "layout");
  return {};
}

// Inventario y recetas --------------------------------------------------------------

const fields = (fd: FormData) => Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));

export async function restock(_: FormState, fd: FormData): Promise<FormState> {
  await requireRole("admin", "cajero");
  const parsed = restockSchema.safeParse(fields(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { ingredient_id, quantity, cost, note } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("restock", {
    p_ingredient: ingredient_id,
    p_quantity: quantity,
    p_cost: cost,
    p_note: note,
    p_day: today(),
  });
  if (error) return { error: explain(error) };
  revalidatePath("/", "layout");
  return { ok: cost > 0 ? "Compra registrada y egreso anotado." : "Compra registrada.", at: Date.now() };
}

export async function adjustStock(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = adjustSchema.safeParse(fields(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { error } = await supabase.rpc("adjust_stock", {
    p_ingredient: parsed.data.ingredient_id,
    p_stock: parsed.data.stock,
    p_note: parsed.data.note,
  });
  if (error) return { error: explain(error) };
  revalidatePath("/", "layout");
  return { ok: "Stock corregido.", at: Date.now() };
}

export async function saveRecipeItem(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = recipeItemSchema.safeParse(fields(fd));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { product_id, ingredient_id, quantity } = parsed.data;
  // Si el insumo ya está en la receta, se cambia su cantidad.
  const updated = await supabase
    .from("recipe_items")
    .update({ quantity })
    .eq("product_id", product_id)
    .eq("ingredient_id", ingredient_id)
    .select("id");
  if (updated.error) return { error: explain(updated.error) };
  if (!updated.data.length) {
    const { error } = await supabase.from("recipe_items").insert(parsed.data);
    if (error) return { error: explain(error) };
  }
  revalidatePath("/", "layout");
  return { ok: "Ingrediente guardado.", at: Date.now() };
}

export async function removeRecipeItem(id: string): Promise<ActionResult> {
  await requireAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("recipe_items").delete().eq("id", z.guid().parse(id));
  if (error) return { error: explain(error) };
  revalidatePath("/", "layout");
  return {};
}

// Usuarios ------------------------------------------------------------------------

/** Cambia el cargo de otro usuario. RLS impide que un admin cambie el suyo. */
export async function setRole(id: string, role: string): Promise<ActionResult> {
  const me = await requireAdmin();
  const userId = z.guid().parse(id);
  if (userId === me.id) return { error: "No puedes cambiar tu propio cargo." };
  const parsed = roleSchema.safeParse(role);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles").update({ role: parsed.data }).eq("id", userId).select("id");
  if (error) return { error: explain(error) };
  if (!data.length) return { error: "Ese usuario ya no existe o no puedes editarlo." };
  revalidatePath("/", "layout");
  return {};
}

/** Activa o desactiva la cuenta de otro usuario. */
export async function setActive(id: string, active: boolean): Promise<ActionResult> {
  const me = await requireAdmin();
  const userId = z.guid().parse(id);
  if (userId === me.id) return { error: "No puedes desactivar tu propia cuenta." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({ active: z.boolean().parse(active) })
    .eq("id", userId)
    .select("id");
  if (error) return { error: explain(error) };
  if (!data.length) return { error: "Ese usuario ya no existe o no puedes editarlo." };
  revalidatePath("/", "layout");
  return {};
}

/**
 * Registro desde la pantalla de entrada. La cuenta nace como Mesero e INACTIVA:
 * no ve nada hasta que un admin la active en Usuarios.
 */
export async function register(values: unknown): Promise<ActionResult> {
  if (!isConfigured || !canCreateUsers) return { error: "El registro no está habilitado. Pide al administrador que te cree la cuenta." };
  const parsed = registerSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { full_name, email, password } = parsed.data;

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name },
  });
  if (error || !data.user) {
    if (error?.code === "email_exists" || error?.status === 422) return { error: "Ya existe una cuenta con ese correo." };
    if (error?.code === "weak_password") return { error: "La contraseña es muy débil. Usa una más larga." };
    console.error(error);
    return { error: "No se pudo crear la cuenta. Inténtalo de nuevo." };
  }
  // El cargo lo pone el servidor, nunca el formulario.
  const { error: profileError } = await admin
    .from("profiles")
    .update({ role: "mesero", active: false, full_name })
    .eq("id", data.user.id);
  if (profileError) console.error(profileError);

  const supabase = await createClient();
  await supabase.auth.signInWithPassword({ email, password });
  redirect("/cuenta-pendiente");
}

/** Alta de un usuario: crea la cuenta en Supabase Auth y deja su perfil listo. */
export async function createUser(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  if (!canCreateUsers) return { error: "Falta configurar SUPABASE_SECRET_KEY en .env.local." };
  const parsed = newUserSchema.safeParse({ ...fields(fd), active: fd.get("active") === "on" });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { full_name, email, password, role, active } = parsed.data;

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name },
  });
  if (error || !data.user) {
    if (error?.code === "email_exists" || error?.status === 422) return { error: "Ya existe una cuenta con ese correo." };
    if (error?.code === "weak_password") return { error: "La contraseña es muy débil. Usa una más larga." };
    console.error(error);
    return { error: "No se pudo crear la cuenta. Inténtalo de nuevo." };
  }

  // El trigger de la base crea el perfil como cajero inactivo; se ajusta con la
  // sesión del admin para que la auditoría registre quién lo hizo.
  const supabase = await createClient();
  const { error: profileError } = await supabase
    .from("profiles")
    .update({ full_name, role, active })
    .eq("id", data.user.id);
  if (profileError) {
    return { error: `La cuenta se creó, pero no se pudo asignar el cargo: ${explain(profileError)}` };
  }
  revalidatePath("/", "layout");
  return { ok: `Usuario ${email} creado.`, at: Date.now() };
}

// Mi cuenta ------------------------------------------------------------------------

/** Cada usuario cambia su propio nombre. RLS no deja editar la fila propia, por
 *  eso lo hace el servidor con la clave secreta y solo sobre su id y su nombre. */
export async function updateMyName(_: FormState, fd: FormData): Promise<FormState> {
  const me = await requireProfile();
  const parsed = z
    .string()
    .trim()
    .min(1, "Escribe tu nombre")
    .max(120, "Es demasiado largo")
    .safeParse(fd.get("full_name") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!canCreateUsers) return { error: "Falta configurar SUPABASE_SECRET_KEY en .env.local." };
  const { error } = await createAdminClient().from("profiles").update({ full_name: parsed.data }).eq("id", me.id);
  if (error) return { error: explain(error) };
  revalidatePath("/", "layout");
  return { ok: "Nombre guardado.", at: Date.now() };
}

/** Cambia la contraseña propia comprobando antes la actual. */
export async function changeMyPassword(values: unknown): Promise<ActionResult> {
  const me = await requireProfile();
  const parsed = passwordChangeSchema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (!me.email) return { error: "Tu cuenta no tiene correo." };

  // Se comprueba la contraseña actual con un cliente aparte, sin tocar la sesión.
  const check = createStatelessClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error: wrong } = await check.auth.signInWithPassword({ email: me.email, password: parsed.data.current });
  if (wrong) return { error: wrong.code === "invalid_credentials" ? "La contraseña actual no es correcta." : "No se pudo comprobar tu contraseña. Inténtalo de nuevo." };
  await check.auth.signOut({ scope: "local" });

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "weak_password") return { error: "La contraseña es muy débil. Usa una más larga." };
    if (error.code === "same_password") return { error: "La nueva contraseña debe ser distinta de la actual." };
    console.error(error);
    return { error: "No se pudo cambiar la contraseña. Inténtalo de nuevo." };
  }
  return {};
}
