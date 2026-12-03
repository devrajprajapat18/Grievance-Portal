import { describe, it, expect } from "vitest";
import {
  addWorkingDays,
  countWorkingDays,
  isWorkingDay,
  normalizeSubmissionTime,
  setISTTime,
  IST_ZONE,
} from "../working-days";
import { toZonedTime } from "date-fns-tz";

function ist(y: number, m: number, d: number, hh = 0, mm = 0) {
  // month is 1-based here for readability
  return setISTTime(new Date(Date.UTC(y, m - 1, d, 12, 0, 0)), hh, mm, 0, 0);
}

describe("working-days", () => {
  it("skips Sundays", () => {
    const sun = ist(2026, 1, 4, 10, 0); // Sunday
    expect(isWorkingDay(sun, [])).toBe(false);
  });

  it("skips 2nd and 4th Saturdays but allows 1st/3rd/5th", () => {
    // Jan 2026: Saturdays are 3,10,17,24,31
    expect(isWorkingDay(ist(2026, 1, 3, 10, 0), [])).toBe(true);  // 1st
    expect(isWorkingDay(ist(2026, 1, 10, 10, 0), [])).toBe(false); // 2nd
    expect(isWorkingDay(ist(2026, 1, 17, 10, 0), [])).toBe(true);  // 3rd
    expect(isWorkingDay(ist(2026, 1, 24, 10, 0), [])).toBe(false); // 4th
    expect(isWorkingDay(ist(2026, 1, 31, 10, 0), [])).toBe(true);  // 5th
  });

  it("skips holidays", () => {
    const day = ist(2026, 1, 5, 10, 0); // Monday
    expect(isWorkingDay(day, [])).toBe(true);
    expect(isWorkingDay(day, ["2026-01-05"])).toBe(false);
  });

  it("after 18:00 counts from next working day", () => {
    const after = ist(2026, 1, 2, 18, 30); // Fri 18:30
    const normalized = normalizeSubmissionTime(after, []);
    const nIst = toZonedTime(normalized, IST_ZONE);
    // Next day is Sat Jan 3 (1st Saturday) - a working day
    expect(nIst.getDay()).toBe(6);
    expect(nIst.getHours()).toBe(9);
    expect(nIst.getDate()).toBe(3);
  });

  it("panel scenario: Fri 17:00, next Monday holiday, 7 working day deadline", () => {
    // Friday 2026-01-02 17:00 IST, Monday 2026-01-05 holiday
    const submitted = ist(2026, 1, 2, 17, 0);
    const holidays = ["2026-01-05"];
    const normalized = normalizeSubmissionTime(submitted, holidays);
    expect(normalized.getTime()).toBe(submitted.getTime()); // 17:00 is not after 18:00
    const deadline = addWorkingDays(normalized, 7, holidays);
    const dIst = toZonedTime(deadline, IST_ZONE);
    // Working days from Fri 2: Sat 3(1), Sun skip, Mon holiday, Tue 6(2), Wed 7(3), Thu 8(4), Fri 9(5), Sat 10 2nd skip, Sun skip, Mon 12(6), Tue 13(7)
    expect(dIst.getFullYear()).toBe(2026);
    expect(dIst.getMonth()).toBe(0);
    expect(dIst.getDate()).toBe(13);
    expect(dIst.getHours()).toBe(18);
  });

  it("pause moves deadline forward by working days paused", () => {
    const holidays: string[] = [];
    const pauseStart = ist(2026, 1, 5, 10, 0); // Mon
    const reply = ist(2026, 1, 7, 10, 0); // Wed
    const pausedDays = countWorkingDays(pauseStart, reply, holidays);
    expect(pausedDays).toBe(2); // Mon end, Tue end
    const originalDeadline = ist(2026, 1, 12, 18, 0);
    const newDeadline = addWorkingDays(originalDeadline, pausedDays, holidays);
    const nd = toZonedTime(newDeadline, IST_ZONE);
    expect(nd.getDate()).toBe(14); // +2 working days from Mon 12: Tue 13, Wed 14
  });
});
