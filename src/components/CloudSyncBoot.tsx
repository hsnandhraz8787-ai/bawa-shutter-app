import { useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { startCloudSync, stopCloudSync } from "@/lib/cloud-sync";

/** Starts real-time Firestore mirroring whenever Cloud Mode is ON and Google user is signed in. */
export default function CloudSyncBoot() {
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) void startCloudSync();
      else stopCloudSync();
    });
    const onVisible = () => {
      if (document.visibilityState === "visible" && auth.currentUser) {
        void startCloudSync();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      unsub();
      document.removeEventListener("visibilitychange", onVisible);
      stopCloudSync();
    };
  }, []);
  return null;
}
