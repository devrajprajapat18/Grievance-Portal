import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser, apiError } from "@/lib/api";
import { Role } from "@/generated/prisma/client";

export async function GET() {
  try {
    await requireApiUser();
    const packages = await prisma.package.findMany({ orderBy: { code: "asc" } });
    return NextResponse.json({ packages });
  } catch (e) { return apiError(e); }
}

export async function POST(req: NextRequest) {
  try {
    await requireApiUser([Role.ADMIN]);
    const { name, code } = await req.json();
    const pkg = await prisma.package.create({ data: { name, code } });
    return NextResponse.json({ package: pkg });
  } catch (e) { return apiError(e); }
}
