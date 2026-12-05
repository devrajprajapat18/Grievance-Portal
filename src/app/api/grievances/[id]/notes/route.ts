import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, apiError, ApiError } from "@/lib/api";
import { addNote, getGrievanceForUser, getGrievanceNotesForUser } from "@/lib/grievance-service";
import { Role } from "@/generated/prisma/client";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const notes = await getGrievanceNotesForUser(id, user);
    if (!notes) throw new ApiError(404, "NOT_FOUND");
    return NextResponse.json({ notes });
  } catch (e) {
    return apiError(e);
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const { content, isInternal } = await req.json();
    if (!content) throw new ApiError(400, "MISSING_CONTENT");
    // contractors cannot create internal notes
    if (isInternal && user.role === Role.CONTRACTOR) throw new ApiError(403, "FORBIDDEN");
    // check access
    const g = await getGrievanceForUser(id, user);
    if (!g) throw new ApiError(404, "NOT_FOUND");
    const note = await addNote(id, user.id, content, !!isInternal && user.role !== Role.CONTRACTOR);
    return NextResponse.json({ note });
  } catch (e) {
    return apiError(e);
  }
}
