import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser, apiError, ApiError } from "@/lib/api";
import { Role } from "@/generated/prisma/client";
import { parseISTWallTime, formatIST } from "@/lib/working-days";
import { logAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requireApiUser([Role.ADMIN]);
    const holidays = await prisma.holiday.findMany({ orderBy: { date: "asc" } });
    return NextResponse.json({
      holidays: holidays.map((h) => ({ ...h, dateKey: formatIST(h.date, "date") })),
    });
  } catch (e) {
    return apiError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireApiUser([Role.ADMIN]);
    const { date, name } = await req.json();
    if (!date || !name?.trim()) throw new ApiError(400, "MISSING_FIELDS");
    const dateKey = String(date).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) throw new ApiError(400, "INVALID_DATE");
    const d = parseISTWallTime(`${dateKey}T00:00:00`);
    const existing = await prisma.holiday.findUnique({ where: { date: d } });
    if (existing) throw new ApiError(409, "HOLIDAY_ALREADY_EXISTS");
    const holiday = await prisma.holiday.create({ data: { date: d, name: name.trim() } });
    await logAudit({
      actorId: user.id,
      action: "HOLIDAY_ADDED",
      entityType: "Holiday",
      entityId: holiday.id,
      newValue: { dateKey, name: holiday.name },
    });
    return NextResponse.json({ holiday: { ...holiday, dateKey } }, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
