import { Link, useLocation } from "react-router-dom";
import { cn } from "@/lib/utils";
import { ClipboardCheck, FilePlus2, LayoutDashboard, Receipt, Users } from "lucide-react";

const TABS = [
  { to: "/", label: "Home", icon: LayoutDashboard },
  { to: "/customers", label: "Customers", icon: Users },
  { to: "/quote", label: "Quote", icon: FilePlus2 },
  { to: "/billing", label: "Bills", icon: Receipt },
  { to: "/orders", label: "Orders", icon: ClipboardCheck },
];

export default function BottomNav() {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/85 lg:hidden"
    >
      <div className="grid grid-cols-5 h-16 max-w-lg mx-auto">
        {TABS.map(({ to, label, icon: Icon }) => {
          const active = to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`);
          return (
            <Link
              key={to}
              to={to}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors",
                active ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span
                className={cn(
                  "flex items-center justify-center h-7 w-11 rounded-full transition-colors",
                  active && "bg-primary/12",
                )}
              >
                <Icon className="h-5 w-5" />
              </span>
              <span className="leading-none">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
