import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { ArrowLeft, CloudUpload, Download, RefreshCw, ShieldCheck, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  KINDS,
  MigrationRow,
  downloadBackup,
  isCloudMode,
  localCounts,
  migrateToCloud,
  restoreBackup,
  setCloudMode,
  startCloudSync,
  stopCloudSync,
  syncNow,
  getSyncStatus,
  SYNC_STATUS_EVENT,
  type SyncStatus,
  getSyncLogs,
  SYNC_LOG_EVENT,
  type SyncLog,
} from "@/lib/cloud-sync";

const BACKUP_FLAG = "bawa_backup_done";

export default function CloudSyncPage() {
  const navigate = useNavigate();
  const { user, signIn, signOut, username } = useAuth();
  const [creds, setCreds] = useState({ username: "owner", password: "" });
  const [busy, setBusy] = useState(false);
  const [backedUp, setBackedUp] = useState(localStorage.getItem(BACKUP_FLAG) === "1");
  const [report, setReport] = useState<MigrationRow[] | null>(null);
  const [cloudCounts, setCloudCounts] = useState<Record<string, number> | null>(null);
  const [cloud, setCloud] = useState(isCloudMode());
  const fileRef = useRef<HTMLInputElement>(null);

  const local = localCounts();
  const localTotal = Object.values(local).reduce((a, b) => a + b, 0);

  const refreshCloudCounts = async () => {
    if (!user) return;
    const { data, error } = await supabase.from("app_records").select("kind").limit(20000);
    if (error) { setCloudCounts(null); return; }
    const m: Record<string, number> = {};
    (data || []).forEach((r) => { m[r.kind] = (m[r.kind] || 0) + 1; });
    setCloudCounts(m);
  };

  useEffect(() => { void refreshCloudCounts(); }, [user]);

  const [status, setStatus] = useState<SyncStatus>(getSyncStatus());
  useEffect(() => {
    const on = (e: Event) => setStatus((e as CustomEvent).detail as SyncStatus);
    window.addEventListener(SYNC_STATUS_EVENT, on);
    return () => window.removeEventListener(SYNC_STATUS_EVENT, on);
  }, []);

  const [logs, setLogs] = useState<SyncLog[]>(getSyncLogs());
  useEffect(() => {
    const on = (e: Event) => setLogs([...((e as CustomEvent).detail as SyncLog[])]);
    window.addEventListener(SYNC_LOG_EVENT, on);
    return () => window.removeEventListener(SYNC_LOG_EVENT, on);
  }, []);

  const handleBackup = () => {
    downloadBackup();
    localStorage.setItem(BACKUP_FLAG, "1");
    setBackedUp(true);
    toast.success("Backup file downloaded — keep it safe");
  };

  const handleLogin = async () => {
    setBusy(true);
    const { error } = await signIn(creds.username, creds.password);
    setBusy(false);
    if (error) toast.error(error);
    else toast.success("Signed in");
  };

  const handleMigrate = async () => {
    if (!backedUp) { toast.error("Pehle backup download karo"); return; }
    setBusy(true);
    const { report } = await migrateToCloud();
    setBusy(false);
    setReport(report);
    await refreshCloudCounts();
    const failed = report.reduce((a, r) => a + r.failed, 0);
    if (failed) toast.error(`${failed} records failed — local data safe, try again`);
    else toast.success("Migration complete — local data untouched");
  };

  const handleToggleCloud = async (on: boolean) => {
    setCloud(on);
    setCloudMode(on);
    if (on) { await startCloudSync(); toast.success("Cloud Mode ON — all devices now sync"); }
    else { stopCloudSync(); toast("Cloud Mode OFF — app using this device only"); }
  };

  const handleRestore = async (file: File) => {
    const text = await file.text();
    try {
      const r = restoreBackup(text);
      toast.success(`Restored: ${Object.keys(r).length} data types merged`);
    } catch {
      toast.error("Backup file not readable");
    }
  };

  return (
    <div className="min-h-screen bg-background pb-10">
      <div className="bg-primary text-primary-foreground px-4 py-5 flex items-center gap-3 sticky top-0 z-10">
        <Button variant="ghost" size="icon" className="text-primary-foreground" onClick={() => navigate("/settings")}>
          <ArrowLeft className="h-6 w-6" />
        </Button>
        <h1 className="text-xl font-extrabold flex-1">Cloud Sync &amp; Backup</h1>
      </div>

      <div className="max-w-lg md:max-w-3xl lg:max-w-5xl mx-auto px-4 mt-4 space-y-5">
        <div className="rounded-2xl border-2 border-primary/30 bg-primary/5 p-4 text-sm space-y-1">
          <p className="font-extrabold text-primary">Standalone Mobile App (Offline-Ready)</p>
          <p className="text-xs text-muted-foreground">
            Yeh nawa app Lovable se alag hai. Lovable wala purana data bilkul safe aur untouched hai. Yahan saara data is phone/browser par save hota hai — niche Backup/Restore JSON se kabhi bhi save ya transfer kar sakte ho.
          </p>
        </div>
        <div className="rounded-2xl border-2 border-border bg-card p-4 flex items-center gap-3">
          <span className={`h-3 w-3 rounded-full ${status.online ? (status.pending ? "bg-amber-500" : "bg-green-500") : "bg-destructive"}`} />
          <div className="flex-1 text-sm">
            <p className="font-bold">
              {!status.online
                ? "Offline — changes queue me safe hain"
                : status.syncing
                  ? "Syncing..."
                  : status.pending
                    ? `${status.pending} changes pending — retry ho raha hai`
                    : "Sab sync hai"}
            </p>
            <p className="text-xs text-muted-foreground">
              {status.lastSyncedAt ? `Last sync ${new Date(status.lastSyncedAt).toLocaleTimeString()}` : "Cloud Mode ON karo"}
              {status.error ? ` · ${status.error}` : ""}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void syncNow()} disabled={!status.online}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>

        <div className="rounded-2xl border-2 border-primary/30 bg-card p-4">
          <p className="text-sm font-bold text-primary mb-2">Is device ka data</p>
          <div className="space-y-1">
            {KINDS.map((k) => (
              <div key={k.kind} className="flex justify-between text-sm">
                <span>{k.label}</span>
                <span className="font-bold">
                  {local[k.kind]}
                  {cloudCounts ? <span className="text-muted-foreground font-normal"> · cloud {cloudCounts[k.kind] ?? 0}</span> : null}
                </span>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-2">Total {localTotal} local records. Kuch bhi delete nahi hoga.</p>
        </div>

        {/* Step 1 */}
        <div className="rounded-2xl border-2 border-border bg-card p-4 space-y-3">
          <p className="text-sm font-extrabold">Step 1 — Backup (zaroori)</p>
          <Button className="w-full h-12 font-bold" variant="outline" onClick={handleBackup}>
            <Download className="mr-2 h-4 w-4" /> Download Full Backup (JSON)
          </Button>
          {backedUp && <p className="text-xs text-green-600 font-semibold">Backup ho chuka hai ✓</p>}
          <input ref={fileRef} type="file" accept="application/json" className="hidden"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void handleRestore(f); e.target.value = ""; }} />
          <Button variant="ghost" className="w-full h-11" onClick={() => fileRef.current?.click()}>
            <Upload className="mr-2 h-4 w-4" /> Restore from backup file (merge only)
          </Button>
        </div>

        {/* Step 2 */}
        <div className="rounded-2xl border-2 border-border bg-card p-4 space-y-3">
          <p className="text-sm font-extrabold">Step 2 — Owner Login (har device par)</p>
          {user ? (
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-green-600" />
              <p className="text-sm flex-1 font-semibold">Signed in as {username}</p>
              <Button variant="ghost" size="sm" onClick={signOut}>Sign out</Button>
            </div>
          ) : (
            <>
              <Label className="text-xs">Username</Label>
              <Input className="h-12" value={creds.username} onChange={(e) => setCreds({ ...creds, username: e.target.value.toLowerCase() })} />
              <Label className="text-xs">Password</Label>
              <Input className="h-12" type="password" value={creds.password} onChange={(e) => setCreds({ ...creds, password: e.target.value })} />
              <Button className="w-full h-12 font-bold" disabled={busy} onClick={handleLogin}>Sign in</Button>
            </>
          )}
        </div>

        {/* Step 3 */}
        <div className="rounded-2xl border-2 border-border bg-card p-4 space-y-3">
          <p className="text-sm font-extrabold">Step 3 — Upload data to cloud (sirf purane phone par)</p>
          <Button className="w-full h-12 font-bold" disabled={!user || busy || !backedUp} onClick={handleMigrate}>
            <CloudUpload className="mr-2 h-4 w-4" /> {busy ? "Uploading…" : "Upload My Data to Cloud"}
          </Button>
          <p className="text-xs text-muted-foreground">
            Dobara chalane par duplicate nahi banega — same record update hota hai.
          </p>
          {report && (
            <div className="rounded-xl bg-muted p-3 space-y-1">
              <p className="text-xs font-bold mb-1">Migration Report</p>
              {report.map((r) => (
                <div key={r.kind} className="flex justify-between text-xs">
                  <span>{r.label}</span>
                  <span className="font-semibold">
                    {r.migrated} migrated{r.failed ? ` · ${r.failed} failed` : ""} (found {r.found})
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Step 4 */}
        <div className="rounded-2xl border-2 border-border bg-card p-4 space-y-3">
          <p className="text-sm font-extrabold">Step 4 — Verify &amp; switch ON</p>
          <Button variant="outline" className="w-full h-11" disabled={!user} onClick={async () => { await refreshCloudCounts(); toast.success("Cloud counts refreshed"); }}>
            <RefreshCw className="mr-2 h-4 w-4" /> Check cloud data
          </Button>
          <div className="flex items-center justify-between rounded-xl bg-muted p-3">
            <div>
              <p className="text-sm font-bold">Cloud Mode</p>
              <p className="text-xs text-muted-foreground">ON = sab devices same data</p>
            </div>
            <Switch checked={cloud} onCheckedChange={handleToggleCloud} disabled={!user} />
          </div>
          {cloud && (
            <Button variant="outline" className="w-full h-11" onClick={async () => { await syncNow(); toast.success("Synced"); }}>
              <RefreshCw className="mr-2 h-4 w-4" /> Sync Now
            </Button>
          )}
        </div>
        {/* Live sync logs */}
        <div className="rounded-2xl border-2 border-border bg-card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-extrabold">Sync Activity</p>
            <span className="text-xs font-bold text-muted-foreground">
              Queue: {status.pending}
            </span>
          </div>
          {logs.length === 0 ? (
            <p className="text-xs text-muted-foreground">Abhi koi sync activity nahi.</p>
          ) : (
            <div className="max-h-64 overflow-auto space-y-1">
              {logs.map((l, i) => (
                <div key={`${l.t}-${i}`} className="flex gap-2 text-xs items-start">
                  <span className="text-muted-foreground tabular-nums">
                    {new Date(l.t).toLocaleTimeString()}
                  </span>
                  <span
                    className={`font-bold uppercase w-12 shrink-0 ${
                      l.type === "error"
                        ? "text-destructive"
                        : l.type === "push"
                          ? "text-green-600"
                          : l.type === "pull"
                            ? "text-primary"
                            : "text-amber-600"
                    }`}
                  >
                    {l.type}
                  </span>
                  <span className="flex-1">{l.msg}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
