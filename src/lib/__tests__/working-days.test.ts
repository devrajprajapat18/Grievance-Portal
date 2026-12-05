import { describe, it, expect } from "vitest";
import {
  addWorkingDays,
  countWorkingDays,
  isWorkingDay,
  normalizeSubmissionTime,
  parseISTWallTime,
  formatIST,
  setISTTime,
  IST_ZONE,
} from "../working-days";
import { toZonedTime } from "date-fns-tz";

function ist(y: number, m: number, d: number, hh = 0, mm = 0, ss = 0) {
  return setISTTime(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)), hh, mm, ss, 0);
}

describe("working-days", () => {
  it("skips Sundays", () => {
    const sun = ist(2026, 1, 4, 10, 0); // Sunday
    expect(isWorkingDay(sun, [])).toBe(false);
  });

  it("skips 2nd and 4th Saturdays but allows 1st/3rd/5th", () => {
    // Jan 2026: Saturdays are 3,10,17,24,31
    expect(isWorkingDay(ist(2026, 1, 3, 10, 0), [])).toBe(true); // 1st
    expect(isWorkingDay(ist(2026, 1, 10, 10, 0), [])).toBe(false); // 2nd
    expect(isWorkingDay(ist(2026, 1, 17, 10, 0), [])).toBe(true); // 3rd
    expect(isWorkingDay(ist(2026, 1, 24, 10, 0), [])).toBe(false); // 4th
    expect(isWorkingDay(ist(2026, 1, 31, 10, 0), [])).toBe(true); // 5th
  });

  it("skips holidays", () => {
    const day = ist(2026, 1, 5, 10, 0); // Monday
    expect(isWorkingDay(day, [])).toBe(true);
    expect(isWorkingDay(day, ["2026-01-05"])).toBe(false);
  });

  it("after 18:00 (even 18:00:01) counts from next working day skipping holidays and 2nd Sat", () => {
    const after = ist(2026, 1, 2, 18, 30); // Fri 18:30
    const normalized = normalizeSubmissionTime(after, []);
    const nIst = toZonedTime(normalized, IST_ZONE);
    expect(nIst.getDay()).toBe(6);
    expect(nIst.getHours()).toBe(9);
    expect(nIst.getDate()).toBe(3);

    // Fri Jan 9 at 18:00:01 when Jan 10 is 2nd Sat and Jan 12 is holiday -> Tue Jan 13 09:30 IST
    const fri9 = ist(2026, 1, 9, 18, 0, 1);
    const norm2 = normalizeSubmissionTime(fri9, ["2026-01-12"]);
    expect(formatIST(norm2)).toBe("2026-01-13 09:30 IST");
  });

  it("panel scenario: Fri 17:00, next Monday holiday, 7 working day deadline, then 2 working day pause", () => {
    const submitted = ist(2026, 1, 2, 17, 0);
    const holidays = ["2026-01-05"];
    const normalized = normalizeSubmissionTime(submitted, holidays);
    expect(normalized.getTime()).toBe(submitted.getTime());
    const originalDeadline = addWorkingDays(normalized, 7, holidays);
    expect(formatIST(originalDeadline)).toBe("2026-01-13 18:00 IST");

    // Pause on Tue Jan 6 at 10:00 -> reply on Thu Jan 8 at 10:00 (2 working days: Tue end, Wed end)
    const pauseStart = ist(2026, 1, 6, 10, 0);
    const reply = ist(2026, 1, 8, 10, 0);
    const pausedDays = countWorkingDays(pauseStart, reply, holidays);
    expect(pausedDays).toBe(2);

    // Move original deadline (Tue Jan 13 18:00) by 2 working days -> Thu Jan 15 18:00
    const newDeadline = addWorkingDays(originalDeadline, pausedDays, holidays);
    expect(formatIST(newDeadline)).toBe("2026-01-15 18:00 IST");
  });

  it("parseISTWallTime and formatIST round-trip IST wall time accurately", () => {
    const parsed = parseISTWallTime("2026-01-02T17:00");
    expect(parsed.toISOString()).toBe("2026-01-02T11:30:00.000Z");
    expect(formatIST(parsed)).toBe("2026-01-02 17:00 IST");
    expect(formatIST(parsed, "input")).toBe("2026-01-02T17:00");
  });
});
