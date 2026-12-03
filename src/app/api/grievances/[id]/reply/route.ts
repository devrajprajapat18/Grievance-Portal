import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, apiError } from "@/lib/api";
import { contractorReply } from "@/lib/grievance-service";
import { Role } from "@/generated/prisma/client";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser([Role.CONTRACTOR]);
    const { id } = await params;
    const { message } = await req.json();
    const grievance = await contractorReply(id, user.id, message || "");
    return NextResponse.json({ grievance });
  } catch (e) { return apiError(e); }
}
