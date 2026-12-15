CREATE TABLE `dashboard_records` (
	`id` text PRIMARY KEY NOT NULL,
	`store` text NOT NULL,
	`month` text NOT NULL,
	`week` text NOT NULL,
	`section` text NOT NULL,
	`data` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_dashboard_record_scope` ON `dashboard_records` (`store`,`month`,`week`,`section`);