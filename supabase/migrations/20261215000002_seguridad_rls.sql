-- Yalazas: permisos y Row Level Security.
--
--                      cajero activo           admin
--   products           leer                    leer, crear, editar
--   expense_categories leer                    leer, crear, editar
--   sales              leer/crear las suyas    todo
--   expenses           leer/crear los suyos    todo
--   profiles           leer el suyo            leer todos, editar los ajenos
--   audit_logs         nada                    leer
--
-- Los usuarios sin sesión y las cuentas inactivas no acceden a nada
-- (una cuenta inactiva solo puede leer su propio perfil).

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.expense_categories enable row level security;
alter table public.sales enable row level security;
alter table public.expenses enable row level security;
alter table public.audit_logs enable row level security;

-- Permisos base: se parte de cero y se concede solo lo necesario.
revoke all on public.profiles, public.products, public.expense_categories,
  public.sales, public.expenses, public.audit_logs from anon, authenticated;

grant select on public.profiles, public.products, public.expense_categories,
  public.sales, public.expenses, public.audit_logs to authenticated;

-- Por columnas: nadie puede falsear el operador ni la hora de una venta nueva.
grant update (full_name, role, active) on public.profiles to authenticated;
grant insert (name, category, price, active), update (name, category, price, active)
  on public.products to authenticated;
grant insert (name, active), update (name, active)
  on public.expense_categories to authenticated;
grant insert (product_id, quantity, amount, payment_method, note),
  update (product_id, quantity, amount, payment_method, note, sold_at), delete
  on public.sales to authenticated;
grant insert (category_id, amount, description, spent_on),
  update (category_id, amount, description, spent_on), delete
  on public.expenses to authenticated;

revoke all on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on function private.is_active(), private.is_admin() to authenticated;

revoke all on function public.daily_totals(date, date, text) from public, anon;
revoke all on function public.expenses_by_category(date, date) from public, anon;
grant execute on function public.daily_totals(date, date, text) to authenticated;
grant execute on function public.expenses_by_category(date, date) to authenticated;

-- profiles: un admin no puede cambiar su propia fila, para no quedarse fuera.
create policy "perfil propio o admin" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_admin()));
create policy "admin edita perfiles ajenos" on public.profiles for update to authenticated
  using ((select private.is_admin()) and id <> (select auth.uid()))
  with check ((select private.is_admin()) and id <> (select auth.uid()));

-- products y expense_categories: se desactivan, no se borran.
create policy "activos leen productos" on public.products for select to authenticated
  using ((select private.is_active()));
create policy "admin crea productos" on public.products for insert to authenticated
  with check ((select private.is_admin()));
create policy "admin edita productos" on public.products for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

create policy "activos leen categorias" on public.expense_categories for select to authenticated
  using ((select private.is_active()));
create policy "admin crea categorias" on public.expense_categories for insert to authenticated
  with check ((select private.is_admin()));
create policy "admin edita categorias" on public.expense_categories for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));

-- sales
create policy "ventas propias o admin" on public.sales for select to authenticated
  using ((select private.is_admin())
    or (operator_id = (select auth.uid()) and (select private.is_active())));
create policy "activos registran ventas" on public.sales for insert to authenticated
  with check (operator_id = (select auth.uid()) and (select private.is_active()));
create policy "admin edita ventas" on public.sales for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admin borra ventas" on public.sales for delete to authenticated
  using ((select private.is_admin()));

-- expenses
create policy "gastos propios o admin" on public.expenses for select to authenticated
  using ((select private.is_admin())
    or (operator_id = (select auth.uid()) and (select private.is_active())));
create policy "activos registran gastos" on public.expenses for insert to authenticated
  with check (operator_id = (select auth.uid()) and (select private.is_active()));
create policy "admin edita gastos" on public.expenses for update to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy "admin borra gastos" on public.expenses for delete to authenticated
  using ((select private.is_admin()));

-- audit_logs: solo lectura para admin; escriben únicamente los triggers.
create policy "admin lee auditoria" on public.audit_logs for select to authenticated
  using ((select private.is_admin()));
