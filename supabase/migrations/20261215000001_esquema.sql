-- Yalazas: tablas, funciones auxiliares y auditoría.

create type public.app_role as enum ('admin', 'cajero');
create type public.payment_method as enum ('efectivo', 'tarjeta', 'transferencia', 'billetera', 'otro');

-- Perfiles -------------------------------------------------------------------
-- Las cuentas nuevas nacen como cajero e INACTIVAS: aunque alguien se registre
-- por su cuenta, no ve ni escribe nada hasta que un admin la active.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default '',
  role public.app_role not null default 'cajero',
  active boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 120),
  category text not null default '' check (length(category) <= 60),
  price numeric(10, 2) not null check (price >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 1 and 60),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.sales (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products (id) on delete restrict,
  quantity integer not null default 1 check (quantity between 1 and 10000),
  amount numeric(10, 2) not null check (amount > 0),
  payment_method public.payment_method not null,
  note text not null default '' check (length(note) <= 300),
  operator_id uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  sold_at timestamptz not null default now()
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.expense_categories (id) on delete restrict,
  amount numeric(10, 2) not null check (amount > 0),
  description text not null check (length(trim(description)) between 1 and 300),
  spent_on date not null,
  operator_id uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

-- Sin claves foráneas a propósito: el registro sobrevive a lo que describe.
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null,
  table_name text not null,
  record_id uuid not null,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz not null default now()
);

create index sales_sold_at_idx on public.sales (sold_at desc);
create index sales_operator_idx on public.sales (operator_id, sold_at desc);
create index sales_product_idx on public.sales (product_id);
create index expenses_spent_on_idx on public.expenses (spent_on desc);
create index expenses_operator_idx on public.expenses (operator_id, spent_on desc);
create index expenses_category_idx on public.expenses (category_id);
create index audit_logs_created_at_idx on public.audit_logs (created_at desc);

-- Funciones auxiliares ---------------------------------------------------------
-- Viven en un esquema que la API de Supabase no expone. Son SECURITY DEFINER
-- para poder leer profiles dentro de las políticas sin recursión.
create schema private;
revoke all on schema private from public;

create function private.is_active() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles where id = (select auth.uid()) and active
  );
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where id = (select auth.uid()) and active and role = 'admin'
  );
$$;

-- El rol nunca se toma de los metadatos: el propio usuario puede modificarlos.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.log_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_logs (actor_id, action, table_name, record_id, old_data, new_data)
  values (
    auth.uid(),
    tg_op,
    tg_table_name,
    case when tg_op = 'DELETE' then old.id else new.id end,
    case when tg_op = 'INSERT' then null else to_jsonb(old) end,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );
  return null;
end;
$$;

create trigger audit_profiles after insert or update or delete on public.profiles
  for each row execute function private.log_change();
create trigger audit_products after insert or update or delete on public.products
  for each row execute function private.log_change();
create trigger audit_expense_categories after insert or update or delete on public.expense_categories
  for each row execute function private.log_change();
create trigger audit_sales after insert or update or delete on public.sales
  for each row execute function private.log_change();
create trigger audit_expenses after insert or update or delete on public.expenses
  for each row execute function private.log_change();

-- Totales del panel --------------------------------------------------------------
-- SECURITY INVOKER: respetan RLS, así que un cajero solo suma lo suyo.
create function public.daily_totals(p_from date, p_to date, p_tz text)
returns table (day date, income numeric, expense numeric)
language sql stable security invoker set search_path = '' as $$
  with s as (
    select (sold_at at time zone p_tz)::date as d, sum(amount) as total
    from public.sales
    where sold_at >= (p_from::timestamp at time zone p_tz)
      and sold_at < ((p_to + 1)::timestamp at time zone p_tz)
    group by 1
  ), e as (
    select spent_on as d, sum(amount) as total
    from public.expenses
    where spent_on between p_from and p_to
    group by 1
  )
  select g.d::date, coalesce(s.total, 0), coalesce(e.total, 0)
  from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') as g (d)
  left join s on s.d = g.d::date
  left join e on e.d = g.d::date
  order by 1;
$$;

create function public.expenses_by_category(p_from date, p_to date)
returns table (category text, total numeric)
language sql stable security invoker set search_path = '' as $$
  select c.name, sum(x.amount)
  from public.expenses x
  join public.expense_categories c on c.id = x.category_id
  where x.spent_on between p_from and p_to
  group by c.name
  order by 2 desc;
$$;

insert into public.expense_categories (name) values
  ('Insumos'), ('Bebidas'), ('Sueldos'), ('Alquiler'), ('Servicios'), ('Mantenimiento'), ('Otros');
