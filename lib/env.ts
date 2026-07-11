import { z } from "zod";

/**
 * Fail-fast environment schema.
 *
 * Required variables are the ones the app needs to boot at all
 * (database, cache, auth). Integration variables (storage, email,
 * payments) are optional because those providers are not wired yet —
 * they are validated only when present, so an unset optional var never
 * blocks local development.
 */
const envSchema = z.object({
  DATABASE_URL: z.url("DATABASE_URL must be a valid URL"),
  REDIS_URL: z.url("REDIS_URL must be a valid URL"),
  AUTH_SECRET: z.string().min(32, "AUTH_SECRET must be at least 32 characters long"),
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  AUTH_URL: z.url("AUTH_URL must be a valid URL").optional(),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  S3_BUCKET: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  STRIPE_SECRET_KEY: z.string().optional(),
  STRIPE_WEBHOOK_SECRET: z.string().optional(),
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Validates a raw environment source against the schema above.
 *
 * Pure function: no globals read, no side effects. Every missing or
 * invalid variable is aggregated into a single, actionable error
 * message instead of failing on the first issue.
 */
export function parseEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);

  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `  - ${issue.path.join(".") || "(root)"}: ${issue.message}`)
      .join("\n");

    throw new Error(`Invalid environment variables:\n${issues}`);
  }

  return result.data;
}

/**
 * Guards against this module being pulled into a client bundle.
 *
 * Uses a `typeof window` check instead of the `server-only` package:
 * `server-only` throws on any import outside a React Server Component
 * context, which would break plain Node unit tests. This check is a
 * no-op in Node (no `window`) and only throws in a browser-like
 * context (`window` defined), which keeps it testable.
 */
function assertServerOnly(): void {
  if (typeof window !== "undefined") {
    throw new Error("lib/env.ts must not be imported in client-side code.");
  }
}

assertServerOnly();

/** Eager singleton — fails fast at import time, before any consumer runs. */
export const env = parseEnv(process.env);
