import { useEffect } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "@/lib/firebase";
import { OWNER_EMAIL } from "@/lib/constants";
import { patchLocalStorage, startCloudSync, stopCloudSync } from "@/lib/cloud-sync";

function isOwner(email?: string | null): boolean {
  return !!email && email.toLowerCase() === OWNER_EMAIL.toLowerCase();
}

/**
 * Installs offline change tracking immediately on mount and mirrors
 * localStorage <-> Firestore automatically whenever the owner is signed in.
 */
export default function CloudSyncBoot() {
  useEffect(() => {
    patchLocalStorage();
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user && isOwner(user.email)) void startCloudSync();
      else stopCloudSync();
    });
    const onResume = () => {
      if (document.visibilityState === "visible" && auth.currentUser && isOwner(auth.currentUser.email)) {
        void startCloudSync();
      }
    };
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("focus", onResume);
    return () => {
      unsub();
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("focus", onResume);
      stopCloudSync();
    };
  }, []);
  return null;
}
