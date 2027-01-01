import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { auth, db, handleFirestoreError, OperationType } from "@/lib/firebase";

/**
 * CLOUD SYNC LAYER — FIRESTORE (non-destructive)
 *
 * The app keeps reading/writing localStorage immediately so offline usage works.
 * When signed in with Google and Cloud Mode is ON, this layer mirrors
 * localStorage <-> Firestore (`records` collection scoped to `ownerId == uid`)
 * in real time across phone, tablet, and computer.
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

const RECORDS_COLLECTION = "records";
const MAX_PAYLOAD_BYTES = 850_000;
const CLOUD_MODE_KEY = "bawa_cloud_mode";
const PENDING_DEL_KEY = "bawa_sync_pending_deletes";
const PENDING_UPSERT_KEY = "bawa_sync_pending_upserts";

const utf8Encoder = new TextEncoder();
function utf8ByteLength(value: string): number {
  return utf8Encoder.encode(value).length;
}

export const SYNC_EVENT = "bawa-cloud-updated";
export const SYNC_STATUS_EVENT = "bawa-cloud-status";
export const SYNC_LOG_EVENT = "bawa-cloud-log";

export function isCloudMode(): boolean {
  return localStorage.getItem(CLOUD_MODE_KEY) !== "0";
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

function readList(key: string): Record<string, unknown>[] {
  const raw = readRaw(key);
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? (v as Record<string, unknown>[]) : [];
  } catch {
    return [];
  }
}

function stamp(o: Record<string, unknown> | undefined): number {
  const t = o?.updatedAt || o?.createdAt || o?.deletedAt || o?.billDate || 0;
  const n = new Date(String(t)).getTime();
  return isNaN(n) ? 0 : n;
}

export function localCounts(): Record<Kind, number> {
  const out = {} as Record<Kind, number>;
  for (const d of KINDS) {
    out[d.kind] = d.type === "collection" ? readList(d.key).length : readRaw(d.key) ? 1 : 0;
  }
  return out;
}

/* ---------------- doc ID & createdAt cache ---------------- */

/** Tracks original cloud `createdAt` per docId so updates preserve immutable `createdAt`. */
const knownCreatedAt = new Map<string, string>();
let knownCreatedAtUid: string | null = null;

function ensureCreatedAtCacheOwner(uid: string) {
  if (knownCreatedAtUid !== uid) {
    knownCreatedAt.clear();
    knownCreatedAtUid = uid;
  }
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function safeRecordKey(recId: string): string {
  const clean = recId.replace(/[^a-zA-Z0-9_-]/g, "_");
  if (clean === recId && clean.length > 0 && clean.length <= 120) {
    return clean;
  }
  const prefix = (clean || "item").slice(0, 100);
  return `${prefix}-${fnv1aHex(recId)}`;
}

/** Deterministic owner-prefixed Firestore docId (never truncates UID, matches firestore.rules). */
function cloudDocId(uid: string, kind: string, recId: string): string {
  return `${uid}__${kind}__${safeRecordKey(recId)}`;
}

function recordId(kind: Kind, r: Record<string, unknown>, idx: number): string {
  const raw = r?.id ?? r?.gstin ?? r?.quotationNo ?? r?.orderNo ?? r?.siteNo ?? `${kind}-${idx}`;
  const trimmed = String(raw).trim();
  return (trimmed || `${kind}-${idx}`).slice(0, 160);
}

function rowsFor(d: KindDef): { record_id: string; data: unknown }[] {
  if (d.type === "single") {
    const raw = readRaw(d.key);
    if (raw == null) return [];
    let value: unknown = raw;
    try {
      value = JSON.parse(raw);
    } catch {
      // keep raw string
    }
    return [{ record_id: d.key, data: { __single: true, value } }];
  }
  return readList(d.key).map((r, i) => ({ record_id: recordId(d.kind, r, i), data: r }));
}

/* ---------------- backup / restore ---------------- */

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
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Merge a backup JSON file (including old Lovable backups) into localStorage safely. */
export function restoreBackup(json: string): Record<string, number> {
  const parsed = JSON.parse(json) as { data?: Record<string, unknown> };
  const data = parsed?.data ?? (parsed as Record<string, unknown>);
  const report: Record<string, number> = {};
  for (const [key, value] of Object.entries(data || {})) {
    if (!key.startsWith("bawa_") || key === CLOUD_MODE_KEY || key === PENDING_DEL_KEY || key === PENDING_UPSERT_KEY) {
      continue;
    }
    if (Array.isArray(value)) {
      const existing = readList(key);
      const map = new Map<string, Record<string, unknown>>();
      [...existing, ...(value as Record<string, unknown>[])].forEach((r) => {
        const id = String(r?.id ?? r?.gstin ?? JSON.stringify(r));
        const prev = map.get(id);
        if (!prev || stamp(r) >= stamp(prev)) map.set(id, prev ? { ...prev, ...r } : r);
      });
      const merged = [...map.values()];
      localStorage.setItem(key, JSON.stringify(merged));
      report[key] = merged.length;
    } else if (readRaw(key) == null && value !== undefined && value !== null) {
      localStorage.setItem(key, typeof value === "string" ? value : JSON.stringify(value));
      report[key] = 1;
    }
  }
  window.dispatchEvent(new CustomEvent(SYNC_EVENT));
  return report;
}

/* ---------------- Firestore helpers ---------------- */

export interface MigrationRow {
  kind: Kind;
  label: string;
  found: number;
  migrated: number;
  failed: number;
}

interface CloudRow {
  docId: string;
  kind: string;
  recordId: string;
  payloadJson: string;
  isDeleted: boolean;
  createdAt?: string;
}

async function fetchOwnDocs(uid: string): Promise<CloudRow[]> {
  ensureCreatedAtCacheOwner(uid);
  const q = query(collection(db, RECORDS_COLLECTION), where("ownerId", "==", uid));
  const snap = await getDocs(q);
  const rows: CloudRow[] = snap.docs.map((d) => {
    const data = d.data();
    const createdAt = typeof data.createdAt === "string" ? data.createdAt : undefined;
    if (createdAt) {
      knownCreatedAt.set(d.id, createdAt);
    }
    return {
      docId: d.id,
      kind: String(data.kind || ""),
      recordId: String(data.recordId || ""),
      payloadJson: String(data.payloadJson || "{}"),
      isDeleted: Boolean(data.isDeleted),
      createdAt,
    };
  });
  return rows;
}

export async function fetchCloudCounts(): Promise<Record<string, number> | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try {
    const rows = await fetchOwnDocs(user.uid);
    const counts: Record<string, number> = {};
    rows.forEach((row) => {
      if (row.isDeleted) return;
      counts[row.kind] = (counts[row.kind] || 0) + 1;
    });
    return counts;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, RECORDS_COLLECTION);
  }
}

async function writeRecordsBatch(
  uid: string,
  entries: { kind: string; record_id: string; payloadJson: string; isDeleted: boolean }[],
) {
  ensureCreatedAtCacheOwner(uid);
  const nowIso = new Date().toISOString();
  for (let i = 0; i < entries.length; i += 400) {
    const chunk = entries.slice(i, i + 400);
    const batch = writeBatch(db);
    const assignedCreatedAt: { id: string; createdAt: string }[] = [];

    for (const entry of chunk) {
      const normalizedRecId = entry.record_id.trim().slice(0, 160);
      if (!normalizedRecId) continue;
      const id = cloudDocId(uid, entry.kind, normalizedRecId);
      const ref = doc(db, RECORDS_COLLECTION, id);
      const existingCreated = knownCreatedAt.get(id);

      if (existingCreated) {
        // Update existing doc without changing immutable createdAt/ownerId/kind/recordId.
        batch.update(ref, {
          payloadJson: entry.payloadJson,
          isDeleted: entry.isDeleted,
          updatedAt: nowIso,
        });
      } else {
        batch.set(ref, {
          ownerId: uid,
          kind: entry.kind,
          recordId: normalizedRecId,
          payloadJson: entry.payloadJson,
          isDeleted: entry.isDeleted,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        assignedCreatedAt.push({ id, createdAt: nowIso });
      }
    }

    try {
      await batch.commit();
      for (const item of assignedCreatedAt) {
        knownCreatedAt.set(item.id, item.createdAt);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, RECORDS_COLLECTION);
    }
  }
}

/** Upload everything local to Firestore. Idempotent — preserves existing createdAt. */
export async function migrateToCloud(
  onProgress?: (label: string) => void,
): Promise<{ report: MigrationRow[]; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { report: [], error: "Please sign in with Google first." };
  // Ensure existing doc IDs & createdAt values are known before batch writes.
  try {
    await fetchOwnDocs(user.uid);
  } catch (err) {
    return { report: [], error: err instanceof Error ? err.message : "Could not read existing cloud state" };
  }

  const report: MigrationRow[] = [];
  for (const d of KINDS) {
    onProgress?.(d.label);
    const rows = rowsFor(d);
    const valid: { kind: string; record_id: string; payloadJson: string; isDeleted: boolean }[] = [];
    let failed = 0;
    for (const r of rows) {
      const payloadJson = JSON.stringify(r.data);
      if (utf8ByteLength(payloadJson) > MAX_PAYLOAD_BYTES) {
        failed++;
        log("error", `${d.label} (${r.record_id}) too large for cloud sync (>850KB)`);
        continue;
      }
      valid.push({ kind: d.kind, record_id: r.record_id, payloadJson, isDeleted: false });
    }
    if (valid.length) {
      try {
        await writeRecordsBatch(user.uid, valid);
      } catch (err) {
        failed += valid.length;
        return {
          report: [...report, { kind: d.kind, label: d.label, found: rows.length, migrated: 0, failed }],
          error: err instanceof Error ? err.message : "Upload failed",
        };
      }
    }
    report.push({ kind: d.kind, label: d.label, found: rows.length, migrated: valid.length, failed });
  }
  log("push", "Migration complete — all records uploaded to Firestore");
  return { report };
}

function applyCloudRows(rows: CloudRow[]): number {
  const byKind = new Map<string, CloudRow[]>();
  rows.forEach((r) => {
    const arr = byKind.get(r.kind) || [];
    arr.push(r);
    byKind.set(r.kind, arr);
  });

  let pulled = 0;
  const pendingUpsertsMap = new Map(loadPendingUpserts().map((row) => [syncKey(row.kind, row.record_id), row]));
  const pendingDeletesMap = new Map(loadPendingDeletes().map((row) => [syncKey(row.kind, row.record_id), row]));
  const pendingKeys = new Set([...pendingUpsertsMap.keys(), ...pendingDeletesMap.keys()]);
  let queuedLocalAhead = 0;

  applyingCloud = true;
  try {
    for (const d of KINDS) {
      const kindRows = byKind.get(d.kind) || [];

      if (d.type === "single") {
        if (!kindRows.length) continue;
        const key = syncKey(d.kind, d.key);
        if (pendingKeys.has(key)) continue;
        const live = kindRows.find((r) => !r.isDeleted);
        if (live) {
          try {
            const parsed = JSON.parse(live.payloadJson) as { value?: unknown };
            if (parsed?.value !== undefined) {
              localStorage.setItem(d.key, typeof parsed.value === "string" ? parsed.value : JSON.stringify(parsed.value));
              pulled++;
            }
          } catch {
            // ignore malformed JSON
          }
        } else if (kindRows.some((r) => r.isDeleted)) {
          localStorage.removeItem(d.key);
        }
        continue;
      }

      const local = readList(d.key);
      const map = new Map<string, Record<string, unknown>>();
      local.forEach((r, i) => map.set(recordId(d.kind, r, i), r));
      const cloudSeen = new Map<string, CloudRow>();

      kindRows.forEach((row) => {
        cloudSeen.set(row.recordId, row);
        const key = syncKey(d.kind, row.recordId);
        if (pendingKeys.has(key)) return;
        if (row.isDeleted) {
          map.delete(row.recordId);
          return;
        }
        try {
          const cloud = JSON.parse(row.payloadJson) as Record<string, unknown>;
          const prev = map.get(row.recordId);
          if (!prev || stamp(cloud) >= stamp(prev)) {
            map.set(row.recordId, cloud);
          } else if (stamp(prev) > stamp(cloud)) {
            // Preserve newer offline edit and queue it to push back to Firestore
            pendingUpsertsMap.set(key, { kind: d.kind, record_id: row.recordId, data: prev });
            queuedLocalAhead++;
          }
          pulled++;
        } catch {
          // ignore malformed JSON
        }
      });

      // Queue any local collection record that was created offline and doesn't exist in cloud yet
      if (rows.length > 0) {
        map.forEach((localRec, recId) => {
          const key = syncKey(d.kind, recId);
          if (pendingKeys.has(key) || cloudSeen.has(recId)) return;
          pendingUpsertsMap.set(key, { kind: d.kind, record_id: recId, data: localRec });
          queuedLocalAhead++;
        });
      }

      const merged = [...map.values()].sort((a, b) => stamp(b) - stamp(a));
      try {
        localStorage.setItem(d.key, JSON.stringify(merged));
      } catch {
        // ignore quota errors
      }
    }
  } finally {
    applyingCloud = false;
  }

  if (queuedLocalAhead > 0) {
    savePendingUpserts([...pendingUpsertsMap.values()]);
    setStatus({ pending: pendingUpsertsMap.size + pendingDeletesMap.size, online: navigator.onLine });
    log("queue", `Queued ${queuedLocalAhead} offline local records to sync`);
  }

  window.dispatchEvent(new CustomEvent(SYNC_EVENT));
  return pulled;
}

/** Pull cloud data down once and merge into localStorage. */
export async function pullFromCloud(): Promise<{ pulled: number; error?: string }> {
  const user = auth.currentUser;
  if (!user) return { pulled: 0, error: "Sign in required" };
  try {
    const rows = await fetchOwnDocs(user.uid);
    const pulled = applyCloudRows(rows);
    log("pull", `Pull: ${pulled} records synced from cloud`);
    return { pulled };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Pull failed";
    log("error", `Pull failed: ${msg}`);
    return { pulled: 0, error: msg };
  }
}

/* ---------------- background sync + offline queue ---------------- */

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
let unsubSnapshot: Unsubscribe | null = null;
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

interface PendingUpsert {
  kind: string;
  record_id: string;
  data: unknown;
}

function syncKey(kind: string, id: string): string {
  return `${kind}|${id}`;
}

function parseSyncKey(key: string): { kind: string; record_id: string } {
  const divider = key.indexOf("|");
  return { kind: key.slice(0, divider), record_id: key.slice(divider + 1) };
}

let memPendingDeletes: { kind: string; record_id: string }[] | null = null;
let memPendingUpserts: PendingUpsert[] | null = null;

function loadPendingDeletes(): { kind: string; record_id: string }[] {
  if (memPendingDeletes) return memPendingDeletes;
  try {
    const v = JSON.parse(localStorage.getItem(PENDING_DEL_KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function savePendingDeletes(list: { kind: string; record_id: string }[]) {
  const dedup = [...new Map(list.map((r) => [syncKey(r.kind, r.record_id), r])).values()];
  try {
    localStorage.setItem(PENDING_DEL_KEY, JSON.stringify(dedup));
    memPendingDeletes = null;
  } catch {
    memPendingDeletes = dedup;
  }
}

function loadPendingUpserts(): PendingUpsert[] {
  if (memPendingUpserts) return memPendingUpserts;
  try {
    const v = JSON.parse(localStorage.getItem(PENDING_UPSERT_KEY) || "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}
function savePendingUpserts(list: PendingUpsert[]) {
  const dedup = [...new Map(list.map((r) => [syncKey(r.kind, r.record_id), r])).values()];
  try {
    localStorage.setItem(PENDING_UPSERT_KEY, JSON.stringify(dedup));
    memPendingUpserts = null;
  } catch {
    memPendingUpserts = dedup;
  }
}

function queueLocalChanges(now: Map<string, string>) {
  const currentBaseline = baseline;
  if (!currentBaseline) return;

  const upserts = new Map(loadPendingUpserts().map((r) => [syncKey(r.kind, r.record_id), r]));
  const deletes = new Map(loadPendingDeletes().map((r) => [syncKey(r.kind, r.record_id), r]));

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

function snapshot(): Map<string, string> {
  const m = new Map<string, string>();
  for (const d of KINDS) {
    rowsFor(d).forEach((r) => m.set(syncKey(d.kind, r.record_id), JSON.stringify(r.data)));
  }
  return m;
}

async function pushChanges() {
  const user = auth.currentUser;
  if (pushing || !baseline || !user) return;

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
    log("queue", `Offline — ${queued} changes queued safely`);
    setStatus({ pending: queued, online: false, syncing: false });
    return;
  }

  pushing = true;
  setStatus({ pending: queued, syncing: true, online: true });
  const sentUpserts = new Map(upserts.map((r) => [syncKey(r.kind, r.record_id), JSON.stringify(r.data)]));
  const sentDeletes = new Set(dedupDeletes.map((r) => syncKey(r.kind, r.record_id)));

  try {
    const batchEntries: { kind: string; record_id: string; payloadJson: string; isDeleted: boolean }[] = [];
    for (const u of upserts) {
      const payloadJson = JSON.stringify(u.data);
      if (utf8ByteLength(payloadJson) > MAX_PAYLOAD_BYTES) {
        log("error", `Skipped oversized record ${u.kind}/${u.record_id}`);
        continue;
      }
      batchEntries.push({ kind: u.kind, record_id: u.record_id, payloadJson, isDeleted: false });
    }
    for (const d of dedupDeletes) {
      batchEntries.push({ kind: d.kind, record_id: d.record_id, payloadJson: "{}", isDeleted: true });
    }

    if (batchEntries.length) {
      await writeRecordsBatch(user.uid, batchEntries);
    }

    baseline = now;
    savePendingUpserts(
      loadPendingUpserts().filter((row) => {
        const sent = sentUpserts.get(syncKey(row.kind, row.record_id));
        return sent === undefined || sent !== JSON.stringify(row.data);
      }),
    );
    savePendingDeletes(loadPendingDeletes().filter((row) => !sentDeletes.has(syncKey(row.kind, row.record_id))));
    const remaining = loadPendingUpserts().length + loadPendingDeletes().length;
    log("push", `Push: ${upserts.length} saved, ${dedupDeletes.length} deleted`);
    retryDelay = 3000;
    setStatus({ pending: remaining, syncing: false, error: null, lastSyncedAt: Date.now() });
    if (remaining > 0) window.setTimeout(() => void pushChanges(), 300);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Sync failed";
    log("error", `Push failed: ${msg}`);
    setStatus({ pending: queued, syncing: false, error: msg });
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

let syncSoonTimer: number | undefined;

export function syncSoon() {
  if (!isCloudMode() || !baseline) return;
  if (syncSoonTimer) window.clearTimeout(syncSoonTimer);
  syncSoonTimer = window.setTimeout(() => {
    syncSoonTimer = undefined;
    queueLocalChanges(snapshot());
    if (navigator.onLine) void pushChanges();
  }, 700);
}

let patched = false;
export function patchLocalStorage() {
  if (patched) return;
  patched = true;
  const orig = localStorage.setItem.bind(localStorage);
  const origRemove = localStorage.removeItem.bind(localStorage);
  const isData = (k: string) =>
    k.startsWith("bawa_") && k !== CLOUD_MODE_KEY && k !== PENDING_DEL_KEY && k !== PENDING_UPSERT_KEY;
  localStorage.setItem = (k: string, v: string) => {
    orig(k, v);
    if (isData(k) && !applyingCloud) syncSoon();
  };
  localStorage.removeItem = (k: string) => {
    origRemove(k);
    if (isData(k) && !applyingCloud) syncSoon();
  };
  const initialPending = loadPendingUpserts().length + loadPendingDeletes().length;
  if (initialPending > 0) {
    setStatus({ pending: initialPending, online: navigator.onLine });
  }
}

let netHooked = false;
function hookNetwork() {
  if (netHooked) return;
  netHooked = true;
  window.addEventListener("online", () => {
    retryDelay = 3000;
    log("info", "Network back — auto sync");
    setStatus({ online: true });
    void startCloudSync();
  });
  window.addEventListener("offline", () => {
    log("info", "Offline mode");
    setStatus({ online: false, syncing: false });
  });
}

let syncGen = 0;

export async function startCloudSync() {
  hookNetwork();
  if (!isCloudMode()) return;
  const user = auth.currentUser;
  if (!user) return;
  stopCloudSync();
  const gen = ++syncGen;
  ensureCreatedAtCacheOwner(user.uid);

  patchLocalStorage();
  if (navigator.onLine) await pullFromCloud();
  if (gen !== syncGen || auth.currentUser?.uid !== user.uid) return;
  baseline = snapshot();
  await pushChanges();
  if (gen !== syncGen || auth.currentUser?.uid !== user.uid) return;

  timer = window.setInterval(() => void pushChanges(), 4000);

  const q = query(collection(db, RECORDS_COLLECTION), where("ownerId", "==", user.uid));
  unsubSnapshot = onSnapshot(
    q,
    (snap) => {
      if (gen !== syncGen) return;
      if (pushing) {
        pendingRealtimePull = true;
        return;
      }
      const rows: CloudRow[] = snap.docs.map((d) => {
        const data = d.data();
        const createdAt = typeof data.createdAt === "string" ? data.createdAt : undefined;
        if (createdAt) {
          knownCreatedAt.set(d.id, createdAt);
        }
        return {
          docId: d.id,
          kind: String(data.kind || ""),
          recordId: String(data.recordId || ""),
          payloadJson: String(data.payloadJson || "{}"),
          isDeleted: Boolean(data.isDeleted),
          createdAt,
        };
      });
      applyCloudRows(rows);
      if (baseline) baseline = snapshot();
      setStatus({ lastSyncedAt: Date.now() });
    },
    (err) => {
      if (gen !== syncGen) return;
      log("error", err.message);
      setStatus({ error: err.message });
    },
  );
}

export function stopCloudSync() {
  syncGen++;
  if (timer) window.clearInterval(timer);
  timer = undefined;
  if (unsubSnapshot) unsubSnapshot();
  unsubSnapshot = null;
  baseline = null;
}

export async function syncNow() {
  if (pushing) {
    pendingRealtimePull = true;
    return;
  }
  await pushChanges();
  if (navigator.onLine && auth.currentUser) {
    await pullFromCloud();
    baseline = snapshot();
    setStatus({ lastSyncedAt: Date.now() });
  }
}
