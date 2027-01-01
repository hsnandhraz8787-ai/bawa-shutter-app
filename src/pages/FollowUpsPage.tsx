import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCloudRefresh } from "@/hooks/use-cloud-refresh";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  IndianRupee,
  MessageCircle,
  Phone,
  Search,
  User,
  X,
} from "lucide-react";
import {
  buildCallHref,
  buildCrmCustomers,
  buildPaymentReminderMessage,
  buildQuotationFollowUpMessage,
  buildWhatsAppHref,
  getPendingPaymentList,
  getQuotationFollowUps,
  markOrderReminderSent,
  recordOrderPayment,
  updateQuotationFollowUp,
  type PendingPaymentItem,
  type QuotationFollowUpItem,
} from "@/lib/crm";
import { balanceOf, inr } from "@/lib/orders";
import { addDaysIST, formatDateIN, parseMoney } from "@/lib/utils";
import type { SavedQuotation } from "@/lib/quotations";

type MainTab = "payments" | "quotes";
type QuoteFilter = "due" | "open" | "closed";

export default function FollowUpsPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTab] = useState<MainTab>(() =>
    searchParams.get("tab") === "quotes" ? "quotes" : "payments",
  );

  useEffect(() => {
    const next = searchParams.get("tab");
    if (next === "payments" || next === "quotes") {
      setTab(next);
    }
  }, [searchParams]);
  const [quoteFilter, setQuoteFilter] = useState<QuoteFilter>("due");
  const [query, setQuery] = useState("");
  const [customers, setCustomers] = useState(() => buildCrmCustomers());
  const [followUps, setFollowUps] = useState<QuotationFollowUpItem[]>(() => getQuotationFollowUps());

  // Payment modal
  const [payItem, setPayItem] = useState<PendingPaymentItem | null>(null);
  const [payOrderId, setPayOrderId] = useState("");
  const [payAmt, setPayAmt] = useState("");
  const [payNote, setPayNote] = useState("");

  // Follow-up modal
  const [editQuote, setEditQuote] = useState<SavedQuotation | null>(null);
  const [fuDate, setFuDate] = useState("");
  const [fuNote, setFuNote] = useState("");
  const [fuStatus, setFuStatus] = useState<"pending" | "won" | "lost">("pending");

  const refresh = () => {
    setCustomers(buildCrmCustomers());
    setFollowUps(getQuotationFollowUps());
  };
  useCloudRefresh(refresh);

  const switchTab = (next: MainTab) => {
    setTab(next);
    const params = new URLSearchParams(searchParams);
    params.set("tab", next);
    setSearchParams(params, { replace: true });
  };

  const pendingList = useMemo(() => getPendingPaymentList(customers), [customers]);

  const filteredPending = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return pendingList;
    return pendingList.filter(({ customer }) =>
      [customer.name, customer.phone, customer.gstin].some((v) => v && v.toLowerCase().includes(q)),
    );
  }, [pendingList, query]);

  const totalPendingAmount = useMemo(
    () => pendingList.reduce((s, x) => s + x.dueAmount, 0),
    [pendingList],
  );

  const dueQuotesCount = useMemo(
    () => followUps.filter((x) => x.state === "overdue" || x.state === "today").length,
    [followUps],
  );
  const openQuotesCount = useMemo(
    () => followUps.filter((x) => x.state !== "closed").length,
    [followUps],
  );
  const closedQuotesCount = useMemo(
    () => followUps.filter((x) => x.state === "closed").length,
    [followUps],
  );

  const filteredQuotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return followUps.filter((item) => {
      if (quoteFilter === "due" && item.state !== "overdue" && item.state !== "today") return false;
      if (quoteFilter === "open" && item.state === "closed") return false;
      if (quoteFilter === "closed" && item.state !== "closed") return false;
      if (!q) return true;
      return [
        item.quotation.customerName,
        item.quotation.customerPhone,
        item.quotation.quotationNo,
        item.quotation.followUpNote,
      ].some((v) => v && v.toLowerCase().includes(q));
    });
  }, [followUps, quoteFilter, query]);

  const sendPaymentReminder = (item: PendingPaymentItem) => {
    const msg = buildPaymentReminderMessage(item.customer);
    const url = buildWhatsAppHref(item.customer.phone, msg);
    markOrderReminderSent(item.pendingOrders.map((o) => o.id));
    refresh();
    window.open(url, "_blank", "noopener,noreferrer");
    toast.success(
      item.customer.phone
        ? `WhatsApp reminder tayyar — ${item.customer.name}`
        : "WhatsApp khul gaya — contact select karke send kar do",
    );
  };

  const openPayDialog = (item: PendingPaymentItem) => {
    setPayItem(item);
    setPayOrderId(item.pendingOrders[0]?.id || "");
    setPayAmt("");
    setPayNote("");
  };

  const submitPayment = () => {
    const amt = parseMoney(payAmt);
    if (!payOrderId || amt <= 0) {
      toast.error("Valid amount daalo");
      return;
    }
    const updated = recordOrderPayment(payOrderId, amt, payNote);
    if (!updated) {
      toast.error("Payment save nahi hui");
      return;
    }
    setPayItem(null);
    refresh();
    toast.success(`Payment ${inr(amt)} add ho gayi!`);
  };

  const openFollowUpModal = (q: SavedQuotation) => {
    setEditQuote(q);
    setFuDate(q.followUpDate || addDaysIST(1));
    setFuNote(q.followUpNote || "");
    setFuStatus(q.followUpStatus || "pending");
  };

  const saveFollowUp = () => {
    if (!editQuote) return;
    updateQuotationFollowUp(editQuote.id, {
      followUpDate: fuDate,
      followUpNote: fuNote,
      followUpStatus: fuStatus,
    });
    setEditQuote(null);
    refresh();
    toast.success("Follow-up reminder save ho gaya!");
  };

  const sendQuoteFollowUp = (item: QuotationFollowUpItem) => {
    const msg = buildQuotationFollowUpMessage(item.quotation);
    window.open(buildWhatsAppHref(item.phone, msg), "_blank", "noopener,noreferrer");
    toast.success(`WhatsApp follow-up khul gaya — ${item.quotation.customerName || "Customer"}`);
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 bg-primary text-primary-foreground shadow-sm">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BellRing className="h-5 w-5 shrink-0" />
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold leading-tight truncate">Payments &amp; Follow-Up</h1>
              <p className="text-[11px] opacity-85">
                Due {inr(totalPendingAmount)} · {dueQuotesCount} follow-up due today
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="h-9 text-xs font-bold shrink-0"
            onClick={() => navigate("/orders")}
          >
            <ClipboardCheck className="mr-1.5 h-3.5 w-3.5" /> Orders
          </Button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-4 space-y-4">
        {/* Main Switch Tabs */}
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant={tab === "payments" ? "default" : "outline"}
            className="h-12 font-bold text-xs sm:text-sm"
            onClick={() => switchTab("payments")}
          >
            <IndianRupee className="mr-1.5 h-4 w-4" />
            Pending ({pendingList.length})
          </Button>
          <Button
            variant={tab === "quotes" ? "default" : "outline"}
            className="h-12 font-bold text-xs sm:text-sm"
            onClick={() => switchTab("quotes")}
          >
            <CalendarClock className="mr-1.5 h-4 w-4" />
            Follow-Ups ({dueQuotesCount > 0 ? `${dueQuotesCount} due` : openQuotesCount})
          </Button>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="h-11 pl-10 pr-10 text-base rounded-2xl bg-card shadow-sm"
            placeholder={tab === "payments" ? "Search customer name or phone…" : "Search customer, quote no or note…"}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              onClick={() => setQuery("")}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {tab === "payments" ? (
          <div className="space-y-3">
            {/* Total Pending Summary Banner */}
            <div className="rounded-2xl border bg-card p-4 shadow-sm flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-muted-foreground">Total Pending Collection</p>
                <p className="text-2xl font-extrabold text-destructive tabular-nums">
                  {inr(totalPendingAmount)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs font-semibold text-muted-foreground">Customers Due</p>
                <p className="text-xl font-extrabold tabular-nums">{pendingList.length}</p>
              </div>
            </div>

            {filteredPending.length === 0 ? (
              <div className="rounded-2xl border bg-card py-12 text-center space-y-2">
                <CheckCircle2 className="h-9 w-9 mx-auto text-emerald-600" />
                <p className="text-sm font-bold">Koi payment pending nahi hai!</p>
              </div>
            ) : (
              filteredPending.map((item) => {
                const { customer } = item;
                const callHref = buildCallHref(customer.phone);
                return (
                  <div key={customer.key} className="rounded-2xl border bg-card p-4 shadow-sm space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        className="text-left min-w-0 flex-1"
                        onClick={() => navigate(`/customers/${encodeURIComponent(customer.key)}`)}
                      >
                        <p className="text-base font-extrabold truncate">{customer.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {customer.phone || "No phone"} · {item.pendingOrders.length} pending order
                          {item.pendingOrders.length === 1 ? "" : "s"}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {item.lastPaymentDate
                            ? `Last paid: ${formatDateIN(item.lastPaymentDate)}`
                            : "Abhi koi payment receive nahi hui"}
                          {item.lastReminderAt ? ` · Reminded ${formatDateIN(item.lastReminderAt)}` : ""}
                        </p>
                      </button>
                      <div className="text-right shrink-0">
                        <p className="text-[10px] font-semibold text-muted-foreground uppercase">Due</p>
                        <p className="text-lg font-extrabold text-destructive tabular-nums">
                          {inr(item.dueAmount)}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center bg-muted/50 rounded-xl p-2">
                      <div>
                        <p className="text-[10px] text-muted-foreground">Total</p>
                        <p className="text-xs font-bold tabular-nums">{inr(customer.totalOrdered)}</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground">Received</p>
                        <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          {inr(customer.totalReceived)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-muted-foreground">Balance</p>
                        <p className="text-xs font-bold text-destructive tabular-nums">{inr(item.dueAmount)}</p>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <Button
                        size="sm"
                        className="h-10 font-bold text-xs bg-[hsl(142,70%,32%)] hover:bg-[hsl(142,70%,27%)] text-white"
                        onClick={() => sendPaymentReminder(item)}
                      >
                        <MessageCircle className="mr-1.5 h-4 w-4" /> Remind WA
                      </Button>
                      {callHref ? (
                        <Button asChild size="sm" variant="outline" className="h-10 font-bold text-xs">
                          <a href={callHref}>
                            <Phone className="mr-1.5 h-4 w-4 text-primary" /> Call
                          </a>
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" className="h-10 text-xs" disabled>
                          <Phone className="mr-1.5 h-4 w-4" /> No Phone
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-10 font-bold text-xs"
                        onClick={() => openPayDialog(item)}
                      >
                        <IndianRupee className="mr-1 h-3.5 w-3.5" /> + Payment
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-10 font-bold text-xs"
                        onClick={() => navigate(`/customers/${encodeURIComponent(customer.key)}`)}
                      >
                        <User className="mr-1 h-3.5 w-3.5" /> Profile
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {/* Quote filter chips */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {([
                { id: "due", label: `Due / Overdue (${dueQuotesCount})` },
                { id: "open", label: `All Open (${openQuotesCount})` },
                { id: "closed", label: `Won / Closed (${closedQuotesCount})` },
              ] as const).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setQuoteFilter(f.id)}
                  className={`shrink-0 h-9 px-3.5 rounded-full text-xs font-bold border transition-colors ${
                    quoteFilter === f.id
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-foreground/80 border-border hover:bg-muted"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredQuotes.length === 0 ? (
              <div className="rounded-2xl border bg-card py-12 text-center space-y-2 px-4">
                <CalendarClock className="h-9 w-9 mx-auto text-muted-foreground opacity-60" />
                <p className="text-sm font-bold text-muted-foreground">
                  {quoteFilter === "due"
                    ? "Aaj koi follow-up due nahi hai! 'All Open' tab mein jaakar reminder set kar sakte ho."
                    : "Koi quotation nahi mila."}
                </p>
                {quoteFilter === "due" && openQuotesCount > 0 && (
                  <Button variant="outline" size="sm" onClick={() => setQuoteFilter("open")}>
                    View All Open ({openQuotesCount})
                  </Button>
                )}
              </div>
            ) : (
              filteredQuotes.map((item) => {
                const { quotation: q } = item;
                const callHref = buildCallHref(item.phone);
                const badge =
                  item.state === "overdue"
                    ? { text: `${Math.abs(item.daysUntil || 0)}d overdue`, cls: "bg-destructive/15 text-destructive" }
                    : item.state === "today"
                      ? { text: "Follow up TODAY", cls: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200" }
                      : item.state === "upcoming"
                        ? { text: `Due ${formatDateIN(q.followUpDate)}`, cls: "bg-blue-100 text-blue-800 dark:bg-blue-950/60 dark:text-blue-200" }
                        : item.state === "closed"
                          ? { text: item.confirmed ? "Order Won" : "Closed / Lost", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200" }
                          : { text: `${item.ageDays}d old`, cls: "bg-muted text-muted-foreground" };

                return (
                  <div key={q.id} className="rounded-2xl border bg-card p-4 shadow-sm space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        className="text-left min-w-0 flex-1"
                        onClick={() => navigate(`/customers/${encodeURIComponent(item.customerKey)}`)}
                      >
                        <p className="text-base font-extrabold truncate">{q.customerName || "Unnamed"}</p>
                        <p className="text-xs text-muted-foreground">
                          {q.quotationNo} · {formatDateIN(q.createdAt)}
                          {item.phone ? ` · ${item.phone}` : ""}
                        </p>
                        <span className={`inline-block mt-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badge.cls}`}>
                          {badge.text}
                        </span>
                        {q.followUpNote && (
                          <p className="text-xs text-foreground/80 mt-1.5 bg-muted/60 rounded-lg px-2.5 py-1.5">
                            {q.followUpNote}
                          </p>
                        )}
                      </button>
                      <p className="text-base font-extrabold text-primary tabular-nums shrink-0">
                        {inr(item.amount)}
                      </p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <Button
                        size="sm"
                        className="h-10 font-bold text-xs bg-[hsl(142,70%,32%)] hover:bg-[hsl(142,70%,27%)] text-white"
                        onClick={() => sendQuoteFollowUp(item)}
                      >
                        <MessageCircle className="mr-1.5 h-4 w-4" /> Follow-Up WA
                      </Button>
                      {callHref ? (
                        <Button asChild size="sm" variant="outline" className="h-10 font-bold text-xs">
                          <a href={callHref}>
                            <Phone className="mr-1.5 h-4 w-4 text-primary" /> Call
                          </a>
                        </Button>
                      ) : (
                        <Button size="sm" variant="outline" className="h-10 text-xs" disabled>
                          <Phone className="mr-1.5 h-4 w-4" /> No Phone
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-10 font-bold text-xs"
                        onClick={() => openFollowUpModal(q)}
                      >
                        <CalendarClock className="mr-1.5 h-3.5 w-3.5" /> Set Date
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-10 font-bold text-xs"
                        onClick={() => navigate(`/customers/${encodeURIComponent(item.customerKey)}`)}
                      >
                        <User className="mr-1 h-3.5 w-3.5" /> Profile
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </main>

      {/* Quick Payment Dialog */}
      <Dialog open={!!payItem} onOpenChange={(o) => !o && setPayItem(null)}>
        <DialogContent className="max-w-[92vw] sm:max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-extrabold">
              Add Payment — {payItem?.customer.name}
            </DialogTitle>
          </DialogHeader>
          {payItem && (
            <div className="space-y-3">
              {payItem.pendingOrders.length > 1 && (
                <div>
                  <Label className="text-xs font-bold">Select Order</Label>
                  <Select value={payOrderId} onValueChange={setPayOrderId}>
                    <SelectTrigger className="h-11 mt-1">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {payItem.pendingOrders.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.orderNo} — Due {inr(balanceOf(o))}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div>
                <Label className="text-xs font-bold">Amount (₹)</Label>
                <Input
                  inputMode="decimal"
                  placeholder={`Due ${Math.round(payItem.dueAmount)}`}
                  className="h-12 text-lg mt-1"
                  value={payAmt}
                  onChange={(e) => setPayAmt(e.target.value)}
                />
              </div>
              <div>
                <Label className="text-xs font-bold">Note (optional)</Label>
                <Input
                  placeholder="UPI / Cash / Cheque"
                  className="h-11 mt-1"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                />
              </div>
            </div>
          )}
          <DialogFooter className="flex-row gap-2 pt-2">
            <Button variant="outline" className="flex-1 h-11" onClick={() => setPayItem(null)}>
              Cancel
            </Button>
            <Button className="flex-1 h-11 font-bold" onClick={submitPayment}>
              Save Payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Set Quotation Follow-Up Dialog */}
      <Dialog open={!!editQuote} onOpenChange={(o) => !o && setEditQuote(null)}>
        <DialogContent className="max-w-[92vw] sm:max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-extrabold">
              Quotation Follow-Up Reminder
            </DialogTitle>
          </DialogHeader>
          {editQuote && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                <b>{editQuote.customerName || "Customer"}</b> · {editQuote.quotationNo}
              </p>
              <div className="grid grid-cols-3 gap-2">
                <Button type="button" size="sm" variant="outline" className="h-9 text-xs font-semibold" onClick={() => setFuDate(addDaysIST(1))}>
                  Tomorrow
                </Button>
                <Button type="button" size="sm" variant="outline" className="h-9 text-xs font-semibold" onClick={() => setFuDate(addDaysIST(3))}>
                  +3 Days
                </Button>
                <Button type="button" size="sm" variant="outline" className="h-9 text-xs font-semibold" onClick={() => setFuDate(addDaysIST(7))}>
                  +7 Days
                </Button>
              </div>
              <div>
                <Label className="text-xs font-bold">Follow-Up Date (India)</Label>
                <Input
                  type="date"
                  className="h-11 mt-1"
                  value={fuDate}
                  onChange={(e) => setFuDate(e.target.value)}
                />
              </div>
              <div>
                <Label className="text-xs font-bold">Status</Label>
                <Select value={fuStatus} onValueChange={(v) => setFuStatus(v as "pending" | "won" | "lost")}>
                  <SelectTrigger className="h-11 mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pending">Pending Follow-Up</SelectItem>
                    <SelectItem value="won">Order Won / Finalized</SelectItem>
                    <SelectItem value="lost">Closed / Lost</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs font-bold">Note (optional)</Label>
                <Textarea
                  className="min-h-[70px] mt-1"
                  placeholder="e.g. Rate discussion pending, call after 5pm"
                  value={fuNote}
                  onChange={(e) => setFuNote(e.target.value)}
                />
              </div>
            </div>
          )}
          <DialogFooter className="flex-row gap-2 pt-2">
            <Button variant="outline" className="flex-1 h-11" onClick={() => setEditQuote(null)}>
              Cancel
            </Button>
            <Button className="flex-1 h-11 font-bold" onClick={saveFollowUp}>
              Save Reminder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
