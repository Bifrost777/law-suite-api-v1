/*
  Warnings:

  - Added the required column `updatedAt` to the `TaskTimeEntry` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "TaskTimeEntry" ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL;
