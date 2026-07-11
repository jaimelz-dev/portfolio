/**
 * Thin database seed writer.
 *
 * All data shape, referential integrity, and determinism logic lives in the
 * pure builders in `./seed-data` (unit-tested offline in `prisma/seed-data.test.ts`).
 * This file only orchestrates DB writes in FK-safe order and idempotency — it
 * has no business logic of its own, so it is intentionally excluded from unit
 * tests (see data-schema spec, "Seed Wiring and DB Writer").
 *
 * This module owns its own `PrismaClient` instance instead of importing the
 * `@/lib/prisma` app singleton: that singleton imports `@/lib/env`, whose
 * eager Zod schema requires `REDIS_URL` and `AUTH_SECRET`, which a plain
 * `tsx` seed invocation does not have. Reading `DATABASE_URL` directly (via
 * `dotenv/config`) decouples this script from the rest of the app's runtime
 * environment.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { Prisma, PrismaClient } from "@/lib/generated/prisma/client";
import {
  buildAdminUser,
  buildBasePermissions,
  buildDemoClients,
  buildDemoModules,
  buildDemoSystemConfig,
  buildPointsLedger,
  buildRewardAccounts,
  buildRolePermissions,
  buildSampleConversations,
  buildSampleMessages,
  buildSampleProjectRequests,
  buildSampleProjects,
  type SeedConversation,
  type SeedMessage,
  type SeedModule,
  type SeedPermission,
  type SeedPointsLedgerEntry,
  type SeedProject,
  type SeedProjectRequest,
  type SeedRewardAccount,
  type SeedRolePermission,
  type SeedSystemConfig,
  type SeedUser,
} from "./seed-data";
import { assertSeedTargetIsSafe, redactDatabaseUrl } from "./seed-guard";

const adapter = new PrismaPg(process.env.DATABASE_URL!);
const prisma = new PrismaClient({ adapter });

interface StableFixtures {
  permissions: SeedPermission[];
  rolePermissions: SeedRolePermission[];
  modules: SeedModule[];
  admin: SeedUser;
  systemConfig: SeedSystemConfig;
}

interface DemoGraph {
  clients: SeedUser[];
  requests: SeedProjectRequest[];
  projects: SeedProject[];
  rewardAccounts: SeedRewardAccount[];
  conversations: SeedConversation[];
  messages: SeedMessage[];
  ledger: SeedPointsLedgerEntry[];
}

/**
 * Stable rows (permissions, role grants, modules, admin user, system config)
 * are upserted so re-running the seed never duplicates rows or drifts from
 * the builder output.
 */
async function seedStableFixtures({
  permissions,
  rolePermissions,
  modules,
  admin,
  systemConfig,
}: StableFixtures): Promise<void> {
  const permissionRecords = await Promise.all(
    permissions.map((permission) =>
      prisma.permission.upsert({
        where: { name: permission.name },
        update: {},
        create: { name: permission.name },
      }),
    ),
  );
  console.log(`Seeded ${permissionRecords.length} permissions.`);

  const permissionIdByName = new Map(permissionRecords.map((record) => [record.name, record.id]));

  await Promise.all(
    rolePermissions.map((rolePermission) => {
      const permissionId = permissionIdByName.get(rolePermission.permissionName);
      if (!permissionId) {
        throw new Error(`Unknown permission name in seed data: ${rolePermission.permissionName}`);
      }

      return prisma.rolePermission.upsert({
        where: { role_permissionId: { role: rolePermission.role, permissionId } },
        update: {},
        create: { role: rolePermission.role, permissionId },
      });
    }),
  );
  console.log(`Seeded ${rolePermissions.length} role-permission grants.`);

  await Promise.all(
    modules.map((module) =>
      prisma.module.upsert({
        where: { name: module.name },
        update: { enabled: module.enabled },
        create: { name: module.name, enabled: module.enabled },
      }),
    ),
  );
  console.log(`Seeded ${modules.length} modules.`);

  await prisma.user.upsert({
    where: { email: admin.email },
    update: { name: admin.name, role: admin.role, passwordHash: admin.passwordHash },
    create: {
      id: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
      passwordHash: admin.passwordHash,
    },
  });
  console.log(`Seeded admin user ${admin.email}.`);

  const discountTiers = systemConfig.discountTiers as unknown as Prisma.InputJsonValue;

  await prisma.systemConfig.upsert({
    where: { id: systemConfig.id },
    update: {
      hourlyRate: systemConfig.hourlyRate,
      margin: systemConfig.margin,
      discountTiers,
    },
    create: {
      id: systemConfig.id,
      hourlyRate: systemConfig.hourlyRate,
      margin: systemConfig.margin,
      discountTiers,
    },
  });
  console.log("Seeded system config.");
}

/**
 * The volatile demo graph (clients, requests, projects, conversations,
 * messages, points ledger) is deleted and fully recreated on every run,
 * inside one transaction, so re-seeding always starts from a known state.
 * Deletes run child -> parent; creates run parent -> child.
 */
async function seedDemoGraph({
  clients,
  requests,
  projects,
  rewardAccounts,
  conversations,
  messages,
  ledger,
}: DemoGraph): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.message.deleteMany({});
    await tx.pointsLedger.deleteMany({});
    await tx.conversation.deleteMany({});
    await tx.project.deleteMany({});
    await tx.projectRequest.deleteMany({});
    await tx.rewardAccount.deleteMany({});
    await tx.user.deleteMany({ where: { role: "CLIENT" } });

    await tx.user.createMany({
      data: clients.map((client) => ({
        id: client.id,
        email: client.email,
        name: client.name,
        role: client.role,
        passwordHash: client.passwordHash,
      })),
    });
    await tx.projectRequest.createMany({ data: requests });
    await tx.project.createMany({ data: projects });
    await tx.rewardAccount.createMany({ data: rewardAccounts });
    await tx.conversation.createMany({ data: conversations });
    await tx.message.createMany({ data: messages });
    await tx.pointsLedger.createMany({ data: ledger });
  });

  console.log(
    `Seeded demo graph: ${clients.length} clients, ${requests.length} requests, ${projects.length} projects, ` +
      `${conversations.length} conversations, ${messages.length} messages, ${ledger.length} ledger entries.`,
  );
}

async function main(): Promise<void> {
  assertSeedTargetIsSafe(process.env);
  console.log(`Seeding database at ${redactDatabaseUrl(process.env.DATABASE_URL)}...`);

  const permissions = buildBasePermissions();
  const rolePermissions = buildRolePermissions(permissions);
  const modules = buildDemoModules();
  const admin = buildAdminUser();
  const systemConfig = buildDemoSystemConfig();

  const clients = buildDemoClients();
  const requests = buildSampleProjectRequests(clients);
  const projects = buildSampleProjects(requests);
  const rewardAccounts = buildRewardAccounts(clients);
  const conversations = buildSampleConversations(projects);
  const messages = buildSampleMessages(conversations, projects, admin);
  const ledger = buildPointsLedger(rewardAccounts, projects);

  await seedStableFixtures({ permissions, rolePermissions, modules, admin, systemConfig });
  await seedDemoGraph({ clients, requests, projects, rewardAccounts, conversations, messages, ledger });

  console.log("Seed complete.");
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
