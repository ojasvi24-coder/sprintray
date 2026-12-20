-- The dentist signs the claim narrative. Who and when are kept on the claim; every change is also in the audit log.
ALTER TABLE "Claim" ADD COLUMN "narrativeSignedBy" TEXT, ADD COLUMN "narrativeSignedAt" TIMESTAMPTZ(3);
