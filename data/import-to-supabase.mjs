import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";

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

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const email = process.argv[2] || process.env.SUPABASE_USER_EMAIL;
const password = process.argv[3] || process.env.SUPABASE_USER_PASSWORD;

if (!url || !key) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local");
  process.exit(1);
}
if (!email || !password) {
  console.error("Uso: node data/import-to-supabase.mjs <email> <password>");
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
if (authError) {
  console.error("Error de login en Supabase:", authError.message);
  process.exit(1);
}

const files = (await readdir(dataDir))
  .filter((name) => /^(vc|vl|canitas)-\d{4}-\d{2}\.json$/.test(name))
  .sort();

let importedRecords = 0;
for (const file of files) {
  const payload = JSON.parse(await readFile(path.join(dataDir, file), "utf8"));
  const rows = (payload.records ?? []).map((r) => ({
    id: [r.store, r.month, r.week, r.section].join("::"),
    store: r.store,
    month: r.month,
    week: r.week,
    section: r.section,
    data: r.data,
    updated_at: r.updatedAt,
  }));
  for (const row of rows) {
    const { error } = await supabase
      .from("dashboard_records")
      .upsert(row, { onConflict: "store,month,week,section" });
    if (error) {
      console.error(`Error importando ${row.id} (${file}):`, error.message);
      process.exit(1);
    }
    importedRecords += 1;
  }
  console.log(`OK ${file}: ${rows.length} registros`);
}

const pricesPayload = JSON.parse(await readFile(path.join(dataDir, "prices.json"), "utf8"));
const priceRows = (pricesPayload.prices ?? []).map((price) => ({
  id: price.id,
  product_key: String(price.productName ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " "),
  product_name: price.productName,
  price_type: price.priceType,
  calculation_type: price.calculationType,
  base_price: Number(price.basePrice) || 0,
  presentation_quantity: Number(price.presentationQuantity) || 0,
  updated_at: price.updatedAt,
}));

const { error: priceError } = await supabase
  .from("product_prices")
  .upsert(priceRows, { onConflict: "product_key,price_type" });

if (priceError) {
  console.error("Error importando product_prices:", priceError.message);
  process.exit(1);
}

console.log(`Importación completa: ${importedRecords} registros del tablero y ${priceRows.length} precios.`);
