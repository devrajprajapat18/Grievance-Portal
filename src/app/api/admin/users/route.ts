import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser, apiError, ApiError } from "@/lib/api";
import { Role } from "@/generated/prisma/client";
import { hashPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requireApiUser([Role.ADMIN]);
    const users = await prisma.user.findMany({ include: { company: true }, orderBy: { createdAt: "asc" } });
    return NextResponse.json({ users: users.map((u) => ({ ...u, passwordHash: undefined })) });
  } catch (e) {
    return apiError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireApiUser([Role.ADMIN]);
    const { email, name, password, role, companyId } = await req.json();
    if (!email?.trim() || !name?.trim() || !role) throw new ApiError(400, "MISSING_FIELDS");
    if (role === Role.CONTRACTOR && !companyId) throw new ApiError(400, "COMPANY_REQUIRED_FOR_CONTRACTOR");
    const existing = await prisma.user.findUnique({ where: { email: email.trim() } });
    if (existing) throw new ApiError(409, "EMAIL_ALREADY_EXISTS");
    const passwordHash = await hashPassword(password || "password123");
    const user = await prisma.user.create({
      data: {
        email: email.trim(),
        name: name.trim(),
        passwordHash,
        role,
        companyId: companyId || null,
      },
    });
    await logAudit({
      actorId: admin.id,
      action: "USER_CREATED",
      entityType: "User",
      entityId: user.id,
      newValue: { email: user.email, name: user.name, role: user.role, companyId: user.companyId },
    });
    return NextResponse.json({ user: { ...user, passwordHash: undefined } }, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
