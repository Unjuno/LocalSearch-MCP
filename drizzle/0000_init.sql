CREATE TABLE `docs` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`owner` text NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`source` text NOT NULL,
	`stamp` text NOT NULL,
	`digest` text NOT NULL
);
--> statement-breakpoint


CREATE UNIQUE INDEX `doc_unique` ON `docs` (`owner`,`digest`);
--> statement-breakpoint

CREATE INDEX `doc_recent` ON `docs` (`owner`,`id`);
--> statement-breakpoint

CREATE TABLE `runs` (
	`id` text PRIMARY KEY NOT NULL,
	`stamp` text NOT NULL,
	`payload` text NOT NULL
);
--> statement-breakpoint


CREATE TABLE `usage` (
	`owner` text PRIMARY KEY NOT NULL,
	`requests` integer NOT NULL,
	`external` integer NOT NULL,
	`sufficient` integer NOT NULL,
	`failures` integer NOT NULL
);
--> statement-breakpoint

CREATE VIRTUAL TABLE postings USING fts5(title, body, tokenize='unicode61 remove_diacritics 0');
--> statement-breakpoint

CREATE TABLE `web_cache` (
	`slot` integer PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`expires` integer NOT NULL,
	`payload` text NOT NULL
);
--> statement-breakpoint


CREATE TABLE `web_quota` (
	`engine` text PRIMARY KEY NOT NULL,
	`month` text NOT NULL,
	`count` integer NOT NULL,
	`last` integer NOT NULL
);
