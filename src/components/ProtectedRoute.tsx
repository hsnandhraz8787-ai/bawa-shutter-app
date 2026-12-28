import { ReactNode } from "react";
import { Role } from "@/contexts/AuthContext";

interface Props {
  children: ReactNode;
  allow: Role[];
}

// LOGIN TEMPORARILY DISABLED (user request).
// Baad me wapas chalu karne ke liye AUTH_ENABLED = true kar dena.
export const AUTH_ENABLED = false;

export default function ProtectedRoute({ children }: Props) {
  return <>{children}</>;
}
