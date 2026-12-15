import { real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const dashboardRecords = sqliteTable(
  "dashboard_records",
  {
    id: text("id").primaryKey(),
    store: text("store").notNull(),
    month: text("month").notNull(),
    week: text("week").notNull(),
    section: text("section").notNull(),
    data: text("data").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    uniqueIndex("idx_dashboard_record_scope").on(
      table.store,
      table.month,
      table.week,
      table.section
    ),
  ]
);

export const productPrices = sqliteTable(
  "product_prices",
  {
    id: text("id").primaryKey(),
    productKey: text("product_key").notNull(),
    productName: text("product_name").notNull(),
    priceType: text("price_type").notNull(),
    calculationType: text("calculation_type").notNull(),
    basePrice: real("base_price").notNull(),
    presentationQuantity: real("presentation_quantity").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [uniqueIndex("idx_product_price_key_type").on(table.productKey, table.priceType)]
);
