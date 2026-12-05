import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const tmpDb = path.resolve(process.cwd(), "tmp-test-escalation.db");
const dbUrl = `file:${tmpDb}`;

describe("grievance SLA, escalation, pause, and isolation", () => {
  beforeAll(async () => {
    process.env.DATABASE_URL = dbUrl;
    try {
      fs.unlinkSync(tmpDb);
    } catch {}
    execSync("npx prisma migrate deploy --schema=prisma/schema.prisma", {
      cwd: process.cwd(),
      env: { ...process.env, DATABASE_URL: dbUrl },
      stdio: "pipe",
    });
    vi.resetModules();
    delete (globalThis as { prisma?: unknown }).prisma;
  });

  afterAll(() => {
    try {
      fs.unlinkSync(tmpDb);
    } catch {}
    try {
      fs.unlinkSync(tmpDb + "-journal");
    } catch {}
    try {
      fs.unlinkSync(tmpDb + "-wal");
    } catch {}
    try {
      fs.unlinkSync(tmpDb + "-shm");
    } catch {}
  });

  it("escalates once per level, handles concurrent checks, and marks breached after L3", async () => {
    const { prisma } = await import("../prisma");
    const { setTestClock } = await import("../clock");
    const { runScheduledChecks } = await import("../grievance-service");
    const { Role, GrievanceCategory, GrievanceStatus } = await import("@/generated/prisma/client");

    const company = await prisma.company.create({ data: { name: "TestCo" } });
    const contractor = await prisma.user.create({
      data: { email: "c@test.com", name: "C", passwordHash: "x", role: Role.CONTRACTOR, companyId: company.id },
    });
    const l1 = await prisma.user.create({ data: { email: "l1@test.com", name: "L1", passwordHash: "x", role: Role.L1_OFFICER } });
    const l2 = await prisma.user.create({ data: { email: "l2@test.com", name: "L2", passwordHash: "x", role: Role.L2_OFFICER } });
    const l3 = await prisma.user.create({ data: { email: "l3@test.com", name: "L3", passwordHash: "x", role: Role.L3_OFFICER } });
    const pkg = await prisma.package.create({ data: { name: "P", code: "P1" } });

    await setTestClock("2026-01-02T11:30:00.000Z"); // Fri 17:00 IST
    const now = new Date("2026-01-02T11:30:00.000Z");
    const deadline = new Date("2026-01-03T12:30:00.000Z");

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

    // Jump past L1 deadline and run two concurrent checks (simulating two servers)
    await setTestClock("2026-01-10T12:30:00.000Z");
    await Promise.all([runScheduledChecks(), runScheduledChecks()]);

    const g1 = await prisma.grievance.findUnique({ where: { id: g.id } });
    expect(g1?.currentLevel).toBe(2);
    expect(g1?.currentAssigneeId).toBe(l2.id);

    // Run again (simulating restart) -> still only 1 escalation from L1
    await runScheduledChecks();
    const logs1 = await prisma.escalationLog.findMany({ where: { grievanceId: g.id } });
    expect(logs1.filter((l) => l.fromLevel === 1)).toHaveLength(1);

    // Jump past L2 deadline -> L3
    const g2 = await prisma.grievance.findUnique({ where: { id: g.id } });
    await setTestClock(new Date(new Date(g2!.currentDeadline).getTime() + 3 * 24 * 60 * 60 * 1000).toISOString());
    await Promise.all([runScheduledChecks(), runScheduledChecks()]);
    const logs2 = await prisma.escalationLog.findMany({ where: { grievanceId: g.id } });
    expect(logs2.filter((l) => l.fromLevel === 2)).toHaveLength(1);

    // Jump past L3 deadline -> BREACHED
    const g3 = await prisma.grievance.findUnique({ where: { id: g.id } });
    await setTestClock(new Date(new Date(g3!.currentDeadline).getTime() + 3 * 24 * 60 * 60 * 1000).toISOString());
    await Promise.all([runScheduledChecks(), runScheduledChecks()]);
    const final = await prisma.grievance.findUnique({ where: { id: g.id } });
    const logs3 = await prisma.escalationLog.findMany({ where: { grievanceId: g.id } });
    expect(final?.status).toBe(GrievanceStatus.BREACHED);
    expect(logs3.filter((l) => l.fromLevel === 3)).toHaveLength(1);
  });

  it("enforces L1 2-working-day ack SLA, clock pause/resume, routing snapshot, duplicates, auto-close, and contractor isolation", async () => {
    const { prisma } = await import("../prisma");
    const { setTestClock } = await import("../clock");
    const {
      createGrievance,
      acknowledgeGrievance,
      requestContractorInfo,
      contractorReply,
      resolveGrievance,
      addNote,
      getGrievanceForUser,
      getGrievanceNotesForUser,
      getGrievanceNoteByIdForUser,
      runScheduledChecks,
    } = await import("../grievance-service");
    const { Role, GrievanceCategory, GrievanceStatus } = await import("@/generated/prisma/client");

    const compA = await prisma.company.create({ data: { name: "CompA" } });
    const compB = await prisma.company.create({ data: { name: "CompB" } });
    const cA = await prisma.user.create({
      data: { email: "ca@test.com", name: "CA", passwordHash: "x", role: Role.CONTRACTOR, companyId: compA.id },
    });
    const cB = await prisma.user.create({
      data: { email: "cb@test.com", name: "CB", passwordHash: "x", role: Role.CONTRACTOR, companyId: compB.id },
    });
    const l1 = await prisma.user.create({ data: { email: "l1b@test.com", name: "L1B", passwordHash: "x", role: Role.L1_OFFICER } });
    const l1Alt = await prisma.user.create({ data: { email: "l1alt@test.com", name: "L1Alt", passwordHash: "x", role: Role.L1_OFFICER } });
    const l2 = await prisma.user.create({ data: { email: "l2b@test.com", name: "L2B", passwordHash: "x", role: Role.L2_OFFICER } });
    const l3 = await prisma.user.create({ data: { email: "l3b@test.com", name: "L3B", passwordHash: "x", role: Role.L3_OFFICER } });
    const pkg = await prisma.package.create({ data: { name: "Pkg2", code: "P2" } });
    const rule = await prisma.routingRule.create({
      data: {
        packageId: pkg.id,
        category: GrievanceCategory.PAYMENT_DELAY,
        l1OfficerId: l1.id,
        l2OfficerId: l2.id,
        l3OfficerId: l3.id,
      },
    });
    await prisma.routingRule.create({
      data: {
        packageId: pkg.id,
        category: GrievanceCategory.OTHER,
        l1OfficerId: l1.id,
        l2OfficerId: l2.id,
        l3OfficerId: l3.id,
      },
    });

    // Monday 2026-01-05 is holiday; raise on Fri 2026-01-02 17:00 IST
    await prisma.holiday.create({ data: { date: new Date("2026-01-04T18:30:00.000Z"), name: "Holiday Mon" } });
    await setTestClock("2026-01-02T11:30:00.000Z");

    const res1 = await createGrievance({
      actorId: cA.id,
      companyId: compA.id,
      packageId: pkg.id,
      category: GrievanceCategory.PAYMENT_DELAY,
      subject: "Running bill 42 unpaid",
      description: "Bill 42 unpaid for 60 days",
    });
    const g1 = res1.grievance!;
    expect(g1.originalDeadline.toISOString()).toBe("2026-01-13T12:30:00.000Z"); // 2026-01-13 18:00 IST

    // Duplicate detection within 30 days
    const dupRes = await createGrievance({
      actorId: cA.id,
      companyId: compA.id,
      packageId: pkg.id,
      category: GrievanceCategory.PAYMENT_DELAY,
      subject: "Running bill 42 unpaid",
      description: "Duplicate attempt",
    });
    expect(dupRes.duplicate?.id).toBe(g1.id);

    // Update routing rule -> existing g1 keeps l1.id
    await prisma.routingRule.update({ where: { id: rule.id }, data: { l1OfficerId: l1Alt.id } });
    const g1Reloaded = await prisma.grievance.findUnique({ where: { id: g1.id } });
    expect(g1Reloaded?.assignedL1Id).toBe(l1.id);

    // Acknowledge, then add internal note and check contractor isolation
    await setTestClock("2026-01-03T05:30:00.000Z"); // Sat Jan 3 11:00 IST
    await acknowledgeGrievance(g1.id, l1.id);
    const internalNote = await addNote(g1.id, l1.id, "Secret officer note", true);

    // Contractor B cannot read Contractor A's grievance
    const crossCompany = await getGrievanceForUser(g1.id, { id: cB.id, role: Role.CONTRACTOR, companyId: compB.id });
    expect(crossCompany).toBeNull();

    // Contractor A cannot see internal note in grievance, notes list, or direct note endpoint
    const ownView = await getGrievanceForUser(g1.id, { id: cA.id, role: Role.CONTRACTOR, companyId: compA.id });
    expect(ownView?.notes.some((n) => n.id === internalNote.id)).toBe(false);
    expect(ownView?.auditLogs.some((a) => a.action === "INTERNAL_NOTE_ADDED")).toBe(false);
    const ownNotes = await getGrievanceNotesForUser(g1.id, { id: cA.id, role: Role.CONTRACTOR, companyId: compA.id });
    expect(ownNotes?.some((n) => n.id === internalNote.id)).toBe(false);
    await expect(
      getGrievanceNoteByIdForUser(g1.id, internalNote.id, { id: cA.id, role: Role.CONTRACTOR, companyId: compA.id })
    ).rejects.toThrow("FORBIDDEN");

    // Pause on Tue Jan 6 10:00 IST for 2 working days -> reply Thu Jan 8 10:00 IST
    await setTestClock("2026-01-06T04:30:00.000Z");
    await requestContractorInfo(g1.id, l1.id, "Need measurement sheet");
    // While paused, scheduled checks must NOT escalate even if time passes
    await setTestClock("2026-01-08T04:30:00.000Z"); // Thu Jan 8 10:00 IST
    const pausedCheck = await runScheduledChecks();
    expect(pausedCheck.escalated).toBe(0);

    const resumed = await contractorReply(g1.id, cA.id, "Attached sheet");
    expect(resumed.totalPausedWorkingDays).toBe(2);
    expect(resumed.currentDeadline.toISOString()).toBe("2026-01-15T12:30:00.000Z"); // 2026-01-15 18:00 IST

    // Resolve and verify 10-working-day auto-close
    const resolved = await resolveGrievance(g1.id, l1.id, "Bill approved");
    await setTestClock(new Date(resolved.autoCloseAt!.getTime() + 60_000).toISOString());
    const closeRes = await runScheduledChecks();
    expect(closeRes.closed).toBeGreaterThanOrEqual(1);
    const closedG = await prisma.grievance.findUnique({ where: { id: g1.id } });
    expect(closedG?.status).toBe(GrievanceStatus.CLOSED);

    // Unacknowledged grievance misses 2-working-day ack SLA -> escalates to L2 with ackBreached=true
    await setTestClock("2026-01-20T05:30:00.000Z"); // Tue Jan 20 11:00 IST
    const unackedRes = await createGrievance({
      actorId: cA.id,
      companyId: compA.id,
      packageId: pkg.id,
      category: GrievanceCategory.OTHER,
      subject: "Unacknowledged test",
      description: "Testing L1 ack SLA",
    });
    const unacked = unackedRes.grievance!;
    // Jump past 2-working-day ackDeadline (before 7-working-day resolution deadline)
    await setTestClock(new Date(unacked.ackDeadline!.getTime() + 60_000).toISOString());
    await runScheduledChecks();
    const afterAckMiss = await prisma.grievance.findUnique({ where: { id: unacked.id } });
    expect(afterAckMiss?.currentLevel).toBe(2);
    expect(afterAckMiss?.ackBreached).toBe(true);
    expect(afterAckMiss?.currentAssigneeId).toBe(l2.id);
  });
});
