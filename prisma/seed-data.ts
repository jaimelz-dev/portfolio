/**
 * Pure, deterministic seed builders for the demo data graph.
 *
 * Every function here is a pure function: no Date.now(), no Math.random(),
 * no faker, and no DB/network I/O. Given the same input, a builder always
 * returns the same output — this is what makes the module unit-testable
 * without a live database (see `prisma/seed.ts` for the thin DB writer that
 * consumes these builders).
 *
 * All emails are `@example.com` and all names are clearly labelled "Demo" —
 * this is fixture data, never real PII.
 */
import type { ProjectStatus, Role } from "@/lib/generated/prisma/enums";

export interface SeedPermission {
  name: string;
}

export interface SeedRolePermission {
  role: Role;
  permissionName: string;
}

export interface SeedUser {
  id: string;
  email: string;
  name: string;
  role: Role;
  /**
   * Clearly-fake placeholder — never a real bcrypt/argon hash. `null` for
   * demo clients (they authenticate via OAuth-only in this fixture graph).
   */
  passwordHash: string | null;
}

export interface SeedModule {
  name: string;
  enabled: boolean;
}

export interface SeedDiscountTier {
  minHours: number;
  discountPercent: number;
}

export interface SeedSystemConfig {
  id: "default";
  hourlyRate: number;
  margin: number;
  discountTiers: SeedDiscountTier[];
}

export interface SeedProjectRequest {
  id: string;
  clientId: string;
  weeks: number;
  hoursPerWeek: number;
  totalHours: number;
  basePrice: number;
  finalPrice: number;
  status: ProjectStatus;
}

export interface SeedProject {
  id: string;
  requestId: string;
  clientId: string;
  hoursWorked: number;
}

export interface SeedConversation {
  id: string;
  projectId: string;
}

export interface SeedMessage {
  id: string;
  conversationId: string;
  authorId: string;
  content: string;
  read: boolean;
}

export interface SeedRewardAccount {
  id: string;
  userId: string;
}

export interface SeedPointsLedgerEntry {
  id: string;
  rewardAccountId: string;
  delta: number;
  reason: string;
  projectId: string | null;
}

/** Deterministic status cycle so the demo graph exercises more than one lifecycle stage. */
const SAMPLE_REQUEST_STATUSES: ProjectStatus[] = ["ACCEPTED", "PENDING", "REVIEWING"];

/** Single source of truth for the demo hourly rate, reused by SystemConfig and pricing. */
const DEMO_HOURLY_RATE = 45;
const DEMO_MARGIN = 15;
const DEMO_HOURS_PER_WEEK = 10;

const BASE_PERMISSIONS = [
  "project.create",
  "project.view",
  "project.update",
  "chat.send",
  "chat.view",
  "module.manage",
  "reward.view",
] as const;

/** Permissions a CLIENT role is allowed to hold — everything else is ADMIN-only. */
const CLIENT_PERMISSIONS: readonly string[] = [
  "project.create",
  "project.view",
  "chat.send",
  "chat.view",
  "reward.view",
];

export function buildBasePermissions(): SeedPermission[] {
  return BASE_PERMISSIONS.map((name) => ({ name }));
}

export function buildRolePermissions(permissions: SeedPermission[]): SeedRolePermission[] {
  const names = permissions.map((permission) => permission.name);

  const adminAssignments: SeedRolePermission[] = names.map((permissionName) => ({
    role: "ADMIN",
    permissionName,
  }));

  const clientAssignments: SeedRolePermission[] = names
    .filter((name) => CLIENT_PERMISSIONS.includes(name))
    .map((permissionName) => ({ role: "CLIENT", permissionName }));

  return [...adminAssignments, ...clientAssignments];
}

export function buildAdminUser(): SeedUser {
  return {
    id: "demo-admin",
    email: "admin@example.com",
    name: "Demo Admin",
    role: "ADMIN",
    passwordHash: "demo-seed-placeholder-hash-not-real",
  };
}

export function buildDemoClients(count = 3): SeedUser[] {
  return Array.from({ length: count }, (_, index) => {
    const n = index + 1;

    return {
      id: `demo-client-${n}`,
      email: `client${n}@example.com`,
      name: `Demo Client ${n}`,
      role: "CLIENT",
      passwordHash: null,
    };
  });
}

export function buildDemoModules(): SeedModule[] {
  return [
    { name: "project-management", enabled: true },
    { name: "chat", enabled: true },
    { name: "rewards", enabled: false },
  ];
}

/** Obviously-demo business figures — never hardcoded in application code (see spec). */
export function buildDemoSystemConfig(): SeedSystemConfig {
  return {
    id: "default",
    hourlyRate: DEMO_HOURLY_RATE,
    margin: DEMO_MARGIN,
    discountTiers: [
      { minHours: 200, discountPercent: 5 },
      { minHours: 500, discountPercent: 10 },
      { minHours: 1000, discountPercent: 15 },
    ],
  };
}

export function buildSampleProjectRequests(clients: SeedUser[]): SeedProjectRequest[] {
  return clients.map((client, index) => {
    const n = index + 1;
    const weeks = 4 + index;
    const hoursPerWeek = DEMO_HOURS_PER_WEEK;
    const totalHours = weeks * hoursPerWeek;
    const basePrice = totalHours * DEMO_HOURLY_RATE;

    return {
      id: `demo-request-${n}`,
      clientId: client.id,
      weeks,
      hoursPerWeek,
      totalHours,
      basePrice,
      finalPrice: basePrice,
      status: SAMPLE_REQUEST_STATUSES[index % SAMPLE_REQUEST_STATUSES.length],
    };
  });
}

/** Only ACCEPTED requests are promoted to a Project — mirrors the 1:1 promotion contract. */
export function buildSampleProjects(requests: SeedProjectRequest[]): SeedProject[] {
  return requests
    .filter((request) => request.status === "ACCEPTED")
    .map((request, index) => ({
      id: `demo-project-${index + 1}`,
      requestId: request.id,
      clientId: request.clientId,
      hoursWorked: 0,
    }));
}

export function buildRewardAccounts(clients: SeedUser[]): SeedRewardAccount[] {
  return clients.map((client, index) => ({
    id: `demo-reward-account-${index + 1}`,
    userId: client.id,
  }));
}

export function buildSampleConversations(projects: SeedProject[]): SeedConversation[] {
  return projects.map((project, index) => ({
    id: `demo-conversation-${index + 1}`,
    projectId: project.id,
  }));
}

export function buildSampleMessages(
  conversations: SeedConversation[],
  projects: SeedProject[],
  admin: SeedUser,
): SeedMessage[] {
  return conversations.flatMap((conversation, index) => {
    const project = projects[index];
    const n = index + 1;

    return [
      {
        id: `demo-message-${n}-1`,
        conversationId: conversation.id,
        authorId: project.clientId,
        content: "Hi, when can we start the project?",
        read: true,
      },
      {
        id: `demo-message-${n}-2`,
        conversationId: conversation.id,
        authorId: admin.id,
        content: "We can kick off next week.",
        read: false,
      },
    ];
  });
}

/**
 * Pairs each reward account with the project owned by that SAME client (via
 * `clientId`), never by array position — a client with no accepted request
 * has no project and its ledger entry gets `projectId: null` (see RELY-001:
 * the previous index-based pairing leaked an unrelated client's project
 * whenever more than one request was ACCEPTED).
 */
export function buildPointsLedger(
  rewardAccounts: SeedRewardAccount[],
  projects: SeedProject[],
): SeedPointsLedgerEntry[] {
  const projectByClientId = new Map(projects.map((project) => [project.clientId, project]));

  return rewardAccounts.map((account, index) => {
    const project = projectByClientId.get(account.userId) ?? null;

    return {
      id: `demo-points-ledger-${index + 1}`,
      rewardAccountId: account.id,
      delta: 100,
      reason: "Welcome bonus",
      projectId: project ? project.id : null,
    };
  });
}
