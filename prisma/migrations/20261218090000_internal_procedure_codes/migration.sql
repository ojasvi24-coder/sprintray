-- Procedure codes are our own internal codes now, not ADA CDT numbers.
-- Renames the three columns and remaps stored values. Rows with an unknown code are left as they are.
ALTER TABLE "TreatmentItem" RENAME COLUMN "cdtCode" TO "procedureCode";
ALTER TABLE "ClaimLine" RENAME COLUMN "cdtCode" TO "procedureCode";
ALTER TABLE "ProcedureHistory" RENAME COLUMN "cdtCode" TO "procedureCode";

CREATE TEMP TABLE _code_map (old_code TEXT PRIMARY KEY, new_code TEXT NOT NULL);
INSERT INTO _code_map VALUES ('D0120','SR-101'), ('D0150','SR-102'), ('D0220','SR-103'), ('D0330','SR-104'), ('D1110','SR-201'), ('D4341','SR-202'), ('D2391','SR-301'), ('D2740','SR-401'), ('D2799','SR-402'), ('D2950','SR-302'), ('D6010','SR-501'), ('D6057','SR-502'), ('D6058','SR-503'), ('D6190','SR-504'), ('D7140','SR-601'), ('D5110','SR-701'), ('D5120','SR-702'), ('D8680','SR-801'), ('D9944','SR-901');

UPDATE "ProcedureType" t SET "code" = m.new_code FROM _code_map m WHERE t."code" = m.old_code;
UPDATE "TreatmentItem" t SET "procedureCode" = m.new_code FROM _code_map m WHERE t."procedureCode" = m.old_code;
UPDATE "ClaimLine" t SET "procedureCode" = m.new_code FROM _code_map m WHERE t."procedureCode" = m.old_code;
UPDATE "ProcedureHistory" t SET "procedureCode" = m.new_code FROM _code_map m WHERE t."procedureCode" = m.old_code;
DROP TABLE _code_map;
