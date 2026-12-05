import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser, apiError, ApiError } from "@/lib/api";
import { Role } from "@/generated/prisma/client";
import { logAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requireApiUser();
    const packages = await prisma.package.findMany({ orderBy: { code: "asc" } });
    return NextResponse.json({ packages });
  } catch (e) {
    return apiError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireApiUser([Role.ADMIN]);
    const { name, code } = await req.json();
    if (!name?.trim() || !code?.trim()) throw new ApiError(400, "MISSING_FIELDS");
    const existing = await prisma.package.findUnique({ where: { code: code.trim() } });
    if (existing) throw new ApiError(409, "PACKAGE_CODE_EXISTS");
    const pkg = await prisma.package.create({ data: { name: name.trim(), code: code.trim() } });
    await logAudit({
      actorId: admin.id,
      action: "PACKAGE_CREATED",
      entityType: "Package",
      entityId: pkg.id,
      newValue: { code: pkg.code, name: pkg.name },
    });
    return NextResponse.json({ package: pkg }, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
