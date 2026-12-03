import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, apiError } from "@/lib/api";
import { resolveGrievance } from "@/lib/grievance-service";
import { Role } from "@/generated/prisma/client";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser([Role.L1_OFFICER, Role.L2_OFFICER, Role.L3_OFFICER, Role.ADMIN]);
    const { id } = await params;
    const { resolutionText } = await req.json();
    const grievance = await resolveGrievance(id, user.id, resolutionText || "Resolved");
    return NextResponse.json({ grievance });
  } catch (e) { return apiError(e); }
}
