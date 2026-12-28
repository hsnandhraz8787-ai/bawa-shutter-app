import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import logo from "@/assets/logo.png";
import { ClipboardCheck, Cloud, FileText, History, Home, Percent, Receipt, Ruler, Settings } from "lucide-react";

const links = [
  { to: "/", label: "Quotation", icon: Home },
  { to: "/saved", label: "Saved Quotations", icon: History },
  { to: "/billing", label: "Billing", icon: Receipt },
  { to: "/measurements", label: "Site Measurements", icon: Ruler },
  { to: "/orders", label: "Balance Sheet", icon: ClipboardCheck },
  { to: "/gst", label: "GST Summary", icon: Percent },
  { to: "/cloud", label: "Cloud Sync & Backup", icon: Cloud },
  { to: "/settings", label: "Settings", icon: Settings },
];

export default function DesktopNavigation() {
  const { pathname } = useLocation();

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-card lg:flex" aria-label="Main navigation">
      <div className="flex items-center gap-3 border-b border-border p-5">
        <img src={logo} alt="BAWA Rolling Shutter" className="h-11 w-11 rounded-md object-contain" />
        <div className="min-w-0">
          <p className="truncate text-sm font-extrabold">BAWA ROLLING SHUTTER</p>
          <p className="text-xs text-muted-foreground">Owner Workspace</p>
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
              className={cn("h-11 w-full justify-start gap-3 px-3 text-sm", active && "bg-primary/10 text-primary")}
            >
              <Link to={to} aria-current={active ? "page" : undefined}>
                <Icon className="h-4 w-4" />
                <span>{label}</span>
              </Link>
            </Button>
          );
        })}
      </nav>
      <div className="border-t border-border p-4 text-xs text-muted-foreground">
        <FileText className="mr-1 inline h-3.5 w-3.5" /> BAWA Shutter Manager
      </div>
    </aside>
  );
}