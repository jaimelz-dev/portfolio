// @vitest-environment node
import { describe, expect, it } from "vitest";
import { assertSeedTargetIsSafe, redactDatabaseUrl } from "./seed-guard";

describe("redactDatabaseUrl", () => {
  it("strips credentials from a DATABASE_URL, keeping protocol/host/path", () => {
    const redacted = redactDatabaseUrl("postgresql://portfolio:s3cr3t@db.example.com:5432/portfolio");

    expect(redacted).toBe("postgresql://db.example.com:5432/portfolio");
    expect(redacted).not.toContain("s3cr3t");
    expect(redacted).not.toContain("portfolio:s3cr3t");
  });

  it("returns a clear placeholder when DATABASE_URL is unset", () => {
    expect(redactDatabaseUrl(undefined)).toBe("(no DATABASE_URL set)");
  });

  it("returns a clear placeholder for an unparseable DATABASE_URL", () => {
    expect(redactDatabaseUrl("not-a-valid-url")).toBe("(unparseable DATABASE_URL)");
  });
});

describe("assertSeedTargetIsSafe", () => {
  const prodUrl = "postgresql://portfolio:s3cr3t@prod-db.example.com:5432/portfolio";

  it("refuses when NODE_ENV is production, even with the destructive opt-in set", () => {
    expect(() =>
      assertSeedTargetIsSafe({
        NODE_ENV: "production",
        DATABASE_URL: prodUrl,
        SEED_ALLOW_DESTRUCTIVE: "true",
      }),
    ).toThrow(/production/i);
  });

  it("redacts credentials in the abort message instead of printing them", () => {
    try {
      assertSeedTargetIsSafe({ NODE_ENV: "production", DATABASE_URL: prodUrl });
      throw new Error("expected assertSeedTargetIsSafe to throw");
    } catch (error) {
      const message = (error as Error).message;
      expect(message).not.toContain("s3cr3t");
      expect(message).toContain("prod-db.example.com");
    }
  });

  it("refuses when NODE_ENV is unset/unknown and no destructive opt-in is present", () => {
    expect(() => assertSeedTargetIsSafe({ DATABASE_URL: "postgresql://u:p@host:5432/db" })).toThrow();
  });

  it("refuses for a non-development/test NODE_ENV without the opt-in", () => {
    expect(() =>
      assertSeedTargetIsSafe({ NODE_ENV: "staging", DATABASE_URL: "postgresql://u:p@host:5432/db" }),
    ).toThrow();
  });

  it("allows a non-development/test NODE_ENV when SEED_ALLOW_DESTRUCTIVE=true is set", () => {
    expect(() =>
      assertSeedTargetIsSafe({
        NODE_ENV: "staging",
        DATABASE_URL: "postgresql://u:p@host:5432/db",
        SEED_ALLOW_DESTRUCTIVE: "true",
      }),
    ).not.toThrow();
  });

  it("allows NODE_ENV=development without any opt-in", () => {
    expect(() =>
      assertSeedTargetIsSafe({ NODE_ENV: "development", DATABASE_URL: "postgresql://u:p@host:5432/db" }),
    ).not.toThrow();
  });

  it("allows NODE_ENV=test without any opt-in", () => {
    expect(() =>
      assertSeedTargetIsSafe({ NODE_ENV: "test", DATABASE_URL: "postgresql://u:p@host:5432/db" }),
    ).not.toThrow();
  });
});
