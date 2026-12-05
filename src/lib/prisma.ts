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
  const adapter = new PrismaBetterSqlite3({ url, timeout: 10000 });
  const client = new PrismaClient({ adapter });
  // Enable WAL mode once when not in memory so concurrent server instances coordinate cleanly
  if (url !== ":memory:") {
    void client.$queryRawUnsafe("PRAGMA journal_mode = WAL;").catch(() => {});
  }
  return client;
}

export const prisma = globalForPrisma.prisma ?? createPrisma();

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
