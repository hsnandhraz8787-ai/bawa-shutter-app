import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import logo from "@/assets/logo.png";
import {
  BellRing,
  ClipboardCheck,
  Cloud,
  FilePlus2,
  FileText,
  History,
  LayoutDashboard,
  Percent,
  Receipt,
  Ruler,
  Settings,
  Users,
} from "lucide-react";

const links = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard },
  { to: "/customers", label: "Customers (CRM)", icon: Users },
  { to: "/followups", label: "Pending & Follow-Up", icon: BellRing },
  { to: "/quote", label: "New Quotation", icon: FilePlus2 },
  { to: "/saved", label: "Saved Quotations", icon: History },
  { to: "/billing", label: "Billing & E-Way", icon: Receipt },
  { to: "/orders", label: "Orders & Payments", icon: ClipboardCheck },
  { to: "/measurements", label: "Site Naap", icon: Ruler },
  { to: "/gst", label: "GST Summary", icon: Percent },
  { to: "/cloud", label: "Cloud Sync", icon: Cloud },
  { to: "/settings", label: "Settings", icon: Settings },
];

export default function DesktopNavigation() {
  const { pathname } = useLocation();

  return (
    <aside
      className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-card lg:flex"
      aria-label="Main navigation"
    >
      <div className="flex items-center gap-3 border-b border-border p-5">
        <img src={logo} alt="BAWA Rolling Shutter" className="h-11 w-11 rounded-xl object-contain bg-primary/5 p-1" />
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold tracking-tight">BAWA SHUTTER</p>
          <p className="text-xs text-muted-foreground">Business CRM</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto p-3">
        {links.map(({ to, label, icon: Icon }) => {
          const active = to === "/" ? pathname === "/" : pathname === to || pathname.startsWith(`${to}/`);
          return (
            <Button
              key={to}
              asChild
              variant="ghost"
              className={cn(
                "h-11 w-full justify-start gap-3 px-3 text-sm font-semibold rounded-xl",
                active ? "bg-primary/10 text-primary hover:bg-primary/15" : "text-foreground/80 hover:bg-muted",
              )}
            >
              <Link to={to} aria-current={active ? "page" : undefined}>
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </Link>
            </Button>
          );
        })}
      </nav>
      <div className="border-t border-border p-4 text-xs text-muted-foreground">
        <FileText className="mr-1.5 inline h-3.5 w-3.5" /> BAWA Shutter Manager
      </div>
    </aside>
  );
}