CREATE TABLE `answer` (
	`item_id` text PRIMARY KEY,
	`source` text NOT NULL,
	`body` text NOT NULL,
	`answered_at` integer NOT NULL,
	`delivery` text NOT NULL,
	`claimed_at` integer
);
--> statement-breakpoint
CREATE TABLE `item` (
	`id` text PRIMARY KEY,
	`request_id` text NOT NULL UNIQUE,
	`location_key` text NOT NULL,
	`session_id` text NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`entry_count` integer NOT NULL,
	`payload` text NOT NULL,
	`view_html` text NOT NULL,
	`created_at` integer NOT NULL,
	`seen_at` integer,
	`trashed_at` integer,
	`was_trashed` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `project` (
	`id` text PRIMARY KEY,
	`display_name` text NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `project_location` (
	`path_key` text PRIMARY KEY,
	`path` text NOT NULL,
	`project_id` text NOT NULL,
	`is_primary` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `web_session` (
	`token_hash` text PRIMARY KEY,
	`created_at` integer NOT NULL,
	`last_used_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `item_session` ON `item` (`session_id`);