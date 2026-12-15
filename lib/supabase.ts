import fs from "node:fs";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type DashboardRecordRow = {
  id: string;
  store: string;
  month: string;
  week: string;
  section: string;
  data: string;
  updatedAt: string;
};

export type ProductPriceRow = {
  id: string;
  productKey: string;
  productName: string;
  priceType: string;
  calculationType: string;
  basePrice: number;
  presentationQuantity: number;
  updatedAt: string;
};

let supabaseClient: SupabaseClient | null | undefined;

export function getSupabaseClient(): SupabaseClient | null {
  if (supabaseClient !== undefined) return supabaseClient;

  const url =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    supabaseClient = null;
    return null;
  }

  supabaseClient = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return supabaseClient;
}

// Fallback local SQLite (Node 22 built-in) cuando todavía no hay credenciales de Supabase en .env.local
let localDb: any = null;

async function getLocalSqlite() {
  if (localDb) return localDb;
  const { DatabaseSync } = await import("node:sqlite");
  const dir = path.join(process.cwd(), ".local-data");
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, "migusto.sqlite"));
  db.exec(`
    CREATE TABLE IF NOT EXISTS dashboard_records (
      id TEXT PRIMARY KEY NOT NULL,
      store TEXT NOT NULL,
      month TEXT NOT NULL,
      week TEXT NOT NULL,
      section TEXT NOT NULL,
      data TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_dashboard_record_scope
      ON dashboard_records (store, month, week, section);
    CREATE TABLE IF NOT EXISTS product_prices (
      id TEXT PRIMARY KEY NOT NULL,
      product_key TEXT NOT NULL,
      product_name TEXT NOT NULL,
      price_type TEXT NOT NULL,
      calculation_type TEXT NOT NULL,
      base_price REAL NOT NULL,
      presentation_quantity REAL NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS idx_product_price_key_type
      ON product_prices (product_key, price_type);
  `);
  localDb = db;
  return db;
}

export async function listDashboardRecords(params: {
  store: string;
  month: string;
  week?: string | null;
  section?: string | null;
}): Promise<DashboardRecordRow[]> {
  const sb = getSupabaseClient();
  if (sb) {
    let query = sb
      .from("dashboard_records")
      .select("id, store, month, week, section, data, updated_at")
      .eq("store", params.store)
      .eq("month", params.month)
      .order("week", { ascending: true })
      .order("section", { ascending: true });

    if (params.week) query = query.eq("week", params.week);
    if (params.section) query = query.eq("section", params.section);

    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: r.id,
      store: r.store,
      month: r.month,
      week: r.week,
      section: r.section,
      data: r.data,
      updatedAt: r.updated_at,
    }));
  }

  const db = await getLocalSqlite();
  let sql =
    "SELECT id, store, month, week, section, data, updated_at AS updatedAt FROM dashboard_records WHERE store = ? AND month = ?";
  const values: string[] = [params.store, params.month];
  if (params.week) {
    sql += " AND week = ?";
    values.push(params.week);
  }
  if (params.section) {
    sql += " AND section = ?";
    values.push(params.section);
  }
  sql += " ORDER BY week, section";
  return db.prepare(sql).all(...values) as DashboardRecordRow[];
}

export async function upsertDashboardRecord(record: DashboardRecordRow): Promise<void> {
  const sb = getSupabaseClient();
  if (sb) {
    const { error } = await sb.from("dashboard_records").upsert(
      {
        id: record.id,
        store: record.store,
        month: record.month,
        week: record.week,
        section: record.section,
        data: record.data,
        updated_at: record.updatedAt,
      },
      { onConflict: "store,month,week,section" },
    );
    if (error) throw error;
    return;
  }

  const db = await getLocalSqlite();
  db.prepare(
    `INSERT INTO dashboard_records (id, store, month, week, section, data, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(store, month, week, section)
     DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
  ).run(
    record.id,
    record.store,
    record.month,
    record.week,
    record.section,
    record.data,
    record.updatedAt,
  );
}

export async function listProductPrices(): Promise<ProductPriceRow[]> {
  const sb = getSupabaseClient();
  if (sb) {
    const { data, error } = await sb
      .from("product_prices")
      .select("id, product_key, product_name, price_type, calculation_type, base_price, presentation_quantity, updated_at")
      .order("product_name", { ascending: true })
      .order("price_type", { ascending: true });
    if (error) throw error;
    return (data ?? []).map((r) => ({
      id: r.id,
      productKey: r.product_key,
      productName: r.product_name,
      priceType: r.price_type,
      calculationType: r.calculation_type,
      basePrice: Number(r.base_price) || 0,
      presentationQuantity: Number(r.presentation_quantity) || 0,
      updatedAt: r.updated_at,
    }));
  }

  const db = await getLocalSqlite();
  return db
    .prepare(
      `SELECT id, product_key AS productKey, product_name AS productName, price_type AS priceType,
        calculation_type AS calculationType, base_price AS basePrice,
        presentation_quantity AS presentationQuantity, updated_at AS updatedAt
       FROM product_prices ORDER BY product_name, price_type`,
    )
    .all() as ProductPriceRow[];
}

export async function createProductPriceIfMissing(row: ProductPriceRow): Promise<void> {
  const sb = getSupabaseClient();
  if (sb) {
    const { error } = await sb.from("product_prices").upsert(
      {
        id: row.id,
        product_key: row.productKey,
        product_name: row.productName,
        price_type: row.priceType,
        calculation_type: row.calculationType,
        base_price: row.basePrice,
        presentation_quantity: row.presentationQuantity,
        updated_at: row.updatedAt,
      },
      { onConflict: "product_key,price_type", ignoreDuplicates: true },
    );
    if (error) throw error;
    return;
  }

  const db = await getLocalSqlite();
  db.prepare(
    `INSERT INTO product_prices (id, product_key, product_name, price_type, calculation_type, base_price, presentation_quantity, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(product_key, price_type) DO NOTHING`,
  ).run(
    row.id,
    row.productKey,
    row.productName,
    row.priceType,
    row.calculationType,
    row.basePrice,
    row.presentationQuantity,
    row.updatedAt,
  );
}

export async function updateProductPrice(row: ProductPriceRow): Promise<void> {
  const sb = getSupabaseClient();
  if (sb) {
    const { error } = await sb
      .from("product_prices")
      .update({
        product_key: row.productKey,
        product_name: row.productName,
        price_type: row.priceType,
        calculation_type: row.calculationType,
        base_price: row.basePrice,
        presentation_quantity: row.presentationQuantity,
        updated_at: row.updatedAt,
      })
      .eq("id", row.id);
    if (error) throw error;
    return;
  }

  const db = await getLocalSqlite();
  db.prepare(
    `UPDATE product_prices SET product_key = ?, product_name = ?, price_type = ?, calculation_type = ?,
      base_price = ?, presentation_quantity = ?, updated_at = ? WHERE id = ?`,
  ).run(
    row.productKey,
    row.productName,
    row.priceType,
    row.calculationType,
    row.basePrice,
    row.presentationQuantity,
    row.updatedAt,
    row.id,
  );
}

export async function deleteProductPrice(id: string): Promise<void> {
  const sb = getSupabaseClient();
  if (sb) {
    const { error } = await sb.from("product_prices").delete().eq("id", id);
    if (error) throw error;
    return;
  }

  const db = await getLocalSqlite();
  db.prepare("DELETE FROM product_prices WHERE id = ?").run(id);
}
