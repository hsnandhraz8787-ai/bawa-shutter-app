export type SizeStatus = "complete" | "under";
export type GearSide = "right" | "left";

export interface MeasureRow {
  id: string;
  place: string;
  width: string;
  height: string;
  /** Full shutter (FS) markers */
  fullWidth?: boolean;
  fullHeight?: boolean;
  status: SizeStatus;
}

export interface SiteRecord {
  id: string;
  siteNo: string;
  siteName: string;
  date: string; // yyyy-mm-dd
  gearSide: GearSide;
  photos: string[];
  notes: string;
  rows: MeasureRow[];
  createdAt: string;
  updatedAt: string;
}

const KEY = "bawa_site_measurements";
export const DELETE_CODE = "123456";

export function newRow(): MeasureRow {
  return {
    id: crypto.randomUUID(),
    place: "",
    width: "",
    height: "",
    fullWidth: false,
    fullHeight: false,
    status: "under",
  };
}

export function nextSiteNo(): string {
  const all = loadSites();
  let max = 0;
  all.forEach((s) => {
    const n = parseInt(String(s.siteNo || "").replace(/\D/g, ""), 10);
    if (!isNaN(n) && n > max) max = n;
  });
  return `SM-${String(max + 1).padStart(4, "0")}`;
}

export function newSite(): SiteRecord {
  const now = new Date();
  return {
    id: crypto.randomUUID(),
    siteNo: nextSiteNo(),
    siteName: "",
    date: now.toISOString().slice(0, 10),
    gearSide: "right",
    photos: [],
    notes: "",
    rows: [newRow()],
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
}

export function loadSites(): SiteRecord[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const list = JSON.parse(raw) as SiteRecord[];
      return list.map((s) => ({
        ...s,
        siteNo: s.siteNo || "",
        date: s.date || (s.createdAt ? s.createdAt.slice(0, 10) : ""),
        gearSide: s.gearSide || "right",
        photos: s.photos || [],
      }));
    }
  } catch {}
  return [];
}

function persist(list: SiteRecord[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function saveSite(site: SiteRecord) {
  const all = loadSites();
  const idx = all.findIndex((s) => s.id === site.id);
  const updated = { ...site, updatedAt: new Date().toISOString() };
  if (idx >= 0) all[idx] = updated;
  else all.unshift(updated);
  persist(all);
}

export function deleteSite(id: string) {
  persist(loadSites().filter((s) => s.id !== id));
}

import { formatDateIN } from "./utils";

export function fmtDate(d: string) {
  return formatDateIN(d);
}

export function siteText(site: SiteRecord): string {
  const lines = [
    `${site.siteNo || "Measurement"} — ${site.siteName || "-"}`,
    `Date: ${fmtDate(site.date)}`,
    `Gear / Motor side: ${site.gearSide === "left" ? "Left" : "Right"}`,
    "",
  ];
  site.rows.forEach((r, i) => {
    const w = `${r.width || "-"}${r.fullWidth ? " (FS)" : ""}`;
    const h = `${r.height || "-"}${r.fullHeight ? " (FS)" : ""}`;
    lines.push(
      `${i + 1}. ${r.place || "Size"} — W ${w} x H ${h} (${r.status === "complete" ? "Complete Size" : "Under Size"})`
    );
  });
  if (site.notes.trim()) lines.push("", `Notes: ${site.notes.trim()}`);
  return lines.join("\n");
}
