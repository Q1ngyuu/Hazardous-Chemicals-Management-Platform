-- AlterTable
ALTER TABLE "WasteRecord" ADD COLUMN "createdById" TEXT,
ADD COLUMN "receiver" TEXT;

UPDATE "WasteRecord" SET "createdById" = "handlerId";

-- AddForeignKey
ALTER TABLE "WasteRecord" ADD CONSTRAINT "WasteRecord_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX "WasteRecord_createdById_idx" ON "WasteRecord"("createdById");
