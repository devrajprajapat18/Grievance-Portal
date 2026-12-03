import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const tmpDb = path.resolve(process.cwd(), "tmp-test-escalation.db");
const dbUrl = `file:${tmpDb}`;

describe("escalation", () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = dbUrl;
    try { fs.unlinkSync(tmpDb); } catch {}
    execSync("npx prisma migrate deploy --schema=prisma/schema.prisma", {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: dbUrl },
      stdio: "pipe",
    });
    vi.resetModules();
    delete (globalThis as any).prisma;
  });

  afterAll(() => {
    try { fs.unlinkSync(tmpDb); } catch {}
    try { fs.unlinkSync(tmpDb + "-journal"); } catch {}
  });

  it("escalates once per level and never duplicates", async () => {
    // dynamic import after env set
    const { prisma } = await import("../prisma");
    const { setTestClock } = await import("../clock");
    const { runScheduledChecks } = await import("../grievance-service");
    const { Role, GrievanceCategory, GrievanceStatus } = await import("@/generated/prisma/client");

    // seed minimal data
    const company = await prisma.company.create({ data: { name: "TestCo" } });
    const contractor = await prisma.user.create({ data: { email: "c@test.com", name: "C", passwordHash: "x", role: Role.CONTRACTOR, companyId: company.id } });
    const l1 = await prisma.user.create({ data: { email: "l1@test.com", name: "L1", passwordHash: "x", role: Role.L1_OFFICER } });
    const l2 = await prisma.user.create({ data: { email: "l2@test.com", name: "L2", passwordHash: "x", role: Role.L2_OFFICER } });
    const l3 = await prisma.user.create({ data: { email: "l3@test.com", name: "L3", passwordHash: "x", role: Role.L3_OFFICER } });
    const pkg = await prisma.package.create({ data: { name: "P", code: "P1" } });

    // set clock to a known time
    await setTestClock("2026-01-02T11:30:00.000Z"); // Fri 17:00 IST
    const now = new Date("2026-01-02T11:30:00.000Z");
    const deadline = new Date("2026-01-03T12:30:00.000Z"); // past deadline

    const g = await prisma.grievance.create({
      data: {
        grievanceNumber: "GRV-TEST-1",
        companyId: company.id,
        raisedById: contractor.id,
        packageId: pkg.id,
        category: GrievanceCategory.OTHER,
        subject: "Test",
        description: "Test",
        status: GrievanceStatus.SUBMITTED,
        currentLevel: 1,
        assignedL1Id: l1.id,
        assignedL2Id: l2.id,
        assignedL3Id: l3.id,
        currentAssigneeId: l1.id,
        submittedAt: now,
        originalDeadline: deadline,
        currentDeadline: deadline,
      },
    });

    // jump past deadline
    await setTestClock("2026-01-10T12:30:00.000Z");
    const r1 = await runScheduledChecks();
    expect(r1.escalated).toBeGreaterThanOrEqual(1);

    const g1 = await prisma.grievance.findUnique({ where: { id: g.id } });
    expect(g1?.currentLevel).toBe(2);

    // jump again / "restart" - run checks again
    const r2 = await runScheduledChecks();
    const logs1 = await prisma.escalationLog.findMany({ where: { grievanceId: g.id } });
    expect(logs1.filter(l => l.fromLevel === 1)).toHaveLength(1);

    // jump past L2 deadline
    const g2 = await prisma.grievance.findUnique({ where: { id: g.id } });
    await setTestClock(new Date(new Date(g2!.currentDeadline).getTime() + 3 * 24 * 60 * 60 * 1000).toISOString());
    await runScheduledChecks();
    await runScheduledChecks();
    const logs2 = await prisma.escalationLog.findMany({ where: { grievanceId: g.id } });
    expect(logs2.filter(l => l.fromLevel === 2)).toHaveLength(1);

    // jump past L3 deadline -> breach
    const g3 = await prisma.grievance.findUnique({ where: { id: g.id } });
    await setTestClock(new Date(new Date(g3!.currentDeadline).getTime() + 3 * 24 * 60 * 60 * 1000).toISOString());
    await runScheduledChecks();
    await runScheduledChecks();
    const final = await prisma.grievance.findUnique({ where: { id: g.id } });
    const logs3 = await prisma.escalationLog.findMany({ where: { grievanceId: g.id } });
    expect(final?.status).toBe(GrievanceStatus.BREACHED);
    expect(logs3.filter(l => l.fromLevel === 3)).toHaveLength(1);
  });
});
