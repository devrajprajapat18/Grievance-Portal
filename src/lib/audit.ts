import { prisma } from "./prisma";
import { getNow } from "./clock";

export async function logAudit(params: {
  grievanceId?: string | null;
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  oldValue?: unknown;
  newValue?: unknown;
}) {
  const now = await getNow();
  return prisma.auditLog.create({
    data: {
      grievanceId: params.grievanceId ?? null,
      actorId: params.actorId ?? null,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      oldValue: params.oldValue === undefined ? null : JSON.stringify(params.oldValue),
      newValue: params.newValue === undefined ? null : JSON.stringify(params.newValue),
      createdAt: now,
    },
  });
}
