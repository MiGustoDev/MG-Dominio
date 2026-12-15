CREATE TABLE `product_prices` (
	`id` text PRIMARY KEY NOT NULL,
	`product_key` text NOT NULL,
	`product_name` text NOT NULL,
	`price_type` text NOT NULL,
	`calculation_type` text NOT NULL,
	`base_price` real NOT NULL,
	`presentation_quantity` real NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_product_price_key_type` ON `product_prices` (`product_key`,`price_type`);