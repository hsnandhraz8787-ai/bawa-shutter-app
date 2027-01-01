import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCloudRefresh } from "@/hooks/use-cloud-refresh";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  BellRing,
  CalendarClock,
  ChevronRight,
  ClipboardCheck,
  Cloud,
  FilePlus2,
  FileText,
  History,
  IndianRupee,
  MessageCircle,
  Percent,
  Phone,
  Receipt,
  Ruler,
  Search,
  Settings,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  buildCallHref,
  buildCrmCustomers,
  buildPaymentReminderMessage,
  buildQuotationFollowUpMessage,
  buildWhatsAppHref,
  getCrmDashboardStats,
  getQuotationFollowUps,
  markOrderReminderSent,
  type CustomerProfile,
  type CustomerTimelineItem,
} from "@/lib/crm";
import { toast } from "sonner";
import { nextBillNo } from "@/lib/billing";
import { fittingLabel, daysToFitting, inr } from "@/lib/orders";
import { monthLabel } from "@/lib/purchases";
import { formatDateIN } from "@/lib/utils";
import { COMPANY } from "@/lib/constants";
import {
  getSyncStatus,
  SYNC_STATUS_EVENT,
  type SyncStatus,
} from "@/lib/cloud-sync";
import logo from "@/assets/logo.png";

const TIMELINE_META: Record<
  CustomerTimelineItem["type"],
  { icon: typeof FileText; bg: string; fg: string }
> = {
  quotation: { icon: FileText, bg: "bg-blue-100 dark:bg-blue-950/60", fg: "text-blue-700 dark:text-blue-300" },
  bill: { icon: Receipt, bg: "bg-indigo-100 dark:bg-indigo-950/60", fg: "text-indigo-700 dark:text-indigo-300" },
  order: { icon: ClipboardCheck, bg: "bg-amber-100 dark:bg-amber-950/60", fg: "text-amber-700 dark:text-amber-300" },
  payment: { icon: IndianRupee, bg: "bg-emerald-100 dark:bg-emerald-950/60", fg: "text-emerald-700 dark:text-emerald-300" },
  measurement: { icon: Ruler, bg: "bg-slate-200 dark:bg-slate-800", fg: "text-slate-700 dark:text-slate-300" },
};

export default function DashboardPage() {
  const navigate = useNavigate();
  const [customers, setCustomers] = useState(() => buildCrmCustomers());
  const [nextInvoiceNo, setNextInvoiceNo] = useState(() => nextBillNo("tax_invoice"));
  const [query, setQuery] = useState("");
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(getSyncStatus());

  const reload = () => {
    setCustomers(buildCrmCustomers());
    setNextInvoiceNo(nextBillNo("tax_invoice"));
  };

  useCloudRefresh(reload);

  useEffect(() => {
    const onStatus = (e: Event) => setSyncStatus((e as CustomEvent).detail as SyncStatus);
    window.addEventListener(SYNC_STATUS_EVENT, onStatus);
    return () => window.removeEventListener(SYNC_STATUS_EVENT, onStatus);
  }, []);

  const stats = useMemo(() => getCrmDashboardStats(customers), [customers]);
  const dueFollowUps = useMemo(
    () => getQuotationFollowUps().filter((x) => x.state === "overdue" || x.state === "today"),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [customers],
  );

  const sendPaymentReminder = (c: CustomerProfile) => {
    const msg = buildPaymentReminderMessage(c);
    const pendingOrderIds = c.orders.filter((o) => o.totalAmount > o.payments.reduce((s, p) => s + p.amount, 0)).map((o) => o.id);
    if (pendingOrderIds.length) markOrderReminderSent(pendingOrderIds);
    window.open(buildWhatsAppHref(c.phone, msg), "_blank", "noopener,noreferrer");
    toast.success(`WhatsApp reminder tayyar — ${c.name}`);
  };

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    const matchedCustomers = customers
      .filter((c) =>
        [c.name, c.phone, c.gstin, c.address].some((v) => v && v.toLowerCase().includes(q)),
      )
      .slice(0, 6);
    const matchedBills = customers
      .flatMap((c) =>
        c.bills
          .filter((b) => [b.billNo, b.partyName, b.partyGstin].some((v) => v && v.toLowerCase().includes(q)))
          .map((b) => ({ bill: b, customerKey: c.key })),
      )
      .slice(0, 4);
    const matchedQuotes = customers
      .flatMap((c) =>
        c.quotations
          .filter((qt) =>
            [qt.quotationNo, qt.customerName, qt.customerPhone].some((v) => v && v.toLowerCase().includes(q)),
          )
          .map((qt) => ({ quote: qt, customerKey: c.key })),
      )
      .slice(0, 4);
    return { matchedCustomers, matchedBills, matchedQuotes };
  }, [customers, query]);

  const openTimelineItem = (item: CustomerTimelineItem) => {
    if (item.type === "bill") {
      navigate(`/billing/${item.refId}`);
      return;
    }
    navigate(`/customers/${encodeURIComponent(item.customerKey)}`);
  };

  const syncDotClass = !syncStatus.online
    ? "bg-amber-300"
    : syncStatus.error
      ? "bg-red-300"
      : syncStatus.syncing || syncStatus.pending > 0
        ? "bg-amber-200 animate-pulse"
        : "bg-emerald-300";

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-primary text-primary-foreground shadow-sm">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <img src={logo} alt={COMPANY.name} className="h-10 w-10 rounded-xl object-contain bg-white/10 p-1 shrink-0" />
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-extrabold tracking-tight leading-tight truncate">
                {COMPANY.name}
              </h1>
              <p className="text-[11px] opacity-85">Customer · Quote · Bill · Payment CRM</p>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              className="text-primary-foreground hover:bg-white/15 h-9 px-2.5 gap-1.5 text-xs font-semibold"
              onClick={() => navigate("/cloud")}
              title="Cloud Sync & Backup"
            >
              <span className={`h-2 w-2 rounded-full ${syncDotClass}`} />
              <Cloud className="h-4 w-4" />
              <span className="hidden sm:inline">
                {!syncStatus.online ? "Offline" : syncStatus.syncing ? "Syncing" : "Synced"}
              </span>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="text-primary-foreground hover:bg-white/15 h-9 w-9"
              onClick={() => navigate("/settings")}
              title="Settings"
            >
              <Settings className="h-5 w-5" />
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-4 space-y-5">
        {/* Global CRM Search */}
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            id="crm-global-search"
            className="h-12 pl-10 pr-10 text-base rounded-2xl bg-card shadow-sm"
            placeholder="Search customer, phone, bill no, GSTIN, quotation…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              onClick={() => setQuery("")}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Search Results Panel */}
        {searchResults && (
          <section className="rounded-2xl border bg-card p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold uppercase tracking-wide text-muted-foreground">
                Search Results
              </p>
              <button type="button" className="text-xs font-semibold text-primary" onClick={() => setQuery("")}>
                Close
              </button>
            </div>
            {searchResults.matchedCustomers.length === 0 &&
            searchResults.matchedBills.length === 0 &&
            searchResults.matchedQuotes.length === 0 ? (
              <p className="text-sm text-muted-foreground py-3 text-center">Koi record nahi mila.</p>
            ) : (
              <div className="space-y-2">
                {searchResults.matchedCustomers.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    className="w-full text-left rounded-xl border p-3 hover:bg-muted/60 transition-colors flex items-center justify-between gap-2"
                    onClick={() => navigate(`/customers/${encodeURIComponent(c.key)}`)}
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-sm truncate">{c.name}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {[c.phone, c.gstin].filter(Boolean).join(" · ") || `${c.quotations.length} quotes · ${c.bills.length} bills`}
                      </p>
                    </div>
                    <span className="text-xs font-bold shrink-0 tabular-nums text-primary flex items-center gap-1">
                      {c.totalBalance > 0 ? <span className="text-destructive">Due {inr(c.totalBalance)}</span> : "Open"}
                      <ChevronRight className="h-4 w-4" />
                    </span>
                  </button>
                ))}
                {searchResults.matchedBills.map(({ bill }) => (
                  <button
                    key={bill.id}
                    type="button"
                    className="w-full text-left rounded-xl border p-2.5 hover:bg-muted/60 flex items-center justify-between gap-2 text-sm"
                    onClick={() => navigate(`/billing/${bill.id}`)}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Receipt className="h-4 w-4 text-primary shrink-0" />
                      <span className="font-semibold truncate">
                        Bill #{bill.billNo} — {bill.partyName}
                      </span>
                    </span>
                    <span className="text-xs text-muted-foreground shrink-0">{formatDateIN(bill.billDate)}</span>
                  </button>
                ))}
                {searchResults.matchedQuotes.map(({ quote, customerKey }) => (
                  <button
                    key={quote.id}
                    type="button"
                    className="w-full text-left rounded-xl border p-2.5 hover:bg-muted/60 flex items-center justify-between gap-2 text-sm"
                    onClick={() => navigate(`/customers/${encodeURIComponent(customerKey)}`)}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <FileText className="h-4 w-4 text-blue-600 shrink-0" />
                      <span className="font-semibold truncate">
                        {quote.quotationNo} — {quote.customerName}
                      </span>
                    </span>
                    <span className="text-xs text-muted-foreground shrink-0">{formatDateIN(quote.createdAt)}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {/* KPI Cards */}
        <section aria-label="Business summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => navigate("/followups?tab=payments")}
            className="text-left rounded-2xl border bg-card p-4 shadow-sm hover:shadow-md transition-shadow space-y-1"
          >
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold">Pending Payment</span>
              <IndianRupee className="h-4 w-4 text-destructive" />
            </div>
            <p className="text-xl sm:text-2xl font-extrabold text-destructive tabular-nums leading-tight">
              {inr(stats.totalPendingBalance)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {stats.customersWithBalance} customer{stats.customersWithBalance === 1 ? "" : "s"} due
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate("/billing")}
            className="text-left rounded-2xl border bg-card p-4 shadow-sm hover:shadow-md transition-shadow space-y-1"
          >
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold">{monthLabel(stats.currentMonthKey)} Sales</span>
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="text-xl sm:text-2xl font-extrabold text-foreground tabular-nums leading-tight">
              {inr(stats.thisMonthSales)}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {stats.thisMonthInvoicesCount} tax invoice{stats.thisMonthInvoicesCount === 1 ? "" : "s"}
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate("/orders")}
            className="text-left rounded-2xl border bg-card p-4 shadow-sm hover:shadow-md transition-shadow space-y-1"
          >
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold">Active Orders</span>
              <ClipboardCheck className="h-4 w-4 text-amber-600" />
            </div>
            <p className="text-xl sm:text-2xl font-extrabold text-foreground tabular-nums leading-tight">
              {stats.activeOrdersCount}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {stats.totalOrders} total confirmed
            </p>
          </button>

          <button
            type="button"
            onClick={() => navigate("/customers")}
            className="text-left rounded-2xl border bg-card p-4 shadow-sm hover:shadow-md transition-shadow space-y-1"
          >
            <div className="flex items-center justify-between text-muted-foreground">
              <span className="text-xs font-semibold">Total Customers</span>
              <Users className="h-4 w-4 text-primary" />
            </div>
            <p className="text-xl sm:text-2xl font-extrabold text-foreground tabular-nums leading-tight">
              {stats.totalCustomers}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {stats.totalQuotations} saved quotes
            </p>
          </button>
        </section>

        {/* Quick Actions */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <Button className="h-12 font-bold rounded-xl shadow-sm" onClick={() => navigate("/quote")}>
            <FilePlus2 className="mr-2 h-4 w-4" /> New Quotation
          </Button>
          <Button
            variant="secondary"
            className="h-12 font-bold rounded-xl shadow-sm"
            onClick={() => navigate("/billing/new?type=tax_invoice")}
          >
            <Receipt className="mr-2 h-4 w-4" /> Bill #{nextInvoiceNo}
          </Button>
          <Button
            variant="outline"
            className="h-12 font-bold rounded-xl bg-card"
            onClick={() => navigate("/customers?add=1")}
          >
            <UserPlus className="mr-2 h-4 w-4" /> Add Customer
          </Button>
          <Button
            variant="outline"
            className="h-12 font-bold rounded-xl bg-card"
            onClick={() => navigate("/measurements")}
          >
            <Ruler className="mr-2 h-4 w-4" /> Site Naap
          </Button>
        </section>

        {/* Action Needed: Fitting Reminders + Payment Due */}
        {(stats.fittingReminders.length > 0 || stats.topDueCustomers.length > 0) && (
          <div className="grid gap-4 lg:grid-cols-2">
            {stats.fittingReminders.length > 0 && (
              <section className="rounded-2xl border bg-card p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold flex items-center gap-2 text-destructive">
                    <BellRing className="h-4 w-4" /> Fitting Reminders ({stats.fittingReminders.length})
                  </h2>
                  <button
                    type="button"
                    className="text-xs font-semibold text-primary"
                    onClick={() => navigate("/orders")}
                  >
                    All Orders
                  </button>
                </div>
                <div className="space-y-2">
                  {stats.fittingReminders.slice(0, 4).map((o) => {
                    const days = daysToFitting(o) ?? 0;
                    return (
                      <div key={o.id} className="rounded-xl bg-muted/60 p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-sm truncate">{o.customerName}</p>
                          <p className="text-xs text-muted-foreground">
                            {o.orderNo} · {formatDateIN(o.fittingDate)} ·{" "}
                            <span className={days < 0 ? "text-destructive font-semibold" : "text-amber-700 dark:text-amber-300 font-semibold"}>
                              {fittingLabel(o)}
                            </span>
                          </p>
                        </div>
                        {o.customerPhone && (
                          <div className="flex gap-1 shrink-0">
                            <Button asChild size="icon" variant="outline" className="h-9 w-9">
                              <a href={`tel:+91${o.customerPhone}`} aria-label={`Call ${o.customerName}`}>
                                <Phone className="h-4 w-4 text-primary" />
                              </a>
                            </Button>
                            <Button asChild size="icon" variant="outline" className="h-9 w-9">
                              <a
                                href={`https://wa.me/91${o.customerPhone}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`WhatsApp ${o.customerName}`}
                              >
                                <MessageCircle className="h-4 w-4 text-emerald-600" />
                              </a>
                            </Button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {stats.topDueCustomers.length > 0 && (
              <section className="rounded-2xl border bg-card p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold flex items-center gap-2">
                    <IndianRupee className="h-4 w-4 text-destructive" /> Payment Due
                  </h2>
                  <button
                    type="button"
                    className="text-xs font-semibold text-primary"
                    onClick={() => navigate("/followups?tab=payments")}
                  >
                    View All ({stats.customersWithBalance})
                  </button>
                </div>
                <div className="space-y-2">
                  {stats.topDueCustomers.map((c) => {
                    const callHref = buildCallHref(c.phone);
                    return (
                      <div key={c.key} className="rounded-xl bg-muted/60 p-3 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => navigate(`/customers/${encodeURIComponent(c.key)}`)}
                          className="min-w-0 text-left flex-1"
                        >
                          <p className="font-bold text-sm truncate">{c.name}</p>
                          <p className="text-xs text-muted-foreground">
                            Due <b className="text-destructive tabular-nums">{inr(c.totalBalance)}</b> · Received {inr(c.totalReceived)}
                          </p>
                        </button>
                        <div className="flex gap-1 shrink-0">
                          {callHref && (
                            <Button asChild size="icon" variant="outline" className="h-9 w-9" title={`Call ${c.name}`}>
                              <a href={callHref} aria-label={`Call ${c.name}`}>
                                <Phone className="h-4 w-4 text-primary" />
                              </a>
                            </Button>
                          )}
                          <Button
                            size="icon"
                            className="h-9 w-9 bg-[hsl(142,70%,32%)] hover:bg-[hsl(142,70%,27%)] text-white"
                            onClick={() => sendPaymentReminder(c)}
                            title={`WhatsApp payment reminder to ${c.name}`}
                            aria-label={`WhatsApp payment reminder to ${c.name}`}
                          >
                            <MessageCircle className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
        )}

        {/* Due Quotation Follow-Ups */}
        {dueFollowUps.length > 0 && (
          <section className="rounded-2xl border border-amber-500/40 bg-amber-50/60 dark:bg-amber-950/20 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold flex items-center gap-2 text-amber-900 dark:text-amber-200">
                <CalendarClock className="h-4 w-4" /> Quotation Follow-Up Due ({dueFollowUps.length})
              </h2>
              <button
                type="button"
                className="text-xs font-semibold text-primary"
                onClick={() => navigate("/followups?tab=quotes")}
              >
                View All
              </button>
            </div>
            <div className="space-y-2">
              {dueFollowUps.slice(0, 3).map((item) => {
                const callHref = buildCallHref(item.phone);
                return (
                  <div key={item.quotation.id} className="rounded-xl bg-card p-3 border flex items-center justify-between gap-2">
                    <button
                      type="button"
                      className="text-left min-w-0 flex-1"
                      onClick={() => navigate(`/customers/${encodeURIComponent(item.customerKey)}`)}
                    >
                      <p className="font-bold text-sm truncate">{item.quotation.customerName || "Customer"}</p>
                      <p className="text-xs text-muted-foreground">
                        {item.quotation.quotationNo} · {inr(item.amount)} ·{" "}
                        <span className={item.state === "overdue" ? "text-destructive font-semibold" : "text-amber-700 font-semibold"}>
                          {item.state === "overdue" ? `${Math.abs(item.daysUntil || 0)}d overdue` : "Today"}
                        </span>
                      </p>
                    </button>
                    <div className="flex gap-1 shrink-0">
                      {callHref && (
                        <Button asChild size="icon" variant="outline" className="h-9 w-9">
                          <a href={callHref} aria-label={`Call ${item.quotation.customerName}`}>
                            <Phone className="h-4 w-4 text-primary" />
                          </a>
                        </Button>
                      )}
                      <Button
                        size="icon"
                        className="h-9 w-9 bg-[hsl(142,70%,32%)] hover:bg-[hsl(142,70%,27%)] text-white"
                        onClick={() => {
                          window.open(
                            buildWhatsAppHref(item.phone, buildQuotationFollowUpMessage(item.quotation)),
                            "_blank",
                            "noopener,noreferrer",
                          );
                          toast.success(`WhatsApp follow-up khul gaya — ${item.quotation.customerName || "Customer"}`);
                        }}
                        aria-label="Send WhatsApp follow-up"
                        title="Send WhatsApp follow-up"
                      >
                        <MessageCircle className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Mobile Quick Links for Secondary Modules */}
        <section className="grid grid-cols-4 gap-2 lg:hidden">
          {[
            { to: "/orders", label: "Orders", icon: ClipboardCheck },
            { to: "/saved", label: "Quotes", icon: History },
            { to: "/gst", label: "GST", icon: Percent },
            { to: "/measurements", label: "Naap", icon: Ruler },
          ].map(({ to, label, icon: Icon }) => (
            <button
              key={to}
              type="button"
              onClick={() => navigate(to)}
              className="rounded-xl border bg-card py-3 px-2 flex flex-col items-center gap-1 text-xs font-semibold shadow-sm"
            >
              <Icon className="h-4 w-4 text-primary" />
              <span>{label}</span>
            </button>
          ))}
        </section>

        {/* Recent Activity Timeline */}
        <section className="rounded-2xl border bg-card p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold">Recent Activity</h2>
            <button
              type="button"
              className="text-xs font-semibold text-primary"
              onClick={() => navigate("/customers")}
            >
              All Customers
            </button>
          </div>
          {stats.recentTimeline.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">
              Abhi koi activity nahi hai. Naya Customer, Quotation ya Bill banakar shuru karo!
            </p>
          ) : (
            <div className="divide-y divide-border">
              {stats.recentTimeline.map((item) => {
                const meta = TIMELINE_META[item.type];
                const Icon = meta.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openTimelineItem(item)}
                    className="w-full text-left py-3 first:pt-1 last:pb-1 flex items-center gap-3 hover:bg-muted/40 -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <span className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${meta.bg}`}>
                      <Icon className={`h-4 w-4 ${meta.fg}`} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold truncate">{item.title}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {item.subtitle} · {formatDateIN(item.date)}
                      </p>
                    </div>
                    {item.amount !== undefined && (
                      <span
                        className={`text-sm font-bold tabular-nums shrink-0 ${
                          item.type === "payment" ? "text-emerald-700 dark:text-emerald-400" : "text-foreground"
                        }`}
                      >
                        {item.type === "payment" ? "+" : ""}
                        {inr(item.amount)}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
