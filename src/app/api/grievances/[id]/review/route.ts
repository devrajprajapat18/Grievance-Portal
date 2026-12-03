import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, apiError } from "@/lib/api";
import { markUnderReview } from "@/lib/grievance-service";
import { Role } from "@/generated/prisma/client";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser([Role.L1_OFFICER, Role.L2_OFFICER, Role.L3_OFFICER, Role.ADMIN]);
    const { id } = await params;
    const grievance = await markUnderReview(id, user.id);
    return NextResponse.json({ grievance });
  } catch (e) { return apiError(e); }
}
