import { NextResponse } from "next/server";
import { requireApiUser, apiError } from "@/lib/api";
import { Role } from "@/generated/prisma/client";
import { runScheduledChecks } from "@/lib/grievance-service";

export async function POST() {
  try {
    await requireApiUser([Role.ADMIN]);
    const result = await runScheduledChecks();
    return NextResponse.json(result);
  } catch (e) { return apiError(e); }
}
