PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_active_timer` (
	`id` text PRIMARY KEY NOT NULL,
	`started_at` integer NOT NULL,
	`ticket_id` text NOT NULL,
	`interval_id` text NOT NULL,
	FOREIGN KEY (`ticket_id`) REFERENCES `tickets`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`interval_id`) REFERENCES `ticket_intervals`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
INSERT INTO `__new_active_timer`("id", "started_at", "ticket_id", "interval_id")
SELECT
	'tmr_' || CAST("id" AS text) || '_' || "ticket_id",
	"started_at",
	"ticket_id",
	"interval_id"
FROM `active_timer`;
--> statement-breakpoint
DROP TABLE `active_timer`;--> statement-breakpoint
ALTER TABLE `__new_active_timer` RENAME TO `active_timer`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `active_timer_ticket_id_uidx` ON `active_timer` (`ticket_id`);
