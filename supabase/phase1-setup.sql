-- Fase 1: Supabase Storage (bucket privado para PDFs) + RLS para usuarios autenticados
-- Ejecutar en Supabase Dashboard -> SQL Editor sobre el proyecto dkikvzufslilsiqjbtbd

-- 1. Crear bucket privado para reportes PDF (Mantenimiento y Auditorias)
insert into storage.buckets (id, name, public)
values ('reportes-pdf', 'reportes-pdf', false)
on conflict (id) do nothing;

-- 2. Politicas de Storage para usuarios autenticados
drop policy if exists "Authenticated read reportes-pdf" on storage.objects;
create policy "Authenticated read reportes-pdf"
on storage.objects for select
to authenticated
using (bucket_id = 'reportes-pdf');

drop policy if exists "Authenticated insert reportes-pdf" on storage.objects;
create policy "Authenticated insert reportes-pdf"
on storage.objects for insert
to authenticated
with check (bucket_id = 'reportes-pdf');

drop policy if exists "Authenticated update reportes-pdf" on storage.objects;
create policy "Authenticated update reportes-pdf"
on storage.objects for update
to authenticated
using (bucket_id = 'reportes-pdf')
with check (bucket_id = 'reportes-pdf');

drop policy if exists "Authenticated delete reportes-pdf" on storage.objects;
create policy "Authenticated delete reportes-pdf"
on storage.objects for delete
to authenticated
using (bucket_id = 'reportes-pdf');

-- 3. Habilitar RLS en tablas del tablero
alter table public.dashboard_records enable row level security;
alter table public.product_prices enable row level security;

-- 4. Limpiar politicas anonimas previas si existieran
drop policy if exists "Allow anon all" on public.dashboard_records;
drop policy if exists "Allow anon all" on public.product_prices;
drop policy if exists "Authenticated all dashboard_records" on public.dashboard_records;
drop policy if exists "Authenticated all product_prices" on public.product_prices;

-- 5. Permitir lectura/escritura solo a usuarios autenticados
create policy "Authenticated all dashboard_records"
on public.dashboard_records for all
to authenticated
using (true)
with check (true);

create policy "Authenticated all product_prices"
on public.product_prices for all
to authenticated
using (true)
with check (true);
