import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser, apiError, ApiError } from "@/lib/api";
import { Role } from "@/generated/prisma/client";
import { logAudit } from "@/lib/audit";
import { formatIST } from "@/lib/working-days";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser([Role.ADMIN]);
    const { id } = await params;
    const existing = await prisma.holiday.findUnique({ where: { id } });
    if (!existing) throw new ApiError(404, "NOT_FOUND");
    await prisma.holiday.delete({ where: { id } });
    await logAudit({
      actorId: user.id,
      action: "HOLIDAY_DELETED",
      entityType: "Holiday",
      entityId: id,
      oldValue: { dateKey: formatIST(existing.date, "date"), name: existing.name },
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return apiError(e);
  }
}
