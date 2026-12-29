import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updatePassword,
  type User,
} from "firebase/auth";
import { auth } from "@/lib/firebase";
import { OWNER_EMAIL } from "@/lib/constants";

export type Role = "owner" | "worker" | null;

interface AuthCtx {
  user: User | null;
  role: Role;
  username: string;
  loading: boolean;
  authError: string | null;
  needsBrowserOpen: boolean;
  hasPasswordProvider: boolean;
  signInWithGoogle: () => Promise<{ error?: string }>;
  signInWithEmail: (email: string, password: string) => Promise<{ error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ error?: string }>;
  setOrUpdatePassword: (newPassword: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

function isAllowedOwner(u: User | null): boolean {
  return !!u?.email && u.email.toLowerCase() === OWNER_EMAIL.toLowerCase();
}

function friendlyAuthError(err: unknown, fallback: string): string {
  const code = typeof err === "object" && err && "code" in err ? String((err as { code: unknown }).code) : "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Email ya password galat hai. Agar pehli baar password set kar rahe ho to 'Set / Reset Password' dabao ya Google se sign in karo.";
    case "auth/invalid-email":
      return "Valid email address daalo.";
    case "auth/too-many-requests":
      return "Bahut zyada attempts ho gaye — thodi der baad try karo.";
    case "auth/weak-password":
      return "Password kam se kam 6 characters ka hona chahiye.";
    case "auth/requires-recent-login":
      return "Security ke liye pehle Sign Out karke dobara login karo, phir password change karo.";
    case "auth/unauthorized-domain":
      return "Domain authorization is still propagating (up to 60s). Please reload and try again.";
    case "auth/operation-not-allowed":
      return "Email/Password login abhi enable nahi hai. Google se sign in karo.";
    default:
      return err instanceof Error ? err.message : fallback;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsBrowserOpen, setNeedsBrowserOpen] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      if (nextUser && !isAllowedOwner(nextUser)) {
        setAuthError(`Access denied: sirf owner account (${OWNER_EMAIL}) is app ko khol sakta hai.`);
        setUser(null);
        setLoading(false);
        void firebaseSignOut(auth);
        return;
      }
      setUser(nextUser);
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const signInWithGoogle = async (): Promise<{ error?: string }> => {
    setAuthError(null);
    setNeedsBrowserOpen(false);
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
      const cred = await signInWithPopup(auth, new GoogleAuthProvider());
      if (!isAllowedOwner(cred.user)) {
        await firebaseSignOut(auth);
        const msg = `Access denied: sirf owner account (${OWNER_EMAIL}) is app ko khol sakta hai.`;
        setAuthError(msg);
        return { error: msg };
      }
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
      const msg = friendlyAuthError(err, "Google sign-in failed");
      setAuthError(msg);
      return { error: msg };
    }
  };

  const signInWithEmail = async (email: string, password: string): Promise<{ error?: string }> => {
    setAuthError(null);
    setNeedsBrowserOpen(false);
    const trimmed = email.trim();
    if (!trimmed || !password) {
      const msg = "Email aur password dono daalo.";
      setAuthError(msg);
      return { error: msg };
    }
    if (trimmed.toLowerCase() !== OWNER_EMAIL.toLowerCase()) {
      const msg = `Access denied: sirf owner account (${OWNER_EMAIL}) login kar sakta hai.`;
      setAuthError(msg);
      return { error: msg };
    }
    try {
      await signInWithEmailAndPassword(auth, trimmed, password);
      return {};
    } catch (err: unknown) {
      const msg = friendlyAuthError(err, "Login failed");
      setAuthError(msg);
      return { error: msg };
    }
  };

  const sendPasswordReset = async (email: string): Promise<{ error?: string }> => {
    setAuthError(null);
    const target = (email || OWNER_EMAIL).trim();
    if (target.toLowerCase() !== OWNER_EMAIL.toLowerCase()) {
      const msg = `Sirf owner email (${OWNER_EMAIL}) ke liye password link bheja ja sakta hai.`;
      setAuthError(msg);
      return { error: msg };
    }
    try {
      await sendPasswordResetEmail(auth, target);
      return {};
    } catch (err: unknown) {
      const msg = friendlyAuthError(err, "Reset email nahi ja paya");
      setAuthError(msg);
      return { error: msg };
    }
  };

  const setOrUpdatePassword = async (newPassword: string): Promise<{ error?: string }> => {
    const current = auth.currentUser;
    if (!current || !current.email) return { error: "Pehle login karo." };
    if (newPassword.length < 6) return { error: "Password kam se kam 6 characters ka hona chahiye." };
    try {
      const hasPwd = current.providerData.some((p) => p.providerId === "password");
      if (hasPwd) {
        await updatePassword(current, newPassword);
      } else {
        await linkWithCredential(current, EmailAuthProvider.credential(current.email, newPassword));
      }
      await current.reload();
      setUser(auth.currentUser);
      return {};
    } catch (err: unknown) {
      return { error: friendlyAuthError(err, "Password save nahi hua") };
    }
  };

  const signOut = async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
  };

  const hasPasswordProvider = !!user?.providerData?.some((p) => p.providerId === "password");

  return (
    <Ctx.Provider
      value={{
        user,
        role: isAllowedOwner(user) ? "owner" : null,
        username: user?.email || user?.displayName || "",
        loading,
        authError,
        needsBrowserOpen,
        hasPasswordProvider,
        signInWithGoogle,
        signInWithEmail,
        sendPasswordReset,
        setOrUpdatePassword,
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
