import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, apiError } from "@/lib/api";
import { requestContractorInfo } from "@/lib/grievance-service";
import { Role } from "@/generated/prisma/client";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser([Role.L1_OFFICER, Role.L2_OFFICER, Role.L3_OFFICER, Role.ADMIN]);
    const { id } = await params;
    const { message } = await req.json();
    const grievance = await requestContractorInfo(id, user.id, message || "Please provide additional information.");
    return NextResponse.json({ grievance });
  } catch (e) { return apiError(e); }
}
