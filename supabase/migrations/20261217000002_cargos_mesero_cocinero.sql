-- Yalazas: cargos Mesero y Cocinero.
--
--   cargo      puede
--   admin      todo
--   cajero     comandas, cocina, compras de insumos, ingresos y egresos (como hasta ahora)
--   mesero     tomar comandas, ver cocina, entregar y anular comandas pendientes
--   cocinero   cocina: marcar platos, empezar y terminar comandas
--
-- Los nuevos valores del enum no se usan como literal en este archivo: los permisos
-- comparan el cargo como texto, así la migración corre de una vez en el SQL Editor.

alter type public.app_role add value if not exists 'mesero';
alter type public.app_role add value if not exists 'cocinero';

-- Cargo del usuario actual, solo si su cuenta está activa.
create function private.has_role(variadic p_roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select role::text = any (p_roles) from public.profiles
    where id = (select auth.uid()) and active
  ), false);
$$;
revoke all on function private.has_role(text[]) from public;
grant execute on function private.has_role(text[]) to authenticated;

-- Ingresos y egresos manuales: solo caja y admin.
drop policy "activos registran ventas" on public.sales;
create policy "caja registra ventas" on public.sales for insert to authenticated
  with check (operator_id = (select auth.uid()) and (select private.has_role('admin', 'cajero')));
drop policy "activos registran gastos" on public.expenses;
create policy "caja registra gastos" on public.expenses for insert to authenticated
  with check (operator_id = (select auth.uid()) and (select private.has_role('admin', 'cajero')));

create or replace function public.create_order(p_items jsonb, p_table text, p_note text, p_payment public.payment_method)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
  v_missing text;
begin
  if not private.has_role('admin', 'cajero', 'mesero') then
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

create or replace function public.set_order_status(p_order uuid, p_status public.order_status)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_order public.orders;
begin
  if not private.is_active() then
    raise exception 'No tienes permiso para hacer esto.' using errcode = '42501';
  end if;
  -- Cocina avanza la preparación; mesero entrega y anula; cajero y admin hacen todo.
  if p_status in ('preparando', 'listo') and not private.has_role('admin', 'cajero', 'cocinero') then
    raise exception 'Solo cocina puede cambiar la comanda a ese estado.' using errcode = '42501';
  end if;
  if p_status in ('entregado', 'cancelado') and not private.has_role('admin', 'cajero', 'mesero') then
    raise exception 'Solo el mesero o la caja pueden entregar o anular una comanda.' using errcode = '42501';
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

create or replace function public.set_order_item_done(p_item uuid, p_done boolean)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_order uuid;
begin
  if not private.has_role('admin', 'cajero', 'cocinero') then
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

create or replace function public.restock(p_ingredient uuid, p_quantity numeric, p_cost numeric, p_note text, p_day date)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_category uuid;
begin
  if not private.has_role('admin', 'cajero') then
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
