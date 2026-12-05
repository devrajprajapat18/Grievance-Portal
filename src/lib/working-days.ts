import { toZonedTime, fromZonedTime } from "date-fns-tz";

export const IST_ZONE = "Asia/Kolkata";

export type HolidayLike = Date | string;

function toIST(date: Date): Date {
  return toZonedTime(date, IST_ZONE);
}

function istDateKey(date: Date): string {
  const ist = toIST(date);
  const y = ist.getFullYear();
  const m = String(ist.getMonth() + 1).padStart(2, "0");
  const d = String(ist.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function normalizeHolidayKeys(holidays: HolidayLike[]): Set<string> {
  const set = new Set<string>();
  for (const h of holidays) {
    if (typeof h === "string") {
      // accept YYYY-MM-DD or ISO
      set.add(h.slice(0, 10));
    } else {
      set.add(istDateKey(h));
    }
  }
  return set;
}

export function isSecondOrFourthSaturday(istDate: Date): boolean {
  const day = istDate.getDay(); // 0 Sun ... 6 Sat
  if (day !== 6) return false;
  const dateOfMonth = istDate.getDate();
  const occurrence = Math.ceil(dateOfMonth / 7); // 1-based occurrence in month
  return occurrence === 2 || occurrence === 4;
}

export function isWorkingDay(date: Date, holidays: HolidayLike[] | Set<string> = []): boolean {
  const ist = toIST(date);
  const day = ist.getDay();
  if (day === 0) return false; // Sunday
  if (isSecondOrFourthSaturday(ist)) return false;
  const keys = holidays instanceof Set ? holidays : normalizeHolidayKeys(holidays);
  return !keys.has(istDateKey(date));
}

export function startOfNextWorkingDay(date: Date, holidays: HolidayLike[] | Set<string> = []): Date {
  // returns 09:30 IST on the next working day after `date` (or same day if already before? no - used for after 18:00)
  const keys = holidays instanceof Set ? holidays : normalizeHolidayKeys(holidays);
  let cursor = new Date(date.getTime());
  // move to next day in IST
  cursor = addISTDays(cursor, 1);
  cursor = setISTTime(cursor, 9, 30, 0, 0);
  while (!isWorkingDay(cursor, keys)) {
    cursor = addISTDays(cursor, 1);
    cursor = setISTTime(cursor, 9, 30, 0, 0);
  }
  return cursor;
}

export function normalizeSubmissionTime(date: Date, holidays: HolidayLike[] | Set<string> = []): Date {
  const keys = holidays instanceof Set ? holidays : normalizeHolidayKeys(holidays);
  const ist = toIST(date);
  const hour = ist.getHours();
  const minute = ist.getMinutes();
  const second = ist.getSeconds();
  const ms = ist.getMilliseconds();
  const after1800 = hour > 18 || (hour === 18 && (minute > 0 || second > 0 || ms > 0));
  if (after1800) {
    return startOfNextWorkingDay(date, keys);
  }
  // if submitted on a non-working day, move to next working day 09:30? Be safe.
  if (!isWorkingDay(date, keys)) {
    // move forward to next working day at 09:30
    let cursor = setISTTime(date, 9, 30, 0, 0);
    while (!isWorkingDay(cursor, keys)) {
      cursor = addISTDays(cursor, 1);
      cursor = setISTTime(cursor, 9, 30, 0, 0);
    }
    return cursor;
  }
  return date;
}

export function addWorkingDays(start: Date, days: number, holidays: HolidayLike[] | Set<string> = []): Date {
  const keys = holidays instanceof Set ? holidays : normalizeHolidayKeys(holidays);
  if (days <= 0) return new Date(start.getTime());
  let remaining = days;
  let cursor = new Date(start.getTime());
  while (remaining > 0) {
    cursor = addISTDays(cursor, 1);
    cursor = setISTTime(cursor, 18, 0, 0, 0); // deadlines at end of working day
    if (isWorkingDay(cursor, keys)) {
      remaining -= 1;
    }
  }
  return cursor;
}

export function countWorkingDays(start: Date, end: Date, holidays: HolidayLike[] | Set<string> = []): number {
  const keys = holidays instanceof Set ? holidays : normalizeHolidayKeys(holidays);
  if (end <= start) return 0;
  let count = 0;
  let cursor = istStartOfDay(start);
  const endKey = istDateKey(end);
  for (let i = 0; i < 5000; i++) {
    const key = istDateKey(cursor);
    if (isWorkingDay(cursor, keys)) {
      const dayEnd = setISTTime(cursor, 18, 0, 0, 0);
      if (dayEnd > start && dayEnd <= end) count++;
    }
    if (key >= endKey) break;
    cursor = addISTDays(cursor, 1);
  }
  return count;
}

export function istStartOfDay(date: Date): Date {
  return setISTTime(date, 0, 0, 0, 0);
}

export function setISTTime(date: Date, hour: number, minute: number, second: number, ms: number): Date {
  const ist = toIST(date);
  const y = ist.getFullYear();
  const m = ist.getMonth();
  const d = ist.getDate();
  // construct a Date representing this IST wall time
  const localStr = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
  return fromZonedTime(localStr, IST_ZONE);
}

export function addISTDays(date: Date, days: number): Date {
  const ist = toIST(date);
  const y = ist.getFullYear();
  const m = ist.getMonth();
  const d = ist.getDate();
  const hour = ist.getHours();
  const minute = ist.getMinutes();
  const second = ist.getSeconds();
  const ms = ist.getMilliseconds();
  // Use UTC arithmetic on the date components to avoid DST issues (IST has no DST, but be safe)
  const shifted = new Date(Date.UTC(y, m, d + days, hour, minute, second, ms));
  const localStr = `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}T${String(shifted.getUTCHours()).padStart(2, "0")}:${String(shifted.getUTCMinutes()).padStart(2, "0")}:${String(shifted.getUTCSeconds()).padStart(2, "0")}.${String(shifted.getUTCMilliseconds()).padStart(3, "0")}`;
  return fromZonedTime(localStr, IST_ZONE);
}

export function formatIST(date: Date, fmt?: string): string {
  const ist = toIST(date);
  const y = ist.getFullYear();
  const m = String(ist.getMonth() + 1).padStart(2, "0");
  const d = String(ist.getDate()).padStart(2, "0");
  const hh = String(ist.getHours()).padStart(2, "0");
  const mm = String(ist.getMinutes()).padStart(2, "0");
  if (fmt === "date") return `${y}-${m}-${d}`;
  if (fmt === "input") return `${y}-${m}-${d}T${hh}:${mm}`;
  return `${y}-${m}-${d} ${hh}:${mm} IST`;
}

export function parseISTWallTime(input: string): Date {
  // Accepts "YYYY-MM-DDTHH:mm" (or with seconds) as IST wall clock time and converts to UTC Date
  if (/([zZ]|[+-]\d{2}:\d{2})$/.test(input)) {
    const d = new Date(input);
    if (Number.isNaN(d.getTime())) throw new Error("INVALID_DATE");
    return d;
  }
  const normalized = input.length === 16 ? `${input}:00` : input;
  const d = fromZonedTime(normalized, IST_ZONE);
  if (Number.isNaN(d.getTime())) throw new Error("INVALID_DATE");
  return d;
}
