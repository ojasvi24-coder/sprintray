-- A visit can be booked against one treatment plan item.
ALTER TABLE "Appointment" ADD COLUMN "treatmentItemId" TEXT;
CREATE INDEX "Appointment_treatmentItemId_idx" ON "Appointment"("treatmentItemId");
ALTER TABLE "Appointment" ADD CONSTRAINT "Appointment_treatmentItemId_fkey" FOREIGN KEY ("treatmentItemId") REFERENCES "TreatmentItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
