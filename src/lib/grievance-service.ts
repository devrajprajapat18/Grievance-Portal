import { prisma } from "./prisma";
import { getNow } from "./clock";
import { logAudit } from "./audit";
import { createOutbox } from "./notifications";
import {
  addWorkingDays,
  normalizeSubmissionTime,
  countWorkingDays,
  normalizeHolidayKeys,
  formatIST,
} from "./working-days";
import {
  GrievanceStatus,
  GrievanceCategory,
  NotificationChannel,
  NotificationStatus,
  Role,
} from "@/generated/prisma/client";

export const SLA = {
  L1_ACK_DAYS: 2,
  L1_RESOLVE_DAYS: 7,
  L2_DAYS: 5,
  L3_DAYS: 5,
  AUTO_CLOSE_DAYS: 10,
  REOPEN_WINDOW_DAYS: 10,
  DUPLICATE_WINDOW_DAYS: 30,
};

async function getHolidayKeys() {
  const holidays = await prisma.holiday.findMany({ select: { date: true } });
  return normalizeHolidayKeys(holidays.map((h) => h.date));
}

export async function getHolidays() {
  return prisma.holiday.findMany({ orderBy: { date: "asc" } });
}

function nextGrievanceNumber(seq: number, now: Date) {
  const y = formatIST(now, "date").slice(0, 4);
  return `GRV-${y}-${String(seq).padStart(5, "0")}`;
}

async function generateGrievanceNumber(now: Date) {
  for (let i = 0; i < 10; i++) {
    const count = await prisma.grievance.count();
    const num = nextGrievanceNumber(count + 1 + i, now);
    const exists = await prisma.grievance.findUnique({ where: { grievanceNumber: num } });
    if (!exists) return num;
  }
  return `GRV-${Date.now()}`;
}

function normalizeSubject(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function subjectSimilar(a: string, b: string) {
  const na = normalizeSubject(a);
  const nb = normalizeSubject(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.includes(nb) || nb.includes(na)) return true;
  const aTokens = new Set(na.split(/\s+/).filter(Boolean));
  const bTokens = new Set(nb.split(/\s+/).filter(Boolean));
  const inter = [...aTokens].filter((t) => bTokens.has(t)).length;
  const union = new Set([...aTokens, ...bTokens]).size;
  return union > 0 && inter / union >= 0.6;
}

export async function findPotentialDuplicate(params: {
  companyId: string;
  packageId: string;
  category: GrievanceCategory;
  subject: string;
  now: Date;
}) {
  const since = new Date(params.now.getTime() - SLA.DUPLICATE_WINDOW_DAYS * 24 * 60 * 60 * 1000);
  const candidates = await prisma.grievance.findMany({
    where: {
      companyId: params.companyId,
      packageId: params.packageId,
      category: params.category,
      submittedAt: { gte: since },
      status: { notIn: [GrievanceStatus.CLOSED] },
    },
    orderBy: { submittedAt: "desc" },
    take: 20,
  });
  return candidates.find((c) => subjectSimilar(c.subject, params.subject)) ?? null;
}

export async function createGrievance(params: {
  actorId: string;
  companyId: string;
  packageId: string;
  category: GrievanceCategory;
  subject: string;
  description: string;
  amountInvolved?: number | null;
  relatedReference?: string | null;
  linkedToId?: string | null;
  confirmDuplicate?: boolean;
}) {
  if (!params.packageId || !params.category || !params.subject?.trim() || !params.description?.trim()) {
    throw new Error("MISSING_REQUIRED_FIELDS");
  }
  const now = await getNow();
  const holidayKeys = await getHolidayKeys();

  const dup = await findPotentialDuplicate({
    companyId: params.companyId,
    packageId: params.packageId,
    category: params.category,
    subject: params.subject,
    now,
  });
  if (dup && !params.confirmDuplicate && params.linkedToId !== dup.id) {
    return { duplicate: dup };
  }

  let validatedLinkId: string | null = null;
  const targetLinkId = params.linkedToId ?? (dup && params.confirmDuplicate ? dup.id : null);
  if (targetLinkId) {
    const target = await prisma.grievance.findUnique({ where: { id: targetLinkId }, select: { id: true, companyId: true } });
    if (!target || target.companyId !== params.companyId) throw new Error("INVALID_LINK_TARGET");
    validatedLinkId = target.id;
  }

  const routing = await prisma.routingRule.findUnique({
    where: { packageId_category: { packageId: params.packageId, category: params.category } },
  });
  if (!routing) throw new Error("NO_ROUTING_RULE");

  const effectiveStart = normalizeSubmissionTime(now, holidayKeys);
  const ackDeadline = addWorkingDays(effectiveStart, SLA.L1_ACK_DAYS, holidayKeys);
  const resolveDeadline = addWorkingDays(effectiveStart, SLA.L1_RESOLVE_DAYS, holidayKeys);
  const grievanceNumber = await generateGrievanceNumber(now);

  const grievance = await prisma.grievance.create({
    data: {
      grievanceNumber,
      companyId: params.companyId,
      raisedById: params.actorId,
      packageId: params.packageId,
      category: params.category,
      subject: params.subject.trim(),
      description: params.description.trim(),
      amountInvolved: params.amountInvolved ?? null,
      relatedReference: params.relatedReference?.trim() || null,
      status: GrievanceStatus.SUBMITTED,
      currentLevel: 1,
      assignedL1Id: routing.l1OfficerId,
      assignedL2Id: routing.l2OfficerId,
      assignedL3Id: routing.l3OfficerId,
      currentAssigneeId: routing.l1OfficerId,
      submittedAt: now,
      ackDeadline,
      originalDeadline: resolveDeadline,
      currentDeadline: resolveDeadline,
      linkedToId: validatedLinkId,
      createdAt: now,
    },
  });

  await logAudit({
    grievanceId: grievance.id,
    actorId: params.actorId,
    action: "GRIEVANCE_CREATED",
    entityType: "Grievance",
    entityId: grievance.id,
    newValue: { status: grievance.status, level: 1, currentDeadline: resolveDeadline, ackDeadline },
  });

  await createOutbox({
    userIds: [routing.l1OfficerId, params.actorId],
    grievanceId: grievance.id,
    type: "GRIEVANCE_SUBMITTED",
    subject: `Grievance ${grievance.grievanceNumber} submitted`,
    body: `Grievance "${grievance.subject}" was submitted and assigned to Level 1. Ack deadline: ${formatIST(ackDeadline)}. Resolution deadline: ${formatIST(resolveDeadline)}.`,
  });

  return { grievance };
}

async function notifyStatusChange(
  grievance: { id: string; grievanceNumber: string; subject: string; currentAssigneeId: string | null; raisedById: string },
  type: string,
  body: string
) {
  const userIds = new Set<string>();
  if (grievance.currentAssigneeId) userIds.add(grievance.currentAssigneeId);
  userIds.add(grievance.raisedById);
  await createOutbox({
    userIds: [...userIds],
    grievanceId: grievance.id,
    type,
    subject: `Grievance ${grievance.grievanceNumber}: ${type}`,
    body,
  });
}

export async function acknowledgeGrievance(grievanceId: string, actorId: string) {
  const now = await getNow();
  const g = await prisma.grievance.findUnique({ where: { id: grievanceId } });
  if (!g) throw new Error("NOT_FOUND");
  if (g.currentAssigneeId !== actorId) throw new Error("FORBIDDEN");
  if (g.status !== GrievanceStatus.SUBMITTED) throw new Error("INVALID_STATUS");
  const old = { status: g.status, acknowledgedAt: g.acknowledgedAt };
  const updated = await prisma.grievance.update({
    where: { id: grievanceId },
    data: { status: GrievanceStatus.ACKNOWLEDGED, acknowledgedAt: now },
  });
  await logAudit({
    grievanceId,
    actorId,
    action: "ACKNOWLEDGED",
    entityType: "Grievance",
    entityId: grievanceId,
    oldValue: old,
    newValue: { status: updated.status, acknowledgedAt: now },
  });
  await notifyStatusChange(updated, "ACKNOWLEDGED", `Grievance "${g.subject}" was acknowledged.`);
  return updated;
}

export async function markUnderReview(grievanceId: string, actorId: string) {
  const g = await prisma.grievance.findUnique({ where: { id: grievanceId } });
  if (!g) throw new Error("NOT_FOUND");
  if (g.currentAssigneeId !== actorId) throw new Error("FORBIDDEN");
  if (g.status !== GrievanceStatus.ACKNOWLEDGED && g.status !== GrievanceStatus.REOPENED) {
    throw new Error("INVALID_STATUS");
  }
  const old = { status: g.status };
  const updated = await prisma.grievance.update({
    where: { id: grievanceId },
    data: { status: GrievanceStatus.UNDER_REVIEW },
  });
  await logAudit({
    grievanceId,
    actorId,
    action: "UNDER_REVIEW",
    entityType: "Grievance",
    entityId: grievanceId,
    oldValue: old,
    newValue: { status: updated.status },
  });
  await notifyStatusChange(updated, "UNDER_REVIEW", `Grievance "${g.subject}" is under review.`);
  return updated;
}

export async function requestContractorInfo(grievanceId: string, actorId: string, message: string) {
  const now = await getNow();
  const g = await prisma.grievance.findUnique({ where: { id: grievanceId } });
  if (!g) throw new Error("NOT_FOUND");
  if (g.currentAssigneeId !== actorId) throw new Error("FORBIDDEN");
  if (
    g.status !== GrievanceStatus.ACKNOWLEDGED &&
    g.status !== GrievanceStatus.UNDER_REVIEW &&
    g.status !== GrievanceStatus.REOPENED
  ) {
    throw new Error("INVALID_STATUS");
  }
  if (g.pauseStartedAt) throw new Error("ALREADY_PAUSED");
  const old = { status: g.status, pauseStartedAt: g.pauseStartedAt };
  const updated = await prisma.grievance.update({
    where: { id: grievanceId },
    data: { status: GrievanceStatus.AWAITING_CONTRACTOR, pauseStartedAt: now },
  });
  await prisma.grievanceNote.create({
    data: { grievanceId, authorId: actorId, content: `Information requested: ${message}`, isInternal: false, createdAt: now },
  });
  await logAudit({
    grievanceId,
    actorId,
    action: "AWAITING_CONTRACTOR",
    entityType: "Grievance",
    entityId: grievanceId,
    oldValue: old,
    newValue: { status: updated.status, pauseStartedAt: now },
  });
  await notifyStatusChange(updated, "AWAITING_CONTRACTOR", `Information requested on grievance "${g.subject}". Clock paused.`);
  return updated;
}

export async function contractorReply(grievanceId: string, actorId: string, message: string) {
  const now = await getNow();
  const g = await prisma.grievance.findUnique({ where: { id: grievanceId } });
  if (!g) throw new Error("NOT_FOUND");
  if (g.raisedById !== actorId) throw new Error("FORBIDDEN");
  if (g.status !== GrievanceStatus.AWAITING_CONTRACTOR || !g.pauseStartedAt) throw new Error("INVALID_STATUS");
  const holidayKeys = await getHolidayKeys();
  const pausedDays = countWorkingDays(g.pauseStartedAt, now, holidayKeys);
  const newDeadline = pausedDays > 0 ? addWorkingDays(g.currentDeadline, pausedDays, holidayKeys) : g.currentDeadline;
  const newAckDeadline =
    g.ackDeadline && !g.acknowledgedAt && pausedDays > 0
      ? addWorkingDays(g.ackDeadline, pausedDays, holidayKeys)
      : g.ackDeadline;
  const old = {
    status: g.status,
    currentDeadline: g.currentDeadline,
    pauseStartedAt: g.pauseStartedAt,
    totalPausedWorkingDays: g.totalPausedWorkingDays,
  };
  const updated = await prisma.grievance.update({
    where: { id: grievanceId },
    data: {
      status: GrievanceStatus.UNDER_REVIEW,
      pauseStartedAt: null,
      totalPausedWorkingDays: g.totalPausedWorkingDays + pausedDays,
      currentDeadline: newDeadline,
      ackDeadline: newAckDeadline,
    },
  });
  await prisma.grievanceNote.create({
    data: { grievanceId, authorId: actorId, content: message, isInternal: false, createdAt: now },
  });
  await logAudit({
    grievanceId,
    actorId,
    action: "CONTRACTOR_REPLIED",
    entityType: "Grievance",
    entityId: grievanceId,
    oldValue: old,
    newValue: { status: updated.status, currentDeadline: newDeadline, pausedDays },
  });
  await notifyStatusChange(
    updated,
    "CONTRACTOR_REPLIED",
    `Contractor replied on "${g.subject}". Deadline moved by ${pausedDays} working day(s) to ${formatIST(newDeadline)}.`
  );
  return updated;
}

export async function resolveGrievance(grievanceId: string, actorId: string, resolutionText: string) {
  const now = await getNow();
  const g = await prisma.grievance.findUnique({ where: { id: grievanceId } });
  if (!g) throw new Error("NOT_FOUND");
  if (g.currentAssigneeId !== actorId) throw new Error("FORBIDDEN");
  if (
    g.status !== GrievanceStatus.ACKNOWLEDGED &&
    g.status !== GrievanceStatus.UNDER_REVIEW &&
    g.status !== GrievanceStatus.REOPENED
  ) {
    throw new Error("INVALID_STATUS");
  }
  const holidayKeys = await getHolidayKeys();
  const autoCloseAt = addWorkingDays(now, SLA.AUTO_CLOSE_DAYS, holidayKeys);
  const old = { status: g.status };
  const updated = await prisma.grievance.update({
    where: { id: grievanceId },
    data: { status: GrievanceStatus.RESOLVED, resolvedAt: now, resolutionText, autoCloseAt },
  });
  await logAudit({
    grievanceId,
    actorId,
    action: "RESOLVED",
    entityType: "Grievance",
    entityId: grievanceId,
    oldValue: old,
    newValue: { status: updated.status, resolvedAt: now, resolutionText, autoCloseAt },
  });
  await notifyStatusChange(updated, "RESOLVED", `Grievance "${g.subject}" resolved: ${resolutionText}`);
  return updated;
}

export async function closeGrievance(
  grievanceId: string,
  actorId: string,
  reason = "Contractor accepted",
  satisfactionRating?: number | null,
  closureFeedback?: string | null
) {
  const now = await getNow();
  const g = await prisma.grievance.findUnique({ where: { id: grievanceId } });
  if (!g) throw new Error("NOT_FOUND");
  if (g.raisedById !== actorId) throw new Error("FORBIDDEN");
  if (g.status !== GrievanceStatus.RESOLVED) throw new Error("INVALID_STATUS");
  const validRating =
    typeof satisfactionRating === "number" && satisfactionRating >= 1 && satisfactionRating <= 5
      ? Math.round(satisfactionRating)
      : null;
  const old = { status: g.status };
  const updated = await prisma.grievance.update({
    where: { id: grievanceId },
    data: { status: GrievanceStatus.CLOSED, closedAt: now, autoCloseAt: null },
  });
  if (validRating || closureFeedback) {
    const parts = [];
    if (validRating) parts.push(`Satisfaction rating: ${validRating}/5`);
    if (closureFeedback) parts.push(`Feedback: ${closureFeedback}`);
    await prisma.grievanceNote.create({
      data: { grievanceId, authorId: actorId, content: parts.join(" | "), isInternal: false, createdAt: now },
    });
  }
  await logAudit({
    grievanceId,
    actorId,
    action: "CLOSED",
    entityType: "Grievance",
    entityId: grievanceId,
    oldValue: old,
    newValue: { status: updated.status, reason, satisfactionRating: validRating, closureFeedback: closureFeedback || null },
  });
  await notifyStatusChange(updated, "CLOSED", `Grievance "${g.subject}" closed: ${reason}`);
  return updated;
}

export async function reopenGrievance(grievanceId: string, actorId: string, reason: string) {
  const now = await getNow();
  const g = await prisma.grievance.findUnique({ where: { id: grievanceId } });
  if (!g) throw new Error("NOT_FOUND");
  if (g.raisedById !== actorId) throw new Error("FORBIDDEN");
  if (g.status !== GrievanceStatus.RESOLVED) throw new Error("INVALID_STATUS");
  const holidayKeys = await getHolidayKeys();
  if (g.resolvedAt) {
    const wd = countWorkingDays(g.resolvedAt, now, holidayKeys);
    if (wd > SLA.REOPEN_WINDOW_DAYS) throw new Error("REOPEN_WINDOW_EXPIRED");
  }
  const remainingDays = g.resolvedAt ? countWorkingDays(g.resolvedAt, g.currentDeadline, holidayKeys) : 0;
  const newDeadline =
    g.currentDeadline <= now || remainingDays > 0
      ? addWorkingDays(now, Math.max(remainingDays, 2), holidayKeys)
      : g.currentDeadline;
  const old = { status: g.status, reopenCount: g.reopenCount, currentDeadline: g.currentDeadline };
  const updated = await prisma.grievance.update({
    where: { id: grievanceId },
    data: {
      status: GrievanceStatus.REOPENED,
      reopenedAt: now,
      reopenCount: g.reopenCount + 1,
      autoCloseAt: null,
      currentDeadline: newDeadline,
    },
  });
  await prisma.grievanceNote.create({
    data: { grievanceId, authorId: actorId, content: `Reopened: ${reason}`, isInternal: false, createdAt: now },
  });
  await logAudit({
    grievanceId,
    actorId,
    action: "REOPENED",
    entityType: "Grievance",
    entityId: grievanceId,
    oldValue: old,
    newValue: { status: updated.status, reopenCount: updated.reopenCount, currentDeadline: newDeadline },
  });
  await notifyStatusChange(updated, "REOPENED", `Grievance "${g.subject}" reopened by contractor.`);
  return updated;
}

export async function addNote(grievanceId: string, actorId: string, content: string, isInternal: boolean) {
  const now = await getNow();
  const g = await prisma.grievance.findUnique({ where: { id: grievanceId } });
  if (!g) throw new Error("NOT_FOUND");
  const note = await prisma.grievanceNote.create({
    data: { grievanceId, authorId: actorId, content, isInternal, createdAt: now },
    include: { author: { select: { id: true, name: true, role: true } } },
  });
  await logAudit({
    grievanceId,
    actorId,
    action: isInternal ? "INTERNAL_NOTE_ADDED" : "NOTE_ADDED",
    entityType: "GrievanceNote",
    entityId: note.id,
    newValue: { isInternal },
  });
  return note;
}

export async function getGrievanceForUser(
  grievanceId: string,
  user: { id: string; role: Role; companyId: string | null }
) {
  const g = await prisma.grievance.findUnique({
    where: { id: grievanceId },
    include: {
      company: true,
      package: true,
      raisedBy: { select: { id: true, name: true, email: true } },
      assignedL1: { select: { id: true, name: true } },
      assignedL2: { select: { id: true, name: true } },
      assignedL3: { select: { id: true, name: true } },
      currentAssignee: { select: { id: true, name: true } },
      linkedTo: { select: { id: true, grievanceNumber: true, subject: true, status: true } },
      linkedFrom: { select: { id: true, grievanceNumber: true, subject: true, status: true } },
      attachments: { include: { uploadedBy: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } },
      notes: { include: { author: { select: { id: true, name: true, role: true } } }, orderBy: { createdAt: "asc" } },
      auditLogs: { include: { actor: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" } },
      escalationLogs: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!g) return null;
  if (user.role === Role.CONTRACTOR) {
    if (g.companyId !== user.companyId) return null;
    return {
      ...g,
      notes: g.notes.filter((n) => !n.isInternal),
      attachments: g.attachments.filter((a) => !a.isInternal),
      auditLogs: g.auditLogs.filter(
        (a) => a.action !== "INTERNAL_NOTE_ADDED" && a.action !== "INTERNAL_ATTACHMENT_ADDED"
      ),
    };
  }
  return g;
}

export async function getGrievanceNotesForUser(
  grievanceId: string,
  user: { id: string; role: Role; companyId: string | null }
) {
  const g = await prisma.grievance.findUnique({
    where: { id: grievanceId },
    select: { id: true, companyId: true },
  });
  if (!g) return null;
  if (user.role === Role.CONTRACTOR && g.companyId !== user.companyId) return null;
  return prisma.grievanceNote.findMany({
    where: {
      grievanceId,
      ...(user.role === Role.CONTRACTOR ? { isInternal: false } : {}),
    },
    include: { author: { select: { id: true, name: true, role: true } } },
    orderBy: { createdAt: "asc" },
  });
}

export async function getGrievanceNoteByIdForUser(
  grievanceId: string,
  noteId: string,
  user: { id: string; role: Role; companyId: string | null }
) {
  const note = await prisma.grievanceNote.findUnique({
    where: { id: noteId },
    include: {
      grievance: { select: { id: true, companyId: true } },
      author: { select: { id: true, name: true, role: true } },
    },
  });
  if (!note || note.grievanceId !== grievanceId) throw new Error("NOT_FOUND");
  if (user.role === Role.CONTRACTOR) {
    if (note.grievance.companyId !== user.companyId) throw new Error("NOT_FOUND");
    if (note.isInternal) throw new Error("FORBIDDEN");
  }
  return note;
}

export async function processEscalations() {
  const now = await getNow();
  const due = await prisma.grievance.findMany({
    where: {
      status: {
        in: [
          GrievanceStatus.SUBMITTED,
          GrievanceStatus.ACKNOWLEDGED,
          GrievanceStatus.UNDER_REVIEW,
          GrievanceStatus.REOPENED,
        ],
      },
      pauseStartedAt: null,
      OR: [
        { currentDeadline: { lt: now } },
        {
          status: GrievanceStatus.SUBMITTED,
          currentLevel: 1,
          acknowledgedAt: null,
          ackDeadline: { lt: now },
        },
      ],
    },
    select: { id: true },
  });
  let escalated = 0;
  for (const d of due) {
    const did = await escalateIfDue(d.id, now);
    if (did) escalated++;
  }
  return { checked: due.length, escalated };
}

async function escalateIfDue(grievanceId: string, now: Date): Promise<boolean> {
  const holidayKeys = await getHolidayKeys();
  return prisma
    .$transaction(async (tx) => {
      const g = await tx.grievance.findUnique({ where: { id: grievanceId } });
      if (!g) return false;
      if (g.pauseStartedAt) return false;
      if (
        g.status !== GrievanceStatus.SUBMITTED &&
        g.status !== GrievanceStatus.ACKNOWLEDGED &&
        g.status !== GrievanceStatus.UNDER_REVIEW &&
        g.status !== GrievanceStatus.REOPENED
      ) {
        return false;
      }

      const isAckTimeout =
        g.status === GrievanceStatus.SUBMITTED &&
        g.currentLevel === 1 &&
        !g.acknowledgedAt &&
        g.ackDeadline !== null &&
        g.ackDeadline < now;
      const isDeadlineTimeout = g.currentDeadline < now;
      if (!isAckTimeout && !isDeadlineTimeout) return false;

      const fromLevel = g.currentLevel;
      if (fromLevel >= 4) return false;

      const existing = await tx.escalationLog.findUnique({
        where: { grievanceId_fromLevel: { grievanceId: g.id, fromLevel } },
      });
      if (existing) return false;

      const toLevel = fromLevel + 1;
      const isBreach = toLevel > 3;
      const newDeadline = !isBreach
        ? addWorkingDays(now, SLA[`${toLevel === 2 ? "L2" : "L3"}_DAYS` as "L2_DAYS" | "L3_DAYS"], holidayKeys)
        : g.currentDeadline;
      const newAssignee = toLevel === 2 ? g.assignedL2Id : toLevel === 3 ? g.assignedL3Id : g.currentAssigneeId;
      const reason = isBreach
        ? "Breached after Level 3"
        : isAckTimeout && !isDeadlineTimeout
          ? "Acknowledgement SLA (2 working days) missed at Level 1"
          : `SLA missed at Level ${fromLevel}`;

      await tx.escalationLog.create({
        data: {
          grievanceId: g.id,
          fromLevel,
          toLevel: isBreach ? 4 : toLevel,
          reason,
          createdAt: now,
        },
      });

      const old = {
        status: g.status,
        currentLevel: g.currentLevel,
        currentDeadline: g.currentDeadline,
        currentAssigneeId: g.currentAssigneeId,
        ackBreached: g.ackBreached,
      };
      const data: {
        currentLevel: number;
        currentAssigneeId: string | null;
        ackBreached?: boolean;
        status?: GrievanceStatus;
        breachedAt?: Date;
        currentDeadline?: Date;
      } = {
        currentLevel: isBreach ? 4 : toLevel,
        currentAssigneeId: newAssignee,
      };
      if (isAckTimeout) {
        data.ackBreached = true;
      }
      if (isBreach) {
        data.status = GrievanceStatus.BREACHED;
        data.breachedAt = now;
      } else {
        data.currentDeadline = newDeadline;
      }

      const updated = await tx.grievance.updateMany({
        where: { id: g.id, currentLevel: fromLevel, status: g.status, pauseStartedAt: null },
        data,
      });
      if (updated.count === 0) {
        throw new Error("CONCURRENT_MODIFICATION");
      }

      await tx.auditLog.create({
        data: {
          grievanceId: g.id,
          actorId: null,
          action: isBreach ? "BREACHED" : "ESCALATED",
          entityType: "Grievance",
          entityId: g.id,
          oldValue: JSON.stringify(old),
          newValue: JSON.stringify({ ...data, fromLevel, toLevel: isBreach ? 4 : toLevel, reason }),
          createdAt: now,
        },
      });

      const notifyIds = [g.raisedById, newAssignee, g.assignedL1Id, g.assignedL2Id, g.assignedL3Id].filter(
        Boolean
      ) as string[];
      const uniq = [...new Set(notifyIds)];
      const subject = isBreach
        ? `Grievance ${g.grievanceNumber} breached`
        : `Grievance ${g.grievanceNumber} escalated to Level ${toLevel}`;
      const body = isBreach
        ? `Grievance "${g.subject}" breached after Level 3.`
        : `Grievance "${g.subject}" escalated from Level ${fromLevel} to Level ${toLevel} (${reason}). New deadline: ${formatIST(newDeadline)}.`;
      const notifRows = uniq.flatMap((uid) => [
        {
          userId: uid,
          grievanceId: g.id,
          type: isBreach ? "BREACHED" : "ESCALATED",
          channel: NotificationChannel.IN_APP,
          subject,
          body,
          status: NotificationStatus.PENDING,
          createdAt: now,
        },
        {
          userId: uid,
          grievanceId: g.id,
          type: isBreach ? "BREACHED" : "ESCALATED",
          channel: NotificationChannel.EMAIL,
          subject,
          body,
          status: NotificationStatus.PENDING,
          createdAt: now,
        },
      ]);
      if (notifRows.length > 0) {
        await tx.notification.createMany({ data: notifRows });
      }

      return true;
    })
    .catch((e) => {
      if (String(e?.code) === "P2002" || e?.message === "CONCURRENT_MODIFICATION") return false;
      throw e;
    });
}

export async function processAutoCloses() {
  const now = await getNow();
  const due = await prisma.grievance.findMany({
    where: { status: GrievanceStatus.RESOLVED, autoCloseAt: { lte: now } },
    select: { id: true, grievanceNumber: true, subject: true, raisedById: true, currentAssigneeId: true },
  });
  let closed = 0;
  for (const g of due) {
    const did = await prisma.$transaction(async (tx) => {
      const updated = await tx.grievance.updateMany({
        where: { id: g.id, status: GrievanceStatus.RESOLVED, autoCloseAt: { lte: now } },
        data: { status: GrievanceStatus.CLOSED, closedAt: now, autoCloseAt: null },
      });
      if (updated.count === 0) return false;
      await tx.auditLog.create({
        data: {
          grievanceId: g.id,
          actorId: null,
          action: "AUTO_CLOSED",
          entityType: "Grievance",
          entityId: g.id,
          oldValue: JSON.stringify({ status: GrievanceStatus.RESOLVED }),
          newValue: JSON.stringify({ status: GrievanceStatus.CLOSED }),
          createdAt: now,
        },
      });
      const userIds = [...new Set([g.currentAssigneeId, g.raisedById].filter(Boolean) as string[])];
      const rows = userIds.flatMap((userId) => [
        {
          userId,
          grievanceId: g.id,
          type: "AUTO_CLOSED",
          channel: NotificationChannel.IN_APP,
          subject: `Grievance ${g.grievanceNumber}: AUTO_CLOSED`,
          body: `Grievance "${g.subject}" was auto-closed after 10 working days with no reply.`,
          status: NotificationStatus.PENDING,
          createdAt: now,
        },
        {
          userId,
          grievanceId: g.id,
          type: "AUTO_CLOSED",
          channel: NotificationChannel.EMAIL,
          subject: `Grievance ${g.grievanceNumber}: AUTO_CLOSED`,
          body: `Grievance "${g.subject}" was auto-closed after 10 working days with no reply.`,
          status: NotificationStatus.PENDING,
          createdAt: now,
        },
      ]);
      if (rows.length > 0) await tx.notification.createMany({ data: rows });
      return true;
    });
    if (did) closed++;
  }
  return { checked: due.length, closed };
}

export async function runScheduledChecks() {
  const esc = await processEscalations();
  const cls = await processAutoCloses();
  return { ...esc, ...cls };
}
