import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, apiError } from "@/lib/api";
import { Role } from "@/generated/prisma/client";
import { getTestClock, setTestClock, getNow } from "@/lib/clock";
import { runScheduledChecks } from "@/lib/grievance-service";

export async function GET() {
  try {
    await requireApiUser([Role.ADMIN]);
    const clock = await getTestClock();
    const now = await getNow();
    return NextResponse.json({ testClock: clock, now: now.toISOString() });
  } catch (e) { return apiError(e); }
}

export async function POST(req: NextRequest) {
  try {
    await requireApiUser([Role.ADMIN]);
    const { value } = await req.json(); // ISO string or null
    await setTestClock(value ?? null);
    // run checks after time jump
    const result = await runScheduledChecks();
    const now = await getNow();
    return NextResponse.json({ ok: true, now: now.toISOString(), checks: result });
  } catch (e) { return apiError(e); }
}
