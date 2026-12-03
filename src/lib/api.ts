import { NextResponse } from "next/server";
import { getSessionUser, SessionUser } from "./auth";
import { Role } from "@/generated/prisma/client";

export async function requireApiUser(roles?: Role[]): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new ApiError(401, "UNAUTHORIZED");
  if (roles && !roles.includes(user.role)) throw new ApiError(403, "FORBIDDEN");
  return user;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function apiError(e: unknown) {
  if (e instanceof ApiError) return NextResponse.json({ error: e.message }, { status: e.status });
  const msg = e instanceof Error ? e.message : "INTERNAL_ERROR";
  const status = msg === "UNAUTHORIZED" ? 401 : msg === "FORBIDDEN" ? 403 : msg === "NOT_FOUND" ? 404 : 400;
  return NextResponse.json({ error: msg }, { status });
}
