import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { COMPANY } from "@/lib/constants";
import logo from "@/assets/logo.png";
import { ExternalLink, LogIn } from "lucide-react";

export default function Login() {
  const { user, loading, authError, needsBrowserOpen, signInWithGoogle } = useAuth();

  if (loading) {
    return <div className="min-h-screen grid place-items-center text-muted-foreground">Loading…</div>;
  }
  if (user) {
    return <Navigate to="/cloud" replace />;
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="bg-primary text-primary-foreground px-4 py-8 flex flex-col items-center gap-2">
        <img src={logo} alt={COMPANY.name} className="h-20 w-20 rounded-2xl object-contain bg-white/10 p-2" />
        <h1 className="text-2xl font-extrabold tracking-tight mt-2">BAWA SHUTTER MANAGER</h1>
        <p className="text-xs opacity-80">{COMPANY.name}</p>
      </div>
      <div className="max-w-sm w-full mx-auto px-4 mt-8 space-y-4 text-center">
        <p className="text-sm text-muted-foreground">
          Apne Google Account se sign in karo taaki aapka data sab phones aur computers par sync rahe.
        </p>
        <Button className="w-full h-14 text-base font-bold" onClick={() => void signInWithGoogle()}>
          <LogIn className="mr-2 h-5 w-5" /> Sign in with Google
        </Button>
        {authError && (
          <p role="alert" className="text-xs text-destructive font-medium">
            {authError}
          </p>
        )}
        {needsBrowserOpen && (
          <Button asChild variant="outline" className="w-full h-12 font-semibold">
            <a href={window.location.href} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="mr-2 h-4 w-4" /> Open in Browser to Sign In
            </a>
          </Button>
        )}
      </div>
    </div>
  );
}
