// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `lib/prisma.ts` transitively imports `lib/env.ts`, which eagerly parses
 * `process.env` at module load time. Every test below stubs a valid
 * baseline environment before dynamically importing the module under test,
 * mirroring the pattern established in `lib/env.test.ts`.
 */
const validEnv = {
  DATABASE_URL: "postgresql://user:password@localhost:5432/portfolio",
  REDIS_URL: "redis://localhost:6379",
  AUTH_SECRET: "a".repeat(32),
};

function stubValidEnv(nodeEnv: string): void {
  vi.stubEnv("DATABASE_URL", validEnv.DATABASE_URL);
  vi.stubEnv("REDIS_URL", validEnv.REDIS_URL);
  vi.stubEnv("AUTH_SECRET", validEnv.AUTH_SECRET);
  vi.stubEnv("NODE_ENV", nodeEnv);
}

describe("lib/prisma", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    // Clear any singleton cached on globalThis by a previous test so
    // module re-evaluation in the next test starts from a clean slate.
    delete (globalThis as Record<string, unknown>).__prisma;
  });

  it("exposes a PrismaClient-shaped surface without connecting to a live database", async () => {
    stubValidEnv("test");

    const { prisma } = await import("./prisma");

    expect(typeof prisma.$connect).toBe("function");
    expect(typeof prisma.$disconnect).toBe("function");
  });

  it("returns the identical instance across repeated imports (singleton)", async () => {
    stubValidEnv("test");

    const first = await import("./prisma");
    const second = await import("./prisma");

    expect(second.prisma).toBe(first.prisma);
  });

  it("reuses the globalThis-cached instance on simulated dev-mode HMR reload when not in production", async () => {
    stubValidEnv("development");

    const beforeReload = await import("./prisma");
    const cachedOnGlobal = (globalThis as Record<string, unknown>).__prisma;

    expect(cachedOnGlobal).toBe(beforeReload.prisma);

    // Simulate Next.js dev-mode HMR: the module graph is reset, but the
    // Node.js process (and therefore globalThis) survives the reload.
    vi.resetModules();
    const afterReload = await import("./prisma");

    expect(afterReload.prisma).toBe(beforeReload.prisma);
  });

  it("does not cache the instance on globalThis in production", async () => {
    stubValidEnv("production");

    await import("./prisma");

    expect((globalThis as Record<string, unknown>).__prisma).toBeUndefined();
  });

  it("creates a fresh instance on module reload in production (no globalThis cache to reuse)", async () => {
    stubValidEnv("production");

    const first = await import("./prisma");
    vi.resetModules();
    const second = await import("./prisma");

    expect(second.prisma).not.toBe(first.prisma);
  });
});
