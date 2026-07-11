// @vitest-environment node
import { describe, expect, it } from "vitest";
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
} from "./seed-data";

describe("buildBasePermissions", () => {
  it("returns a list of permissions with unique names", () => {
    const permissions = buildBasePermissions();
    const names = permissions.map((permission) => permission.name);

    expect(new Set(names).size).toBe(names.length);
  });

  it("includes the core RBAC permissions required by the domain", () => {
    const permissions = buildBasePermissions();
    const names = permissions.map((permission) => permission.name);

    expect(names).toEqual(
      expect.arrayContaining(["project.create", "project.view", "chat.send", "module.manage"]),
    );
  });
});

describe("buildRolePermissions", () => {
  it("assigns every base permission to ADMIN", () => {
    const permissions = buildBasePermissions();
    const rolePermissions = buildRolePermissions(permissions);

    const adminPermissionNames = rolePermissions
      .filter((assignment) => assignment.role === "ADMIN")
      .map((assignment) => assignment.permissionName);

    expect(adminPermissionNames.sort()).toEqual(
      permissions.map((permission) => permission.name).sort(),
    );
  });

  it("assigns only a client-safe subset of permissions to CLIENT", () => {
    const permissions = buildBasePermissions();
    const rolePermissions = buildRolePermissions(permissions);

    const clientPermissionNames = rolePermissions
      .filter((assignment) => assignment.role === "CLIENT")
      .map((assignment) => assignment.permissionName);

    expect(clientPermissionNames.length).toBeGreaterThan(0);
    expect(clientPermissionNames.length).toBeLessThan(permissions.length);
    expect(clientPermissionNames).not.toContain("module.manage");
  });
});

describe("buildAdminUser", () => {
  it("returns exactly one ADMIN user with an obviously-fake @example.com email", () => {
    const admin = buildAdminUser();

    expect(admin.role).toBe("ADMIN");
    expect(admin.email.endsWith("@example.com")).toBe(true);
  });

  it("is deterministic across repeated calls", () => {
    expect(buildAdminUser()).toEqual(buildAdminUser());
  });
});

describe("buildDemoClients", () => {
  it("returns the requested number of CLIENT users with unique @example.com emails", () => {
    const clients = buildDemoClients(3);

    expect(clients).toHaveLength(3);
    expect(clients.every((client) => client.role === "CLIENT")).toBe(true);
    expect(new Set(clients.map((client) => client.email)).size).toBe(3);
    expect(clients.every((client) => client.email.endsWith("@example.com"))).toBe(true);
  });

  it("returns a different count when a different n is requested (triangulation)", () => {
    const clients = buildDemoClients(5);

    expect(clients).toHaveLength(5);
    expect(new Set(clients.map((client) => client.id)).size).toBe(5);
  });
});

describe("buildDemoModules", () => {
  it("returns modules with a name and an enabled flag", () => {
    const modules = buildDemoModules();

    expect(modules.length).toBeGreaterThan(0);
    expect(modules.every((module) => typeof module.name === "string" && module.name.length > 0)).toBe(
      true,
    );
    expect(modules.every((module) => typeof module.enabled === "boolean")).toBe(true);
  });

  it("has unique module names", () => {
    const modules = buildDemoModules();
    const names = modules.map((module) => module.name);

    expect(new Set(names).size).toBe(names.length);
  });
});

describe("buildDemoSystemConfig", () => {
  it("uses the fixed singleton id 'default' with positive demo money values", () => {
    const config = buildDemoSystemConfig();

    expect(config.id).toBe("default");
    expect(config.hourlyRate).toBeGreaterThan(0);
    expect(config.margin).toBeGreaterThan(0);
  });

  it("defines discount tiers at the 200/500/1000-hour thresholds", () => {
    const config = buildDemoSystemConfig();
    const tierHours = config.discountTiers.map((tier) => tier.minHours);

    expect(tierHours).toEqual(expect.arrayContaining([200, 500, 1000]));
  });
});

describe("sample graph builders (requests, projects, conversations, messages, rewards, ledger)", () => {
  function buildGraph() {
    const admin = buildAdminUser();
    const clients = buildDemoClients(3);
    const requests = buildSampleProjectRequests(clients);
    const projects = buildSampleProjects(requests);
    const conversations = buildSampleConversations(projects);
    const messages = buildSampleMessages(conversations, projects, admin);
    const rewardAccounts = buildRewardAccounts(clients);
    const pointsLedger = buildPointsLedger(rewardAccounts, projects);

    return { admin, clients, requests, projects, conversations, messages, rewardAccounts, pointsLedger };
  }

  it("every project request references an existing client (referential integrity)", () => {
    const { clients, requests } = buildGraph();
    const clientIds = new Set(clients.map((client) => client.id));

    expect(requests.length).toBeGreaterThan(0);
    expect(requests.every((request) => clientIds.has(request.clientId))).toBe(true);
  });

  it("every promoted project references an existing accepted request", () => {
    const { requests, projects } = buildGraph();
    const acceptedRequestIds = new Set(
      requests.filter((request) => request.status === "ACCEPTED").map((request) => request.id),
    );

    expect(projects.length).toBeGreaterThan(0);
    expect(projects.every((project) => acceptedRequestIds.has(project.requestId))).toBe(true);
  });

  it("every conversation references an existing project", () => {
    const { projects, conversations } = buildGraph();
    const projectIds = new Set(projects.map((project) => project.id));

    expect(conversations.length).toBeGreaterThan(0);
    expect(conversations.every((conversation) => projectIds.has(conversation.projectId))).toBe(true);
  });

  it("every message references an existing conversation and a real author (client or admin)", () => {
    const { admin, clients, conversations, messages } = buildGraph();
    const conversationIds = new Set(conversations.map((conversation) => conversation.id));
    const authorIds = new Set([admin.id, ...clients.map((client) => client.id)]);

    expect(messages.length).toBeGreaterThan(0);
    expect(messages.every((message) => conversationIds.has(message.conversationId))).toBe(true);
    expect(messages.every((message) => authorIds.has(message.authorId))).toBe(true);
  });

  it("every reward account references an existing client", () => {
    const { clients, rewardAccounts } = buildGraph();
    const clientIds = new Set(clients.map((client) => client.id));

    expect(rewardAccounts.length).toBe(clients.length);
    expect(rewardAccounts.every((account) => clientIds.has(account.userId))).toBe(true);
  });

  it("every points ledger entry references an existing reward account, with a signed delta and a non-empty reason", () => {
    const { rewardAccounts, pointsLedger } = buildGraph();
    const rewardAccountIds = new Set(rewardAccounts.map((account) => account.id));

    expect(pointsLedger.length).toBeGreaterThan(0);
    expect(pointsLedger.every((entry) => rewardAccountIds.has(entry.rewardAccountId))).toBe(true);
    expect(pointsLedger.every((entry) => Number.isInteger(entry.delta))).toBe(true);
    expect(pointsLedger.every((entry) => entry.reason.length > 0)).toBe(true);
  });

  it("produces a structurally identical graph on repeated calls (determinism)", () => {
    const first = buildGraph();
    const second = buildGraph();

    expect(second).toEqual(first);
  });
});

describe("buildPointsLedger", () => {
  it("pairs each ledger entry's projectId only with a project owned by the same client as its reward account (RELY-001)", () => {
    // 5 clients cycle through ACCEPTED/PENDING/REVIEWING statuses, yielding
    // 2+ ACCEPTED requests (and therefore 2+ projects) — the minimum needed
    // to expose an array-position pairing defect, since a single project
    // would trivially "match" any index-based pairing.
    const clients = buildDemoClients(5);
    const requests = buildSampleProjectRequests(clients);
    const projects = buildSampleProjects(requests);
    const rewardAccounts = buildRewardAccounts(clients);

    const acceptedCount = requests.filter((request) => request.status === "ACCEPTED").length;
    expect(acceptedCount).toBeGreaterThan(1);

    const ledger = buildPointsLedger(rewardAccounts, projects);

    const accountByRewardAccountId = new Map(
      rewardAccounts.map((account) => [account.id, account]),
    );
    const projectById = new Map(projects.map((project) => [project.id, project]));

    expect(ledger.length).toBe(rewardAccounts.length);

    for (const entry of ledger) {
      if (entry.projectId === null) {
        continue;
      }

      const account = accountByRewardAccountId.get(entry.rewardAccountId);
      const project = projectById.get(entry.projectId);

      expect(account).toBeDefined();
      expect(project).toBeDefined();
      expect(project!.clientId).toBe(account!.userId);
    }
  });
});
