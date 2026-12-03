import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser, apiError } from "@/lib/api";
import { Role } from "@/generated/prisma/client";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireApiUser([Role.ADMIN]);
    const { id } = await params;
    await prisma.holiday.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e) { return apiError(e); }
}
