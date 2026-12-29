import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { auth } from "@/lib/firebase";

export type Role = "owner" | "worker" | null;

interface AuthCtx {
  user: User | null;
  role: Role;
  username: string;
  loading: boolean;
  authError: string | null;
  needsBrowserOpen: boolean;
  signInWithGoogle: () => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsBrowserOpen, setNeedsBrowserOpen] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const signInWithGoogle = async (): Promise<{ error?: string }> => {
    setAuthError(null);
    setNeedsBrowserOpen(false);
    // Normalize 127.0.0.1 to localhost before popup sign-in.
    if (window.location.hostname === "127.0.0.1") {
      const nextUrl = new URL(window.location.href);
      nextUrl.hostname = "localhost";
      window.location.replace(nextUrl.toString());
      return {};
    }
    if (window.self !== window.top) {
      setNeedsBrowserOpen(true);
      const msg = "Please open this app in a full browser tab to sign in with Google.";
      setAuthError(msg);
      return { error: msg };
    }
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
      return {};
    } catch (err: unknown) {
      const code = typeof err === "object" && err && "code" in err ? String((err as { code: unknown }).code) : "";
      if (
        code === "auth/popup-blocked" ||
        code === "auth/popup-closed-by-user" ||
        code === "auth/cancelled-popup-request" ||
        code === "auth/unauthorized-domain"
      ) {
        setNeedsBrowserOpen(true);
      }
      const msg =
        code === "auth/unauthorized-domain"
          ? "Domain authorization is still propagating (up to 60s). Please reload and try again."
          : err instanceof Error
            ? err.message
            : "Google sign-in failed";
      setAuthError(msg);
      return { error: msg };
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
  };

  return (
    <Ctx.Provider
      value={{
        user,
        role: user ? "owner" : null,
        username: user?.email || user?.displayName || "",
        loading,
        authError,
        needsBrowserOpen,
        signInWithGoogle,
        signOut,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside AuthProvider");
  return c;
}
