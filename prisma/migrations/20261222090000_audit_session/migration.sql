-- Which demo visitor did it. Lets the Start here checklist count only the current visitor's own steps.
ALTER TABLE "AuditLog" ADD COLUMN "sessionId" TEXT;
CREATE INDEX "AuditLog_sessionId_idx" ON "AuditLog"("sessionId");
