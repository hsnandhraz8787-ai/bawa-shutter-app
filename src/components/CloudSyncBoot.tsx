import { useEffect } from "react";
import { startCloudSync, stopCloudSync } from "@/lib/cloud-sync";
import { supabase } from "@/integrations/supabase/client";
import { runAutoBackupIfDue } from "@/lib/cloud-backup";

/** Starts background cloud mirroring whenever Cloud Mode is ON and a session exists. */
export default function CloudSyncBoot() {
  useEffect(() => {
    void startCloudSync().then(() => runAutoBackupIfDue());
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      if (session) void startCloudSync().then(() => runAutoBackupIfDue());
      else stopCloudSync();
    });
    const onVisible = () => { if (document.visibilityState === "visible") void startCloudSync(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      sub.subscription.unsubscribe();
      document.removeEventListener("visibilitychange", onVisible);
      stopCloudSync();
    };
  }, []);
  return null;
}
