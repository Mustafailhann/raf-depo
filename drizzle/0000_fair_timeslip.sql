CREATE TABLE `movements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`owner` text NOT NULL,
	`code` text NOT NULL,
	`version` integer NOT NULL,
	`kind` text NOT NULL,
	`brand` text NOT NULL,
	`model` text NOT NULL,
	`shelf` text NOT NULL,
	`time` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `unit_version` ON `movements` (`owner`,`code`,`version`);--> statement-breakpoint
CREATE INDEX `owner_log` ON `movements` (`owner`,`id`);