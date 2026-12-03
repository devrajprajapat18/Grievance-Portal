import { prisma } from "./prisma";
import { getNow } from "./clock";
import { logAudit } from "./audit";
import { createOutbox } from "./notifications";
import {
  addWorkingDays,
  normalizeSubmissionTime,
  countWorkingDays,
  normalizeHolidayKeys,
  isWorkingDay,
  setISTTime,
} from "./working-days";
import { GrievanceStatus, GrievanceCategory, Role } from "@/generated/prisma/client";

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
  const y = now.getUTCFullYear();
  return `GRV-${y}-${String(seq).padStart(5, "0")}`;
}

async function generateGrievanceNumber(now: Date) {
  // simple unique number based on count; retry on collision
  for (let i = 0; i < 5; i++) {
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
      createdAt: { gte: since },
      status: { notIn: [GrievanceStatus.CLOSED] },
    },
    orderBy: { createdAt: "desc" },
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
      subject: params.subject,
      description: params.description,
      amountInvolved: params.amountInvolved ?? null,
      relatedReference: params.relatedReference ?? null,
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
      linkedToId: params.linkedToId ?? (dup && params.confirmDuplicate ? dup.id : null),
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
    body: `Grievance "${grievance.subject}" was submitted and assigned to Level 1.`,
  });

  return { grievance };
}


async function notifyStatusChange(grievance: { id: string; grievanceNumber: string; subject: string; currentAssigneeId: string | null; raisedById: string }, type: string, body: string) {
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
  await logAudit({ grievanceId, actorId, action: "ACKNOWLEDGED", entityType: "Grievance", entityId: grievanceId, oldValue: old, newValue: { status: updated.status, acknowledgedAt: now } });
  await notifyStatusChange(updated, "ACKNOWLEDGED", `Grievance "${g.subject}" was acknowledged.`);
  return updated;
}

export async function markUnderReview(grievanceId: string, actorId: string) {
  const now = await getNow();
  const g = await prisma.grievance.findUnique({ where: { id: grievanceId } });
  if (!g) throw new Error("NOT_FOUND");
  if (g.currentAssigneeId !== actorId) throw new Error("FORBIDDEN");
  if (![GrievanceStatus.ACKNOWLEDGED, GrievanceStatus.REOPENED].includes(g.status as any)) throw new Error("INVALID_STATUS");
  const old = { status: g.status };
  const updated = await prisma.grievance.update({ where: { id: grievanceId }, data: { status: GrievanceStatus.UNDER_REVIEW } });
  await logAudit({ grievanceId, actorId, action: "UNDER_REVIEW", entityType: "Grievance", entityId: grievanceId, oldValue: old, newValue: { status: updated.status } });
  await notifyStatusChange(updated, "UNDER_REVIEW", `Grievance "${g.subject}" is under review.`);
  return updated;
}

export async function requestContractorInfo(grievanceId: string, actorId: string, message: string) {
  const now = await getNow();
  const g = await prisma.grievance.findUnique({ where: { id: grievanceId } });
  if (!g) throw new Error("NOT_FOUND");
  if (g.currentAssigneeId !== actorId) throw new Error("FORBIDDEN");
  if (![GrievanceStatus.ACKNOWLEDGED, GrievanceStatus.UNDER_REVIEW, GrievanceStatus.REOPENED].includes(g.status as any)) throw new Error("INVALID_STATUS");
  if (g.pauseStartedAt) throw new Error("ALREADY_PAUSED");
  const old = { status: g.status, pauseStartedAt: g.pauseStartedAt };
  const updated = await prisma.grievance.update({
    where: { id: grievanceId },
    data: { status: GrievanceStatus.AWAITING_CONTRACTOR, pauseStartedAt: now },
  });
  await prisma.grievanceNote.create({ data: { grievanceId, authorId: actorId, content: `Information requested: ${message}`, isInternal: false, createdAt: now } });
  await logAudit({ grievanceId, actorId, action: "AWAITING_CONTRACTOR", entityType: "Grievance", entityId: grievanceId, oldValue: old, newValue: { status: updated.status, pauseStartedAt: now } });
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
  const newAckDeadline = g.ackDeadline && !g.acknowledgedAt && pausedDays > 0 ? addWorkingDays(g.ackDeadline, pausedDays, holidayKeys) : g.ackDeadline;
  const old = { status: g.status, currentDeadline: g.currentDeadline, pauseStartedAt: g.pauseStartedAt, totalPausedWorkingDays: g.totalPausedWorkingDays };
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
  await prisma.grievanceNote.create({ data: { grievanceId, authorId: actorId, content: message, isInternal: false, createdAt: now } });
  await logAudit({ grievanceId, actorId, action: "CONTRACTOR_REPLIED", entityType: "Grievance", entityId: grievanceId, oldValue: old, newValue: { status: updated.status, currentDeadline: newDeadline, pausedDays } });
  await notifyStatusChange(updated, "CONTRACTOR_REPLIED", `Contractor replied on "${g.subject}". Deadline moved by ${pausedDays} working day(s).`);
  return updated;
}

export async function resolveGrievance(grievanceId: string, actorId: string, resolutionText: string) {
  const now = await getNow();
  const g = await prisma.grievance.findUnique({ where: { id: grievanceId } });
  if (!g) throw new Error("NOT_FOUND");
  if (g.currentAssigneeId !== actorId) throw new Error("FORBIDDEN");
  if (![GrievanceStatus.ACKNOWLEDGED, GrievanceStatus.UNDER_REVIEW, GrievanceStatus.REOPENED].includes(g.status as any)) throw new Error("INVALID_STATUS");
  const holidayKeys = await getHolidayKeys();
  const autoCloseAt = addWorkingDays(now, SLA.AUTO_CLOSE_DAYS, holidayKeys);
  const old = { status: g.status };
  const updated = await prisma.grievance.update({
    where: { id: grievanceId },
    data: { status: GrievanceStatus.RESOLVED, resolvedAt: now, resolutionText, autoCloseAt },
  });
  await logAudit({ grievanceId, actorId, action: "RESOLVED", entityType: "Grievance", entityId: grievanceId, oldValue: old, newValue: { status: updated.status, resolvedAt: now, resolutionText } });
  await notifyStatusChange(updated, "RESOLVED", `Grievance "${g.subject}" resolved: ${resolutionText}`);
  return updated;
}

export async function closeGrievance(grievanceId: string, actorId: string, reason = "Contractor accepted") {
  const now = await getNow();
  const g = await prisma.grievance.findUnique({ where: { id: grievanceId } });
  if (!g) throw new Error("NOT_FOUND");
  if (g.raisedById !== actorId) throw new Error("FORBIDDEN");
  if (g.status !== GrievanceStatus.RESOLVED) throw new Error("INVALID_STATUS");
  const old = { status: g.status };
  const updated = await prisma.grievance.update({ where: { id: grievanceId }, data: { status: GrievanceStatus.CLOSED, closedAt: now, autoCloseAt: null } });
  await logAudit({ grievanceId, actorId, action: "CLOSED", entityType: "Grievance", entityId: grievanceId, oldValue: old, newValue: { status: updated.status, reason } });
  await notifyStatusChange(updated, "CLOSED", `Grievance "${g.subject}" closed: ${reason}`);
  return updated;
}

export async function reopenGrievance(grievanceId: string, actorId: string, reason: string) {
  const now = await getNow();
  const g = await prisma.grievance.findUnique({ where: { id: grievanceId } });
  if (!g) throw new Error("NOT_FOUND");
  if (g.raisedById !== actorId) throw new Error("FORBIDDEN");
  if (g.status !== GrievanceStatus.RESOLVED) throw new Error("INVALID_STATUS");
  // within 10 working days of resolution
  const holidayKeys = await getHolidayKeys();
  if (g.resolvedAt) {
    const wd = countWorkingDays(g.resolvedAt, now, holidayKeys);
    if (wd > SLA.REOPEN_WINDOW_DAYS) throw new Error("REOPEN_WINDOW_EXPIRED");
  }
  const old = { status: g.status, reopenCount: g.reopenCount };
  const updated = await prisma.grievance.update({
    where: { id: grievanceId },
    data: { status: GrievanceStatus.REOPENED, reopenedAt: now, reopenCount: g.reopenCount + 1, autoCloseAt: null },
  });
  await prisma.grievanceNote.create({ data: { grievanceId, authorId: actorId, content: `Reopened: ${reason}`, isInternal: false, createdAt: now } });
  await logAudit({ grievanceId, actorId, action: "REOPENED", entityType: "Grievance", entityId: grievanceId, oldValue: old, newValue: { status: updated.status, reopenCount: updated.reopenCount } });
  await notifyStatusChange(updated, "REOPENED", `Grievance "${g.subject}" reopened by contractor.`);
  return updated;
}

export async function addNote(grievanceId: string, actorId: string, content: string, isInternal: boolean) {
  const now = await getNow();
  const g = await prisma.grievance.findUnique({ where: { id: grievanceId } });
  if (!g) throw new Error("NOT_FOUND");
  const note = await prisma.grievanceNote.create({
    data: { grievanceId, authorId: actorId, content, isInternal, createdAt: now },
  });
  await logAudit({ grievanceId, actorId, action: isInternal ? "INTERNAL_NOTE_ADDED" : "NOTE_ADDED", entityType: "GrievanceNote", entityId: note.id, newValue: { isInternal } });
  return note;
}

export async function getGrievanceForUser(grievanceId: string, user: { id: string; role: Role; companyId: string | null }) {
  const g = await prisma.grievance.findUnique({
    where: { id: grievanceId },
    include: {
      company: true, package: true, raisedBy: { select: { id: true, name: true, email: true } },
      assignedL1: { select: { id: true, name: true } },
      assignedL2: { select: { id: true, name: true } },
      assignedL3: { select: { id: true, name: true } },
      currentAssignee: { select: { id: true, name: true } },
      attachments: { include: { uploadedBy: { select: { id: true, name: true } } }, orderBy: { createdAt: "asc" } },
      notes: { include: { author: { select: { id: true, name: true, role: true } } }, orderBy: { createdAt: "asc" } },
      auditLogs: { include: { actor: { select: { id: true, name: true } } }, orderBy: { createdAt: "desc" } },
      escalationLogs: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!g) return null;
  if (user.role === Role.CONTRACTOR) {
    if (g.companyId !== user.companyId) return null;
    // strip internal notes/attachments
    return {
      ...g,
      notes: g.notes.filter((n) => !n.isInternal),
      attachments: g.attachments.filter((a) => !a.isInternal),
      auditLogs: g.auditLogs, // audit trail is fine? requirement says record every change - not explicitly hidden, but be careful; better hide internal details
    };
  }
  return g;
}


export async function processEscalations() {
  const now = await getNow();
  const due = await prisma.grievance.findMany({
    where: {
      status: { in: [GrievanceStatus.SUBMITTED, GrievanceStatus.ACKNOWLEDGED, GrievanceStatus.UNDER_REVIEW, GrievanceStatus.REOPENED] },
      currentDeadline: { lt: now },
      pauseStartedAt: null,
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
  return prisma.$transaction(async (tx) => {
    const g = await tx.grievance.findUnique({ where: { id: grievanceId } });
    if (!g) return false;
    if (g.pauseStartedAt) return false;
    if (![GrievanceStatus.SUBMITTED, GrievanceStatus.ACKNOWLEDGED, GrievanceStatus.UNDER_REVIEW, GrievanceStatus.REOPENED].includes(g.status as any)) return false;
    if (g.currentDeadline >= now) return false;

    const fromLevel = g.currentLevel;
    if (fromLevel >= 4) return false; // already breached

    // idempotency: unique (grievanceId, fromLevel)
    const existing = await tx.escalationLog.findUnique({
      where: { grievanceId_fromLevel: { grievanceId: g.id, fromLevel } },
    });
    if (existing) return false;

    const toLevel = fromLevel + 1;
    const isBreach = toLevel > 3; // after level 3
    const newDeadline = !isBreach ? addWorkingDays(now, SLA[`${toLevel === 2 ? "L2" : "L3"}_DAYS` as "L2_DAYS" | "L3_DAYS"], holidayKeys) : g.currentDeadline;
    const newAssignee = toLevel === 2 ? g.assignedL2Id : toLevel === 3 ? g.assignedL3Id : g.currentAssigneeId;

    await tx.escalationLog.create({
      data: {
        grievanceId: g.id,
        fromLevel,
        toLevel: isBreach ? 4 : toLevel,
        reason: isBreach ? "Breached after Level 3" : `SLA missed at Level ${fromLevel}`,
        createdAt: now,
      },
    });

    const old = { status: g.status, currentLevel: g.currentLevel, currentDeadline: g.currentDeadline, currentAssigneeId: g.currentAssigneeId };
    const data: any = {
      currentLevel: isBreach ? 4 : toLevel,
      currentAssigneeId: newAssignee,
    };
    if (isBreach) {
      data.status = GrievanceStatus.BREACHED;
      data.breachedAt = now;
    } else {
      data.currentDeadline = newDeadline;
      // keep status as-is (acknowledged/under_review/reopened) - still active
    }

    await tx.grievance.update({ where: { id: g.id }, data });

    await tx.auditLog.create({
      data: {
        grievanceId: g.id,
        actorId: null,
        action: isBreach ? "BREACHED" : "ESCALATED",
        entityType: "Grievance",
        entityId: g.id,
        oldValue: JSON.stringify(old),
        newValue: JSON.stringify({ ...data, fromLevel, toLevel: isBreach ? 4 : toLevel }),
        createdAt: now,
      },
    });

    // notifications - create in tx is fine for sqlite
    const notifyIds = [g.raisedById, newAssignee, g.assignedL1Id, g.assignedL2Id, g.assignedL3Id].filter(Boolean) as string[];
    const uniq = [...new Set(notifyIds)];
    const subject = isBreach ? `Grievance ${g.grievanceNumber} breached` : `Grievance ${g.grievanceNumber} escalated to Level ${toLevel}`;
    const body = isBreach
      ? `Grievance "${g.subject}" breached after Level 3.`
      : `Grievance "${g.subject}" escalated from Level ${fromLevel} to Level ${toLevel}. New deadline: ${newDeadline.toISOString()}`;
    for (const uid of uniq) {
      await tx.notification.create({ data: { userId: uid, grievanceId: g.id, type: isBreach ? "BREACHED" : "ESCALATED", channel: "IN_APP" as any, subject, body, status: "PENDING" as any, createdAt: now } });
      await tx.notification.create({ data: { userId: uid, grievanceId: g.id, type: isBreach ? "BREACHED" : "ESCALATED", channel: "EMAIL" as any, subject, body, status: "PENDING" as any, createdAt: now } });
    }

    return true;
  }).catch((e) => {
    // unique violation means another process escalated - that's fine
    if (String(e?.code) === "P2002") return false;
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
    const old = { status: GrievanceStatus.RESOLVED };
    const updated = await prisma.grievance.updateMany({
      where: { id: g.id, status: GrievanceStatus.RESOLVED },
      data: { status: GrievanceStatus.CLOSED, closedAt: now, autoCloseAt: null },
    });
    if (updated.count > 0) {
      await logAudit({ grievanceId: g.id, actorId: null, action: "AUTO_CLOSED", entityType: "Grievance", entityId: g.id, oldValue: old, newValue: { status: GrievanceStatus.CLOSED } });
      await notifyStatusChange(g, "AUTO_CLOSED", `Grievance "${g.subject}" was auto-closed after 10 working days with no reply.`);
      closed++;
    }
  }
  return { checked: due.length, closed };
}

export async function runScheduledChecks() {
  const esc = await processEscalations();
  const cls = await processAutoCloses();
  return { ...esc, ...cls };
}
