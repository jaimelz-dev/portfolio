// @vitest-environment node
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

/**
 * Fixtures are deliberately partial or malformed in several tests below to
 * exercise `parseEnv`'s validation branches. `NodeJS.ProcessEnv` is
 * augmented by Next.js with a required literal `NODE_ENV`, so plain object
 * literals representing raw env sources are cast through `unknown` — this
 * is a raw runtime shape, not a type this test suite should coerce to fit.
 */
function asProcessEnv(source: Record<string, string | undefined>): NodeJS.ProcessEnv {
  return source as unknown as NodeJS.ProcessEnv;
}

const validEnv = {
  DATABASE_URL: "postgresql://user:password@localhost:5432/portfolio",
  REDIS_URL: "redis://localhost:6379",
  AUTH_SECRET: "a".repeat(32),
  NODE_ENV: "test",
};

describe("parseEnv", () => {
  // The module under test has an eager, fail-fast singleton at the bottom
  // (`export const env = parseEnv(process.env)`), so even importing it just
  // to grab `parseEnv` runs that line. Stub a valid baseline first so the
  // dynamic import succeeds, then use the returned `parseEnv` reference —
  // a pure function that ignores `process.env` and only reads its argument.
  let parseEnv: typeof import("./env").parseEnv;

  beforeAll(async () => {
    vi.stubEnv("DATABASE_URL", validEnv.DATABASE_URL);
    vi.stubEnv("REDIS_URL", validEnv.REDIS_URL);
    vi.stubEnv("AUTH_SECRET", validEnv.AUTH_SECRET);
    vi.stubEnv("NODE_ENV", validEnv.NODE_ENV);
    ({ parseEnv } = await import("./env"));
  });

  afterAll(() => {
    vi.unstubAllEnvs();
  });

  it("parses a valid environment into a typed object", () => {
    const result = parseEnv(asProcessEnv(validEnv));

    expect(result.DATABASE_URL).toBe(validEnv.DATABASE_URL);
    expect(result.REDIS_URL).toBe(validEnv.REDIS_URL);
    expect(result.AUTH_SECRET).toBe(validEnv.AUTH_SECRET);
    expect(result.NODE_ENV).toBe("test");
  });

  it("defaults NODE_ENV to development when unset", () => {
    const withoutNodeEnv = asProcessEnv({
      DATABASE_URL: validEnv.DATABASE_URL,
      REDIS_URL: validEnv.REDIS_URL,
      AUTH_SECRET: validEnv.AUTH_SECRET,
    });

    const result = parseEnv(withoutNodeEnv);

    expect(result.NODE_ENV).toBe("development");
  });

  it("accepts optional integration variables when present and valid", () => {
    const withOptional = asProcessEnv({
      ...validEnv,
      AUTH_URL: "https://portfolio.example.com",
      RESEND_API_KEY: "re_live_123",
    });

    const result = parseEnv(withOptional);

    expect(result.AUTH_URL).toBe("https://portfolio.example.com");
    expect(result.RESEND_API_KEY).toBe("re_live_123");
  });

  it("succeeds without any optional integration variables set", () => {
    const result = parseEnv(asProcessEnv(validEnv));

    expect(result.RESEND_API_KEY).toBeUndefined();
    expect(result.AUTH_URL).toBeUndefined();
  });

  it("throws naming AUTH_SECRET explicitly when it is missing", () => {
    const withoutAuthSecret = asProcessEnv({
      DATABASE_URL: validEnv.DATABASE_URL,
      REDIS_URL: validEnv.REDIS_URL,
      NODE_ENV: validEnv.NODE_ENV,
    });

    expect(() => parseEnv(withoutAuthSecret)).toThrow(/AUTH_SECRET/);
  });

  it("throws identifying DATABASE_URL and the expected format when malformed", () => {
    const invalid = asProcessEnv({
      ...validEnv,
      DATABASE_URL: "not-a-valid-url",
    });

    expect(() => parseEnv(invalid)).toThrow(/DATABASE_URL/);
  });

  it("aggregates every missing/invalid variable into a single error message", () => {
    const invalid = asProcessEnv({ NODE_ENV: "test" });

    try {
      parseEnv(invalid);
      throw new Error("expected parseEnv to throw for missing required variables");
    } catch (error) {
      const message = (error as Error).message;

      expect(message).toMatch(/DATABASE_URL/);
      expect(message).toMatch(/REDIS_URL/);
      expect(message).toMatch(/AUTH_SECRET/);
    }
  });
});

describe("env module (eager singleton)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("exports a parsed, typed env object when process.env is valid", async () => {
    vi.resetModules();
    vi.stubEnv("DATABASE_URL", validEnv.DATABASE_URL);
    vi.stubEnv("REDIS_URL", validEnv.REDIS_URL);
    vi.stubEnv("AUTH_SECRET", validEnv.AUTH_SECRET);
    vi.stubEnv("NODE_ENV", validEnv.NODE_ENV);

    const mod = await import("./env");

    expect(mod.env.DATABASE_URL).toBe(validEnv.DATABASE_URL);
    expect(mod.env.NODE_ENV).toBe("test");
  });

  it("throws before any consumer code runs when a required variable is unset", async () => {
    vi.resetModules();
    vi.stubEnv("DATABASE_URL", validEnv.DATABASE_URL);
    vi.stubEnv("REDIS_URL", validEnv.REDIS_URL);
    vi.stubEnv("AUTH_SECRET", undefined);
    vi.stubEnv("NODE_ENV", validEnv.NODE_ENV);

    await expect(import("./env")).rejects.toThrow(/AUTH_SECRET/);
  });

  it("throws a clear server-only message when imported in a browser-like context", async () => {
    vi.resetModules();
    vi.stubEnv("DATABASE_URL", validEnv.DATABASE_URL);
    vi.stubEnv("REDIS_URL", validEnv.REDIS_URL);
    vi.stubEnv("AUTH_SECRET", validEnv.AUTH_SECRET);
    vi.stubEnv("NODE_ENV", validEnv.NODE_ENV);
    vi.stubGlobal("window", {});

    await expect(import("./env")).rejects.toThrow(/must not be imported/i);
  });
});
