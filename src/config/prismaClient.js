import { PrismaClient } from "@prisma/client";

/**
 * Prisma Client Singleton
 *
 * This module exports a single, shared PrismaClient instance to prevent
 * opening too many database connections. All repositories, services,
 * utils, and cron jobs should import from this module instead of
 * creating their own PrismaClient instances.
 *
 * Connection pool size is controlled via the `connection_limit` parameter
 * in the DATABASE_URL environment variable.
 */

const globalForPrisma = globalThis;

/** @type {PrismaClient} */
const prisma =
  globalForPrisma.__prisma ??
  new PrismaClient({
    log: [
      { level: "warn", emit: "stdout" },
      { level: "error", emit: "stdout" },
      { level: "query", emit: "event" },
    ],
  });

// Log slow queries (>2 seconds) for production observability
prisma.$on("query", (e) => {
  if (e.duration > 2000) {
    console.warn(`[Prisma Slow Query] ${e.duration}ms — ${e.query}`);
  }
});

// Cache the instance to prevent duplicates during hot reloads (development)
if (process.env.NODE_ENV !== "production") {
  globalForPrisma.__prisma = prisma;
}

// Graceful shutdown — release DB connections on process exit
const shutdown = async () => {
  console.log("[Prisma] Disconnecting database client...");
  await prisma.$disconnect();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
process.on("beforeExit", async () => {
  await prisma.$disconnect();
});

export default prisma;
