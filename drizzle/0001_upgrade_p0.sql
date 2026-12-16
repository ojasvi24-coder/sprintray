CREATE TABLE `benefit_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`version` integer NOT NULL,
	`verified_at` text NOT NULL,
	`mode` text NOT NULL,
	`status` text NOT NULL,
	`active` integer NOT NULL,
	`annual_max_cents` integer NOT NULL,
	`remaining_cents` integer NOT NULL,
	`deductible_cents` integer NOT NULL,
	`deductible_met_cents` integer NOT NULL,
	`waiting_major_until` text,
	`issues` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `benefit_patient_idx` ON `benefit_snapshots` (`patient_id`,`version`);--> statement-breakpoint
CREATE TABLE `claim_attachments` (
	`id` text PRIMARY KEY NOT NULL,
	`claim_id` text NOT NULL,
	`kind` text NOT NULL,
	`ref` text NOT NULL,
	`at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `claim_attachments_claim_idx` ON `claim_attachments` (`claim_id`);--> statement-breakpoint
CREATE TABLE `clinical_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`body` text NOT NULL,
	`author` text NOT NULL,
	`created_at` text NOT NULL,
	`signed_at` text,
	`signed_by` text
);
--> statement-breakpoint
CREATE TABLE `procedure_history` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`cdt_code` text NOT NULL,
	`tooth` text,
	`performed_at` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `procedure_history_patient_idx` ON `procedure_history` (`patient_id`);--> statement-breakpoint
CREATE TABLE `recalls` (
	`id` text PRIMARY KEY NOT NULL,
	`patient_id` text NOT NULL,
	`kind` text NOT NULL,
	`due_date` text NOT NULL,
	`status` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `recalls_due_idx` ON `recalls` (`status`,`due_date`);--> statement-breakpoint
ALTER TABLE `claims` ADD `date_of_service` text;--> statement-breakpoint
ALTER TABLE `claims` ADD `submitted_at` text;--> statement-breakpoint
ALTER TABLE `claims` ADD `appeal_draft` text;