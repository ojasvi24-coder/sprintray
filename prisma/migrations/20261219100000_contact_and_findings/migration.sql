-- Patient contact and guardian details; surfaces and a note on a charted finding.
ALTER TABLE "Patient" ADD COLUMN "phone" TEXT, ADD COLUMN "email" TEXT, ADD COLUMN "address1" TEXT, ADD COLUMN "postalCode" TEXT, ADD COLUMN "guardianName" TEXT, ADD COLUMN "guardianPhone" TEXT;
ALTER TABLE "ToothCondition" ADD COLUMN "surfaces" TEXT, ADD COLUMN "note" TEXT;
