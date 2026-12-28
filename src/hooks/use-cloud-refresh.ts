import { useEffect } from "react";
import { SYNC_EVENT } from "@/lib/cloud-sync";

/** Re-run a loader whenever cloud sync pulls fresh data (or the tab becomes visible). */
export function useCloudRefresh(reload: () => void) {
  useEffect(() => {
    const run = () => reload();
    window.addEventListener(SYNC_EVENT, run);
    const onVisible = () => {
      if (document.visibilityState === "visible") run();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener(SYNC_EVENT, run);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
