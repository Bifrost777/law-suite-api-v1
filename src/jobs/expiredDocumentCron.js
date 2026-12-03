import prisma from "../config/prismaClient.js";

export const processExpiredDocuments = async () => {
  try {
    const now = new Date();
    const expiredDocs = await prisma.caseDocument.findMany({
      where: { expiresAt: { lte: now } },
    });

    for (const doc of expiredDocs) {
      await prisma.$transaction(async (tx) => {
        await tx.expiredDocument.create({
          data: {
            sourceId: doc.id,
            name: doc.name,
            storedName: doc.storedName,
            originalName: doc.originalName,
            url: doc.url,
            fileSize: doc.fileSize,
            mimeType: doc.mimeType,
            folderPath: doc.folderPath,
            documentType: doc.documentType,
            caseId: doc.caseId,
            organizationId: doc.organizationId,
            uploadedById: doc.uploadedById,
            versionNumber: doc.versionNumber,
            isConfidential: doc.isConfidential,
            tags: doc.tags,
            expiresAt: doc.expiresAt,
            expiredAt: now,
            purgeAfterAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), // Purge after 30 days
          },
        });

        await tx.caseDocument.delete({ where: { id: doc.id } });
      });
    }
    console.log("Cron job executed");
  } catch (error) {
    console.error("Error processing expired documents cron:", error);
  }
};
