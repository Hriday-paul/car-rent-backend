-- AlterTable
ALTER TABLE "auths" ADD COLUMN     "googleId" TEXT,
ALTER COLUMN "password" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "auths_googleId_key" ON "auths"("googleId");

