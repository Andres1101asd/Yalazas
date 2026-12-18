-- Yalazas: comandas, cocina, inventario de insumos y recetas.
--
-- Cada plato de la carta (products) puede tener una receta: los insumos que
-- gasta una porción. Al enviar una comanda se descuentan esos insumos del
-- inventario y se registran las ventas, todo en una sola transacción. Si se
-- anula la comanda, el stock vuelve y las ventas se borran.
--
--                      cajero activo                 admin
--   ingredients        leer, registrar compras       crear, editar, ajustar stock
--   recipe_items       leer                          crear, editar, borrar
--   orders/items       leer, crear, cambiar estado   lo mismo y anular en cocina
--   stock_movements    leer                          leer

create type public.order_status as enum ('pendiente', 'preparando', 'listo', 'entregado', 'cancelado');

create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 1 and 80),
  unit text not null default 'unidad' check (unit in ('unidad', 'kg', 'g', 'l', 'ml', 'porcion')),
  stock numeric(12, 3) not null default 0 check (stock >= 0),
  min_stock numeric(12, 3) not null default 0 check (min_stock >= 0),
  cost numeric(10, 2) not null default 0 check (cost >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.recipe_items (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  ingredient_id uuid not null references public.ingredients (id) on delete restrict,
  quantity numeric(12, 3) not null check (quantity > 0),
  unique (product_id, ingredient_id)
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity unique,
  table_label text not null default '' check (length(table_label) <= 40),
  note text not null default '' check (length(note) <= 300),
  status public.order_status not null default 'pendiente',
  payment_method public.payment_method not null,
  total numeric(10, 2) not null default 0,
  operator_id uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  quantity integer not null check (quantity between 1 and 100),
  unit_price numeric(10, 2) not null,
  note text not null default '' check (length(note) <= 200),
  done boolean not null default false
);

create table public.stock_movements (
  id bigint generated always as identity primary key,
  ingredient_id uuid not null references public.ingredients (id) on delete cascade,
  delta numeric(12, 3) not null,
  reason text not null check (reason in ('compra', 'comanda', 'anulacion', 'ajuste')),
  order_id uuid references public.orders (id) on delete set null,
  note text not null default '',
  operator_id uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- Solo la escribe create_order: los permisos de insert de sales son por columnas.
alter table public.sales add column order_id uuid references public.orders (id) on delete set null;

create index recipe_items_product_idx on public.recipe_items (product_id);
create index orders_status_idx on public.orders (status, created_at);
create index orders_created_at_idx on public.orders (created_at desc);
create index order_items_order_idx on public.order_items (order_id);
create index stock_movements_ingredient_idx on public.stock_movements (ingredient_id, created_at desc);
create index stock_movements_order_idx on public.stock_movements (order_id);
create index sales_order_idx on public.sales (order_id);

create trigger audit_ingredients after insert or update or delete on public.ingredients
  for each row execute function private.log_change();
create trigger audit_recipe_items after insert or update or delete on public.recipe_items
  for each row execute function private.log_change();
create trigger audit_orders after insert or update or delete on public.orders
  for each row execute function private.log_change();

-- Comandas ---------------------------------------------------------------------
-- Las líneas llegan como [{"product_id": "...", "quantity": 2, "note": "sin ají"}].
create function private.order_lines(p_items jsonb)
returns table (product_id uuid, quantity integer, note text)
language sql immutable set search_path = '' as $$
  select (e ->> 'product_id')::uuid, (e ->> 'quantity')::integer, left(trim(coalesce(e ->> 'note', '')), 200)
  from jsonb_array_elements(p_items) as e;
$$;

create function public.create_order(p_items jsonb, p_table text, p_note text, p_payment public.payment_method)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_missing text;
begin
  if not private.is_active() then
    raise exception 'No tienes permiso para hacer esto.' using errcode = '42501';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La comanda está vacía.';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'La comanda tiene demasiados platos.';
  end if;
  if exists (select 1 from private.order_lines(p_items) l where l.quantity is null or l.quantity not between 1 and 100) then
    raise exception 'Cada plato debe tener una cantidad entre 1 y 100.';
  end if;
  if exists (
    select 1 from private.order_lines(p_items) l
    left join public.products p on p.id = l.product_id and p.active
    where p.id is null
  ) then
    raise exception 'Uno de los platos ya no está disponible.';
  end if;

  -- Bloquea los insumos implicados para que dos comandas no gasten el mismo stock.
  perform 1 from public.ingredients
  where id in (
    select r.ingredient_id from public.recipe_items r
    join private.order_lines(p_items) l on l.product_id = r.product_id
  )
  order by id for update;

  select string_agg(format('%s (faltan %s %s)', g.name, trim_scale(n.need - g.stock), g.unit), ', ' order by g.name)
  into v_missing
  from (
    select r.ingredient_id, sum(r.quantity * l.quantity) as need
    from public.recipe_items r join private.order_lines(p_items) l on l.product_id = r.product_id
    group by r.ingredient_id
  ) n
  join public.ingredients g on g.id = n.ingredient_id
  where g.stock < n.need;
  if v_missing is not null then
    raise exception 'No alcanza el inventario: %.', v_missing;
  end if;

  insert into public.orders (table_label, note, payment_method, total)
  select left(trim(coalesce(p_table, '')), 40), left(trim(coalesce(p_note, '')), 300), p_payment,
    sum(p.price * l.quantity)
  from private.order_lines(p_items) l join public.products p on p.id = l.product_id
  returning * into v_order;

  insert into public.order_items (order_id, product_id, quantity, unit_price, note)
  select v_order.id, l.product_id, l.quantity, p.price, l.note
  from private.order_lines(p_items) l join public.products p on p.id = l.product_id;

  with need as (
    select r.ingredient_id, sum(r.quantity * l.quantity) as qty
    from public.recipe_items r join private.order_lines(p_items) l on l.product_id = r.product_id
    group by r.ingredient_id
  ), moved as (
    update public.ingredients g set stock = g.stock - need.qty
    from need where g.id = need.ingredient_id
    returning g.id, need.qty
  )
  insert into public.stock_movements (ingredient_id, delta, reason, order_id)
  select id, -qty, 'comanda', v_order.id from moved;

  insert into public.sales (product_id, quantity, amount, payment_method, note, order_id)
  select l.product_id, l.quantity, p.price * l.quantity, p_payment, format('Comanda #%s', v_order.number), v_order.id
  from private.order_lines(p_items) l join public.products p on p.id = l.product_id
  where p.price * l.quantity > 0;

  return v_order.id;
end;
$$;

create function public.set_order_status(p_order uuid, p_status public.order_status)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  if not private.is_active() then
    raise exception 'No tienes permiso para hacer esto.' using errcode = '42501';
  end if;
  select * into v_order from public.orders where id = p_order for update;
  if not found then
    raise exception 'La comanda no existe.';
  end if;
  if v_order.status in ('entregado', 'cancelado') then
    raise exception 'La comanda #% ya está cerrada.', v_order.number;
  end if;

  if p_status = 'cancelado' then
    if v_order.status <> 'pendiente' and not private.is_admin() then
      raise exception 'Solo un admin puede anular una comanda que ya está en cocina.';
    end if;
    -- Devuelve exactamente lo que se descontó, aunque la receta haya cambiado.
    with back as (
      select ingredient_id, -sum(delta) as qty
      from public.stock_movements where order_id = p_order
      group by ingredient_id having sum(delta) <> 0
    ), moved as (
      update public.ingredients g set stock = g.stock + back.qty
      from back where g.id = back.ingredient_id
      returning g.id, back.qty
    )
    insert into public.stock_movements (ingredient_id, delta, reason, order_id)
    select id, qty, 'anulacion', p_order from moved;
    delete from public.sales where order_id = p_order;
  end if;

  update public.orders set status = p_status, updated_at = now() where id = p_order;
end;
$$;

create function public.set_order_item_done(p_item uuid, p_done boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_order uuid;
begin
  if not private.is_active() then
    raise exception 'No tienes permiso para hacer esto.' using errcode = '42501';
  end if;
  update public.order_items i set done = p_done
  from public.orders o
  where i.id = p_item and o.id = i.order_id and o.status in ('pendiente', 'preparando', 'listo')
  returning o.id into v_order;
  if v_order is null then
    raise exception 'Ese plato no está en una comanda abierta.';
  end if;
  -- Marcar el primer plato pasa la comanda a "en preparación".
  update public.orders set status = 'preparando', updated_at = now()
  where id = v_order and status = 'pendiente' and p_done;
end;
$$;

-- Inventario -------------------------------------------------------------------
-- Una compra suma stock y, si se indica el costo, registra el egreso en "Insumos".
create function public.restock(p_ingredient uuid, p_quantity numeric, p_cost numeric, p_note text, p_day date)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_category uuid;
begin
  if not private.is_active() then
    raise exception 'No tienes permiso para hacer esto.' using errcode = '42501';
  end if;
  if p_quantity is null or p_quantity <= 0 then
    raise exception 'La cantidad debe ser mayor que cero.';
  end if;
  if p_cost is not null and p_cost < 0 then
    raise exception 'El costo no puede ser negativo.';
  end if;
  update public.ingredients set stock = stock + p_quantity
  where id = p_ingredient and active
  returning name into v_name;
  if v_name is null then
    raise exception 'Ese insumo no existe o está inactivo.';
  end if;
  insert into public.stock_movements (ingredient_id, delta, reason, note)
  values (p_ingredient, p_quantity, 'compra', left(trim(coalesce(p_note, '')), 200));

  if coalesce(p_cost, 0) > 0 then
    select id into v_category from public.expense_categories
    where active order by (name = 'Insumos') desc, name limit 1;
    if v_category is null then
      raise exception 'Crea una categoría de egresos activa para registrar el costo.';
    end if;
    insert into public.expenses (category_id, amount, description, spent_on)
    values (v_category, p_cost, left(format('Compra de %s %s', trim_scale(p_quantity), v_name), 300), coalesce(p_day, current_date));
  end if;
end;
$$;

create function public.adjust_stock(p_ingredient uuid, p_stock numeric, p_note text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_old numeric;
begin
  if not private.is_admin() then
    raise exception 'Solo un admin puede corregir el stock.' using errcode = '42501';
  end if;
  if p_stock is null or p_stock < 0 then
    raise exception 'El stock no puede ser negativo.';
  end if;
  select stock into v_old from public.ingredients where id = p_ingredient for update;
  if v_old is null then
    raise exception 'Ese insumo no existe.';
  end if;
  if v_old = p_stock then
    return;
  end if;
  update public.ingredients set stock = p_stock where id = p_ingredient;
  insert into public.stock_movements (ingredient_id, delta, reason, note)
  values (p_ingredient, p_stock - v_old, 'ajuste', left(trim(coalesce(p_note, '')), 200));
end;
$$;

-- Panel ------------------------------------------------------------------------
create function public.top_products(p_from date, p_to date, p_tz text)
returns table (product text, quantity bigint, total numeric)
language sql stable security invoker set search_path = '' as $$
  select coalesce(p.name, 'Monto libre'), sum(s.quantity), sum(s.amount)
  from public.sales s left join public.products p on p.id = s.product_id
  where s.sold_at >= (p_from::timestamp at time zone p_tz)
    and s.sold_at < ((p_to + 1)::timestamp at time zone p_tz)
  group by 1
  order by 3 desc
  limit 6;
$$;

create function public.sales_by_payment(p_from date, p_to date, p_tz text)
returns table (payment_method public.payment_method, total numeric)
language sql stable security invoker set search_path = '' as $$
  select s.payment_method, sum(s.amount)
  from public.sales s
  where s.sold_at >= (p_from::timestamp at time zone p_tz)
    and s.sold_at < ((p_to + 1)::timestamp at time zone p_tz)
  group by 1
  order by 2 desc;
$$;

-- Permisos ---------------------------------------------------------------------
alter table public.ingredients enable row level security;
alter table public.recipe_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.stock_movements enable row level security;

revoke all on public.ingredients, public.recipe_items, public.orders, public.order_items,
  public.stock_movements from anon, authenticated;
grant select on public.ingredients, public.recipe_items, public.orders, public.order_items,
  public.stock_movements to authenticated;

-- El stock solo cambia por comandas, compras o ajustes, que dejan movimiento.
grant insert (name, unit, stock, min_stock, cost, active), update (name, unit, min_stock, cost, active)
  on public.ingredients to authenticated;
grant insert (product_id, ingredient_id, quantity), update (quantity), delete
  on public.recipe_items to authenticated;

revoke all on function private.order_lines(jsonb) from public;

revoke all on function public.create_order(jsonb, text, text, public.payment_method) from public, anon;
revoke all on function public.set_order_status(uuid, public.order_status) from public, anon;
revoke all on function public.set_order_item_done(uuid, boolean) from public, anon;
revoke all on function public.restock(uuid, numeric, numeric, text, date) from public, anon;
revoke all on function public.adjust_stock(uuid, numeric, text) from public, anon;
revoke all on function public.top_products(date, date, text) from public, anon;
revoke all on function public.sales_by_payment(date, date, text) from public, anon;
grant execute on function public.create_order(jsonb, text, text, public.payment_method) to authenticated;
grant execute on function public.set_order_status(uuid, public.order_status) to authenticated;
grant execute on function public.set_order_item_done(uuid, boolean) to authenticated;
grant execute on function public.restock(uuid, numeric, numeric, text, date) to authenticated;
grant execute on function public.adjust_stock(uuid, numeric, text) to authenticated;
grant execute on function public.top_products(date, date, text) to authenticated;
grant execute on function public.sales_by_payment(date, date, text) to authenticated;

create policy "activos leen insumos" on public.ingredients for select to authenticated
  using ((select private.is_active()));
create policy "admin crea insumos" on public.ingredients for insert to authenticated
  with check ((select private.is_admin()));
create policy "admin edita insumos" on public.ingredients for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "activos leen recetas" on public.recipe_items for select to authenticated
  using ((select private.is_active()));
create policy "admin crea recetas" on public.recipe_items for insert to authenticated
  with check ((select private.is_admin()));
create policy "admin edita recetas" on public.recipe_items for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admin borra recetas" on public.recipe_items for delete to authenticated
  using ((select private.is_admin()));

-- Cocina necesita ver todas las comandas, no solo las propias.
create policy "activos leen comandas" on public.orders for select to authenticated
  using ((select private.is_active()));
create policy "activos leen platos de comandas" on public.order_items for select to authenticated
  using ((select private.is_active()));
create policy "activos leen movimientos" on public.stock_movements for select to authenticated
  using ((select private.is_active()));
