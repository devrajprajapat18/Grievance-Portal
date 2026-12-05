import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser, apiError, ApiError } from "@/lib/api";
import { Role } from "@/generated/prisma/client";
import { logAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requireApiUser([Role.ADMIN]);
    const companies = await prisma.company.findMany({ orderBy: { name: "asc" } });
    return NextResponse.json({ companies });
  } catch (e) {
    return apiError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireApiUser([Role.ADMIN]);
    const { name } = await req.json();
    if (!name?.trim()) throw new ApiError(400, "MISSING_FIELDS");
    const existing = await prisma.company.findUnique({ where: { name: name.trim() } });
    if (existing) throw new ApiError(409, "COMPANY_EXISTS");
    const company = await prisma.company.create({ data: { name: name.trim() } });
    await logAudit({
      actorId: admin.id,
      action: "COMPANY_CREATED",
      entityType: "Company",
      entityId: company.id,
      newValue: { name: company.name },
    });
    return NextResponse.json({ company }, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
