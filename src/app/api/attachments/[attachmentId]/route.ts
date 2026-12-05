import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, apiError, ApiError } from "@/lib/api";
import { prisma } from "@/lib/prisma";
import { Role } from "@/generated/prisma/client";
import fs from "fs/promises";
import path from "path";

const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ attachmentId: string }> }
) {
  try {
    const user = await requireApiUser();
    const { attachmentId } = await params;
    const att = await prisma.grievanceAttachment.findUnique({
      where: { id: attachmentId },
      include: { grievance: { select: { id: true, companyId: true } } },
    });
    if (!att) throw new ApiError(404, "NOT_FOUND");
    if (user.role === Role.CONTRACTOR) {
      if (att.grievance.companyId !== user.companyId) throw new ApiError(404, "NOT_FOUND");
      if (att.isInternal) throw new ApiError(403, "FORBIDDEN");
    }

    const absPath = path.resolve(UPLOAD_ROOT, att.storagePath);
    if (!absPath.startsWith(UPLOAD_ROOT + path.sep)) {
      throw new ApiError(400, "INVALID_PATH");
    }
    const buf = await fs.readFile(absPath).catch(() => null);
    if (!buf) throw new ApiError(404, "FILE_NOT_FOUND");

    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": att.mimeType || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${att.filename.replace(/"/g, "")}"`,
      },
    });
  } catch (e) {
    return apiError(e);
  }
}
