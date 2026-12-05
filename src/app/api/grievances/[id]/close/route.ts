import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, apiError } from "@/lib/api";
import { closeGrievance } from "@/lib/grievance-service";
import { Role } from "@/generated/prisma/client";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser([Role.CONTRACTOR]);
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const grievance = await closeGrievance(
      id,
      user.id,
      body.reason || "Contractor accepted",
      body.satisfactionRating != null ? Number(body.satisfactionRating) : null,
      body.closureFeedback || null
    );
    return NextResponse.json({ grievance });
  } catch (e) {
    return apiError(e);
  }
}
