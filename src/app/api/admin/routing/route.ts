import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser, apiError } from "@/lib/api";
import { Role } from "@/generated/prisma/client";
import { logAudit } from "@/lib/audit";

export async function GET() {
  try {
    await requireApiUser([Role.ADMIN]);
    const rules = await prisma.routingRule.findMany({
      include: { package: true, l1Officer: { select: { id: true, name: true, email: true } }, l2Officer: { select: { id: true, name: true, email: true } }, l3Officer: { select: { id: true, name: true, email: true } } },
      orderBy: [{ package: { code: "asc" } }, { category: "asc" }],
    });
    return NextResponse.json({ rules });
  } catch (e) { return apiError(e); }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireApiUser([Role.ADMIN]);
    const { id, packageId, category, l1OfficerId, l2OfficerId, l3OfficerId } = await req.json();
    if (id) {
      const old = await prisma.routingRule.findUnique({ where: { id } });
      const rule = await prisma.routingRule.update({ where: { id }, data: { l1OfficerId, l2OfficerId, l3OfficerId } });
      await logAudit({ actorId: user.id, action: "ROUTING_UPDATED", entityType: "RoutingRule", entityId: id, oldValue: old, newValue: rule });
      return NextResponse.json({ rule });
    }
    const rule = await prisma.routingRule.create({ data: { packageId, category, l1OfficerId, l2OfficerId, l3OfficerId } });
    await logAudit({ actorId: user.id, action: "ROUTING_CREATED", entityType: "RoutingRule", entityId: rule.id, newValue: rule });
    return NextResponse.json({ rule });
  } catch (e) { return apiError(e); }
}
