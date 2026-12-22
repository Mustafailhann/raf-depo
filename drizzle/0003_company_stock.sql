ALTER TABLE `movements` ADD `company` text DEFAULT 'sekizde-sekiz' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `company_unit_version` ON `movements` (`owner`,`company`,`code`,`version`);--> statement-breakpoint
DROP INDEX `unit_version`;
