import { useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COMPANY, OWNER_EMAIL } from "@/lib/constants";
import logo from "@/assets/logo.png";
import { ExternalLink, Eye, EyeOff, KeyRound, Lock, LogIn } from "lucide-react";

export default function Login() {
  const {
    user,
    role,
    loading,
    authError,
    needsBrowserOpen,
    signInWithGoogle,
    signInWithEmail,
    sendPasswordReset,
  } = useAuth();

  const [email, setEmail] = useState(OWNER_EMAIL);
  const [password, setPassword] = useState("");
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [resetSent, setResetSent] = useState(false);

  if (loading) {
    return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;
  }
  if (user && role === "owner") {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setResetSent(false);
    const { error } = await signInWithEmail(email, password);
    setBusy(false);
    if (!error) {
      toast.success("Login successful!");
    }
  };

  const handleReset = async () => {
    setBusy(true);
    const { error } = await sendPasswordReset(email);
    setBusy(false);
    if (!error) {
      setResetSent(true);
      toast.success(`Password link sent to ${email.trim() || OWNER_EMAIL}`);
    }
  };

  const handleGoogle = async () => {
    setBusy(true);
    setResetSent(false);
    const { error } = await signInWithGoogle();
    setBusy(false);
    if (!error) {
      toast.success("Signed in with Google!");
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="bg-primary text-primary-foreground px-4 py-8 flex flex-col items-center gap-2">
        <img src={logo} alt={COMPANY.name} className="h-20 w-20 rounded-2xl object-contain bg-white/10 p-2" />
        <h1 className="text-2xl font-extrabold tracking-tight mt-2">BAWA SHUTTER MANAGER</h1>
        <p className="text-xs opacity-80">{COMPANY.name} · Owner Login</p>
      </div>

      <div className="max-w-sm w-full mx-auto px-4 mt-6 pb-8 space-y-5">
        <form onSubmit={handleSubmit} className="rounded-2xl border bg-card p-5 space-y-4 shadow-sm">
          <div className="flex items-center gap-2 text-primary">
            <Lock className="h-4 w-4" />
            <p className="text-sm font-bold">Owner Email &amp; Password Login</p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="login-email" className="text-sm font-semibold">Email</Label>
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              className="h-12 text-base"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={OWNER_EMAIL}
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="login-password" className="text-sm font-semibold">Password</Label>
            <div className="relative">
              <Input
                id="login-password"
                type={showPwd ? "text" : "password"}
                autoComplete="current-password"
                className="h-12 text-base pr-11"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
              />
              <button
                type="button"
                aria-label={showPwd ? "Hide password" : "Show password"}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                onClick={() => setShowPwd((v) => !v)}
              >
                {showPwd ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
          </div>

          <Button type="submit" className="w-full h-12 text-base font-bold" disabled={busy}>
            <LogIn className="mr-2 h-5 w-5" /> {busy ? "Signing in…" : "Login"}
          </Button>

          <button
            type="button"
            className="w-full text-xs font-semibold text-primary hover:underline flex items-center justify-center gap-1 pt-1"
            onClick={() => void handleReset()}
            disabled={busy}
          >
            <KeyRound className="h-3.5 w-3.5" /> First time / Forgot password? Send email link
          </button>

          {resetSent && (
            <p className="text-xs text-green-700 dark:text-green-400 font-medium text-center">
              Password set/reset link aapke email ({email.trim() || OWNER_EMAIL}) par bhej diya gaya hai! Inbox ya Spam check karo.
            </p>
          )}
        </form>

        <div className="relative flex items-center justify-center">
          <div className="border-t w-full" />
          <span className="bg-background px-3 text-xs font-semibold text-muted-foreground">OR</span>
          <div className="border-t w-full" />
        </div>

        <Button
          type="button"
          variant="outline"
          className="w-full h-12 text-base font-bold"
          disabled={busy}
          onClick={() => void handleGoogle()}
        >
          <LogIn className="mr-2 h-5 w-5" /> Sign in with Google
        </Button>

        {authError && (
          <p role="alert" className="text-xs text-destructive font-medium text-center">
            {authError}
          </p>
        )}
        {needsBrowserOpen && (
          <Button asChild variant="outline" className="w-full h-11 font-semibold">
            <a href={window.location.href} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-2 h-4 w-4" /> Open in Browser to Sign In
            </a>
          </Button>
        )}
        <p className="text-[11px] text-muted-foreground text-center">
          Sirf owner account hi is app ko khol sakta hai. Saara data phone, laptop aur iPad par automatic sync hota hai.
        </p>
      </div>
    </div>
  );
}
