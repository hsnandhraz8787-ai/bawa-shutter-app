import { useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { COMPANY } from "@/lib/constants";
import logo from "@/assets/logo.png";

function safeNext(next: string | null): string | null {
  if (!next) return null;
  // Only allow same-origin relative paths.
  if (!next.startsWith("/") || next.startsWith("//")) return null;
  return next;
}

export default function Login() {
  const { user, role, signIn, loading } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  if (loading) return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;
  if (user && role) {
    if (next) return <Navigate to={next} replace />;
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username || !password) return;
    setBusy(true);
    const { error } = await signIn(username, password);
    setBusy(false);
    if (error) toast.error("Invalid username or password");
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="bg-primary text-primary-foreground px-4 py-8 flex flex-col items-center gap-2">
        <img src={logo} alt={COMPANY.name} className="h-20 w-20 rounded-2xl object-contain bg-white/10 p-2" />
        <h1 className="text-2xl font-extrabold tracking-tight mt-2">BAWA SHUTTER MANAGER</h1>
        <p className="text-xs opacity-80">{COMPANY.name}</p>
      </div>
      <form onSubmit={handleSubmit} className="max-w-sm w-full mx-auto px-4 mt-8 space-y-5">
        <div>
          <Label className="text-base font-bold">Username</Label>
          <Input
            autoFocus
            autoComplete="username"
            className="h-14 text-lg mt-1.5"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Enter username"
          />
        </div>
        <div>
          <Label className="text-base font-bold">Password</Label>
          <Input
            type="password"
            autoComplete="current-password"
            className="h-14 text-lg mt-1.5"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>
        <Button type="submit" disabled={busy} className="w-full h-14 text-base font-bold">
          {busy ? "Signing in…" : "Sign In"}
        </Button>
      </form>
    </div>
  );
}
