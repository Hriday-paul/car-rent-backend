-- AlterTable
ALTER TABLE "auths" ADD COLUMN     "isSocial" BOOLEAN NOT NULL DEFAULT false;

-- Accounts already connected to Google
UPDATE "auths" SET "isSocial" = true WHERE "googleId" IS NOT NULL;
