-- Multi-practice tenancy. Existing rows belong to the single existing practice.
-- Reversible by hand: drop the Invitation table, the new columns and their indexes.

ALTER TABLE "Practice" ADD COLUMN "slug" TEXT, ADD COLUMN "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, ADD COLUMN "onboardedAt" TIMESTAMPTZ(3);
CREATE UNIQUE INDEX "Practice_slug_key" ON "Practice"("slug");
UPDATE "Practice" SET "onboardedAt" = CURRENT_TIMESTAMP WHERE "onboardedAt" IS NULL; -- existing practices are already set up

ALTER TABLE "User" ADD COLUMN "active" BOOLEAN NOT NULL DEFAULT true, ADD COLUMN "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "PrintJob" ADD COLUMN "practiceId" TEXT;
ALTER TABLE "ResinLot" ADD COLUMN "practiceId" TEXT;
ALTER TABLE "ResinTank" ADD COLUMN "practiceId" TEXT;
ALTER TABLE "AiAction" ADD COLUMN "practiceId" TEXT;
ALTER TABLE "AuditLog" ADD COLUMN "practiceId" TEXT;
ALTER TABLE "ImagingAsset" ADD COLUMN "practiceId" TEXT;
ALTER TABLE "Event" ADD COLUMN "practiceId" TEXT;

-- Backfill. The audit log rejects updates, so lift that guard for this one statement only.
UPDATE "PrintJob" SET "practiceId" = (SELECT "id" FROM "Practice" ORDER BY "createdAt" LIMIT 1);
UPDATE "ResinLot" SET "practiceId" = (SELECT "id" FROM "Practice" ORDER BY "createdAt" LIMIT 1);
UPDATE "ResinTank" SET "practiceId" = (SELECT "id" FROM "Practice" ORDER BY "createdAt" LIMIT 1);
UPDATE "AiAction" SET "practiceId" = (SELECT "id" FROM "Practice" ORDER BY "createdAt" LIMIT 1);
UPDATE "Event" SET "practiceId" = (SELECT "id" FROM "Practice" ORDER BY "createdAt" LIMIT 1);
ALTER TABLE "AuditLog" DISABLE TRIGGER "audit_log_no_change";
UPDATE "AuditLog" SET "practiceId" = (SELECT "id" FROM "Practice" ORDER BY "createdAt" LIMIT 1);
ALTER TABLE "AuditLog" ENABLE TRIGGER "audit_log_no_change";
-- Shared sample images (DENTEX radiographs and generated meshes) stay NULL so every practice can use them.
UPDATE "ImagingAsset" SET "practiceId" = NULL;

CREATE INDEX "PrintJob_practiceId_idx" ON "PrintJob"("practiceId");
CREATE INDEX "ResinLot_practiceId_idx" ON "ResinLot"("practiceId");
CREATE INDEX "ResinTank_practiceId_idx" ON "ResinTank"("practiceId");
CREATE INDEX "AiAction_practiceId_idx" ON "AiAction"("practiceId");
CREATE INDEX "AuditLog_practiceId_at_idx" ON "AuditLog"("practiceId", "at");
CREATE INDEX "ImagingAsset_practiceId_idx" ON "ImagingAsset"("practiceId");
CREATE INDEX "Event_practiceId_idx" ON "Event"("practiceId");

CREATE TABLE "Invitation" (
    "id" TEXT NOT NULL,
    "practiceId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "invitedBy" TEXT NOT NULL,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "acceptedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Invitation_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Invitation_tokenHash_key" ON "Invitation"("tokenHash");
CREATE INDEX "Invitation_practiceId_idx" ON "Invitation"("practiceId");
CREATE INDEX "Invitation_email_idx" ON "Invitation"("email");
ALTER TABLE "Invitation" ADD CONSTRAINT "Invitation_practiceId_fkey" FOREIGN KEY ("practiceId") REFERENCES "Practice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
