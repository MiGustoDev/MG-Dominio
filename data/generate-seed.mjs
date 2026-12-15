import { readdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const directory = path.dirname(fileURLToPath(import.meta.url));
const escapeSql = (value) => `'${String(value ?? "").replaceAll("'", "''")}'`;
const files = (await readdir(directory))
  .filter((name) => /^(vc|vl|canitas)-\d{4}-\d{2}\.json$/.test(name))
  .sort();

const statements = ["BEGIN TRANSACTION;"];

for (const file of files) {
  const payload = JSON.parse(await readFile(path.join(directory, file), "utf8"));
  for (const record of payload.records ?? []) {
    const id = [record.store, record.month, record.week, record.section].join("::");
    statements.push(
      `INSERT INTO dashboard_records (id, store, month, week, section, data, updated_at) VALUES (${[
        id,
        record.store,
        record.month,
        record.week,
        record.section,
        record.data,
        record.updatedAt,
      ].map(escapeSql).join(", ")}) ON CONFLICT(store, month, week, section) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at;`,
    );
  }
}

const pricesPayload = JSON.parse(
  await readFile(path.join(directory, "prices.json"), "utf8"),
);
for (const price of pricesPayload.prices ?? []) {
  const productKey = String(price.productName ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
  statements.push(
    `INSERT INTO product_prices (id, product_key, product_name, price_type, calculation_type, base_price, presentation_quantity, updated_at) VALUES (${[
      price.id,
      productKey,
      price.productName,
      price.priceType,
      price.calculationType,
      Number(price.basePrice) || 0,
      Number(price.presentationQuantity) || 0,
      price.updatedAt,
    ].map(escapeSql).join(", ")}) ON CONFLICT(product_key, price_type) DO UPDATE SET product_name = excluded.product_name, calculation_type = excluded.calculation_type, base_price = excluded.base_price, presentation_quantity = excluded.presentation_quantity, updated_at = excluded.updated_at;`,
  );
}

statements.push("COMMIT;");
const output = path.join(directory, "seed-current-data.sql");
await writeFile(output, `${statements.join("\n")}\n`, "utf8");
console.log(`Generated ${output}`);
