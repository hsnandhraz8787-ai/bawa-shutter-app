import { afterEach, describe, expect, it, vi } from "vitest";
import { dateKeyIST, formatDateIN, todayDisplayIN, todayIST } from "@/lib/utils";
import { monthKey, monthLabel } from "@/lib/purchases";
import { newBill } from "@/lib/billing";
import { newSite } from "@/lib/site-measurements";

describe("Asia/Kolkata timezone date handling", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns next calendar day in IST when UTC is still previous day (e.g. 19:28 UTC = 00:58 IST)", () => {
    const instant = new Date("2026-12-29T19:28:00.000Z"); // 2026-12-30 00:58 IST
    expect(todayIST(instant)).toBe("2026-12-30");
    expect(todayDisplayIN(instant)).toBe("30/12/2026");
    expect(formatDateIN(instant.toISOString())).toBe("30/12/2026");
    expect(dateKeyIST(instant.toISOString())).toBe("2026-12-30");
  });

  it("handles month/year boundary in IST without showing previous month", () => {
    const instant = "2026-12-31T20:00:00.000Z"; // 2027-01-01 01:30 IST
    expect(dateKeyIST(instant)).toBe("2027-01-01");
    expect(formatDateIN(instant)).toBe("1/1/2027");
    expect(monthKey(instant)).toBe("2027-01");
    expect(monthLabel("2027-01")).toContain("2027");
  });

  it("keeps YYYY-MM-DD date strings unchanged across timezones", () => {
    expect(dateKeyIST("2026-12-30")).toBe("2026-12-30");
    expect(formatDateIN("2026-12-30")).toBe("30/12/2026");
    expect(monthKey("2026-12-30")).toBe("2026-12");
  });

  it("creates new bills and site measurements with today's IST date", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-29T20:00:00.000Z")); // 2026-12-30 01:30 IST
    expect(newBill("tax_invoice").billDate).toBe("2026-12-30");
    expect(newSite().date).toBe("2026-12-30");
  });

  it("returns previous day before 18:30 UTC (before midnight IST)", () => {
    const instant = new Date("2026-12-29T18:29:00.000Z"); // 2026-12-29 23:59 IST
    expect(todayIST(instant)).toBe("2026-12-29");
    expect(formatDateIN(instant.toISOString())).toBe("29/12/2026");
  });
});
