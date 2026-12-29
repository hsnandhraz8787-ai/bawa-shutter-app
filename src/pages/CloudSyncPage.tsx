import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ArrowLeft, CloudUpload, Download, ExternalLink, LogIn, RefreshCw, ShieldCheck, Upload } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { formatTimeIN } from "@/lib/utils";
import {
  KINDS,
  MigrationRow,
  downloadBackup,
  fetchCloudCounts,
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

export default function CloudSyncPage() {
  const navigate = useNavigate();
  const { user, signInWithGoogle, signOut, username, authError, needsBrowserOpen } = useAuth();
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<MigrationRow[] | null>(null);
  const [cloudCounts, setCloudCounts] = useState<Record<string, number> | null>(null);
  const [cloud, setCloud] = useState(isCloudMode());
  const fileRef = useRef<HTMLInputElement>(null);

  const local = localCounts();
  const localTotal = Object.values(local).reduce((a, b) => a + b, 0);

  const refreshCloudCounts = async () => {
    if (!user) {
      setCloudCounts(null);
      return;
    }
    try {
      const counts = await fetchCloudCounts();
      setCloudCounts(counts);
    } catch (err) {
      setCloudCounts(null);
      toast.error(err instanceof Error ? err.message : "Could not load cloud counts");
    }
  };

  useEffect(() => {
    void refreshCloudCounts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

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
    toast.success("Backup file downloaded — keep it safe");
  };

  const handleGoogleLogin = async () => {
    setBusy(true);
    const { error } = await signInWithGoogle();
    setBusy(false);
    if (error) toast.error(error);
    else toast.success("Signed in with Google!");
  };

  const handleMigrate = async () => {
    if (!user) {
      toast.error("Pehle Google se sign in karo");
      return;
    }
    setBusy(true);
    const { report: nextReport, error } = await migrateToCloud();
    setBusy(false);
    setReport(nextReport);
    await refreshCloudCounts();
    const failed = nextReport.reduce((a, r) => a + r.failed, 0);
    if (error || failed) toast.error(error || `${failed} records could not be uploaded`);
    else toast.success("Saara data Google Cloud Firestore mein upload ho gaya!");
  };

  const handleToggleCloud = async (on: boolean) => {
    if (on && !user) {
      toast.error("Pehle Google se sign in karo");
      return;
    }
    setCloud(on);
    setCloudMode(on);
    if (on) {
      await startCloudSync();
      await refreshCloudCounts();
      toast.success("Cloud Sync ON — sab devices ab live sync honge!");
    } else {
      stopCloudSync();
      toast("Cloud Sync OFF — ab sirf is device par save hoga");
    }
  };

  const handleRestore = async (file: File) => {
    const text = await file.text();
    try {
      const r = restoreBackup(text);
      toast.success(`Backup import ho gaya (${Object.keys(r).length} categories merged)`);
      if (user && cloud) {
        await handleMigrate();
      }
    } catch {
      toast.error("Backup file padh nahi paaye — valid JSON file chuno");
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
        {/* Live status */}
        <div className="rounded-2xl border-2 border-border bg-card p-4 flex items-center gap-3">
          <span
            className={`h-3 w-3 rounded-full ${
              !status.online ? "bg-destructive" : user && cloud ? (status.pending ? "bg-amber-500" : "bg-green-500") : "bg-muted-foreground"
            }`}
          />
          <div className="flex-1 text-sm">
            <p className="font-bold">
              {!status.online
                ? "Offline — changes safe queue mein hain"
                : !user
                  ? "Google Sign-In karo Cloud Sync ke liye"
                  : !cloud
                    ? "Cloud Sync OFF hai"
                    : status.syncing
                      ? "Syncing..."
                      : status.pending
                        ? `${status.pending} changes pending — upload ho raha hai`
                        : "Sab sync hai (Google Cloud)"}
            </p>
            <p className="text-xs text-muted-foreground">
              {status.lastSyncedAt ? `Last sync ${formatTimeIN(status.lastSyncedAt)}` : "Real-time Firestore sync"}
              {status.error ? ` · ${status.error}` : ""}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => void syncNow()} disabled={!status.online || !user || !cloud}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>

        {/* Step 1: Owner Sign-In */}
        <div className="rounded-2xl border-2 border-primary/30 bg-card p-4 space-y-3">
          <p className="text-sm font-extrabold">Step 1 — Owner Login (har phone / laptop / iPad par)</p>
          {user ? (
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-green-600 shrink-0" />
              <p className="text-sm flex-1 font-semibold truncate">Signed in: {username}</p>
              <Button variant="ghost" size="sm" onClick={() => void signOut()}>
                Sign out
              </Button>
            </div>
          ) : (
            <>
              <p className="text-xs text-muted-foreground">
                Kisi naye password ki zaroorat nahi — seedha apne Google Account se ek tap mein login karo.
              </p>
              <Button className="w-full h-12 font-bold" disabled={busy} onClick={() => void handleGoogleLogin()}>
                <LogIn className="mr-2 h-4 w-4" /> {busy ? "Signing in…" : "Sign in with Google"}
              </Button>
              {authError && (
                <p role="alert" className="text-xs text-destructive font-medium">
                  {authError}
                </p>
              )}
              {needsBrowserOpen && (
                <Button asChild variant="outline" className="w-full h-11 font-semibold">
                  <a href={window.location.href} target="_blank" rel="noopener noreferrer">
                    <ExternalLink className="mr-2 h-4 w-4" /> Open in Browser to Sign In
                  </a>
                </Button>
              )}
            </>
          )}
        </div>

        {/* Step 2: Backup & Import old data */}
        <div className="rounded-2xl border-2 border-border bg-card p-4 space-y-3">
          <p className="text-sm font-extrabold">Step 2 — Purana Data Import / Backup (JSON)</p>
          <p className="text-xs text-muted-foreground">
            Purana backup JSON file yahan import kar sakte ho — sab quotations, bills, parties, orders aur measurements merge ho jayenge.
          </p>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleRestore(f);
              e.target.value = "";
            }}
          />
          <Button className="w-full h-12 font-bold" onClick={() => fileRef.current?.click()}>
            <Upload className="mr-2 h-4 w-4" /> Restore / Import Backup File (JSON)
          </Button>
          <Button className="w-full h-11 font-semibold" variant="outline" onClick={handleBackup}>
            <Download className="mr-2 h-4 w-4" /> Download Full Backup (JSON)
          </Button>
        </div>

        {/* Local vs Cloud counts */}
        <div className="rounded-2xl border-2 border-border bg-card p-4">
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
          <p className="text-xs text-muted-foreground mt-2">Total {localTotal} local records.</p>
        </div>

        {/* Step 3: Upload & Turn ON */}
        <div className="rounded-2xl border-2 border-border bg-card p-4 space-y-3">
          <p className="text-sm font-extrabold">Step 3 — Google Cloud Sync ON karo</p>
          <Button className="w-full h-12 font-bold" disabled={!user || busy} onClick={() => void handleMigrate()}>
            <CloudUpload className="mr-2 h-4 w-4" /> {busy ? "Uploading…" : "Upload All Local Data to Cloud"}
          </Button>
          {report && (
            <div className="rounded-xl bg-muted p-3 space-y-1">
              <p className="text-xs font-bold mb-1">Upload Report</p>
              {report.map((r) => (
                <div key={r.kind} className="flex justify-between text-xs">
                  <span>{r.label}</span>
                  <span className="font-semibold">
                    {r.migrated} uploaded{r.failed ? ` · ${r.failed} failed` : ""} (found {r.found})
                  </span>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-center justify-between rounded-xl bg-muted p-3">
            <div>
              <p className="text-sm font-bold">Auto Cloud Sync</p>
              <p className="text-xs text-muted-foreground">ON = sab devices par live same data</p>
            </div>
            <Switch checked={cloud} onCheckedChange={(v) => void handleToggleCloud(v)} disabled={!user} />
          </div>
          <Button variant="outline" className="w-full h-11" disabled={!user} onClick={() => void refreshCloudCounts()}>
            <RefreshCw className="mr-2 h-4 w-4" /> Refresh Cloud Counts
          </Button>
        </div>

        {/* Logs */}
        <div className="rounded-2xl border-2 border-border bg-card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-extrabold">Sync Activity</p>
            <span className="text-xs font-bold text-muted-foreground">Queue: {status.pending}</span>
          </div>
          {logs.length === 0 ? (
            <p className="text-xs text-muted-foreground">Abhi koi sync activity nahi.</p>
          ) : (
            <div className="max-h-64 overflow-auto space-y-1">
              {logs.map((l, i) => (
                <div key={`${l.t}-${i}`} className="flex gap-2 text-xs items-start">
                  <span className="text-muted-foreground tabular-nums">{formatTimeIN(l.t)}</span>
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
