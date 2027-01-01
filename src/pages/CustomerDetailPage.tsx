import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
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
  ArrowLeft,
  CalendarClock,
  ClipboardCheck,
  Eye,
  FilePlus2,
  FileText,
  IndianRupee,
  MapPin,
  MessageCircle,
  Pencil,
  Phone,
  Receipt,
  Ruler,
  Share2,
  Truck,
} from "lucide-react";
import {
  buildCallHref,
  buildPaymentReminderMessage,
  buildPrefilledBillForCustomer,
  buildQuotationFollowUpMessage,
  buildWhatsAppHref,
  formatCustomerSummaryText,
  getCrmCustomer,
  markOrderReminderSent,
  quotationDisplayTotal,
  recordOrderPayment,
  updateQuotationFollowUp,
  type CustomerProfile,
  type CustomerTimelineItem,
} from "@/lib/crm";
import { addDaysIST } from "@/lib/utils";
import {
  billFromQuotation,
  calcBillTotals,
  docLabel,
  gstinState,
  isValidGstin,
  saveBill,
  upsertParty,
  type Bill,
  type Party,
} from "@/lib/billing";
import { viewBillPdf } from "@/lib/bill-pdf";
import { isEwayRecommended } from "@/lib/eway-bill";
import EwayBillDialog from "@/components/EwayBillDialog";
import { balanceOf, inr, orderText, saveOrder, totalReceived, type ConfirmedOrder, type OrderStatus } from "@/lib/orders";
import { setActiveQuotationId, type SavedQuotation } from "@/lib/quotations";
import { getProductConfig } from "@/lib/products";
import { calcCustomItemsGstTotal, calcShutter, calcShutterGstLineTotal } from "@/lib/calculation";
import { createAreaPricingItem, emptyAreaPricing, isAreaPricedProduct } from "@/lib/area-pricing";
import { loadSettings } from "@/lib/settings";
import { generatePdf } from "@/lib/pdf";
import { formatDateIN, parseMoney } from "@/lib/utils";

type TabId = "timeline" | "quotes" | "bills" | "orders" | "naap";

const STATUS_LABELS: Record<OrderStatus, string> = {
  confirmed: "Confirmed",
  in_progress: "In Progress",
  completed: "Complete",
};

const TIMELINE_META: Record<CustomerTimelineItem["type"], { icon: typeof FileText; bg: string; fg: string }> = {
  quotation: { icon: FileText, bg: "bg-blue-100 dark:bg-blue-950/60", fg: "text-blue-700 dark:text-blue-300" },
  bill: { icon: Receipt, bg: "bg-indigo-100 dark:bg-indigo-950/60", fg: "text-indigo-700 dark:text-indigo-300" },
  order: { icon: ClipboardCheck, bg: "bg-amber-100 dark:bg-amber-950/60", fg: "text-amber-700 dark:text-amber-300" },
  payment: { icon: IndianRupee, bg: "bg-emerald-100 dark:bg-emerald-950/60", fg: "text-emerald-700 dark:text-emerald-300" },
  measurement: { icon: Ruler, bg: "bg-slate-200 dark:bg-slate-800", fg: "text-slate-700 dark:text-slate-300" },
};

export default function CustomerDetailPage() {
  const navigate = useNavigate();
  const { key = "" } = useParams();
  const [customer, setCustomer] = useState<CustomerProfile | null>(() => getCrmCustomer(key));
  const [tab, setTab] = useState<TabId>("timeline");
  const [ewayBill, setEwayBill] = useState<Bill | null>(null);

  // Payment dialog
  const [payOpen, setPayOpen] = useState(false);
  const [payOrderId, setPayOrderId] = useState("");
  const [payAmt, setPayAmt] = useState("");
  const [payNote, setPayNote] = useState("");

  // Edit party dialog
  const [editOpen, setEditOpen] = useState(false);
  const [partyDraft, setPartyDraft] = useState<Party | null>(null);

  // Follow-up dialog
  const [fuQuote, setFuQuote] = useState<SavedQuotation | null>(null);
  const [fuDate, setFuDate] = useState("");
  const [fuNote, setFuNote] = useState("");
  const [fuStatus, setFuStatus] = useState<"pending" | "won" | "lost">("pending");

  const refresh = () => setCustomer(getCrmCustomer(key));
  useCloudRefresh(refresh);

  const defaultOrderForPayment = useMemo(() => {
    if (!customer) return "";
    const dueOrder = customer.orders.find((o) => balanceOf(o) > 0);
    return (dueOrder ?? customer.orders[0])?.id ?? "";
  }, [customer]);

  if (!customer) {
    return (
      <div className="min-h-screen bg-background grid place-items-center p-6 text-center">
        <div className="space-y-3">
          <p className="text-base font-bold">Customer nahi mila</p>
          <Button onClick={() => navigate("/customers")}>Back to Customers</Button>
        </div>
      </div>
    );
  }

  const openNewQuote = () => {
    setActiveQuotationId(null);
    navigate("/quote", {
      state: {
        prefillCustomer: {
          name: customer.name,
          phone: customer.phone,
          billingAddress: customer.address,
          siteAddress: customer.shippingAddress,
        },
      },
    });
  };

  const openNewBill = () => {
    const prefilled = buildPrefilledBillForCustomer(customer, "tax_invoice");
    navigate("/billing/new?type=tax_invoice", { state: { prefillBill: prefilled } });
  };

  const openEditParty = () => {
    setPartyDraft({
      id: customer.party?.id,
      name: customer.name,
      phone: customer.phone,
      gstin: customer.gstin,
      address: customer.address,
      shippingAddress: customer.shippingAddress,
      state: customer.state || "Punjab",
    });
    setEditOpen(true);
  };

  const saveEditParty = () => {
    if (!partyDraft || !partyDraft.name.trim()) {
      toast.error("Name zaroori hai");
      return;
    }
    const cleanGstin = (partyDraft.gstin || "").trim().toUpperCase();
    if (cleanGstin && !isValidGstin(cleanGstin)) {
      toast.error("Invalid GSTIN");
      return;
    }
    upsertParty({
      ...partyDraft,
      gstin: cleanGstin,
      state: partyDraft.state || gstinState(cleanGstin) || "Punjab",
    });
    setEditOpen(false);
    refresh();
    toast.success("Customer details updated");
  };

  const openPayDialog = (orderId?: string) => {
    if (customer.orders.length === 0) {
      toast.info("Pehle is customer ka Order confirm karo, phir payment add hogi.");
      return;
    }
    setPayOrderId(orderId || defaultOrderForPayment);
    setPayAmt("");
    setPayNote("");
    setPayOpen(true);
  };

  const submitPayment = () => {
    const amt = parseMoney(payAmt);
    if (!payOrderId || amt <= 0) {
      toast.error("Valid amount daalo");
      return;
    }
    const updated = recordOrderPayment(payOrderId, amt, payNote);
    if (!updated) {
      toast.error("Payment save nahi ho payi");
      return;
    }
    setPayOpen(false);
    setPayAmt("");
    setPayNote("");
    refresh();
    toast.success(`Payment ${inr(amt)} add ho gayi!`);
  };

  const changeOrderStatus = (order: ConfirmedOrder, next: OrderStatus) => {
    saveOrder({ ...order, status: next });
    refresh();
    toast.success(`Order ${order.orderNo} → ${STATUS_LABELS[next]}`);
  };

  const viewQuotationPdf = async (q: SavedQuotation) => {
    try {
      const settings = q.settingsSnapshot ?? loadSettings();
      const cfg = getProductConfig(q.productType ?? settings.defaultProduct);
      const shutters = q.shutters || [];
      const calcs = cfg.hasShutterCalc ? shutters.map((s) => calcShutter(s, settings)) : [];
      const photos = cfg.hasShutterCalc ? shutters.flatMap((s) => s.photos || []) : [];
      const areaItem =
        q.productType && isAreaPricedProduct(q.productType)
          ? createAreaPricingItem(q.productType, q.areaPricingByProduct?.[q.productType] ?? emptyAreaPricing())
          : null;
      const quoteItems = [...(q.customItems || []), ...(areaItem ? [areaItem] : [])];
      const gstShutter = calcs.reduce((t, c) => t + calcShutterGstLineTotal(c.subtotal, c.input), 0);
      const gstTotal = Math.round(gstShutter + calcCustomItemsGstTotal(quoteItems));
      const parsedNet = parseMoney(q.netAfterDiscountStr);
      const blob = await generatePdf(
        q.customerName,
        q.customerPhone || "",
        q.quotationNo,
        formatDateIN(q.createdAt),
        calcs,
        settings,
        photos,
        quoteItems,
        cfg.label,
        q.customDetails?.trim() ? q.customDetails : cfg.additionalDetails,
        settings.upiId,
        q.grandTotal,
        undefined,
        q.billingAddress,
        q.siteAddress,
        q.customPaymentTerms ?? settings.paymentTerms,
        gstTotal,
        parsedNet > 0 ? parsedNet : undefined,
        q.discountNote,
      );
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      toast.error("PDF nahi ban paya");
    }
  };

  const convertQuoteToBill = (q: SavedQuotation) => {
    const created = saveBill(billFromQuotation(q, "tax_invoice"));
    toast.success(`Tax Invoice #${created.billNo} created`);
    navigate(`/billing/${created.id}`);
  };

  const shareSummary = () => {
    const phone = customer.phone.length === 10 ? `91${customer.phone}` : "";
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(formatCustomerSummaryText(customer))}`, "_blank");
  };

  const sendPaymentReminder = (order?: ConfirmedOrder) => {
    const msg = buildPaymentReminderMessage(customer, order);
    const ids = order ? [order.id] : customer.orders.filter((o) => balanceOf(o) > 0).map((o) => o.id);
    if (ids.length) markOrderReminderSent(ids);
    window.open(buildWhatsAppHref(customer.phone, msg), "_blank", "noopener,noreferrer");
    refresh();
    toast.success(`WhatsApp payment reminder tayyar — ${customer.name}`);
  };

  const openFollowUp = (q: SavedQuotation) => {
    setFuQuote(q);
    setFuDate(q.followUpDate || addDaysIST(1));
    setFuNote(q.followUpNote || "");
    setFuStatus(q.followUpStatus || "pending");
  };

  const saveFollowUp = () => {
    if (!fuQuote) return;
    updateQuotationFollowUp(fuQuote.id, {
      followUpDate: fuDate,
      followUpNote: fuNote,
      followUpStatus: fuStatus,
    });
    setFuQuote(null);
    refresh();
    toast.success("Follow-up reminder save ho gaya!");
  };

  const tabs: { id: TabId; label: string }[] = [
    { id: "timeline", label: `All (${customer.timeline.length})` },
    { id: "quotes", label: `Quotes (${customer.quotations.length})` },
    { id: "bills", label: `Bills (${customer.bills.length})` },
    { id: "orders", label: `Orders (${customer.orders.length})` },
    { id: "naap", label: `Naap (${customer.measurements.length})` },
  ];

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 bg-primary text-primary-foreground shadow-sm">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            className="text-primary-foreground hover:bg-white/15 h-10 w-10 shrink-0"
            onClick={() => navigate("/customers")}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex-1 min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold leading-tight truncate">{customer.name}</h1>
            <p className="text-[11px] opacity-85 truncate">
              {[customer.phone, customer.gstin].filter(Boolean).join(" · ") || "Customer Profile"}
            </p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="text-primary-foreground hover:bg-white/15 h-10 w-10 shrink-0"
            onClick={openEditParty}
            title="Edit customer details"
          >
            <Pencil className="h-4 w-4" />
          </Button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-4 space-y-4">
        {/* Contact Info & Quick Contact */}
        <section className="rounded-2xl border bg-card p-4 shadow-sm space-y-3">
          {(customer.address || customer.shippingAddress) && (
            <div className="flex items-start gap-2 text-xs text-muted-foreground">
              <MapPin className="h-4 w-4 mt-0.5 shrink-0 text-primary" />
              <div className="space-y-0.5">
                {customer.address && <p>{customer.address}</p>}
                {customer.shippingAddress && customer.shippingAddress !== customer.address && (
                  <p>Site: {customer.shippingAddress}</p>
                )}
              </div>
            </div>
          )}

          {/* 4-metric strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-xl bg-muted/70 p-2.5">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase">Billed (GST)</p>
              <p className="text-sm font-extrabold tabular-nums">{inr(customer.totalBilled)}</p>
            </div>
            <div className="rounded-xl bg-muted/70 p-2.5">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase">Ordered</p>
              <p className="text-sm font-extrabold tabular-nums">{inr(customer.totalOrdered)}</p>
            </div>
            <div className="rounded-xl bg-muted/70 p-2.5">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase">Received</p>
              <p className="text-sm font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
                {inr(customer.totalReceived)}
              </p>
            </div>
            <div className="rounded-xl bg-muted/70 p-2.5">
              <p className="text-[10px] font-semibold text-muted-foreground uppercase">Balance Due</p>
              <p className={`text-sm font-extrabold tabular-nums ${customer.totalBalance > 0 ? "text-destructive" : "text-emerald-700 dark:text-emerald-400"}`}>
                {inr(customer.totalBalance)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {buildCallHref(customer.phone) ? (
              <Button asChild variant="outline" className="h-10 text-xs font-bold">
                <a href={buildCallHref(customer.phone)!}>
                  <Phone className="mr-1.5 h-4 w-4 text-primary" /> Call
                </a>
              </Button>
            ) : (
              <Button variant="outline" className="h-10 text-xs font-bold" disabled>
                <Phone className="mr-1.5 h-4 w-4" /> Call
              </Button>
            )}
            {customer.phone ? (
              <Button asChild variant="outline" className="h-10 text-xs font-bold">
                <a
                  href={buildWhatsAppHref(customer.phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <MessageCircle className="mr-1.5 h-4 w-4 text-emerald-600" /> WhatsApp
                </a>
              </Button>
            ) : (
              <Button variant="outline" className="h-10 text-xs font-bold" disabled>
                <MessageCircle className="mr-1.5 h-4 w-4" /> WhatsApp
              </Button>
            )}
            <Button variant="outline" className="h-10 text-xs font-bold" onClick={shareSummary}>
              <Share2 className="mr-1.5 h-4 w-4" /> Ledger
            </Button>
          </div>
          {customer.totalBalance > 0 && (
            <Button
              className="w-full h-11 font-bold text-xs sm:text-sm bg-[hsl(142,70%,32%)] hover:bg-[hsl(142,70%,27%)] text-white"
              onClick={() => sendPaymentReminder()}
            >
              <MessageCircle className="mr-2 h-4 w-4" /> Send WhatsApp Payment Reminder ({inr(customer.totalBalance)})
            </Button>
          )}
        </section>

        {/* One-tap Actions */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <Button className="h-11 font-bold text-xs" onClick={openNewQuote}>
            <FilePlus2 className="mr-1.5 h-4 w-4" /> + Quotation
          </Button>
          <Button variant="secondary" className="h-11 font-bold text-xs" onClick={openNewBill}>
            <Receipt className="mr-1.5 h-4 w-4" /> + Tax Bill
          </Button>
          <Button variant="outline" className="h-11 font-bold text-xs bg-card" onClick={() => openPayDialog()}>
            <IndianRupee className="mr-1.5 h-4 w-4 text-emerald-600" /> + Payment
          </Button>
          <Button
            variant="outline"
            className="h-11 font-bold text-xs bg-card"
            onClick={() => navigate("/measurements")}
          >
            <Ruler className="mr-1.5 h-4 w-4" /> + Naap
          </Button>
        </section>

        {/* Tabs */}
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`shrink-0 h-9 px-3.5 rounded-full text-xs font-bold border transition-colors ${
                tab === t.id
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-foreground/80 border-border hover:bg-muted"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab Contents */}
        {tab === "timeline" && (
          <section className="rounded-2xl border bg-card p-4 shadow-sm">
            {customer.timeline.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">Abhi koi record nahi hai.</p>
            ) : (
              <div className="divide-y divide-border">
                {customer.timeline.map((item) => {
                  const meta = TIMELINE_META[item.type];
                  const Icon = meta.icon;
                  return (
                    <div key={item.id} className="py-3 first:pt-1 last:pb-1 flex items-center gap-3">
                      <span className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${meta.bg}`}>
                        <Icon className={`h-4 w-4 ${meta.fg}`} />
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold truncate">{item.title}</p>
                        <p className="text-xs text-muted-foreground truncate">
                          {formatDateIN(item.date)} · {item.subtitle}
                        </p>
                      </div>
                      {item.amount !== undefined && (
                        <span
                          className={`text-sm font-bold tabular-nums shrink-0 ${
                            item.type === "payment" ? "text-emerald-700 dark:text-emerald-400" : ""
                          }`}
                        >
                          {item.type === "payment" ? "+" : ""}
                          {inr(item.amount)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {tab === "quotes" && (
          <div className="space-y-3">
            {customer.quotations.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-8 rounded-2xl border bg-card">
                Is customer ka koi quotation nahi hai.
              </p>
            )}
            {customer.quotations.map((q) => {
              const callHref = buildCallHref(q.customerPhone || customer.phone);
              return (
                <div key={q.id} className="rounded-2xl border bg-card p-4 shadow-sm space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold">{q.quotationNo}</p>
                      <p className="text-xs text-muted-foreground">{formatDateIN(q.createdAt)}</p>
                      {q.followUpDate && (
                        <p className="text-[11px] font-semibold text-primary mt-0.5">
                          Follow-Up: {formatDateIN(q.followUpDate)}
                          {q.followUpStatus === "won" ? " (Won)" : q.followUpStatus === "lost" ? " (Closed)" : ""}
                        </p>
                      )}
                    </div>
                    <p className="text-base font-extrabold text-primary tabular-nums">
                      {inr(quotationDisplayTotal(q))}
                    </p>
                  </div>
                  {q.followUpNote && (
                    <p className="text-xs bg-muted/60 rounded-lg px-2.5 py-1.5 text-foreground/80">
                      {q.followUpNote}
                    </p>
                  )}
                  <div className="grid grid-cols-3 gap-2">
                    <Button size="sm" variant="outline" className="h-10 text-xs font-bold" onClick={() => void viewQuotationPdf(q)}>
                      <Eye className="mr-1 h-3.5 w-3.5" /> PDF
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-10 text-xs font-bold"
                      onClick={() => {
                        setActiveQuotationId(q.id);
                        navigate("/quote");
                      }}
                    >
                      <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button size="sm" className="h-10 text-xs font-bold" onClick={() => convertQuoteToBill(q)}>
                      <Receipt className="mr-1 h-3.5 w-3.5" /> To Bill
                    </Button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Button
                      size="sm"
                      className="h-9 text-xs font-bold bg-[hsl(142,70%,32%)] hover:bg-[hsl(142,70%,27%)] text-white"
                      onClick={() =>
                        window.open(
                          buildWhatsAppHref(q.customerPhone || customer.phone, buildQuotationFollowUpMessage(q)),
                          "_blank",
                          "noopener,noreferrer",
                        )
                      }
                    >
                      <MessageCircle className="mr-1 h-3.5 w-3.5" /> Follow-Up
                    </Button>
                    {callHref ? (
                      <Button asChild size="sm" variant="outline" className="h-9 text-xs font-bold">
                        <a href={callHref}>
                          <Phone className="mr-1 h-3.5 w-3.5 text-primary" /> Call
                        </a>
                      </Button>
                    ) : (
                      <Button size="sm" variant="outline" className="h-9 text-xs" disabled>
                        <Phone className="mr-1 h-3.5 w-3.5" /> Call
                      </Button>
                    )}
                    <Button size="sm" variant="secondary" className="h-9 text-xs font-bold" onClick={() => openFollowUp(q)}>
                      <CalendarClock className="mr-1 h-3.5 w-3.5" /> Remind
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === "bills" && (
          <div className="space-y-3">
            {customer.bills.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-8 rounded-2xl border bg-card">
                Is customer ka koi bill nahi hai.
              </p>
            )}
            {customer.bills.map((b) => {
              const t = calcBillTotals(b);
              const ewayRec = (b.docType || "tax_invoice") !== "proforma" && isEwayRecommended(b);
              return (
                <div key={b.id} className="rounded-2xl border bg-card p-4 shadow-sm space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold">
                        {docLabel(b.docType)} #{b.billNo}
                      </p>
                      <p className="text-xs text-muted-foreground">{formatDateIN(b.billDate)}</p>
                      {ewayRec && (
                        <span className="inline-flex items-center gap-1 mt-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                          <Truck className="h-3 w-3" /> E-Way ₹50k+
                        </span>
                      )}
                    </div>
                    <p className="text-base font-extrabold text-primary tabular-nums">{inr(t.grandTotal)}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Button size="sm" variant="outline" className="h-10 text-xs font-bold" onClick={() => viewBillPdf(b)}>
                      <Eye className="mr-1 h-3.5 w-3.5" /> PDF
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-10 text-xs font-bold"
                      onClick={() => navigate(`/billing/${b.id}`)}
                    >
                      <Pencil className="mr-1 h-3.5 w-3.5" /> Edit
                    </Button>
                    {(b.docType || "tax_invoice") !== "proforma" && (
                      <Button size="sm" variant="secondary" className="h-10 text-xs font-bold" onClick={() => setEwayBill(b)}>
                        <Truck className="mr-1 h-3.5 w-3.5" /> E-Way
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === "orders" && (
          <div className="space-y-3">
            {customer.orders.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-8 rounded-2xl border bg-card">
                Abhi koi confirmed order nahi hai.
              </p>
            )}
            {customer.orders.map((o) => {
              const rec = totalReceived(o);
              const bal = balanceOf(o);
              return (
                <div key={o.id} className="rounded-2xl border bg-card p-4 shadow-sm space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-extrabold text-primary">{o.orderNo}</p>
                      <p className="text-xs text-muted-foreground">
                        {o.quotationNo ? `${o.quotationNo} · ` : ""}
                        {formatDateIN(o.createdAt)}
                        {o.fittingDate ? ` · Fitting ${formatDateIN(o.fittingDate)}` : ""}
                      </p>
                    </div>
                    <Select value={o.status} onValueChange={(v) => changeOrderStatus(o, v as OrderStatus)}>
                      <SelectTrigger className="h-9 w-32 text-xs font-bold">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(STATUS_LABELS) as OrderStatus[]).map((st) => (
                          <SelectItem key={st} value={st} className="text-xs">
                            {STATUS_LABELS[st]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center bg-muted/60 rounded-xl p-2.5">
                    <div>
                      <p className="text-[10px] text-muted-foreground font-semibold">Total</p>
                      <p className="text-sm font-bold tabular-nums">{inr(o.totalAmount)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground font-semibold">Received</p>
                      <p className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{inr(rec)}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-muted-foreground font-semibold">Balance</p>
                      <p className={`text-sm font-bold tabular-nums ${bal > 0 ? "text-destructive" : "text-emerald-700"}`}>
                        {inr(bal)}
                      </p>
                    </div>
                  </div>
                  {o.payments.length > 0 && (
                    <div className="space-y-1">
                      {o.payments.map((p, idx) => (
                        <div key={p.id} className="flex justify-between text-xs text-muted-foreground">
                          <span>
                            {idx + 1}. {formatDateIN(p.date)}
                            {p.note ? ` · ${p.note}` : ""}
                          </span>
                          <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                            +{inr(p.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <Button size="sm" className="h-10 font-bold text-xs" onClick={() => openPayDialog(o.id)}>
                      <IndianRupee className="mr-1 h-3.5 w-3.5" /> Add Payment
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-10 font-bold text-xs"
                      onClick={() => {
                        const phone = customer.phone.length === 10 ? `91${customer.phone}` : "";
                        window.open(`https://wa.me/${phone}?text=${encodeURIComponent(orderText(o))}`, "_blank");
                      }}
                    >
                      <Share2 className="mr-1 h-3.5 w-3.5" /> Share Receipt
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === "naap" && (
          <div className="space-y-3">
            {customer.measurements.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-8 rounded-2xl border bg-card">
                Is customer se linked koi site measurement nahi mila.
              </p>
            )}
            {customer.measurements.map((s) => (
              <div key={s.id} className="rounded-2xl border bg-card p-4 shadow-sm flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold truncate">
                    {s.siteNo || "Measurement"} — {s.siteName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateIN(s.date)} · {s.rows.length} shutter{s.rows.length === 1 ? "" : "s"} · Gear: {s.gearSide}
                  </p>
                </div>
                <Button size="sm" variant="outline" className="h-9 text-xs font-bold" onClick={() => navigate("/measurements")}>
                  Open
                </Button>
              </div>
            ))}
          </div>
        )}
      </main>

      {/* Record Payment Dialog */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent className="max-w-[92vw] sm:max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-extrabold">Record Payment</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {customer.orders.length > 1 && (
              <div>
                <Label className="text-xs font-bold">Select Order</Label>
                <Select value={payOrderId} onValueChange={setPayOrderId}>
                  <SelectTrigger className="h-11 mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {customer.orders.map((o) => (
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
                placeholder="e.g. 25000"
                className="h-12 text-lg mt-1"
                value={payAmt}
                onChange={(e) => setPayAmt(e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs font-bold">Note (optional)</Label>
              <Input
                placeholder="e.g. UPI / Cash / Cheque"
                className="h-11 mt-1"
                value={payNote}
                onChange={(e) => setPayNote(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter className="flex-row gap-2 pt-2">
            <Button variant="outline" className="flex-1 h-11" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button className="flex-1 h-11 font-bold" onClick={submitPayment}>
              Save Payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Party Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-[94vw] sm:max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-extrabold">Edit Customer Details</DialogTitle>
          </DialogHeader>
          {partyDraft && (
            <div className="space-y-3">
              <div>
                <Label className="text-xs font-bold">Name</Label>
                <Input
                  className="h-11 mt-1"
                  value={partyDraft.name}
                  onChange={(e) => setPartyDraft({ ...partyDraft, name: e.target.value })}
                />
              </div>
              <div>
                <Label className="text-xs font-bold">Phone</Label>
                <Input
                  className="h-11 mt-1"
                  inputMode="numeric"
                  maxLength={10}
                  value={partyDraft.phone || ""}
                  onChange={(e) =>
                    setPartyDraft({ ...partyDraft, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })
                  }
                />
              </div>
              <div>
                <Label className="text-xs font-bold">GSTIN</Label>
                <Input
                  className="h-11 mt-1 uppercase"
                  maxLength={15}
                  value={partyDraft.gstin}
                  onChange={(e) =>
                    setPartyDraft({
                      ...partyDraft,
                      gstin: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""),
                    })
                  }
                />
              </div>
              <div>
                <Label className="text-xs font-bold">Billing Address</Label>
                <Textarea
                  className="min-h-[65px] mt-1"
                  value={partyDraft.address || ""}
                  onChange={(e) => setPartyDraft({ ...partyDraft, address: e.target.value })}
                />
              </div>
              <div>
                <Label className="text-xs font-bold">Site / Shipping Address</Label>
                <Textarea
                  className="min-h-[65px] mt-1"
                  value={partyDraft.shippingAddress || ""}
                  onChange={(e) => setPartyDraft({ ...partyDraft, shippingAddress: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter className="flex-row gap-2 pt-2">
            <Button variant="outline" className="flex-1 h-11" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button className="flex-1 h-11 font-bold" onClick={saveEditParty}>
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EwayBillDialog bill={ewayBill} open={!!ewayBill} onOpenChange={(o) => !o && setEwayBill(null)} />

      <Dialog open={!!fuQuote} onOpenChange={(o) => !o && setFuQuote(null)}>
        <DialogContent className="max-w-[92vw] sm:max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-extrabold">Quotation Follow-Up Reminder</DialogTitle>
          </DialogHeader>
          {fuQuote && (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                <b>{customer.name}</b> · {fuQuote.quotationNo}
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
                <Input type="date" className="h-11 mt-1" value={fuDate} onChange={(e) => setFuDate(e.target.value)} />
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
                <Textarea className="min-h-[65px] mt-1" placeholder="e.g. Call after 5pm" value={fuNote} onChange={(e) => setFuNote(e.target.value)} />
              </div>
            </div>
          )}
          <DialogFooter className="flex-row gap-2 pt-2">
            <Button variant="outline" className="flex-1 h-11" onClick={() => setFuQuote(null)}>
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
