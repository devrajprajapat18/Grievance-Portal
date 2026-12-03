import { prisma } from "./prisma";

const CLOCK_KEY = "test_clock";

export async function getNow(): Promise<Date> {
  const setting = await prisma.systemSetting.findUnique({ where: { key: CLOCK_KEY } });
  if (setting?.value) {
    const d = new Date(setting.value);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

export async function setTestClock(iso: string | null): Promise<void> {
  if (iso === null) {
    await prisma.systemSetting.deleteMany({ where: { key: CLOCK_KEY } });
    return;
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) throw new Error("Invalid date");
  await prisma.systemSetting.upsert({
    where: { key: CLOCK_KEY },
    create: { key: CLOCK_KEY, value: d.toISOString() },
    update: { value: d.toISOString() },
  });
}

export async function getTestClock(): Promise<string | null> {
  const setting = await prisma.systemSetting.findUnique({ where: { key: CLOCK_KEY } });
  return setting?.value ?? null;
}
