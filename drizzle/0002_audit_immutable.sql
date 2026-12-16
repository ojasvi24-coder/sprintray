-- Custom SQL migration file, put your code below! --
CREATE TRIGGER `audit_log_no_update` BEFORE UPDATE ON `audit_log` BEGIN SELECT RAISE(ABORT, 'audit_log is append only'); END;
--> statement-breakpoint
CREATE TRIGGER `audit_log_no_delete` BEFORE DELETE ON `audit_log` BEGIN SELECT RAISE(ABORT, 'audit_log is append only'); END;
--> statement-breakpoint
CREATE INDEX `appt_patient_idx` ON `appointments` (`patient_id`);
--> statement-breakpoint
CREATE INDEX `treatment_patient_idx` ON `treatment_items` (`patient_id`);
--> statement-breakpoint
CREATE INDEX `ledger_patient_idx` ON `ledger_entries` (`patient_id`);
--> statement-breakpoint
CREATE INDEX `claims_status_idx` ON `claims` (`status`);
