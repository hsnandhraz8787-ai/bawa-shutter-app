import { supabase } from "@/integrations/supabase/client";

/**
 * CLOUD SYNC LAYER (non-destructive)
 *
 * The app keeps writing/reading localStorage exactly like before.
 * This layer mirrors localStorage <-> Supabase (`app_records`) so every
 * device shows the same data. Nothing local is ever cleared by this file.
 */

export type Kind =
  | "quotations"
  | "measurements"
  | "bills"
  | "bills_trash"
  | "parties"
  | "orders"
  | "purchases"
  | "settings"
  | "draft"
  | "site_draft"
  | "active_quotation";

interface KindDef {
  kind: Kind;
  key: string;
  label: string;
  /** collection = array of objects with `id`; single = one blob */
  type: "collection" | "single";
}

export const KINDS: KindDef[] = [
  { kind: "quotations", key: "bawa_quotations", label: "Quotations", type: "collection" },
  { kind: "measurements", key: "bawa_site_measurements", label: "Site Measurements", type: "collection" },
  { kind: "bills", key: "bawa_bills", label: "Bills / Invoices", type: "collection" },
  { kind: "bills_trash", key: "bawa_bills_trash", label: "Bills Recycle Bin", type: "collection" },
  { kind: "parties", key: "bawa_parties", label: "Parties / Customers", type: "collection" },
  { kind: "orders", key: "bawa_orders", label: "Confirmed Orders", type: "collection" },
  { kind: "purchases", key: "bawa_purchases", label: "Purchase Bills", type: "collection" },
  { kind: "settings", key: "bawa_settings", label: "Settings", type: "single" },
  { kind: "draft", key: "bawa_draft", label: "Quotation Draft", type: "single" },
  { kind: "site_draft", key: "bawa_site_draft", label: "Measurement Draft", type: "single" },
  { kind: "active_quotation", key: "bawa_active_quotation", label: "Active Quotation", type: "single" },
];

const CLOUD_MODE_KEY = "bawa_cloud_mode";
export const SYNC_EVENT = "bawa-cloud-updated";

export function isCloudMode(): boolean {
  return localStorage.getItem(CLOUD_MODE_KEY) === "1";
}
export function setCloudMode(on: boolean) {
  localStorage.setItem(CLOUD_MODE_KEY, on ? "1" : "0");
}

/* ---------------- local helpers ---------------- */

function readRaw(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function readList(key: string): any[] {
  const raw = readRaw(key);
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function stamp(o: any): number {
  const t = o?.updatedAt || o?.createdAt || o?.deletedAt || o?.billDate || 0;
  const n = new Date(t).getTime();
  return isNaN(n) ? 0 : n;
}

/** Local record counts, per data type. */
export function localCounts(): Record<Kind, number> {
  const out: any = {};
  for (const d of KINDS) {
    out[d.kind] = d.type === "collection" ? readList(d.key).length : readRaw(d.key) ? 1 : 0;
  }
  return out;
}

/* ---------------- backup / restore ---------------- */

/** Full JSON backup of every `bawa_*` browser key (nothing is modified). */
export function buildBackup(): string {
  const dump: Record<string, unknown> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !k.startsWith("bawa_")) continue;
    const raw = localStorage.getItem(k);
    try {
      dump[k] = raw ? JSON.parse(raw) : raw;
    } catch {
      dump[k] = raw;
    }
  }
  return JSON.stringify(
    { app: "BAWA ROLLING SHUTTER", exportedAt: new Date().toISOString(), version: 1, data: dump },
    null,
    2,
  );
}

export function downloadBackup() {
  const blob = new Blob([buildBackup()], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `bawa-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}

/** Merge a backup file back into local storage (never wipes existing records). */
export function restoreBackup(json: string): Record<string, number> {
  const parsed = JSON.parse(json);
  const data = parsed?.data ?? parsed;
  const report: Record<string, number> = {};
  for (const [key, value] of Object.entries<any>(data || {})) {
    if (!key.startsWith("bawa_")) continue;
    if (Array.isArray(value)) {
      const existing = readList(key);
      const map = new Map<string, any>();
      [...existing, ...value].forEach((r) => {
        const id = String(r?.id ?? r?.gstin ?? JSON.stringify(r));
        const prev = map.get(id);
        if (!prev || stamp(r) >= stamp(prev)) map.set(id, prev ? { ...prev, ...r } : r);
      });
      const merged = [...map.values()];
      localStorage.setItem(key, JSON.stringify(merged));
      report[key] = merged.length;
    } else if (readRaw(key) == null) {
      localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
      report[key] = 1;
    }
  }
  return report;
}

/* ---------------- cloud push / pull ---------------- */

export interface MigrationRow {
  kind: Kind;
  label: string;
  found: number;
  migrated: number;
  failed: number;
}

function recordId(kind: Kind, r: any, idx: number): string {
  return String(r?.id ?? r?.gstin ?? r?.quotationNo ?? r?.orderNo ?? r?.siteNo ?? `${kind}-${idx}`);
}

function rowsFor(d: KindDef): { record_id: string; data: any }[] {
  if (d.type === "single") {
    const raw = readRaw(d.key);
    if (raw == null) return [];
    let value: any = raw;
    try {
      value = JSON.parse(raw);
    } catch {}
    return [{ record_id: d.key, data: { __single: true, value } }];
  }
  return readList(d.key).map((r, i) => ({ record_id: recordId(d.kind, r, i), data: r }));
}

/** Upload everything local to the cloud. Idempotent — same id = update, never a duplicate. */
export async function migrateToCloud(
  onProgress?: (label: string) => void,
): Promise<{ report: MigrationRow[]; error?: string }> {
  const report: MigrationRow[] = [];
  for (const d of KINDS) {
    onProgress?.(d.label);
    const rows = rowsFor(d);
    let migrated = 0;
    let failed = 0;
    for (let i = 0; i < rows.length; i += 100) {
      const chunk = rows
        .slice(i, i + 100)
        .map((r) => ({ kind: d.kind, record_id: r.record_id, data: r.data, is_deleted: false }));
      const { error } = await supabase.from("app_records").upsert(chunk, { onConflict: "kind,record_id" });
      if (error) failed += chunk.length;
      else migrated += chunk.length;
    }
    report.push({ kind: d.kind, label: d.label, found: rows.length, migrated, failed });
  }
  return { report };
}

/** Pull cloud data down and merge into local storage. Deleted (tombstoned) rows are removed locally. */
export async function pullFromCloud(): Promise<{ pulled: number; error?: string }> {
  const { data, error } = await supabase
    .from("app_records")
    .select("kind, record_id, data, is_deleted")
    .limit(20000);
  if (error) {
    log("error", `Pull failed: ${error.message}`);
    return { pulled: 0, error: error.message };
  }
  const byKind = new Map<string, any[]>();
  (data || []).forEach((r) => {
    const arr = byKind.get(r.kind) || [];
    arr.push(r);
    byKind.set(r.kind, arr);
  });

  let pulled = 0;
  const pendingKeys = new Set([
    ...loadPendingUpserts().map((row) => syncKey(row.kind, row.record_id)),
    ...loadPendingDeletes().map((row) => syncKey(row.kind, row.record_id)),
  ]);
  applyingCloud = true;
  try {
    for (const d of KINDS) {
      const rows = byKind.get(d.kind) || [];
      if (!rows.length) continue;
      if (d.type === "single") {
        const key = syncKey(d.kind, d.key);
        if (pendingKeys.has(key)) continue;
        const live = rows.find((r) => !r.is_deleted);
        if (live) {
          const value = (live.data as any)?.value;
          if (value !== undefined) {
            localStorage.setItem(d.key, typeof value === "string" ? value : JSON.stringify(value));
            pulled++;
          }
        } else if (rows.some((row) => row.is_deleted)) {
          localStorage.removeItem(d.key);
        }
        continue;
      }
      const local = readList(d.key);
      const map = new Map<string, any>();
      local.forEach((r, i) => map.set(recordId(d.kind, r, i), r));
      rows.forEach((row) => {
        const key = syncKey(d.kind, row.record_id);
        if (pendingKeys.has(key)) return;
        if (row.is_deleted) {
          map.delete(row.record_id);
          return;
        }
        const cloud = row.data;
        const prev = map.get(row.record_id);
        if (!prev || stamp(cloud) >= stamp(prev)) map.set(row.record_id, cloud);
        pulled++;
      });
      const merged = [...map.values()].sort((a, b) => stamp(b) - stamp(a));
      localStorage.setItem(d.key, JSON.stringify(merged));
    }
  } finally {
    applyingCloud = false;
  }
  window.dispatchEvent(new CustomEvent(SYNC_EVENT));
  log("pull", `Pull: ${pulled} records cloud se aaye`);
  return { pulled };
}


/* ---------------- background sync + offline queue ---------------- */

const PENDING_DEL_KEY = "bawa_sync_pending_deletes";
const PENDING_UPSERT_KEY = "bawa_sync_pending_upserts";
export const SYNC_STATUS_EVENT = "bawa-cloud-status";
export const SYNC_LOG_EVENT = "bawa-cloud-log";

export interface SyncLog {
  t: number;
  type: "push" | "pull" | "error" | "queue" | "info";
  msg: string;
}

const logs: SyncLog[] = [];
export function getSyncLogs(): SyncLog[] {
  return logs;
}
function log(type: SyncLog["type"], msg: string) {
  logs.unshift({ t: Date.now(), type, msg });
  if (logs.length > 60) logs.length = 60;
  window.dispatchEvent(new CustomEvent(SYNC_LOG_EVENT, { detail: logs.slice() }));
}

export interface SyncStatus {
  online: boolean;
  syncing: boolean;
  pending: number;
  lastSyncedAt: number | null;
  error: string | null;
}

let baseline: Map<string, string> | null = null;
let timer: number | undefined;
let channel: ReturnType<typeof supabase.channel> | null = null;
let pushing = false;
let applyingCloud = false;
let pendingRealtimePull = false;
let retryDelay = 3000;

let status: SyncStatus = {
  online: typeof navigator === "undefined" ? true : navigator.onLine,
  syncing: false,
  pending: 0,
  lastSyncedAt: null,
  error: null,
};

export function getSyncStatus(): SyncStatus {
  return status;
}

function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  window.dispatchEvent(new CustomEvent(SYNC_STATUS_EVENT, { detail: status }));
}

/* pending deletes survive reloads while offline */
function loadPendingDeletes(): { kind: string; record_id: string }[] {
  try {
    const v = JSON.parse(localStorage.getItem(PENDING_DEL_KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function savePendingDeletes(list: { kind: string; record_id: string }[]) {
  try {
    const map = new Map(list.map((r) => [`${r.kind}|${r.record_id}`, r]));
    localStorage.setItem(PENDING_DEL_KEY, JSON.stringify([...map.values()]));
  } catch {}
}

interface PendingUpsert {
  kind: string;
  record_id: string;
  data: any;
}

function syncKey(kind: string, recordId: string): string {
  return `${kind}|${recordId}`;
}

function parseSyncKey(key: string): { kind: string; record_id: string } {
  const divider = key.indexOf("|");
  return { kind: key.slice(0, divider), record_id: key.slice(divider + 1) };
}

function loadPendingUpserts(): PendingUpsert[] {
  try {
    const value = JSON.parse(localStorage.getItem(PENDING_UPSERT_KEY) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function savePendingUpserts(list: PendingUpsert[]) {
  try {
    const map = new Map(list.map((row) => [syncKey(row.kind, row.record_id), row]));
    localStorage.setItem(PENDING_UPSERT_KEY, JSON.stringify([...map.values()]));
  } catch {}
}

/** Record local changes durably before any network request or remote pull can run. */
function queueLocalChanges(now: Map<string, string>) {
  const currentBaseline = baseline;
  if (!currentBaseline) return;

  const upserts = new Map(loadPendingUpserts().map((row) => [syncKey(row.kind, row.record_id), row]));
  const deletes = new Map(loadPendingDeletes().map((row) => [syncKey(row.kind, row.record_id), row]));

  now.forEach((json, key) => {
    const pendingDelete = deletes.has(key);
    if (currentBaseline.get(key) !== json || upserts.has(key) || pendingDelete) {
      const { kind, record_id } = parseSyncKey(key);
      upserts.set(key, { kind, record_id, data: JSON.parse(json) });
      deletes.delete(key);
    }
  });

  currentBaseline.forEach((_json, key) => {
    if (!now.has(key)) {
      const { kind, record_id } = parseSyncKey(key);
      upserts.delete(key);
      deletes.set(key, { kind, record_id });
    }
  });

  savePendingUpserts([...upserts.values()]);
  savePendingDeletes([...deletes.values()]);
  setStatus({ pending: upserts.size + deletes.size, online: navigator.onLine });
}

export function diffSyncSnapshots(baselineSnapshot: Map<string, string>, currentSnapshot: Map<string, string>) {
  const upserts: { key: string; data: string }[] = [];
  const deletes: string[] = [];
  currentSnapshot.forEach((data, key) => {
    if (baselineSnapshot.get(key) !== data) upserts.push({ key, data });
  });
  baselineSnapshot.forEach((_data, key) => {
    if (!currentSnapshot.has(key)) deletes.push(key);
  });
  return { upserts, deletes };
}

function snapshot(): Map<string, string> {
  const m = new Map<string, string>();
  for (const d of KINDS) {
    rowsFor(d).forEach((r) => m.set(`${d.kind}|${r.record_id}`, JSON.stringify(r.data)));
  }
  return m;
}

/** Push everything queued (local changes + offline deletes). Retries automatically on failure. */
async function pushChanges() {
  if (pushing || !baseline) return;

  const now = snapshot();
  queueLocalChanges(now);
  const upserts = loadPendingUpserts();
  const dedupDeletes = loadPendingDeletes();
  savePendingDeletes(dedupDeletes);

  const queued = upserts.length + dedupDeletes.length;
  if (!queued) {
    setStatus({ pending: 0, error: null, online: navigator.onLine });
    return;
  }
  if (!navigator.onLine) {
    // offline: keep everything queued, retry when the network returns
    log("queue", `Offline — ${queued} changes queue me`);
    setStatus({ pending: queued, online: false, syncing: false });
    return;
  }

  pushing = true;
  setStatus({ pending: queued, syncing: true, online: true });
  const sentUpserts = new Map(upserts.map((row) => [syncKey(row.kind, row.record_id), JSON.stringify(row.data)]));
  const sentDeletes = new Set(dedupDeletes.map((row) => syncKey(row.kind, row.record_id)));
  try {
    for (let i = 0; i < upserts.length; i += 100) {
      const { error } = await supabase
        .from("app_records")
        .upsert(
          upserts.slice(i, i + 100).map((u) => ({ ...u, is_deleted: false, updated_at: new Date().toISOString() })),
          { onConflict: "kind,record_id" },
        );
      if (error) throw new Error(error.message);
    }
    // deletes are tombstoned so other devices remove them too
    for (let i = 0; i < dedupDeletes.length; i += 100) {
      const chunk = dedupDeletes.slice(i, i + 100).map((r) => ({
        kind: r.kind,
        record_id: r.record_id,
        data: {},
        is_deleted: true,
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase.from("app_records").upsert(chunk, { onConflict: "kind,record_id" });
      if (error) throw new Error(error.message);
    }
    baseline = now;
    savePendingUpserts(loadPendingUpserts().filter((row) => {
      const sent = sentUpserts.get(syncKey(row.kind, row.record_id));
      return sent === undefined || sent !== JSON.stringify(row.data);
    }));
    savePendingDeletes(loadPendingDeletes().filter((row) => !sentDeletes.has(syncKey(row.kind, row.record_id))));
    const remaining = loadPendingUpserts().length + loadPendingDeletes().length;
    log("push", `Push: ${upserts.length} saved, ${dedupDeletes.length} deleted`);
    retryDelay = 3000;
    setStatus({ pending: remaining, syncing: false, error: null, lastSyncedAt: Date.now() });
    if (remaining > 0) window.setTimeout(() => void pushChanges(), 300);
  } catch (e: any) {
    // keep baseline + queue so the next tick retries (backoff up to 30s)
    log("error", `Push failed: ${e?.message || "Sync failed"} — retry in ${Math.round(Math.min(retryDelay * 2, 30000) / 1000)}s`);
    setStatus({ pending: queued, syncing: false, error: e?.message || "Sync failed" });
    retryDelay = Math.min(retryDelay * 2, 30000);
    window.setTimeout(() => void pushChanges(), retryDelay);
  } finally {
    pushing = false;
    if (pendingRealtimePull) {
      pendingRealtimePull = false;
      void pullFromCloud().then(() => {
        if (baseline) baseline = snapshot();
        setStatus({ lastSyncedAt: Date.now() });
      });
    }
  }
}

/** Call after any local create/edit/delete for an immediate push (no wait). */
export function syncSoon() {
  if (!isCloudMode() || !baseline) return;
  queueLocalChanges(snapshot());
  if (navigator.onLine) window.setTimeout(() => void pushChanges(), 300);
}

let patched = false;
/** Any local bawa_* write triggers a near-instant push. */
function patchLocalStorage() {
  if (patched) return;
  patched = true;
  const orig = localStorage.setItem.bind(localStorage);
  const origRemove = localStorage.removeItem.bind(localStorage);
  const isData = (k: string) => k.startsWith("bawa_") && k !== CLOUD_MODE_KEY && k !== PENDING_DEL_KEY && k !== PENDING_UPSERT_KEY;
  localStorage.setItem = (k: string, v: string) => {
    orig(k, v);
    if (isData(k) && !applyingCloud) syncSoon();
  };
  localStorage.removeItem = (k: string) => {
    origRemove(k);
    if (isData(k) && !applyingCloud) syncSoon();
  };
}

let netHooked = false;
function hookNetwork() {
  if (netHooked) return;
  netHooked = true;
  window.addEventListener("online", () => {
    retryDelay = 3000;
    log("info", "Network wapas aaya — auto sync");
    setStatus({ online: true });
    void startCloudSync();
  });
  window.addEventListener("offline", () => {
    log("info", "Offline mode");
    setStatus({ online: false, syncing: false });
  });
}

/** Start mirroring this device with the cloud (only when signed in + cloud mode ON). */
export async function startCloudSync() {
  hookNetwork();
  if (!isCloudMode()) return;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  stopCloudSync();

  patchLocalStorage();
  if (navigator.onLine) await pullFromCloud();
  baseline = snapshot();
  await pushChanges();

  timer = window.setInterval(pushChanges, 3000);

  channel = supabase
    .channel("app_records_sync")
    .on("postgres_changes", { event: "*", schema: "public", table: "app_records" }, () => {
      if (pushing) {
        pendingRealtimePull = true;
        return;
      }
      void pullFromCloud().then(() => {
        if (baseline) baseline = snapshot();
        setStatus({ lastSyncedAt: Date.now() });
      });
    })
    .subscribe();
}

export function stopCloudSync() {
  if (timer) window.clearInterval(timer);
  timer = undefined;
  if (channel) supabase.removeChannel(channel);
  channel = null;
  baseline = null;
}

/** Force an immediate two-way sync (used by the Sync Now button). */
export async function syncNow() {
  if (pushing) {
    pendingRealtimePull = true;
    return;
  }
  await pushChanges();
  if (navigator.onLine) {
    await pullFromCloud();
    baseline = snapshot();
    setStatus({ lastSyncedAt: Date.now() });
  }
}
