import "dotenv/config";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient, Role, GrievanceCategory } from "../src/generated/prisma/client";
import bcrypt from "bcryptjs";
import path from "path";

const dbUrl = process.env.DATABASE_URL ?? "file:./dev.db";
let url = dbUrl;
if (dbUrl.startsWith("file:./")) {
  url = `file:${path.resolve(process.cwd(), dbUrl.slice("file:./".length))}`;
}
const adapter = new PrismaBetterSqlite3({ url });
const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.notification.deleteMany();
  await prisma.auditLog.deleteMany();
  await prisma.escalationLog.deleteMany();
  await prisma.grievanceAttachment.deleteMany();
  await prisma.grievanceNote.deleteMany();
  await prisma.grievance.deleteMany();
  await prisma.routingRule.deleteMany();
  await prisma.holiday.deleteMany();
  await prisma.user.deleteMany();
  await prisma.package.deleteMany();
  await prisma.company.deleteMany();
  await prisma.systemSetting.deleteMany();

  const pw = await bcrypt.hash("password123", 10);
  const company = await prisma.company.create({ data: { name: "ABC Contractors Pvt Ltd" } });
  const company2 = await prisma.company.create({ data: { name: "XYZ Infra Ltd" } });

  const admin = await prisma.user.create({ data: { email: "admin@rodic.local", name: "Admin User", passwordHash: pw, role: Role.ADMIN } });
  const contractor = await prisma.user.create({ data: { email: "contractor@abc.local", name: "ABC Contractor", passwordHash: pw, role: Role.CONTRACTOR, companyId: company.id } });
  const contractor2 = await prisma.user.create({ data: { email: "contractor@xyz.local", name: "XYZ Contractor", passwordHash: pw, role: Role.CONTRACTOR, companyId: company2.id } });
  const l1 = await prisma.user.create({ data: { email: "l1@rodic.local", name: "L1 Package Engineer", passwordHash: pw, role: Role.L1_OFFICER } });
  const l2 = await prisma.user.create({ data: { email: "l2@rodic.local", name: "L2 Project Director", passwordHash: pw, role: Role.L2_OFFICER } });
  const l3 = await prisma.user.create({ data: { email: "l3@rodic.local", name: "L3 Chief Engineer", passwordHash: pw, role: Role.L3_OFFICER } });

  const pkg1 = await prisma.package.create({ data: { name: "Package A - Highway Section 1", code: "PKG-A" } });
  const pkg2 = await prisma.package.create({ data: { name: "Package B - Bridge Works", code: "PKG-B" } });

  const categories = Object.values(GrievanceCategory);
  for (const pkg of [pkg1, pkg2]) {
    for (const cat of categories) {
      await prisma.routingRule.create({
        data: { packageId: pkg.id, category: cat, l1OfficerId: l1.id, l2OfficerId: l2.id, l3OfficerId: l3.id },
      });
    }
  }

  console.log("Seeded:", { admin: admin.email, contractor: contractor.email, contractor2: contractor2.email, l1: l1.email, l2: l2.email, l3: l3.email });
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
