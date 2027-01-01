import { ReactNode, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import DesktopNavigation from "./DesktopNavigation";
import BottomNav from "./BottomNav";
import { CloudOff, RefreshCw, AlertCircle } from "lucide-react";
import { getSyncStatus, SYNC_STATUS_EVENT, syncNow, type SyncStatus } from "@/lib/cloud-sync";

interface Props {
  children: ReactNode;
  /** Hide bottom nav on dense editor routes if needed */
  hideBottomNav?: boolean;
}

/** Shared responsive shell: left sidebar on desktop (lg+), fixed bottom tabs on mobile, plus live offline/sync indicator. */
export default function AppShell({ children, hideBottomNav = false }: Props) {
  const navigate = useNavigate();
  const [status, setStatus] = useState<SyncStatus>(getSyncStatus());

  useEffect(() => {
    const onStatus = (e: Event) => setStatus((e as CustomEvent).detail as SyncStatus);
    const onOnline = () => setStatus((prev) => ({ ...prev, online: true }));
    const onOffline = () => setStatus((prev) => ({ ...prev, online: false, syncing: false }));
    window.addEventListener(SYNC_STATUS_EVENT, onStatus);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener(SYNC_STATUS_EVENT, onStatus);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const showBanner = !status.online || status.pending > 0 || Boolean(status.error);

  return (
    <div className="min-h-screen bg-background">
      <DesktopNavigation />
      <div className={`lg:pl-64 ${hideBottomNav ? "" : "pb-20 lg:pb-6"}`}>
        {showBanner && (
          <div
            role="status"
            className={`px-3 py-1.5 text-xs font-semibold flex items-center justify-center gap-2 ${
              !status.online
                ? "bg-amber-100 text-amber-950 dark:bg-amber-950 dark:text-amber-100"
                : status.error
                  ? "bg-destructive/15 text-destructive"
                  : "bg-primary/10 text-primary"
            }`}
          >
            {!status.online ? (
              <>
                <CloudOff className="h-3.5 w-3.5 shrink-0" />
                <span>
                  Offline mode — app chal rahi hai
                  {status.pending > 0 ? ` · ${status.pending} changes queued (auto-sync on internet)` : ""}
                </span>
              </>
            ) : status.error ? (
              <button type="button" onClick={() => navigate("/cloud")} className="flex items-center gap-1.5 underline">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>Sync error — tap to check Cloud Sync</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void syncNow()}
                className="flex items-center gap-1.5"
              >
                <RefreshCw className={`h-3.5 w-3.5 shrink-0 ${status.syncing ? "animate-spin" : ""}`} />
                <span>
                  {status.syncing
                    ? `Syncing ${status.pending} changes to cloud…`
                    : `${status.pending} offline changes pending — syncing…`}
                </span>
              </button>
            )}
          </div>
        )}
        {children}
      </div>
      {!hideBottomNav && <BottomNav />}
    </div>
  );
}
