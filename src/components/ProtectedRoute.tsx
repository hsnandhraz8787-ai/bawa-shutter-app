import { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { Role, useAuth } from "@/contexts/AuthContext";

interface Props {
  children: ReactNode;
  allow: Role[];
}

export const AUTH_ENABLED = true;

export default function ProtectedRoute({ children, allow }: Props) {
  const { user, role, loading } = useAuth();

  if (!AUTH_ENABLED) return <>{children}</>;

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center bg-background text-muted-foreground text-sm font-semibold">
        Loading BAWA Shutter Manager…
      </div>
    );
  }

  if (!user || !role || !allow.includes(role)) {
    return <Navigate to="/login" replace />;
  }

  return <>{children}</>;
}
