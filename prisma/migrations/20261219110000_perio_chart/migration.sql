-- Periodontal probing depths, one row per tooth and charting.
CREATE TABLE "PerioReading" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "tooth" TEXT NOT NULL,
    "depths" TEXT NOT NULL,
    "bleeding" INTEGER NOT NULL DEFAULT 0,
    "recordedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "PerioReading_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PerioReading_patientId_idx" ON "PerioReading"("patientId");
ALTER TABLE "PerioReading" ADD CONSTRAINT "PerioReading_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
