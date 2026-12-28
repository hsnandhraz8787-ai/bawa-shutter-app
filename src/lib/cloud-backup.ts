import { supabase } from "@/integrations/supabase/client";
import { buildBackup, localCounts } from "@/lib/cloud-sync";

/** Monthly cloud backups of the full app data (safety net against any data loss). */

const AUTO_KEY = "bawa_auto_backup";
const LAST_KEY = "bawa_auto_backup_month";

export interface BackupRow {
  id: string;
  month: string;
  backup_type: string;
  record_count: number;
  created_at: string;
}

export function monthKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function isAutoBackupOn(): boolean {
  return localStorage.getItem(AUTO_KEY) !== "0"; // default ON
}
export function setAutoBackup(on: boolean) {
  localStorage.setItem(AUTO_KEY, on ? "1" : "0");
}

function totalRecords(): number {
  return Object.values(localCounts()).reduce((a, b) => a + b, 0);
}

/** Create (or refresh) a backup snapshot in the cloud. */
export async function createCloudBackup(type: "auto" | "manual" = "manual"): Promise<{ ok: boolean; error?: string }> {
  const { data: s } = await supabase.auth.getSession();
  if (!s.session) return { ok: false, error: "Sign in required" };
  const payload = {
    month: monthKey(),
    backup_type: type,
    record_count: totalRecords(),
    data: JSON.parse(buildBackup()),
    updated_at: new Date().toISOString(),
  };
  const q =
    type === "auto"
      ? supabase.from("app_backups").upsert(payload, { onConflict: "month" })
      : supabase.from("app_backups").insert(payload);
  const { error } = await q;
  if (error) return { ok: false, error: error.message };
  if (type === "auto") localStorage.setItem(LAST_KEY, payload.month);
  return { ok: true };
}

/** Runs once per month when auto-backup is enabled. */
export async function runAutoBackupIfDue() {
  if (!isAutoBackupOn()) return;
  if (localStorage.getItem(LAST_KEY) === monthKey()) return;
  if (!navigator.onLine) return;
  await createCloudBackup("auto");
}

export async function listBackups(): Promise<BackupRow[]> {
  const { data } = await supabase
    .from("app_backups")
    .select("id, month, backup_type, record_count, created_at")
    .order("created_at", { ascending: false })
    .limit(50);
  return (data as BackupRow[]) || [];
}

/** Download a stored cloud backup as a JSON file. */
export async function downloadCloudBackup(id: string) {
  const { data, error } = await supabase.from("app_backups").select("month, data").eq("id", id).maybeSingle();
  if (error || !data) return false;
  const blob = new Blob([JSON.stringify(data.data, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `bawa-cloud-backup-${data.month}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  return true;
}
