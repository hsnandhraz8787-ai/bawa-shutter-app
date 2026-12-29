import { useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { OWNER_EMAIL } from "@/lib/constants";
import { startCloudSync, stopCloudSync } from "@/lib/cloud-sync";

function isOwner(email?: string | null): boolean {
  return !!email && email.toLowerCase() === OWNER_EMAIL.toLowerCase();
}

/** Starts real-time Firestore mirroring automatically whenever the owner is signed in. */
export default function CloudSyncBoot() {
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user && isOwner(user.email)) void startCloudSync();
      else stopCloudSync();
    });
    const onVisible = () => {
      if (document.visibilityState === "visible" && auth.currentUser && isOwner(auth.currentUser.email)) {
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
