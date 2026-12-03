import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireApiUser, apiError } from "@/lib/api";
import { Role } from "@/generated/prisma/client";

export async function GET() {
  try {
    await requireApiUser([Role.ADMIN]);
    const companies = await prisma.company.findMany({ orderBy: { name: "asc" } });
    return NextResponse.json({ companies });
  } catch (e) { return apiError(e); }
}

export async function POST(req: NextRequest) {
  try {
    await requireApiUser([Role.ADMIN]);
    const { name } = await req.json();
    const company = await prisma.company.create({ data: { name } });
    return NextResponse.json({ company });
  } catch (e) { return apiError(e); }
}
