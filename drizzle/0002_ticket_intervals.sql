CREATE TABLE `ticket_intervals` (
	`id` text PRIMARY KEY NOT NULL,
	`ticket_id` text NOT NULL,
	`start` integer,
	`finish` integer,
	`accounting_minutes` integer NOT NULL,
	`accounting_date` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`ticket_id`) REFERENCES `tickets`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `ticket_intervals_ticket_id_idx` ON `ticket_intervals` (`ticket_id`);
--> statement-breakpoint
INSERT INTO `ticket_intervals` (
	`id`,
	`ticket_id`,
	`start`,
	`finish`,
	`accounting_minutes`,
	`accounting_date`,
	`created_at`,
	`updated_at`
)
SELECT
	'mig_' || `id`,
	`id`,
	`start`,
	`finish`,
	`accounting_minutes`,
	`accounting_date`,
	`created_at`,
	`updated_at`
FROM `tickets`;
--> statement-breakpoint
CREATE TABLE `active_timer_new` (
	`id` integer PRIMARY KEY NOT NULL,
	`started_at` integer NOT NULL,
	`ticket_id` text NOT NULL,
	`interval_id` text NOT NULL,
	FOREIGN KEY (`ticket_id`) REFERENCES `tickets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`interval_id`) REFERENCES `ticket_intervals`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `active_timer_new` (`id`, `started_at`, `ticket_id`, `interval_id`)
SELECT
	`id`,
	`started_at`,
	`ticket_id`,
	'mig_' || `ticket_id`
FROM `active_timer`;
--> statement-breakpoint
DROP TABLE `active_timer`;
--> statement-breakpoint
ALTER TABLE `active_timer_new` RENAME TO `active_timer`;
--> statement-breakpoint
ALTER TABLE `tickets` DROP COLUMN `start`;
--> statement-breakpoint
ALTER TABLE `tickets` DROP COLUMN `finish`;
