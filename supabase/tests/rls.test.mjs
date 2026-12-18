// Prueba las migraciones y las políticas RLS en un PostgreSQL embebido (PGlite).
// No usa ni necesita tu proyecto de Supabase. Ejecutar: npm run test:rls
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { test, before } from "node:test";
import assert from "node:assert/strict";

const dir = new URL("../migrations/", import.meta.url);
const ADMIN = "00000000-0000-0000-0000-00000000000a";
const ANA = "00000000-0000-0000-0000-00000000000b";
const LUIS = "00000000-0000-0000-0000-00000000000c";
const INTRUSO = "00000000-0000-0000-0000-00000000000d";
const db = new PGlite();
let product, category;

// Ejecuta una consulta como lo haría la API de Supabase para ese usuario.
async function as(uid, sql, params = []) {
  return db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [uid ?? ""]);
    await tx.exec(`set local role ${uid ? "authenticated" : "anon"}`);
    const r = await tx.query(sql, params);
    return { rows: r.rows, count: r.affectedRows };
  });
}
const denied = (p) => assert.rejects(p, /permission denied|row-level security|No tienes permiso|Solo un admin/);
const sell = (uid, amount = 20) =>
  as(uid, "insert into public.sales (product_id, amount, payment_method) values ($1, $2, 'efectivo')", [product, amount]);
const spend = (uid) =>
  as(uid, "insert into public.expenses (category_id, amount, description, spent_on) values ($1, 5, 'Hielo', current_date)", [category]);

before(async () => {
  // Lo mínimo que Supabase ya trae de fábrica, incluidos sus permisos amplios por defecto.
  await db.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on functions to anon, authenticated;
  `);
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(new URL(f, dir), "utf8"));
  await db.query(
    `insert into auth.users (id, email, raw_user_meta_data) values
      ($1, 'admin@test', '{}'), ($2, 'ana@test', '{}'), ($3, 'luis@test', '{}'),
      ($4, 'intruso@test', '{"role":"admin","active":true}')`,
    [ADMIN, ANA, LUIS, INTRUSO],
  );
  await db.query("update public.profiles set role = 'admin', active = true where id = $1", [ADMIN]);
  await db.query("update public.profiles set active = true where id in ($1, $2)", [ANA, LUIS]);
  category = (await db.query("select id from public.expense_categories limit 1")).rows[0].id;
  await as(ADMIN, "insert into public.products (name, price) values ('Menú', 20)");
  product = (await db.query("select id from public.products")).rows[0].id;
  await sell(ANA, 20);
  await sell(LUIS, 30);
  await spend(ANA);
});

test("sin sesión no se accede a nada", async () => {
  for (const t of ["profiles", "products", "sales", "expenses", "expense_categories", "audit_logs"])
    await denied(as(null, `select * from public.${t}`));
  await denied(as(null, "select * from public.daily_totals(current_date, current_date, 'UTC')"));
});

test("una cuenta recién registrada queda inactiva y sin acceso", async () => {
  const me = (await as(INTRUSO, "select role, active from public.profiles")).rows;
  assert.deepEqual(me, [{ role: "cajero", active: false }]);
  for (const t of ["products", "sales", "expenses", "expense_categories", "audit_logs"])
    assert.equal((await as(INTRUSO, `select * from public.${t}`)).rows.length, 0);
  await denied(sell(INTRUSO));
  await denied(spend(INTRUSO));
});

test("el cajero solo ve lo suyo, también en los totales", async () => {
  const rows = (await as(ANA, "select operator_id from public.sales")).rows;
  assert.deepEqual(rows, [{ operator_id: ANA }]);
  assert.equal((await as(LUIS, "select * from public.expenses")).rows.length, 0);
  const sum = "select sum(income) as i, sum(expense) as e from public.daily_totals(current_date - 1, current_date + 1, 'UTC')";
  assert.deepEqual((await as(ANA, sum)).rows, [{ i: "20.00", e: "5.00" }]);
  assert.deepEqual((await as(ADMIN, sum)).rows, [{ i: "50.00", e: "5.00" }]);
});

test("el cajero no edita ni borra ventas o gastos", async () => {
  assert.equal((await as(ANA, "update public.sales set amount = 1 returning id")).rows.length, 0);
  assert.equal((await as(ANA, "delete from public.sales returning id")).rows.length, 0);
  assert.equal((await as(ANA, "update public.expenses set amount = 1 returning id")).rows.length, 0);
  assert.equal((await as(ANA, "delete from public.expenses returning id")).rows.length, 0);
});

test("nadie falsea el operador ni la hora de una venta", async () => {
  await denied(as(ANA, "insert into public.sales (amount, payment_method, operator_id) values (1, 'efectivo', $1)", [LUIS]));
  await denied(as(ANA, "insert into public.sales (amount, payment_method, sold_at) values (1, 'efectivo', '2020-01-01')"));
});

test("el cajero no toca el catálogo ni se asciende", async () => {
  await denied(as(ANA, "insert into public.products (name, price) values ('X', 1)"));
  assert.equal((await as(ANA, "update public.products set price = 0 returning id")).rows.length, 0);
  await denied(as(ANA, "insert into public.expense_categories (name) values ('X')"));
  assert.equal((await as(ANA, "update public.profiles set role = 'admin' returning id")).rows.length, 0);
});

test("el admin gestiona usuarios, pero no su propia fila", async () => {
  assert.equal((await as(ADMIN, "select * from public.profiles")).rows.length, 4);
  const r = await as(ADMIN, "update public.profiles set full_name = 'Z' returning id");
  assert.ok(!r.rows.some((x) => x.id === ADMIN));
  assert.equal(r.rows.length, 3);
});

test("la auditoría registra y no se puede alterar", async () => {
  await sell(ANA, 99);
  await as(ADMIN, "delete from public.sales where amount = 99");
  const logs = (await as(ADMIN, "select action, actor_id from public.audit_logs where table_name = 'sales' order by id desc limit 2")).rows;
  assert.deepEqual(logs, [{ action: "DELETE", actor_id: ADMIN }, { action: "INSERT", actor_id: ANA }]);
  assert.equal((await as(ANA, "select * from public.audit_logs")).rows.length, 0);
  await denied(as(ADMIN, "delete from public.audit_logs"));
  await denied(as(ADMIN, "insert into public.audit_logs (action, table_name, record_id) values ('X', 'x', gen_random_uuid())"));
});

test("los totales usan la zona horaria local", async () => {
  // 03:00 UTC del día 2 todavía es el día 1 en Lima.
  await db.query("insert into public.sales (amount, payment_method, operator_id, sold_at) values (7, 'efectivo', $1, '2024-03-02T03:00:00Z')", [ADMIN]);
  const r = await as(ADMIN, "select day::text, income from public.daily_totals('2024-03-01', '2024-03-02', 'America/Lima')");
  assert.deepEqual(r.rows, [{ day: "2024-03-01", income: "7.00" }, { day: "2024-03-02", income: "0" }]);
});

// Comandas, cocina e inventario ---------------------------------------------------
const stockOf = async (id) => Number((await db.query("select stock from public.ingredients where id = $1", [id])).rows[0].stock);
const order = (uid, items, pay = "efectivo") =>
  as(uid, "select public.create_order($1::jsonb, 'Mesa 1', '', $2) as id", [JSON.stringify(items), pay]).then((r) => r.rows[0].id);

test("solo el admin crea insumos y recetas", async () => {
  await denied(as(ANA, "insert into public.ingredients (name, unit, stock) values ('Papa', 'kg', 10)"));
  await as(ADMIN, "insert into public.ingredients (name, unit, stock, min_stock) values ('Papa', 'kg', 10, 3), ('Pollo', 'unidad', 2, 1)");
  await denied(as(ADMIN, "update public.ingredients set stock = 99"));
  const [papa, pollo] = (await db.query("select id from public.ingredients order by name")).rows.map((r) => r.id);
  await denied(as(ANA, "insert into public.recipe_items (product_id, ingredient_id, quantity) values ($1, $2, 1)", [product, papa]));
  await as(ADMIN, "insert into public.recipe_items (product_id, ingredient_id, quantity) values ($1, $2, 0.5), ($1, $3, 1)", [product, papa, pollo]);
  assert.equal((await as(ANA, "select * from public.recipe_items")).rows.length, 2);
});

test("una comanda descuenta insumos, registra la venta y se puede anular", async () => {
  const [papa, pollo] = (await db.query("select id from public.ingredients order by name")).rows.map((r) => r.id);
  const id = await order(ANA, [{ product_id: product, quantity: 2, note: "sin ají" }], "tarjeta");
  assert.equal(await stockOf(papa), 9);
  assert.equal(await stockOf(pollo), 0);
  const sales = (await as(ANA, "select amount, payment_method from public.sales where order_id = $1", [id])).rows;
  assert.deepEqual(sales, [{ amount: "40.00", payment_method: "tarjeta" }]);
  // Luis ve la comanda (cocina), aunque no sea suya.
  assert.equal((await as(LUIS, "select * from public.orders where id = $1", [id])).rows.length, 1);

  await assert.rejects(order(LUIS, [{ product_id: product, quantity: 1 }]), /No alcanza el inventario: Pollo \(faltan 1 unidad\)/);

  await as(LUIS, "select public.set_order_status($1, 'cancelado')", [id]);
  assert.equal(await stockOf(papa), 10);
  assert.equal(await stockOf(pollo), 2);
  assert.equal((await db.query("select * from public.sales where order_id = $1", [id])).rows.length, 0);
  await assert.rejects(as(ANA, "select public.set_order_status($1, 'listo')", [id]), /ya está cerrada/);
});

test("cocina marca platos y solo el admin anula lo que ya está en preparación", async () => {
  const id = await order(ANA, [{ product_id: product, quantity: 1 }]);
  const item = (await db.query("select id from public.order_items where order_id = $1", [id])).rows[0].id;
  await as(LUIS, "select public.set_order_item_done($1, true)", [item]);
  assert.equal((await db.query("select status from public.orders where id = $1", [id])).rows[0].status, "preparando");
  await assert.rejects(as(ANA, "select public.set_order_status($1, 'cancelado')", [id]), /Solo un admin/);
  await as(ANA, "select public.set_order_status($1, 'entregado')", [id]);
  await denied(as(ANA, "insert into public.orders (payment_method) values ('efectivo')"));
  await denied(as(ANA, "update public.order_items set done = false"));
  await denied(as(INTRUSO, "select public.create_order('[]'::jsonb, '', '', 'efectivo')"));
});

test("una compra suma stock y registra el egreso; el ajuste es de admin", async () => {
  const pollo = (await db.query("select id from public.ingredients where name = 'Pollo'")).rows[0].id;
  const before = await stockOf(pollo);
  await as(ANA, "select public.restock($1, 5, 50, 'Proveedor', current_date)", [pollo]);
  assert.equal(await stockOf(pollo), before + 5);
  const e = (await as(ANA, "select e.amount, c.name from public.expenses e join public.expense_categories c on c.id = e.category_id where e.description like 'Compra de 5 Pollo'")).rows;
  assert.deepEqual(e, [{ amount: "50.00", name: "Insumos" }]);
  await denied(as(ANA, "select public.adjust_stock($1, 0, '')", [pollo]));
  await as(ADMIN, "select public.adjust_stock($1, 3, 'Conteo')", [pollo]);
  assert.equal(await stockOf(pollo), 3);
  const reasons = (await as(ANA, "select reason from public.stock_movements where ingredient_id = $1 order by id", [pollo])).rows.map((r) => r.reason);
  assert.deepEqual(reasons, ["comanda", "anulacion", "comanda", "compra", "ajuste"]);
});

// Cargos Mesero y Cocinero ---------------------------------------------------------
test("el admin asigna cargos de mesero y cocinero", async () => {
  await db.query(
    "insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000e', 'mesero@test'), ('00000000-0000-0000-0000-00000000000f', 'cocinero@test')",
  );
  await as(ADMIN, "update public.profiles set role = 'mesero', active = true where email = 'mesero@test'");
  await as(ADMIN, "update public.profiles set role = 'cocinero', active = true where email = 'cocinero@test'");
  const roles = (await db.query("select role from public.profiles where email in ('mesero@test', 'cocinero@test') order by email")).rows;
  assert.deepEqual(roles, [{ role: "cocinero" }, { role: "mesero" }]);
  // Un cajero no puede dar cargos.
  assert.equal((await as(ANA, "update public.profiles set role = 'mesero' where email = 'luis@test' returning id")).rows.length, 0);
});

test("el mesero toma y entrega comandas; el cocinero las prepara", async () => {
  const MESERO = "00000000-0000-0000-0000-00000000000e";
  const COCINERO = "00000000-0000-0000-0000-00000000000f";
  const id = await order(MESERO, [{ product_id: product, quantity: 1 }]);
  const item = (await db.query("select id from public.order_items where order_id = $1", [id])).rows[0].id;
  // El mesero ve la cocina, pero no marca platos ni cambia la preparación.
  assert.equal((await as(MESERO, "select * from public.orders where id = $1", [id])).rows.length, 1);
  await denied(as(MESERO, "select public.set_order_item_done($1, true)", [item]));
  await assert.rejects(as(MESERO, "select public.set_order_status($1, 'preparando')", [id]), /Solo cocina/);
  // El cocinero prepara, pero no toma comandas, ni entrega, ni anula.
  await denied(order(COCINERO, [{ product_id: product, quantity: 1 }]));
  await as(COCINERO, "select public.set_order_item_done($1, true)", [item]);
  await as(COCINERO, "select public.set_order_status($1, 'listo')", [id]);
  await assert.rejects(as(COCINERO, "select public.set_order_status($1, 'entregado')", [id]), /Solo el mesero/);
  await assert.rejects(as(MESERO, "select public.set_order_status($1, 'cancelado')", [id]), /Solo un admin/);
  await as(MESERO, "select public.set_order_status($1, 'entregado')", [id]);
  assert.equal((await db.query("select status from public.orders where id = $1", [id])).rows[0].status, "entregado");
});

test("mesero y cocinero no tocan caja, compras ni administración", async () => {
  const pollo = (await db.query("select id from public.ingredients where name = 'Pollo'")).rows[0].id;
  for (const uid of ["00000000-0000-0000-0000-00000000000e", "00000000-0000-0000-0000-00000000000f"]) {
    await denied(sell(uid));
    await denied(spend(uid));
    await denied(as(uid, "select public.restock($1, 1, 0, '', current_date)", [pollo]));
    await denied(as(uid, "insert into public.products (name, price) values ('X', 1)"));
    assert.equal((await as(uid, "select * from public.audit_logs")).rows.length, 0);
    assert.equal((await as(uid, "update public.profiles set role = 'admin' returning id")).rows.length, 0);
  }
  // El cajero sigue registrando ventas como antes.
  await sell(ANA, 1);
});
