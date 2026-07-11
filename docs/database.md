# Database Reference

This document describes the Prisma data layer defined in `prisma/schema.prisma`: 14 models, 2 enums, and the deterministic demo seed that populates them. It is the source of truth for anyone setting up a local database or reviewing schema changes.

## Quick path

1. Point `DATABASE_URL` at a reachable Postgres instance (local via `docker compose up -d`, or any Postgres you control).
2. Run `npx prisma migrate dev` to apply the offline-authored initial migration.
3. Run `npm run db:seed` to populate demo data.
4. See [Live-Gate Procedure](#live-gate-procedure-user-assisted) below for full step-by-step instructions and fallbacks.

## Entity-Relationship Diagram

```mermaid
erDiagram
    User ||--o{ Account : "has"
    User ||--o{ Session : "has"
    User ||--o{ ProjectRequest : "creates"
    User ||--o{ Project : "owns"
    User ||--o{ Message : "authors"
    User ||--o| RewardAccount : "has"
    Permission ||--o{ RolePermission : "granted via"
    Role ||--o{ RolePermission : "assigned to"
    Role ||--o{ User : "classifies"
    ProjectStatus ||--o{ ProjectRequest : "classifies"
    ProjectRequest ||--o| Project : "promotes to"
    Project ||--o| Conversation : "has"
    Project ||--o{ PointsLedger : "optionally linked to"
    Conversation ||--o{ Message : "contains"
    RewardAccount ||--o{ PointsLedger : "tracks"

    User {
        string id PK
        string name
        string email UK
        datetime emailVerified
        string image
        string passwordHash
        Role role
        datetime createdAt
        datetime updatedAt
    }

    Permission {
        string id PK
        string name UK
        datetime createdAt
    }

    RolePermission {
        Role role PK
        string permissionId PK_FK
        datetime createdAt
    }

    Module {
        string id PK
        string name UK
        boolean enabled
        json config
        datetime createdAt
        datetime updatedAt
    }

    Account {
        string id PK
        string userId FK
        string type
        string provider
        string providerAccountId
        datetime createdAt
    }

    Session {
        string id PK
        string sessionToken UK
        string userId FK
        datetime expires
        datetime createdAt
    }

    VerificationToken {
        string identifier
        string token
        datetime expires
        datetime createdAt
    }

    ProjectRequest {
        string id PK
        string clientId FK
        int weeks
        int hoursPerWeek
        int totalHours
        decimal basePrice
        decimal finalPrice
        ProjectStatus status
        datetime createdAt
        datetime updatedAt
    }

    Project {
        string id PK
        string requestId UK_FK
        string clientId FK
        int hoursWorked
        datetime createdAt
        datetime updatedAt
    }

    Conversation {
        string id PK
        string projectId UK_FK
        datetime createdAt
        datetime updatedAt
    }

    Message {
        string id PK
        string conversationId FK
        string authorId FK
        string content
        boolean read
        datetime createdAt
    }

    RewardAccount {
        string id PK
        string userId UK_FK
        datetime createdAt
        datetime updatedAt
    }

    PointsLedger {
        string id PK
        string rewardAccountId FK
        int delta
        string reason
        string projectId FK
        datetime createdAt
    }

    SystemConfig {
        string id PK
        decimal hourlyRate
        decimal margin
        json discountTiers
        datetime createdAt
        datetime updatedAt
    }

    Role {
        string ADMIN
        string CLIENT
    }

    ProjectStatus {
        string PENDING
        string REVIEWING
        string ACCEPTED
        string REJECTED
        string IN_PROGRESS
        string COMPLETED
    }
```

> Mermaid's `erDiagram` has no native enum block, so `Role` and `ProjectStatus` are rendered as entities listing their allowed values, connected to the models that use them.

## Table Reference

### Auth.js + RBAC

| Model | Purpose | Key fields | Notable constraints |
|-------|---------|------------|----------------------|
| `User` | Application account (client or admin), also the Auth.js `AdapterUser`. | `email`, `passwordHash` (nullable for OAuth-only users), `role` | `email` unique; `passwordHash` is `null` for OAuth users |
| `Permission` | Named capability (e.g. `project.create`). | `name` | `name` unique |
| `RolePermission` | Grants a `Permission` to a `Role`. | `role`, `permissionId` | `@@id([role, permissionId])` — a role cannot be granted the same permission twice; cascades on `Permission` delete |
| `Module` | Feature-flag toggle for optional app modules. | `name`, `enabled`, `config` | `name` unique; standalone, no relations |
| `Account` | Auth.js OAuth account link. | `provider`, `providerAccountId` | `@@unique([provider, providerAccountId])`; cascades on `User` delete |
| `Session` | Auth.js active session. | `sessionToken` | `sessionToken` unique; cascades on `User` delete |
| `VerificationToken` | Auth.js email/magic-link verification token. | `identifier`, `token` | `@@unique([identifier, token])`; no scalar id (compound key only) |

### Domain (projects, chat, rewards)

| Model | Purpose | Key fields | Notable constraints |
|-------|---------|------------|----------------------|
| `ProjectRequest` | A client's request for a project quote. | `weeks`, `hoursPerWeek`, `totalHours`, `basePrice`, `finalPrice`, `status` | `status` defaults to `PENDING`; cascades on `User` (client) delete |
| `Project` | An accepted request promoted to an active engagement. | `requestId`, `hoursWorked` | `requestId` unique — 1:1 promotion, a request can produce at most one project; cascades on `ProjectRequest` and `User` delete |
| `Conversation` | Chat thread tied to exactly one project. | `projectId` | `projectId` unique — 1:1 with `Project`; cascades on `Project` delete |
| `Message` | A single chat message. | `content`, `read`, `authorId` | Append-only (no `updatedAt`); cascades on `Conversation` delete, but **restricts** `User` delete (preserves authorship) |
| `RewardAccount` | A user's points/rewards wallet. | `userId` | `userId` unique — 1:1 with `User`; cascades on `User` delete |
| `PointsLedger` | Append-only ledger of point movements. | `delta`, `reason`, `projectId` (optional) | Cascades on `RewardAccount` delete; `projectId` uses **SetNull** — ledger history survives project deletion |

### Configuration

| Model | Purpose | Key fields | Notable constraints |
|-------|---------|------------|----------------------|
| `SystemConfig` | Singleton row holding all editable pricing/business values. | `hourlyRate`, `margin`, `discountTiers` | `id` is a fixed sentinel `"default"` — application code enforces the single-row invariant via `upsert`/`findUniqueOrThrow({ where: { id: "default" } })`, not a DB-level CHECK |

## Enums

| Enum | Values |
|------|--------|
| `Role` | `ADMIN`, `CLIENT` |
| `ProjectStatus` | `PENDING`, `REVIEWING`, `ACCEPTED`, `REJECTED`, `IN_PROGRESS`, `COMPLETED` |

## SystemConfig — editable business values

`hourlyRate`, `margin`, and `discountTiers` are the **only** source of pricing figures in this application. Application code MUST read them from `SystemConfig` (`id = "default"`) at request time — these values MUST NEVER be hardcoded as literals in business logic, since they are meant to be edited by an admin without a code deploy.

## Seed data overview

The seed is split into two layers, matching the design's builder/writer separation:

| Layer | File | Responsibility |
|-------|------|-----------------|
| Pure builders | `prisma/seed-data.ts` | Deterministic, side-effect-free functions that return plain fixture objects (permissions, role grants, admin user, demo clients, modules, system config, sample projects/conversations/messages/ledger entries). No DB I/O, no `Date.now()`/`Math.random()`/`faker` — fully unit-tested (`prisma/seed-data.test.ts`, 19 tests). |
| Thin writer | `prisma/seed.ts` | Owns its own `PrismaClient`/`PrismaPg` instance (decoupled from the app's `lib/prisma` singleton and its Zod-validated env), consumes the builder outputs, and performs the actual database writes. Excluded from unit tests — it has no logic of its own to test beyond "call Prisma with these rows." |

**Idempotency**: re-running `npm run db:seed` is safe.

- Stable rows (`Permission`, `RolePermission`, `Module`, the admin `User` by email, `SystemConfig` by `id = "default"`) are **upserted** — re-seeding never duplicates them.
- The volatile demo graph (demo clients → their requests → projects → conversations → messages → reward accounts → points ledger) is **deleted and recreated** inside a single `$transaction`, in child-to-parent delete order, so every re-seed starts from a known, consistent state.

All seed data is obviously fake: every email ends in `@example.com`, and names are prefixed `Demo`. No real PII is ever present in seed fixtures.

## Live-Gate Procedure (user-assisted)

The steps below require a reachable Postgres instance and were **not** run automatically in this session (Docker/Postgres was unavailable in the apply sandbox — see the offline DoD gate evidence below). Run them yourself once you have Docker or another Postgres instance available.

1. **Make Postgres reachable** — choose one:
   - Enable Docker Desktop's WSL integration for this distro, then run:
     ```bash
     docker compose up -d
     ```
     This starts the single `postgres:17-alpine` service defined in `docker-compose.yml` (user/password/db all `portfolio`, port `5432`), and waits for its healthcheck (`pg_isready`).
   - **Or** point `DATABASE_URL` in your `.env` at any Postgres you already control (local install, cloud instance, etc.) — no compose needed in this case.
2. **Confirm `DATABASE_URL` matches your Postgres**. For the bundled compose file, it must be:
   ```
   DATABASE_URL=postgresql://portfolio:portfolio@localhost:5432/portfolio
   ```
3. **Apply the migration**:
   ```bash
   npx prisma migrate dev
   ```
   - On a fresh/empty database, this finds no `_prisma_migrations` table, applies `prisma/migrations/20260711230000_init/`, and computes its checksum from `migration.sql` at apply time — no drift is possible on a first run.
   - **Fallback for a pre-existing database** (already has objects that were not created by this migration): baseline it first, then apply normally —
     ```bash
     npx prisma migrate resolve --applied 20260711230000_init
     ```
4. **Seed demo data**:
   ```bash
   npm run db:seed
   ```
   The seed deletes and recreates the demo data graph on every run, so it refuses to start unless the target is explicitly safe (see `prisma/seed-guard.ts`): it always aborts when `NODE_ENV=production`, and otherwise requires `NODE_ENV` to be `development` or `test`. If neither applies to your setup (e.g. a shell with no `NODE_ENV` set), either export `NODE_ENV=development` or set `SEED_ALLOW_DESTRUCTIVE=true` before running the command above.
5. **Expected outcome**: `migrate dev` reports the migration as applied with no drift, and `db:seed` logs `Seed complete.` with no errors. Verify with any Postgres client (e.g. `psql`, Prisma Studio) that stable rows (permissions, admin user, system config) and the demo graph (clients, requests, projects, conversations, messages, reward accounts, ledger entries) exist.

If step 3 or step 4 fails for any reason other than a connection error, treat it as a real bug — the offline gates (schema validity, seed builder unit tests, `tsc`, `lint`) have already passed; the only untested surface at that point is the live database interaction itself.

## Checklist

- [ ] Every model in `prisma/schema.prisma` appears in the ER diagram above, with a row in the Table Reference.
- [ ] No phantom models exist in this document that are not in the schema.
- [ ] `DATABASE_URL` matches the compose credentials (or your own Postgres) before running `migrate dev`.
- [ ] `NODE_ENV` is `development`/`test`, or `SEED_ALLOW_DESTRUCTIVE=true` is set, before running `db:seed` (the seed refuses non-dev/test targets by default and always refuses production).
- [ ] `npm run db:seed` completes with `Seed complete.` and no errors.

## Next step

Once the live-gate procedure succeeds, hitos 02/03/06/13 (which depend on this data layer) can begin implementation against a real, seeded database.
