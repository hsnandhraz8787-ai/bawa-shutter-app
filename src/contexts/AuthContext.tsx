import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Session, User } from "@supabase/supabase-js";
import { AUTH_ENABLED } from "@/components/ProtectedRoute";

export type Role = "owner" | "worker" | null;
const EMAIL_DOMAIN = "bawa.local";
export const toEmail = (u: string) => `${u.trim().toLowerCase()}@${EMAIL_DOMAIN}`;
export const fromEmail = (e?: string | null) => (e ? e.replace(`@${EMAIL_DOMAIN}`, "") : "");

interface AuthCtx {
  user: User | null;
  session: Session | null;
  role: Role;
  username: string;
  loading: boolean;
  signIn: (username: string, password: string) => Promise<{ error?: string }>;
  signOut: () => Promise<void>;
  refreshRole: () => Promise<void>;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<Role>(null);
  const [loading, setLoading] = useState(true);
  const [seeded, setSeeded] = useState(false);

  const loadRole = async (uid: string) => {
    const { data } = await supabase.from("user_roles").select("role").eq("user_id", uid);
    const roles = (data ?? []).map((r) => r.role as string);
    setRole((roles.includes("owner") ? "owner" : roles.includes("worker") ? "worker" : null) as Role);
  };

  // Seed defaults once (skip while login is disabled)
  useEffect(() => {
    if (seeded) return;
    if (!AUTH_ENABLED) { setSeeded(true); return; }
    supabase.functions.invoke("auth-admin", { body: { action: "seed_defaults" } })
      .catch(() => {})
      .finally(() => setSeeded(true));
  }, [seeded]);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, sess) => {
      setSession(sess);
      setUser(sess?.user ?? null);
      if (sess?.user) {
        setTimeout(() => loadRole(sess.user.id), 0);
      } else {
        setRole(null);
      }
    });
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      if (session?.user) loadRole(session.user.id).finally(() => setLoading(false));
      else setLoading(false);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const signIn = async (username: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({
      email: toEmail(username),
      password,
    });
    return { error: error?.message };
  };
  const signOut = async () => { await supabase.auth.signOut(); };
  const refreshRole = async () => { if (user) await loadRole(user.id); };

  return (
    <Ctx.Provider value={{ user, session, role, username: fromEmail(user?.email), loading, signIn, signOut, refreshRole }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useAuth must be used inside AuthProvider");
  return c;
}
