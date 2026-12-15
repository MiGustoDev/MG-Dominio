-- Ejecutar en Supabase -> SQL Editor

CREATE TABLE IF NOT EXISTS public.dashboard_records (
  id TEXT PRIMARY KEY NOT NULL,
  store TEXT NOT NULL,
  month TEXT NOT NULL,
  week TEXT NOT NULL,
  section TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_dashboard_record_scope
  ON public.dashboard_records (store, month, week, section);

CREATE TABLE IF NOT EXISTS public.product_prices (
  id TEXT PRIMARY KEY NOT NULL,
  product_key TEXT NOT NULL,
  product_name TEXT NOT NULL,
  price_type TEXT NOT NULL,
  calculation_type TEXT NOT NULL,
  base_price DOUBLE PRECISION NOT NULL DEFAULT 0,
  presentation_quantity DOUBLE PRECISION NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_product_price_key_type
  ON public.product_prices (product_key, price_type);

-- Permitir lectura y escritura con la publishable/anon key (si luego agregás Auth, reemplazá estas políticas)
ALTER TABLE public.dashboard_records DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_prices DISABLE ROW LEVEL SECURITY;
