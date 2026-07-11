/**
 * Pure destructive-seed safety guard.
 *
 * `prisma/seed.ts` deletes and recreates the demo data graph on every run
 * (see `seedDemoGraph`). This module aborts that write path unless the
 * target is explicitly known to be safe — it never imports `lib/env.ts` or
 * `lib/prisma.ts` (see design's "Seed client isolation" decision), so it can
 * be unit-tested in complete isolation from the app's eager env validation
 * and DB client.
 */

/** Strips credentials from a DATABASE_URL before it is ever logged or thrown in a message. */
export function redactDatabaseUrl(databaseUrl: string | undefined): string {
  if (!databaseUrl) {
    return "(no DATABASE_URL set)";
  }

  try {
    const url = new URL(databaseUrl);
    return `${url.protocol}//${url.host}${url.pathname}`;
  } catch {
    return "(unparseable DATABASE_URL)";
  }
}

/**
 * Aborts (throws) unless the current environment is explicitly safe to run
 * the destructive demo-graph seed against:
 *
 * - `NODE_ENV === "production"` is ALWAYS refused, regardless of any opt-in.
 * - `NODE_ENV` of `"development"` or `"test"` is always allowed.
 * - Any other value (including unset/unknown) is refused UNLESS
 *   `SEED_ALLOW_DESTRUCTIVE=true` is explicitly set, as a deliberate opt-in.
 *
 * Pure function: reads only the passed-in `env` record, never `process.env`
 * directly, so it stays unit-testable without touching real environment
 * variables.
 */
export function assertSeedTargetIsSafe(env: Record<string, string | undefined>): void {
  const nodeEnv = env.NODE_ENV;
  const target = redactDatabaseUrl(env.DATABASE_URL);

  if (nodeEnv === "production") {
    throw new Error(
      `Refusing to run destructive seed: NODE_ENV is "production" (target=${target}). ` +
        "This seed deletes and recreates data — it must never run against production, with or without SEED_ALLOW_DESTRUCTIVE.",
    );
  }

  const isKnownSafeEnv = nodeEnv === "development" || nodeEnv === "test";
  const hasExplicitOptIn = env.SEED_ALLOW_DESTRUCTIVE === "true";

  if (!isKnownSafeEnv && !hasExplicitOptIn) {
    throw new Error(
      `Refusing to run destructive seed: NODE_ENV is ${nodeEnv ? `"${nodeEnv}"` : "unset"} ` +
        `(expected "development" or "test") and target=${target}. ` +
        "Set SEED_ALLOW_DESTRUCTIVE=true to explicitly opt in if this target is intentional.",
    );
  }
}
