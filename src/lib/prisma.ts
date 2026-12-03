import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "@/generated/prisma/client";
import path from "path";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrisma() {
  const dbUrl = process.env.DATABASE_URL ?? "file:./dev.db";
  // Resolve relative file: paths against project root for consistency
  let url = dbUrl;
  if (dbUrl.startsWith("file:./")) {
    const abs = path.resolve(/* turbopackIgnore: true */ process.cwd(), dbUrl.slice("file:./".length));
    url = `file:${abs}`;
  }
  const adapter = new PrismaBetterSqlite3({ url });
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createPrisma();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
