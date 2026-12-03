import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser, apiError } from "@/lib/api";
import { createGrievance } from "@/lib/grievance-service";
import { Role, GrievanceCategory } from "@/generated/prisma/client";

export async function GET(req: NextRequest) {
  try {
    const user = await requireApiUser();
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status");
    const level = searchParams.get("level");
    const category = searchParams.get("category");
    const where: any = {};
    if (user.role === Role.CONTRACTOR) {
      where.companyId = user.companyId;
    } else if (user.role === Role.L1_OFFICER || user.role === Role.L2_OFFICER || user.role === Role.L3_OFFICER) {
      where.currentAssigneeId = user.id;
    } // admin sees all
    if (status) where.status = status;
    if (level) where.currentLevel = Number(level);
    if (category) where.category = category;

    const grievances = await prisma.grievance.findMany({
      where,
      include: {
        company: { select: { name: true } },
        package: { select: { name: true, code: true } },
        currentAssignee: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    // contractors must never see internal notes/attachments - list doesn't include them anyway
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
