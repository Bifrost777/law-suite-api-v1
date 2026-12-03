-- Rename old enum type
ALTER TYPE "MilestoneStatus" RENAME TO "MilestoneStatus_old";

-- Create new enum type with lowercase values
CREATE TYPE "MilestoneStatus" AS ENUM ('pending', 'in_progress', 'completed');

-- Update column default
ALTER TABLE "CaseMilestone" ALTER COLUMN "status" DROP DEFAULT;

-- Convert existing column values to lower case
ALTER TABLE "CaseMilestone" ALTER COLUMN "status" TYPE "MilestoneStatus" USING LOWER("status"::text)::"MilestoneStatus";

-- Set new column default
ALTER TABLE "CaseMilestone" ALTER COLUMN "status" SET DEFAULT 'pending';

-- Drop old enum type
DROP TYPE "MilestoneStatus_old";
