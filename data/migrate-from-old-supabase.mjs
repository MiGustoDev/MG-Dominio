import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

const OLD_URL = "https://dkikvzufslilsiqjbtbd.supabase.co";
const OLD_KEY = "sb_publishable_wM7GcBCpFpCWav_q7aQszA_jSUmr4V1";

const dataDir = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.dirname(dataDir);

async function loadEnvLocal() {
  const envPath = path.join(rootDir, ".env.local");
  const content = await readFile(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

await loadEnvLocal();

const newUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const newKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const email = process.argv[2] || process.env.SUPABASE_USER_EMAIL;
const password = process.argv[3] || process.env.SUPABASE_USER_PASSWORD;

if (!newUrl || !newKey) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local");
  process.exit(1);
}
if (!email || !password) {
  console.error("Uso: node data/migrate-from-old-supabase.mjs <email-admin> <password>");
  process.exit(1);
}

const oldSb = createClient(OLD_URL, OLD_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const newSb = createClient(newUrl, newKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { error: authError } = await newSb.auth.signInWithPassword({ email, password });
if (authError) {
  console.error("Error de login en el Supabase nuevo:", authError.message);
  process.exit(1);
}

console.log("Leyendo registros desde Supabase de producción...");
const { data: records, error: recReadErr } = await oldSb
  .from("dashboard_records")
  .select("id, store, month, week, section, data, updated_at");

if (recReadErr) {
  console.error("Error leyendo dashboard_records:", recReadErr.message);
  process.exit(1);
}

console.log(`Encontrados ${records.length} registros en dashboard_records. Copiando...`);
let okCount = 0;
for (const row of records) {
  const { error } = await newSb
    .from("dashboard_records")
    .upsert(row, { onConflict: "store,month,week,section" });
  if (error) {
    console.error(`Error copiando ${row.id}:`, error.message);
    process.exit(1);
  }
  okCount += 1;
}

const { data: prices, error: priceReadErr } = await oldSb
  .from("product_prices")
  .select("id, product_key, product_name, price_type, calculation_type, base_price, presentation_quantity, updated_at");

if (priceReadErr) {
  console.error("Error leyendo product_prices:", priceReadErr.message);
  process.exit(1);
}

console.log(`Encontrados ${prices.length} precios en product_prices. Copiando...`);
const { error: priceWriteErr } = await newSb
  .from("product_prices")
  .upsert(prices, { onConflict: "product_key,price_type" });

if (priceWriteErr) {
  console.error("Error copiando product_prices:", priceWriteErr.message);
  process.exit(1);
}

console.log(`Migración completa: ${okCount} registros del tablero y ${prices.length} precios copiados.`);
