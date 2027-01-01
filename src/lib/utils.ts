import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const INDIA_TZ = "Asia/Kolkata";

/** Parse user-entered money/decimal strings, tolerating commas, spaces, and currency symbols. */
export function parseMoney(value: string | number | undefined | null): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (!value) return 0;
  const cleaned = String(value).replace(/[₹,\s]/g, "");
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function partsInIST(date: Date): { year: string; month: string; day: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: INDIA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const year = parts.find((p) => p.type === "year")?.value ?? "";
  const month = parts.find((p) => p.type === "month")?.value ?? "";
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  return { year, month, day };
}

/** Current calendar date in India (Asia/Kolkata) as YYYY-MM-DD. */
export function todayIST(now: Date = new Date()): string {
  const { year, month, day } = partsInIST(now);
  return `${year}-${month}-${day}`;
}

/** Add calendar days to today's Asia/Kolkata date and return YYYY-MM-DD. */
export function addDaysIST(days: number, from: Date = new Date()): string {
  const [y, m, d] = todayIST(from).split("-").map(Number);
  const next = new Date(Date.UTC(y, m - 1, d + days, 12, 0, 0));
  return todayIST(next);
}

/** Convert any YYYY-MM-DD string, ISO timestamp, or Date into an Asia/Kolkata YYYY-MM-DD key. */
export function dateKeyIST(value?: string | Date): string {
  if (!value) return "";
  if (typeof value === "string") {
    const trimmed = value.trim();
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (dateOnly) return `${dateOnly[1]}-${dateOnly[2]}-${dateOnly[3]}`;
    const d = new Date(trimmed);
    return isNaN(d.getTime()) ? "" : todayIST(d);
  }
  return isNaN(value.getTime()) ? "" : todayIST(value);
}

/** Current date formatted for India display (Asia/Kolkata), e.g. 30/12/2026. */
export function todayDisplayIN(now: Date = new Date()): string {
  return now.toLocaleDateString("en-IN", { timeZone: INDIA_TZ });
}

/** Format YYYY-MM-DD dates and ISO timestamps in Asia/Kolkata timezone (never shifts behind UTC). */
export function formatDateIN(value?: string | Date | number): string {
  if (value === undefined || value === null || value === "") return "-";
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return "-";
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (dateOnly) {
      const midUtc = new Date(Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 12, 0, 0));
      return midUtc.toLocaleDateString("en-IN", { timeZone: INDIA_TZ });
    }
    const d = new Date(trimmed);
    return isNaN(d.getTime()) ? value : d.toLocaleDateString("en-IN", { timeZone: INDIA_TZ });
  }
  const d = value instanceof Date ? value : new Date(value);
  return isNaN(d.getTime()) ? "-" : d.toLocaleDateString("en-IN", { timeZone: INDIA_TZ });
}

/** Format date and time in Asia/Kolkata timezone. */
export function formatDateTimeIN(value?: string | Date | number): string {
  if (value === undefined || value === null || value === "") return "-";
  const d = value instanceof Date ? value : new Date(value);
  return isNaN(d.getTime()) ? String(value) : d.toLocaleString("en-IN", { timeZone: INDIA_TZ });
}

/** Format time in Asia/Kolkata timezone. */
export function formatTimeIN(value?: string | Date | number): string {
  if (value === undefined || value === null || value === "") return "-";
  const d = value instanceof Date ? value : new Date(value);
  return isNaN(d.getTime()) ? String(value) : d.toLocaleTimeString("en-IN", { timeZone: INDIA_TZ });
}
