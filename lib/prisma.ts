import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/lib/generated/prisma/client";
import { env } from "@/lib/env";

/**
 * The Prisma 7 `prisma-client` generator's query engine ("client") requires
 * an active driver adapter — it no longer accepts a bare connection string
 * on the `PrismaClient` constructor. `PrismaPg` wraps `pg` and is
 * constructed lazily: no socket is opened until the client actually issues
 * a query, so this module can be imported in tests without a live database.
 */
const adapter = new PrismaPg(env.DATABASE_URL);

/**
 * Prevents Next.js dev-mode hot-reloading from spawning a new PrismaClient
 * (and a new connection pool) on every module re-evaluation. Cached only
 * outside production, where the process is long-lived and never reloads.
 */
const globalForPrisma = globalThis as unknown as {
  __prisma?: PrismaClient;
};

function createPrismaClient(): PrismaClient {
  return new PrismaClient({ adapter });
}

export const prisma: PrismaClient =
  env.NODE_ENV === "production" ? createPrismaClient() : (globalForPrisma.__prisma ??= createPrismaClient());
