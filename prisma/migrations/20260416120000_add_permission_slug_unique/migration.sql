-- Add unique constraint to permission slug
ALTER TABLE "Permission" ADD CONSTRAINT "Permission_slug_key" UNIQUE ("slug");