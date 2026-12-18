CREATE TABLE `exam_cache_status` (
	`id` integer PRIMARY KEY,
	`status` text NOT NULL,
	`started_at` integer,
	`last_success_at` integer,
	`failed_at` integer,
	`updated_at` integer NOT NULL,
	CONSTRAINT "exam_cache_status_singleton_id" CHECK("id" = 1),
	CONSTRAINT "exam_cache_status_status_check" CHECK("status" in ('updating', 'ready', 'failed'))
);
--> statement-breakpoint
CREATE TABLE `exam_catalog` (
	`exam_id` text PRIMARY KEY,
	`exam_title` text NOT NULL,
	`exam_details_url` text NOT NULL,
	`upload_date_ts` integer,
	`upload_date_raw` text,
	`is_new` integer DEFAULT 0 NOT NULL,
	`pagination` integer,
	`row_num` integer,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `exam_file_extractions` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`file_id` integer NOT NULL,
	`content` text,
	`page_count` integer,
	`word_count` integer,
	`meta_json` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_exam_file_extractions_file_id_exam_files_id_fk` FOREIGN KEY (`file_id`) REFERENCES `exam_files`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `exam_files` (
	`id` integer PRIMARY KEY AUTOINCREMENT,
	`exam_id` text NOT NULL,
	`file_name` text,
	`file_url` text NOT NULL,
	`file_type` text DEFAULT 'unknown' NOT NULL,
	`file_size` integer,
	`file_hash` text,
	`storage_key` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`error_message` text,
	`downloaded_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT `fk_exam_files_exam_id_exam_catalog_exam_id_fk` FOREIGN KEY (`exam_id`) REFERENCES `exam_catalog`(`exam_id`),
	CONSTRAINT "exam_files_file_type_check" CHECK("file_type" in ('pdf', 'xlsx', 'xls', 'docx', 'unknown')),
	CONSTRAINT "exam_files_status_check" CHECK("status" in ('pending', 'downloaded', 'processing', 'done', 'failed', 'skipped'))
);
--> statement-breakpoint
CREATE TABLE `exam_files_status` (
	`id` integer PRIMARY KEY,
	`status` text DEFAULT 'idle' NOT NULL,
	`phase` text,
	`started_at` integer,
	`last_success_at` integer,
	`failed_at` integer,
	`error` text,
	`updated_at` integer NOT NULL,
	CONSTRAINT "exam_files_status_singleton_id" CHECK("id" = 1)
);
--> statement-breakpoint
CREATE TABLE `exam_list` (
	`position` integer PRIMARY KEY,
	`exam_id` text NOT NULL,
	CONSTRAINT `fk_exam_list_exam_id_exam_catalog_exam_id_fk` FOREIGN KEY (`exam_id`) REFERENCES `exam_catalog`(`exam_id`)
);
--> statement-breakpoint
CREATE TABLE `exam_list_meta` (
	`id` integer PRIMARY KEY,
	`total_count` integer DEFAULT 0 NOT NULL,
	`next_pagination` text,
	`current_pagination` text,
	`date_created` text,
	`updated_at` integer NOT NULL,
	CONSTRAINT "exam_list_meta_singleton_id" CHECK("id" = 1)
);
--> statement-breakpoint
CREATE TABLE `exam_list_status` (
	`id` integer PRIMARY KEY,
	`status` text DEFAULT 'idle' NOT NULL,
	`started_at` integer,
	`last_success_at` integer,
	`failed_at` integer,
	`error` text,
	`updated_at` integer NOT NULL,
	CONSTRAINT "exam_list_status_singleton_id" CHECK("id" = 1)
);
--> statement-breakpoint
CREATE TABLE `pdaotao_server_status` (
	`id` integer PRIMARY KEY,
	`is_up` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "pdaotao_server_status_singleton_id" CHECK("id" = 1),
	CONSTRAINT "pdaotao_server_status_is_up_check" CHECK("is_up" in (0, 1))
);
--> statement-breakpoint
CREATE INDEX `idx_exam_catalog_new_date` ON `exam_catalog` ("is_new" desc,"upload_date_ts" desc);--> statement-breakpoint
CREATE INDEX `idx_exam_catalog_date` ON `exam_catalog` ("upload_date_ts" desc);--> statement-breakpoint
CREATE INDEX `idx_exam_file_extractions_file_id` ON `exam_file_extractions` (`file_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `idx_exam_files_exam_id` ON `exam_files` (`exam_id`);--> statement-breakpoint
CREATE INDEX `idx_exam_files_status` ON `exam_files` (`status`,`updated_at`);--> statement-breakpoint
CREATE INDEX `idx_exam_files_hash` ON `exam_files` (`file_hash`);--> statement-breakpoint
CREATE INDEX `idx_exam_list_exam_id` ON `exam_list` (`exam_id`);