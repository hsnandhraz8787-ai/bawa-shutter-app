import { ReactNode } from "react";
import DesktopNavigation from "./DesktopNavigation";
import BottomNav from "./BottomNav";

interface Props {
  children: ReactNode;
  /** Hide bottom nav on dense editor routes if needed */
  hideBottomNav?: boolean;
}

/** Shared responsive shell: left sidebar on desktop (lg+), fixed bottom tabs on mobile. */
export default function AppShell({ children, hideBottomNav = false }: Props) {
  return (
    <div className="min-h-screen bg-background">
      <DesktopNavigation />
      <div className={`lg:pl-64 ${hideBottomNav ? "" : "pb-20 lg:pb-6"}`}>{children}</div>
      {!hideBottomNav && <BottomNav />}
    </div>
  );
}
