CREATE TABLE `ai_actions` (
	`id` text PRIMARY KEY NOT NULL,
	`feature` text NOT NULL,
	`mode` text NOT NULL,
	`input_hash` text NOT NULL,
	`output` text NOT NULL,
	`confidence` real,
	`status` text NOT NULL,
	`approved_by` text,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `appointments` (
	`id` text PRIMARY KEY NOT NULL,
	`practice_id` text DEFAULT 'demo' NOT NULL,
	`patient_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`operatory_id` text NOT NULL,
	`starts_at` text NOT NULL,
	`ends_at` text NOT NULL,
	`kind` text NOT NULL,
	`status` text NOT NULL,
	`case_id` text,
	`note` text
);
--> statement-breakpoint
CREATE INDEX `appt_start_idx` ON `appointments` (`starts_at`);--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` text NOT NULL,
	`actor_id` text NOT NULL,
	`role` text NOT NULL,
	`action` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text,
	`detail` text
);
--> statement-breakpoint
CREATE INDEX `audit_entity_idx` ON `audit_log` (`entity`,`entity_id`);--> statement-breakpoint
CREATE TABLE `case_events` (
	`id` text PRIMARY KEY NOT NULL,
	`case_id` text NOT NULL,
	`type` text NOT NULL,
	`from_state` text,
	`to_state` text,
	`actor` text NOT NULL,
	`reason` text,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `case_events_case_idx` ON `case_events` (`case_id`);--> statement-breakpoint
CREATE TABLE `cases` (
	`id` text PRIMARY KEY NOT NULL,
	`practice_id` text DEFAULT 'demo' NOT NULL,
	`patient_id` text NOT NULL,
	`treatment_item_id` text,
	`indication` text NOT NULL,
	`kit` text NOT NULL,
	`material` text NOT NULL,
	`state` text NOT NULL,
	`reprint_count` integer DEFAULT 0 NOT NULL,
	`due_at` text,
	`same_day` integer DEFAULT false NOT NULL,
	`print_job_id` text,
	`mesh_asset_id` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `cases_state_idx` ON `cases` (`state`);--> statement-breakpoint
CREATE TABLE `claim_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`claim_id` text NOT NULL,
	`cdt_code` text NOT NULL,
	`tooth` text,
	`fee_cents` integer NOT NULL,
	`material_cost_cents` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `claims` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`case_id` text,
	`carrier` text NOT NULL,
	`status` text NOT NULL,
	`narrative` text,
	`payload` text,
	`created_at` text NOT NULL,
	`reject_reason` text
);
--> statement-breakpoint
CREATE TABLE `events` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`at` text NOT NULL,
	`topic` text NOT NULL,
	`payload` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `imaging_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`src` text NOT NULL,
	`dataset` text NOT NULL,
	`license` text NOT NULL,
	`source_url` text NOT NULL,
	`patient_id` text
);
--> statement-breakpoint
CREATE TABLE `insurance_policies` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`carrier` text NOT NULL,
	`member_id` text NOT NULL,
	`annual_max_cents` integer NOT NULL,
	`used_ytd_cents` integer DEFAULT 0 NOT NULL,
	`coverage_basic` real NOT NULL,
	`coverage_major` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `ledger_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`kind` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`memo` text NOT NULL,
	`at` text NOT NULL,
	`claim_id` text
);
--> statement-breakpoint
CREATE TABLE `material_uses` (
	`id` text PRIMARY KEY NOT NULL,
	`print_job_id` text NOT NULL,
	`case_id` text NOT NULL,
	`patient_id` text NOT NULL,
	`lot_id` text NOT NULL,
	`ml` real NOT NULL,
	`cost_cents` integer NOT NULL,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `medical_items` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`kind` text NOT NULL,
	`label` text NOT NULL,
	`since` text
);
--> statement-breakpoint
CREATE TABLE `operatories` (
	`id` text PRIMARY KEY NOT NULL,
	`practice_id` text DEFAULT 'demo' NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `patients` (
	`id` text PRIMARY KEY NOT NULL,
	`practice_id` text DEFAULT 'demo' NOT NULL,
	`first_name` text NOT NULL,
	`last_name` text NOT NULL,
	`birth_date` text NOT NULL,
	`sex` text NOT NULL,
	`city` text,
	`state` text,
	`synthea_id` text,
	`imaging_asset_id` text
);
--> statement-breakpoint
CREATE INDEX `patients_name_idx` ON `patients` (`last_name`,`first_name`);--> statement-breakpoint
CREATE TABLE `print_jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`practice_id` text DEFAULT 'demo' NOT NULL,
	`kit` text NOT NULL,
	`material` text NOT NULL,
	`status` text NOT NULL,
	`est_start` text,
	`est_ready` text,
	`tank_id` text,
	`resin_ml` real
);
--> statement-breakpoint
CREATE TABLE `providers` (
	`id` text PRIMARY KEY NOT NULL,
	`practice_id` text DEFAULT 'demo' NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `resin_lots` (
	`id` text PRIMARY KEY NOT NULL,
	`material` text NOT NULL,
	`lot_no` text NOT NULL,
	`expires` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `resin_tanks` (
	`id` text PRIMARY KEY NOT NULL,
	`rfid` text NOT NULL,
	`material` text NOT NULL,
	`lot_id` text NOT NULL,
	`capacity_ml` real NOT NULL,
	`remaining_ml` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tooth_conditions` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`tooth` text NOT NULL,
	`kind` text NOT NULL,
	`condition` text NOT NULL,
	`recorded_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `treatment_items` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`phase` integer DEFAULT 1 NOT NULL,
	`tooth` text,
	`cdt_code` text NOT NULL,
	`label` text NOT NULL,
	`fee_cents` integer NOT NULL,
	`insurance_cents` integer DEFAULT 0 NOT NULL,
	`status` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`practice_id` text DEFAULT 'demo' NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL,
	`home_path` text NOT NULL
);
