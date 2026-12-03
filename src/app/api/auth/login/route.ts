import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword, createSession } from "@/lib/auth";
import { apiError } from "@/lib/api";

export async function POST(req: NextRequest) {
  try {
    const { email, password } = await req.json();
    if (!email || !password) return NextResponse.json({ error: "MISSING_CREDENTIALS" }, { status: 400 });
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !user.active) return NextResponse.json({ error: "INVALID_CREDENTIALS" }, { status: 401 });
    const ok = await verifyPassword(password, user.passwordHash);
    if (!ok) return NextResponse.json({ error: "INVALID_CREDENTIALS" }, { status: 401 });
    await createSession(user.id);
    return NextResponse.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role, companyId: user.companyId } });
  } catch (e) {
    return apiError(e);
  }
}
