import fs from "node:fs";
import path from "node:path";
import { Amplify } from "aws-amplify";
import { generateClient } from "aws-amplify/data";
import type { Schema } from "@/amplify/data/resource";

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

let configuredClient: ReturnType<typeof generateClient<Schema>> | null | undefined;

export function getAmplifyClient() {
  if (configuredClient !== undefined) return configuredClient;

  const outputsPath = path.join(process.cwd(), "amplify_outputs.json");
  if (!fs.existsSync(outputsPath)) {
    configuredClient = null;
    return null;
  }

  try {
    const outputs = JSON.parse(fs.readFileSync(outputsPath, "utf8"));
    Amplify.configure(outputs, { ssr: true });
    configuredClient = generateClient<Schema>({ authMode: "apiKey" });
    return configuredClient;
  } catch (error) {
    console.error("Error cargando amplify_outputs.json:", error);
    configuredClient = null;
    return null;
  }
}

// Fallback local SQLite (Node 22 built-in) cuando todavía no existe amplify_outputs.json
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
  const client = getAmplifyClient();
  if (client) {
    const res = await client.models.DashboardRecord.listDashboardRecordByStoreAndMonth({
      store: params.store,
      month: { eq: params.month },
    });
    let rows = (res.data ?? []) as DashboardRecordRow[];
    if (params.week) rows = rows.filter((r) => r.week === params.week);
    if (params.section) rows = rows.filter((r) => r.section === params.section);
    return rows.sort((a, b) => a.week.localeCompare(b.week) || a.section.localeCompare(b.section));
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
  const client = getAmplifyClient();
  if (client) {
    const existing = await client.models.DashboardRecord.get({ id: record.id });
    if (existing.data) {
      await client.models.DashboardRecord.update(record);
    } else {
      await client.models.DashboardRecord.create(record);
    }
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
  const client = getAmplifyClient();
  if (client) {
    const res = await client.models.ProductPrice.list({ limit: 1000 });
    const rows = (res.data ?? []) as ProductPriceRow[];
    return rows.sort(
      (a, b) => a.productName.localeCompare(b.productName) || a.priceType.localeCompare(b.priceType),
    );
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
  const client = getAmplifyClient();
  if (client) {
    const existing = await client.models.ProductPrice.get({ id: row.id });
    if (!existing.data) {
      await client.models.ProductPrice.create(row);
    }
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
  const client = getAmplifyClient();
  if (client) {
    await client.models.ProductPrice.update(row);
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
  const client = getAmplifyClient();
  if (client) {
    await client.models.ProductPrice.delete({ id });
    return;
  }

  const db = await getLocalSqlite();
  db.prepare("DELETE FROM product_prices WHERE id = ?").run(id);
}
