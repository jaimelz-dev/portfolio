# Portfolio & Freelance CRM Platform

A single Next.js application that serves a public portfolio and a private
freelance CRM (projects, rewards, chat, analytics) behind one deploy. It is
built as a **modular monolith**: one codebase, domain-separated modules with
internal Clean Architecture, and hexagonal adapters for external services
(payments, storage, notifications, queues).

## Quick start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create your local environment file from the template and fill in real
   values (`lib/env.ts` validates these at startup and fails fast with a
   clear error if anything required is missing or malformed):
   ```bash
   cp .env.example .env
   ```
3. Generate the Prisma client (required before typecheck, test, or dev —
   the client is generated into `lib/generated/prisma/`, which is gitignored):
   ```bash
   npx prisma generate
   ```
4. Start the dev server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router) |
| UI | React 19, Tailwind CSS v4 (CSS-first, tokens in `app/globals.css`), shadcn/ui, Framer Motion |
| Language | TypeScript 5, strict mode, `@/*` path alias to repo root |
| Data | PostgreSQL + Prisma 7 (`prisma-client` generator) |
| Auth | Auth.js v5 (beta) + `@auth/prisma-adapter` |
| Validation | Zod v4 at every boundary (server actions, route handlers, forms) |
| Async / queues | BullMQ + Redis, `@bull-board` for queue inspection |
| Payments | Stripe |
| Storage | S3-compatible object storage (`@aws-sdk/client-s3`) |
| Email | Resend |
| Testing | Vitest 4 (`jsdom` by default; server-only test files opt into the Node environment) |

> `AGENTS.md` at the repo root flags that this Next.js version has breaking
> changes relative to older training data — read the relevant guide under
> `node_modules/next/dist/docs/` before writing Next.js-specific code.

## Local setup reference

| Step | Command | Notes |
|---|---|---|
| Install deps | `npm install` | |
| Configure environment | `cp .env.example .env` | Edit the copy with real local values. `.env` is gitignored; `.env.example` is tracked as the template. |
| Generate Prisma client | `npx prisma generate` | Re-run after any `prisma/schema.prisma` change. |
| Validate schema (optional) | `npx prisma validate` | Useful after editing the schema or Prisma-related config. |
| Run dev server | `npm run dev` | |

## Scripts

| Script | Command | Purpose |
|---|---|---|
| `npm run dev` | `next dev` | Start the local dev server |
| `npm run build` | `next build` | Production build |
| `npm run start` | `next start` | Run the production build |
| `npm run lint` | `eslint` | Lint the codebase |
| `npm run typecheck` | `tsc --noEmit` | Type-check without emitting output |
| `npm test` | `vitest run` | Run the full test suite once |
| `npm run test:watch` | `vitest` | Run tests in watch mode |

## Folder structure

```
app/                    App Router: routes, layouts, route groups (public/auth/client/admin), api/
components/ui/          shadcn/ui primitives
core/                   Cross-cutting monolith core (not a domain module)
  auth/                 Auth.js v5 config, session, callbacks
  rbac/                 Permissions, can()/requirePermission() guards
  modules/              Module activation system
  config/               SystemConfig reads, feature flags
modules/                Domains, each with internal Clean Architecture
  projects/ rewards/ chat/ analytics/
    domain/              Pure entities + rules, zero external deps
    application/          Use cases; depends only on domain + ports
    infrastructure/       Implements ports (e.g. Prisma repositories)
    presentation/         Server actions + UI; orchestrates only
infrastructure/         Hexagonal adapters for real external integrations
  payments/ notifications/ storage/ redis/
lib/                    Shared utilities: env validation, Prisma client, logger
  generated/prisma/       Generated Prisma client (gitignored)
prisma/                 schema.prisma + migrations
```

Dependency direction is one-way: `presentation → application → domain`;
`infrastructure` implements ports defined by `application`/`domain`. Domain
code never imports Prisma, Stripe, or Next.js. Modules grow into the full
four layers progressively — trivial modules can start with just `domain` +
`presentation`.

## Documentation

Deeper architecture and process docs live outside this file:

- [`docs/coding-style.md`](docs/coding-style.md) — coding conventions pointer
- `.claude/docs/architecture.md` — architecture rationale (local planning doc, gitignored)
- `.claude/projects/CONVENTIONS.md` — cross-cutting execution conventions (local planning doc, gitignored)

The `.claude/` links above resolve locally for contributors working from a
full checkout; they are intentionally excluded from version control (see
`.gitignore`) and will not resolve on a bare clone of the public repository.

## Testing

Strict TDD is required for non-trivial logic: write the failing test first,
implement the minimum to pass, then refactor in green. Server-side unit
tests (e.g. `lib/*.test.ts`) opt into the Node test environment with a
`// @vitest-environment node` docblock; the global config stays on `jsdom`
for component tests.
