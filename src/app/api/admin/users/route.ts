import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser, apiError } from "@/lib/api";
import { Role } from "@/generated/prisma/client";
import { hashPassword } from "@/lib/auth";

export async function GET() {
  try {
    await requireApiUser([Role.ADMIN]);
    const users = await prisma.user.findMany({ include: { company: true }, orderBy: { createdAt: "asc" } });
    return NextResponse.json({ users: users.map(u => ({ ...u, passwordHash: undefined })) });
  } catch (e) { return apiError(e); }
}

export async function POST(req: NextRequest) {
  try {
    await requireApiUser([Role.ADMIN]);
    const { email, name, password, role, companyId } = await req.json();
    const passwordHash = await hashPassword(password || "password123");
    const user = await prisma.user.create({ data: { email, name, passwordHash, role, companyId: companyId || null } });
    return NextResponse.json({ user: { ...user, passwordHash: undefined } });
  } catch (e) { return apiError(e); }
}
