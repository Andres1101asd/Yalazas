export type Role = "admin" | "cajero" | "mesero" | "cocinero";

export type Profile = {
  id: string;
  email: string | null;
  full_name: string;
  role: Role;
  active: boolean;
};

export type Product = {
  id: string;
  name: string;
  category: string;
  price: number;
  active: boolean;
};

export type ExpenseCategory = { id: string; name: string; active: boolean };

type Operator = Pick<Profile, "full_name" | "email"> | null;

export type Sale = {
  id: string;
  product_id: string | null;
  quantity: number;
  amount: number;
  payment_method: string;
  note: string;
  sold_at: string;
  product: { name: string } | null;
  operator: Operator;
};

export type Expense = {
  id: string;
  category_id: string;
  amount: number;
  description: string;
  spent_on: string;
  category: { name: string } | null;
  operator: Operator;
};

export type AuditLog = {
  id: number;
  actor_id: string | null;
  action: string;
  table_name: string;
  old_data: Record<string, unknown> | null;
  new_data: Record<string, unknown> | null;
  created_at: string;
};

export type DailyTotal = { day: string; income: number; expense: number };
export type CategoryTotal = { category: string; total: number };

export type Unit = "unidad" | "kg" | "g" | "l" | "ml" | "porcion";

export type Ingredient = {
  id: string;
  name: string;
  unit: Unit;
  stock: number;
  min_stock: number;
  cost: number;
  active: boolean;
};

export type RecipeItem = { id: string; product_id: string; ingredient_id: string; quantity: number };

export type OrderStatus = "pendiente" | "preparando" | "listo" | "entregado" | "cancelado";

export type OrderItem = {
  id: string;
  quantity: number;
  unit_price: number;
  note: string;
  done: boolean;
  product: { name: string } | null;
};

export type Order = {
  id: string;
  number: number;
  table_label: string;
  note: string;
  status: OrderStatus;
  payment_method: string;
  total: number;
  created_at: string;
  operator: Operator;
  items: OrderItem[];
};

export type StockMovement = {
  id: number;
  delta: number;
  reason: "compra" | "comanda" | "anulacion" | "ajuste";
  note: string;
  created_at: string;
  ingredient: { name: string; unit: Unit } | null;
};

export type TopProduct = { product: string; quantity: number; total: number };
export type PaymentTotal = { payment_method: string; total: number };
