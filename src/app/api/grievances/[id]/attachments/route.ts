import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, apiError, ApiError } from "@/lib/api";
import { getGrievanceForUser } from "@/lib/grievance-service";
import { prisma } from "@/lib/prisma";
import { getNow } from "@/lib/clock";
import { logAudit } from "@/lib/audit";
import { Role } from "@/generated/prisma/client";
import fs from "fs/promises";
import path from "path";
import { v4 as uuidv4 } from "uuid";

const UPLOAD_ROOT = path.resolve(process.cwd(), "uploads");
const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

function sanitizeFilename(name: string) {
  return path.basename(name).replace(/[^a-zA-Z0-9._-]+/g, "_") || "attachment";
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const g = await getGrievanceForUser(id, user);
    if (!g) throw new ApiError(404, "NOT_FOUND");
    return NextResponse.json({ attachments: g.attachments });
  } catch (e) {
    return apiError(e);
  }
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await params;
    const g = await getGrievanceForUser(id, user);
    if (!g) throw new ApiError(404, "NOT_FOUND");

    const formData = await req.formData();
    const file = formData.get("file");
    const isInternalRaw = formData.get("isInternal");
    const noteIdRaw = formData.get("noteId");
    const requestedInternal = isInternalRaw === "true" || isInternalRaw === "1";

    if (requestedInternal && user.role === Role.CONTRACTOR) {
      throw new ApiError(403, "FORBIDDEN");
    }
    if (!(file instanceof File) || file.size === 0) {
      throw new ApiError(400, "MISSING_FILE");
    }
    if (file.size > MAX_FILE_BYTES) {
      throw new ApiError(400, "FILE_TOO_LARGE");
    }

    const now = await getNow();
    const safeName = sanitizeFilename(file.name);
    const relPath = path.join(id, `${uuidv4()}-${safeName}`);
    const absPath = path.resolve(UPLOAD_ROOT, relPath);
    if (!absPath.startsWith(UPLOAD_ROOT + path.sep)) {
      throw new ApiError(400, "INVALID_PATH");
    }

    await fs.mkdir(path.dirname(absPath), { recursive: true });
    const bytes = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(absPath, bytes);

    const isInternal = requestedInternal && user.role !== Role.CONTRACTOR;
    const attachment = await prisma.grievanceAttachment.create({
      data: {
        grievanceId: id,
        uploadedById: user.id,
        filename: safeName,
        storagePath: relPath,
        mimeType: file.type || "application/octet-stream",
        size: file.size,
        isInternal,
        noteId: typeof noteIdRaw === "string" && noteIdRaw ? noteIdRaw : null,
        createdAt: now,
      },
      include: { uploadedBy: { select: { id: true, name: true } } },
    });

    await logAudit({
      grievanceId: id,
      actorId: user.id,
      action: isInternal ? "INTERNAL_ATTACHMENT_ADDED" : "ATTACHMENT_ADDED",
      entityType: "GrievanceAttachment",
      entityId: attachment.id,
      newValue: { filename: safeName, size: file.size, isInternal },
    });

    return NextResponse.json({ attachment }, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
