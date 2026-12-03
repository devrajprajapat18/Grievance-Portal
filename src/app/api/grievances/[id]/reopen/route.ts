import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, apiError } from "@/lib/api";
import { reopenGrievance } from "@/lib/grievance-service";
import { Role } from "@/generated/prisma/client";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser([Role.CONTRACTOR]);
    const { id } = await params;
    const { reason } = await req.json();
    const grievance = await reopenGrievance(id, user.id, reason || "Disputed by contractor");
    return NextResponse.json({ grievance });
  } catch (e) { return apiError(e); }
}
