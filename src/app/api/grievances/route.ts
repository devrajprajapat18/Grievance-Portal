import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser, apiError } from "@/lib/api";
import { createGrievance } from "@/lib/grievance-service";
import { Role, GrievanceCategory, GrievanceStatus, Prisma } from "@/generated/prisma/client";

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const level = searchParams.get("level");
    const category = searchParams.get("category");
    const mine = searchParams.get("mine") === "true";
    const q = searchParams.get("q")?.trim();

    const where: Prisma.GrievanceWhereInput = {};
    if (user.role === Role.CONTRACTOR) {
      where.companyId = user.companyId ?? "__none__";
    } else if (
      user.role === Role.L1_OFFICER ||
      user.role === Role.L2_OFFICER ||
      user.role === Role.L3_OFFICER
    ) {
      if (mine) {
        where.currentAssigneeId = user.id;
      } else {
        where.OR = [
          { currentAssigneeId: user.id },
          { assignedL1Id: user.id },
          { assignedL2Id: user.id },
          { assignedL3Id: user.id },
        ];
      }
    }
    if (status) where.status = status as GrievanceStatus;
    if (level) where.currentLevel = Number(level);
    if (category) where.category = category as GrievanceCategory;
    if (q) {
      where.AND = [
        ...(Array.isArray(where.AND) ? where.AND : []),
        {
          OR: [
            { grievanceNumber: { contains: q } },
            { subject: { contains: q } },
            { relatedReference: { contains: q } },
          ],
        },
      ];
    }

    const grievances = await prisma.grievance.findMany({
      where,
      include: {
        company: { select: { name: true } },
        package: { select: { name: true, code: true } },
        currentAssignee: { select: { name: true } },
      },
      orderBy: { submittedAt: "desc" },
      take: 200,
    });

    return NextResponse.json({ grievances });
  } catch (e) {
    return apiError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser([Role.CONTRACTOR]);
    const body = await req.json();
    const result = await createGrievance({
      actorId: user.id,
      companyId: user.companyId!,
      packageId: body.packageId,
      category: body.category as GrievanceCategory,
      subject: body.subject,
      description: body.description,
      amountInvolved: body.amountInvolved ? Number(body.amountInvolved) : null,
      relatedReference: body.relatedReference || null,
      linkedToId: body.linkedToId || null,
      confirmDuplicate: !!body.confirmDuplicate,
    });
    if ("duplicate" in result && result.duplicate) {
      return NextResponse.json({ duplicate: result.duplicate }, { status: 409 });
    }
    return NextResponse.json({ grievance: result.grievance }, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
