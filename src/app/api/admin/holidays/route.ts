import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser, apiError } from "@/lib/api";
import { Role } from "@/generated/prisma/client";

export async function GET() {
  try {
    await requireApiUser([Role.ADMIN]);
    const holidays = await prisma.holiday.findMany({ orderBy: { date: "asc" } });
    return NextResponse.json({ holidays });
  } catch (e) { return apiError(e); }
}

export async function POST(req: NextRequest) {
  try {
    await requireApiUser([Role.ADMIN]);
    const { date, name } = await req.json();
    // store as date at 00:00 IST? store as ISO; we compare by IST date key
    const d = new Date(date);
    const holiday = await prisma.holiday.create({ data: { date: d, name } });
    return NextResponse.json({ holiday });
  } catch (e) { return apiError(e); }
}
