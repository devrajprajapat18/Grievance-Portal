import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, apiError, ApiError } from "@/lib/api";
import { getGrievanceForUser } from "@/lib/grievance-service";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const grievance = await getGrievanceForUser(id, user);
    if (!grievance) throw new ApiError(404, "NOT_FOUND");
    return NextResponse.json({ grievance });
  } catch (e) {
    return apiError(e);
  }
}
