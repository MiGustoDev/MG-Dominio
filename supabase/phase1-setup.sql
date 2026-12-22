-- Fase 1: Tablas iniciales + Supabase Storage (bucket privado para PDFs) + RLS por rol y tienda
-- Ejecutar en Supabase Dashboard -> SQL Editor sobre el proyecto MG Dominio (beogofrltvvmegfzotrp)

-- 0. Crear tablas si todavia no existen
create table if not exists public.dashboard_records (
  id text primary key,
  store text not null,
  month text not null,
  week text not null,
  section text not null,
  data text not null,
  updated_at text not null,
  constraint dashboard_records_scope_unique unique (store, month, week, section)
);

create table if not exists public.product_prices (
  id text primary key,
  product_key text not null,
  product_name text not null,
  price_type text not null,
  calculation_type text not null,
  base_price double precision not null default 0,
  presentation_quantity double precision not null default 0,
  updated_at text not null,
  constraint product_prices_key_type_unique unique (product_key, price_type)
);

-- 1. Crear bucket privado para reportes PDF (Mantenimiento y Auditorias)
insert into storage.buckets (id, name, public)
values ('reportes-pdf', 'reportes-pdf', false)
on conflict (id) do nothing;

-- 2. Funciones auxiliares de rol y tienda segun email autenticado
create or replace function public.mg_is_admin()
returns boolean
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) in (
    'admin@migusto.com.ar',
    'mariasalazar@migusto.com.ar',
    'lidyatello@migusto.com.ar'
  );
$$;

create or replace function public.mg_user_store()
returns text
language sql
stable
as $$
  select case lower(coalesce(auth.jwt() ->> 'email', ''))
    when 'sashaalfini@migusto.com.ar' then 'vc'
    when 'martinsastre@migusto.com.ar' then 'vl'
    when 'selenehernandez@migusto.com.ar' then 'canitas'
    else null
  end;
$$;

-- 3. Politicas de Storage para reportes-pdf (admins: todo; supervisores: solo su tienda)
drop policy if exists "Authenticated read reportes-pdf" on storage.objects;
drop policy if exists "Authenticated insert reportes-pdf" on storage.objects;
drop policy if exists "Authenticated update reportes-pdf" on storage.objects;
drop policy if exists "Authenticated delete reportes-pdf" on storage.objects;

create policy "Authenticated read reportes-pdf"
on storage.objects for select
to authenticated
using (
  bucket_id = 'reportes-pdf'
  and (public.mg_is_admin() or split_part(name, '/', 1) = public.mg_user_store())
);

create policy "Authenticated insert reportes-pdf"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'reportes-pdf'
  and (public.mg_is_admin() or split_part(name, '/', 1) = public.mg_user_store())
);

create policy "Authenticated update reportes-pdf"
on storage.objects for update
to authenticated
using (
  bucket_id = 'reportes-pdf'
  and (public.mg_is_admin() or split_part(name, '/', 1) = public.mg_user_store())
)
with check (
  bucket_id = 'reportes-pdf'
  and (public.mg_is_admin() or split_part(name, '/', 1) = public.mg_user_store())
);

create policy "Authenticated delete reportes-pdf"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'reportes-pdf'
  and (public.mg_is_admin() or split_part(name, '/', 1) = public.mg_user_store())
);

-- 4. Habilitar RLS en tablas del tablero
alter table public.dashboard_records enable row level security;
alter table public.product_prices enable row level security;

-- 5. Limpiar politicas previas
drop policy if exists "Allow anon all" on public.dashboard_records;
drop policy if exists "Allow anon all" on public.product_prices;
drop policy if exists "Authenticated all dashboard_records" on public.dashboard_records;
drop policy if exists "Authenticated all product_prices" on public.product_prices;
drop policy if exists "Authenticated read product_prices" on public.product_prices;
drop policy if exists "Admin write product_prices" on public.product_prices;

-- 6. dashboard_records: admins ven/editan todo; supervisores solo su tienda
create policy "Authenticated all dashboard_records"
on public.dashboard_records for all
to authenticated
using (public.mg_is_admin() or store = public.mg_user_store())
with check (public.mg_is_admin() or store = public.mg_user_store());

-- 7. product_prices: todos los autenticados leen para calcular costos; solo admins editan
create policy "Authenticated read product_prices"
on public.product_prices for select
to authenticated
using (true);

create policy "Admin write product_prices"
on public.product_prices for all
to authenticated
using (public.mg_is_admin())
with check (public.mg_is_admin());
