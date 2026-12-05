import { NextResponse } from "next/server";
import { requireApiUser, apiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { Role, GrievanceStatus } from "@/generated/prisma/client";
import { getNow } from "@/lib/clock";
import { countWorkingDays, normalizeHolidayKeys } from "@/lib/working-days";

export async function GET() {
  try {
    await requireApiUser([Role.ADMIN, Role.L1_OFFICER, Role.L2_OFFICER, Role.L3_OFFICER]);
    const now = await getNow();
    const holidays = await prisma.holiday.findMany({ select: { date: true } });
    const keys = normalizeHolidayKeys(holidays.map((h) => h.date));

    const openStatuses = [
      GrievanceStatus.SUBMITTED,
      GrievanceStatus.ACKNOWLEDGED,
      GrievanceStatus.UNDER_REVIEW,
      GrievanceStatus.AWAITING_CONTRACTOR,
      GrievanceStatus.REOPENED,
      GrievanceStatus.BREACHED,
    ];
    const allOpen = await prisma.grievance.findMany({
      where: { status: { in: openStatuses } },
      include: { currentAssignee: { select: { id: true, name: true } } },
    });

    const byLevel: Record<string, number> = {};
    const byCategory: Record<string, number> = {};
    const buckets = { "0-7": 0, "8-15": 0, "16-30": 0, ">30": 0 };
    for (const g of allOpen) {
      const lvl = g.currentLevel > 3 ? "Breached" : String(g.currentLevel);
      byLevel[lvl] = (byLevel[lvl] || 0) + 1;
      byCategory[g.category] = (byCategory[g.category] || 0) + 1;
      const age = countWorkingDays(g.submittedAt, now, keys);
      if (age <= 7) buckets["0-7"]++;
      else if (age <= 15) buckets["8-15"]++;
      else if (age <= 30) buckets["16-30"]++;
      else buckets[">30"]++;
    }

    const allGrievances = await prisma.grievance.findMany({
      select: {
        id: true,
        status: true,
        currentLevel: true,
        assignedL1Id: true,
        assignedL2Id: true,
        assignedL3Id: true,
        submittedAt: true,
        resolvedAt: true,
        totalPausedWorkingDays: true,
        escalationLogs: { select: { fromLevel: true } },
      },
    });

    const resolvedPendingClose = allGrievances.filter((g) => g.status === GrievanceStatus.RESOLVED).length;

    const officerStats: Record<string, { name: string; role: string; total: number; breached: number }> = {};
    const officers = await prisma.user.findMany({
      where: { role: { in: [Role.L1_OFFICER, Role.L2_OFFICER, Role.L3_OFFICER] } },
      select: { id: true, name: true, role: true },
    });
    for (const o of officers) {
      officerStats[o.id] = { name: o.name, role: o.role, total: 0, breached: 0 };
    }

    for (const g of allGrievances) {
      const escalatedFrom = new Set(g.escalationLogs.map((e) => e.fromLevel));
      if (g.assignedL1Id && officerStats[g.assignedL1Id]) {
        officerStats[g.assignedL1Id].total++;
        if (escalatedFrom.has(1)) officerStats[g.assignedL1Id].breached++;
      }
      if (g.assignedL2Id && g.currentLevel >= 2 && officerStats[g.assignedL2Id]) {
        officerStats[g.assignedL2Id].total++;
        if (escalatedFrom.has(2)) officerStats[g.assignedL2Id].breached++;
      }
      if (g.assignedL3Id && g.currentLevel >= 3 && officerStats[g.assignedL3Id]) {
        officerStats[g.assignedL3Id].total++;
        if (escalatedFrom.has(3)) officerStats[g.assignedL3Id].breached++;
      }
    }

    const breachRate = Object.entries(officerStats).map(([id, s]) => ({
      officerId: id,
      name: s.name,
      role: s.role,
      total: s.total,
      breached: s.breached,
      rate: s.total ? s.breached / s.total : 0,
    }));

    const resolved = allGrievances.filter((g) => g.resolvedAt);
    const avgResolutionDays = resolved.length
      ? resolved.reduce(
          (sum, g) => sum + Math.max(0, countWorkingDays(g.submittedAt, g.resolvedAt!, keys) - g.totalPausedWorkingDays),
          0
        ) / resolved.length
      : 0;

    return NextResponse.json({
      openByLevel: byLevel,
      openByCategory: byCategory,
      ageingBuckets: buckets,
      breachRate,
      avgResolutionDays,
      totalOpen: allOpen.length,
      resolvedPendingClose,
    });
  } catch (e) {
    return apiError(e);
  }
}
