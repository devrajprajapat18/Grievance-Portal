import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, apiError } from "@/lib/api";
import { closeGrievance } from "@/lib/grievance-service";
import { Role } from "@/generated/prisma/client";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser([Role.CONTRACTOR]);
    const { id } = await params;
    const grievance = await closeGrievance(id, user.id);
    return NextResponse.json({ grievance });
  } catch (e) { return apiError(e); }
}
