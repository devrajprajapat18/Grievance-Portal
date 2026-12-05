import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser, apiError } from "@/lib/api";
import { formatIST } from "@/lib/working-days";
import { Role, GrievanceCategory, GrievanceStatus, Prisma } from "@/generated/prisma/client";

function csvCell(val: unknown): string {
  let s = val == null ? "" : String(val);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const level = searchParams.get("level");
    const category = searchParams.get("category");

    const where: Prisma.GrievanceWhereInput = {};
    if (user.role === Role.CONTRACTOR) {
      where.companyId = user.companyId ?? "__none__";
    } else if (
      user.role === Role.L1_OFFICER ||
      user.role === Role.L2_OFFICER ||
      user.role === Role.L3_OFFICER
    ) {
      where.OR = [
        { currentAssigneeId: user.id },
        { assignedL1Id: user.id },
        { assignedL2Id: user.id },
        { assignedL3Id: user.id },
      ];
    }
    if (status) where.status = status as GrievanceStatus;
    if (level) where.currentLevel = Number(level);
    if (category) where.category = category as GrievanceCategory;

    // Never include internal notes or internal attachments in export
    const grievances = await prisma.grievance.findMany({
      where,
      select: {
        grievanceNumber: true,
        company: { select: { name: true } },
        package: { select: { code: true, name: true } },
        category: true,
        subject: true,
        amountInvolved: true,
        relatedReference: true,
        status: true,
        currentLevel: true,
        currentAssignee: { select: { name: true } },
        submittedAt: true,
        acknowledgedAt: true,
        originalDeadline: true,
        currentDeadline: true,
        totalPausedWorkingDays: true,
        resolvedAt: true,
        closedAt: true,
      },
      orderBy: { submittedAt: "desc" },
      take: 1000,
    });

    const headers = [
      "Grievance No",
      "Company",
      "Package",
      "Category",
      "Subject",
      "Amount Involved",
      "Reference",
      "Status",
      "Level",
      "Assignee",
      "Submitted (IST)",
      "Acknowledged (IST)",
      "Original Deadline (IST)",
      "Current Deadline (IST)",
      "Paused Working Days",
      "Resolved (IST)",
      "Closed (IST)",
    ];

    const lines = [
      headers.map(csvCell).join(","),
      ...grievances.map((g) =>
        [
          g.grievanceNumber,
          g.company?.name ?? "",
          g.package ? `${g.package.code} - ${g.package.name}` : "",
          g.category,
          g.subject,
          g.amountInvolved?.toString() ?? "",
          g.relatedReference ?? "",
          g.status,
          g.currentLevel > 3 ? "Breached" : `L${g.currentLevel}`,
          g.currentAssignee?.name ?? "",
          formatIST(g.submittedAt),
          g.acknowledgedAt ? formatIST(g.acknowledgedAt) : "",
          formatIST(g.originalDeadline),
          formatIST(g.currentDeadline),
          g.totalPausedWorkingDays,
          g.resolvedAt ? formatIST(g.resolvedAt) : "",
          g.closedAt ? formatIST(g.closedAt) : "",
        ]
          .map(csvCell)
          .join(",")
      ),
    ];

    const csv = "\uFEFF" + lines.join("\r\n");
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="grievance-register.csv"`,
      },
    });
  } catch (e) {
    return apiError(e);
  }
}
