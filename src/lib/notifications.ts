import { prisma } from "./prisma";
import { getNow } from "./clock";
import { NotificationChannel, NotificationStatus } from "@/generated/prisma/client";

export async function createOutbox(params: {
  userIds: string[];
  grievanceId?: string | null;
  type: string;
  subject: string;
  body: string;
}) {
  const now = await getNow();
  const rows = params.userIds.flatMap((userId) => ([
    {
      userId,
      grievanceId: params.grievanceId ?? null,
      type: params.type,
      channel: NotificationChannel.IN_APP,
      subject: params.subject,
      body: params.body,
      status: NotificationStatus.PENDING,
      createdAt: now,
    },
    {
      userId,
      grievanceId: params.grievanceId ?? null,
      type: params.type,
      channel: NotificationChannel.EMAIL,
      subject: params.subject,
      body: params.body,
      status: NotificationStatus.PENDING,
      createdAt: now,
    },
  ]));
  if (rows.length === 0) return;
  await prisma.notification.createMany({ data: rows });
}
