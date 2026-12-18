import { z } from "zod";
import { ROLE_KEYS } from "@/lib/roles";

export const roleSchema = z.enum(ROLE_KEYS, "Elige un cargo");

// Los mismos esquemas validan en el navegador y en el servidor. Los campos
// llegan como texto del formulario y salen convertidos a su tipo real.
const price = z
  .string()
  .trim()
  .regex(/^\d{1,8}([.,]\d{1,2})?$/, "Escribe un monto válido, por ejemplo 12.50")
  .transform((v) => Number(v.replace(",", ".")));
const amount = price.refine((v) => v > 0, "El monto debe ser mayor que cero");
const decimal = z
  .string()
  .trim()
  .regex(/^\d{1,9}([.,]\d{1,3})?$/, "Escribe una cantidad válida, por ejemplo 1.5")
  .transform((v) => Number(v.replace(",", ".")));
const positive = decimal.refine((v) => v > 0, "Debe ser mayor que cero");
const name = (max: number) => z.string().trim().min(1, "Escribe un nombre").max(max, "Es demasiado largo");

export const PAYMENT_METHODS = {
  efectivo: "Efectivo",
  tarjeta: "Tarjeta",
  billetera: "Yape / Plin",
  transferencia: "Transferencia",
  otro: "Otro",
} as const;

export const PAYMENT_KEYS = ["efectivo", "tarjeta", "billetera", "transferencia", "otro"] as const;
export const UNIT_KEYS = ["unidad", "kg", "g", "l", "ml", "porcion"] as const;

export const ingredientSchema = z.object({
  name: name(80),
  unit: z.enum(UNIT_KEYS, "Elige una unidad"),
  stock: decimal.optional(),
  min_stock: decimal,
  cost: price,
  active: z.boolean(),
});

export const recipeItemSchema = z.object({
  product_id: z.guid(),
  ingredient_id: z.guid("Elige un insumo"),
  quantity: positive,
});

export const restockSchema = z.object({
  ingredient_id: z.guid("Elige un insumo"),
  quantity: positive,
  cost: z.union([z.literal("").transform(() => 0), price]),
  note: z.string().trim().max(200, "Es demasiado largo"),
});

export const adjustSchema = z.object({
  ingredient_id: z.guid(),
  stock: decimal,
  note: z.string().trim().max(200, "Es demasiado largo"),
});

export const orderSchema = z.object({
  items: z
    .array(
      z.object({
        product_id: z.guid(),
        quantity: z.number().int().min(1).max(100),
        note: z.string().trim().max(200, "La nota de un plato es demasiado larga"),
      }),
    )
    .min(1, "Agrega al menos un plato")
    .max(50, "La comanda tiene demasiados platos"),
  table: z.string().trim().max(40, "El nombre de la mesa es demasiado largo"),
  note: z.string().trim().max(300, "La nota es demasiado larga"),
  payment: z.enum(PAYMENT_KEYS, "Elige un método de pago"),
});

export const schemas = {
  sale: z.object({
    product_id: z.union([z.literal("").transform(() => null), z.guid()]),
    quantity: z
      .string()
      .regex(/^\d{1,5}$/, "Escribe una cantidad entera")
      .transform(Number)
      .refine((v) => v >= 1 && v <= 10000, "La cantidad va de 1 a 10000"),
    amount,
    payment_method: z.enum(["efectivo", "tarjeta", "billetera", "transferencia", "otro"], "Elige un método"),
    note: z.string().trim().max(300, "Es demasiado largo"),
  }),
  expense: z.object({
    category_id: z.guid("Elige una categoría"),
    amount,
    description: z.string().trim().min(1, "Describe el gasto").max(300, "Es demasiado largo"),
    spent_on: z.iso.date("Elige una fecha"),
  }),
  product: z.object({
    name: name(120),
    category: z.string().trim().max(60, "Es demasiado largo"),
    price,
    active: z.boolean(),
  }),
  category: z.object({ name: name(60), active: z.boolean() }),
  ingredient: ingredientSchema,
  profile: z.object({
    full_name: z.string().trim().max(120, "Es demasiado largo"),
    role: roleSchema,
    active: z.boolean(),
  }),
};

export type SchemaName = keyof typeof schemas;


export const newUserSchema = z.object({
  full_name: z.string().trim().min(1, "Escribe el nombre").max(120, "Es demasiado largo"),
  email: z.email("Escribe un correo válido"),
  password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres").max(72, "La contraseña es demasiado larga"),
  role: roleSchema,
  active: z.boolean(),
});

export const registerSchema = z
  .object({
    full_name: z.string().trim().min(1, "Escribe tu nombre").max(120, "Es demasiado largo"),
    email: z.email("Escribe un correo válido"),
    password: z.string().min(8, "La contraseña debe tener al menos 8 caracteres").max(72, "La contraseña es demasiado larga"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Las contraseñas no coinciden", path: ["confirm"] });

export const passwordChangeSchema = z
  .object({
    current: z.string().min(1, "Escribe tu contraseña actual"),
    password: z.string().min(8, "La nueva contraseña debe tener al menos 8 caracteres").max(72, "La contraseña es demasiado larga"),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "Las contraseñas nuevas no coinciden", path: ["confirm"] })
  .refine((v) => v.password !== v.current, { message: "La nueva contraseña debe ser distinta de la actual", path: ["password"] });

export const loginSchema = z.object({
  email: z.email("Escribe un correo válido"),
  password: z.string().min(1, "Escribe tu contraseña"),
});
