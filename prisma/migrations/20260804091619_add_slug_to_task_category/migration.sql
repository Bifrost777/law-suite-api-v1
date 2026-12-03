/*
  Warnings:

  - Added the required column `slug` to the `TaskCategory` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "TaskCategory" ADD COLUMN     "slug" TEXT NOT NULL;
