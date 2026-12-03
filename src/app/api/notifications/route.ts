import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser, apiError } from "@/lib/api";
import { getNow } from "@/lib/clock";

export async function GET() {
  try {
    const user = await requireApiUser();
    const notifications = await prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return NextResponse.json({ notifications });
  } catch (e) { return apiError(e); }
}

export async function PATCH() {
  try {
    const user = await requireApiUser();
    const now = await getNow();
    await prisma.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: now } });
    return NextResponse.json({ ok: true });
  } catch (e) { return apiError(e); }
}
