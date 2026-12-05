import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, apiError } from "@/lib/api";
import { getGrievanceNoteByIdForUser } from "@/lib/grievance-service";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string; noteId: string }> }
) {
  try {
    const user = await requireApiUser();
    const { id, noteId } = await params;
    const note = await getGrievanceNoteByIdForUser(id, noteId, user);
    return NextResponse.json({ note });
  } catch (e) {
    return apiError(e);
  }
}
