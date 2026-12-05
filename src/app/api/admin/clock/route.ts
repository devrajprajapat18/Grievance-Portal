import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, apiError } from "@/lib/api";
import { Role } from "@/generated/prisma/client";
import { getTestClock, setTestClock, getNow } from "@/lib/clock";
import { runScheduledChecks } from "@/lib/grievance-service";
import { formatIST, parseISTWallTime } from "@/lib/working-days";

export async function GET() {
  try {
    await requireApiUser([Role.ADMIN]);
    const clock = await getTestClock();
    const now = await getNow();
    return NextResponse.json({
      testClock: clock,
      now: now.toISOString(),
      nowIST: formatIST(now),
      istInput: formatIST(now, "input"),
    });
  } catch (e) {
    return apiError(e);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireApiUser([Role.ADMIN]);
    const { value } = await req.json(); // ISO string, IST "YYYY-MM-DDTHH:mm", or null
    if (value == null || value === "") {
      await setTestClock(null);
    } else {
      const parsed = parseISTWallTime(String(value));
      await setTestClock(parsed.toISOString());
    }
    const result = await runScheduledChecks();
    const now = await getNow();
    return NextResponse.json({
      ok: true,
      now: now.toISOString(),
      nowIST: formatIST(now),
      istInput: formatIST(now, "input"),
      checks: result,
    });
  } catch (e) {
    return apiError(e);
  }
}
