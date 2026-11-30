-- AlterTable
ALTER TABLE "organizer-profiles" ALTER COLUMN "organizationName" DROP NOT NULL,
ALTER COLUMN "businessAddress" DROP NOT NULL,
ALTER COLUMN "fullName" DROP NOT NULL,
ALTER COLUMN "phoneNumber" DROP NOT NULL,
ALTER COLUMN "logoUrl" DROP NOT NULL;
