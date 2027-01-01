import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useCloudRefresh } from "@/hooks/use-cloud-refresh";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { loadAllQuotations, deleteQuotation, setActiveQuotationId, SavedQuotation } from "@/lib/quotations";
import { PRODUCT_LIST, getProductConfig } from "@/lib/products";
import { ArrowLeft, Trash2, Edit, FileText, Phone, MessageCircle, Search, X, Receipt, Eye, ShieldAlert, CalendarClock } from "lucide-react";
import { billFromQuotation, saveBill, DOC_TYPES, BILL_ACCESS_PASSWORD, DELETE_PASSWORD, type DocType } from "@/lib/billing";
import { calcCustomItemsGstTotal, calcShutter, calcShutterGstLineTotal, getShutterCount } from "@/lib/calculation";
import { createAreaPricingItem, emptyAreaPricing, isAreaPricedProduct } from "@/lib/area-pricing";
import { loadSettings } from "@/lib/settings";
import { generatePdf } from "@/lib/pdf";
import { addDaysIST, formatDateIN, parseMoney } from "@/lib/utils";
import { buildQuotationFollowUpMessage, buildWhatsAppHref, daysUntilIST, updateQuotationFollowUp } from "@/lib/crm";
import { toast } from "sonner";
import { COMPANY } from "@/lib/constants";

export default function SavedQuotations() {
  const navigate = useNavigate();
  const [quotations, setQuotations] = useState<SavedQuotation[]>(loadAllQuotations);
  const [search, setSearch] = useState("");
  const [pending, setPending] = useState<{ q: SavedQuotation; docType: DocType } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<SavedQuotation | null>(null);
  const [delPwd, setDelPwd] = useState("");
  const [pwd, setPwd] = useState("");
  const [fuQuote, setFuQuote] = useState<SavedQuotation | null>(null);
  const [fuDate, setFuDate] = useState("");
  const [fuNote, setFuNote] = useState("");
  useCloudRefresh(() => setQuotations(loadAllQuotations()));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return quotations;
    return quotations.filter((x) => {
      const no = (x.quotationNo || "").toLowerCase();
      const name = (x.customerName || "").toLowerCase();
      const phone = (x.customerPhone || "").toLowerCase();
      return no.includes(q) || no.endsWith(q) || name.includes(q) || phone.includes(q);
    });
  }, [quotations, search]);

  const askDelete = (q: SavedQuotation) => {
    setDelPwd("");
    setPendingDelete(q);
  };

  const confirmDeleteQuotation = () => {
    if (!pendingDelete) return;
    if (delPwd.trim() !== DELETE_PASSWORD) {
      toast.error("Galat password");
      return;
    }
    deleteQuotation(pendingDelete.id);
    setQuotations(loadAllQuotations());
    setPendingDelete(null);
    setDelPwd("");
    toast.success("Quotation delete ho gaya");
  };

  const askConvert = (q: SavedQuotation, docType: DocType) => {
    setPwd("");
    setPending({ q, docType });
  };

  const confirmConvert = () => {
    if (!pending) return;
    if (pwd.trim() !== BILL_ACCESS_PASSWORD) {
      toast.error("Galat password");
      return;
    }
    const bill = billFromQuotation(pending.q, pending.docType);
    saveBill(bill);
    toast.success(`${DOC_TYPES.find((d) => d.id === pending.docType)!.label} No. ${bill.billNo} created`);
    setPending(null);
    setPwd("");
    navigate(`/billing/${bill.id}`);
  };

  const handleView = async (q: SavedQuotation) => {
    try {
      const settings = q.settingsSnapshot ?? loadSettings();
      const cfg = getProductConfig(q.productType ?? settings.defaultProduct);
      const shutters = q.shutters || [];
      const calcs = cfg.hasShutterCalc ? shutters.map((s) => calcShutter(s, settings)) : [];
      const photos = cfg.hasShutterCalc ? shutters.flatMap((s) => s.photos || []) : [];
      const areaItem = q.productType && isAreaPricedProduct(q.productType)
        ? createAreaPricingItem(q.productType, q.areaPricingByProduct?.[q.productType] ?? emptyAreaPricing())
        : null;
      const quoteItems = [...(q.customItems || []), ...(areaItem ? [areaItem] : [])];
      const gstShutter = calcs.reduce((t, c) => t + calcShutterGstLineTotal(c.subtotal, c.input), 0);
      const gstCustom = calcCustomItemsGstTotal(quoteItems);
      const gstTotal = Math.round(gstShutter + gstCustom);
      const parsedNet = parseMoney(q.netAfterDiscountStr);
      const blob = await generatePdf(
        q.customerName, q.customerPhone || "", q.quotationNo,
        formatDateIN(q.createdAt),
        calcs, settings, photos, quoteItems, cfg.label,
        q.customDetails?.trim() ? q.customDetails : cfg.additionalDetails, settings.upiId, q.grandTotal, undefined,
        q.billingAddress, q.siteAddress, q.customPaymentTerms ?? settings.paymentTerms, gstTotal,
        parsedNet > 0 ? parsedNet : undefined, q.discountNote,
      );
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      toast.error("PDF nahi ban paya");
    }
  };

  const handleEdit = (id: string) => {
    setActiveQuotationId(id);
    navigate("/quote");
  };

  return (
    <div className="min-h-screen bg-background pb-8">
      <div className="bg-primary text-primary-foreground px-4 py-5 flex items-center gap-3 sticky top-0 z-10">
        <Button variant="ghost" size="icon" className="text-primary-foreground" onClick={() => navigate("/")}>
          <ArrowLeft className="h-6 w-6" />
        </Button>
        <div>
          <h1 className="text-xl font-extrabold tracking-tight">Saved Quotations</h1>
          <p className="text-xs opacity-80">{COMPANY.name}</p>
        </div>
      </div>

      <div className="max-w-lg md:max-w-3xl lg:max-w-5xl mx-auto px-4 mt-4 space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by quotation no (last 4), name, phone"
            className="pl-9 pr-9 h-11"
          />
          {search && (
            <button
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted-foreground"
              aria-label="Clear"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {filtered.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <FileText className="h-12 w-12 mx-auto mb-3 opacity-40" />
            <p className="font-medium">{search ? "No matching quotations" : "No saved quotations yet"}</p>
            {!search && <p className="text-sm mt-1">Quotations are auto-saved as you create them.</p>}
          </div>
        ) : (
          filtered.map((q) => {
            const pCfg = getProductConfig(q.productType ?? "rolling_shutter");
            const shutterCount = (q.shutters || []).reduce((total, shutter) => total + getShutterCount(shutter), 0);
            const displayTotal = parseMoney(q.netAfterDiscountStr) > 0 ? parseMoney(q.netAfterDiscountStr) : q.grandTotal;
            return (
            <div key={q.id} className="rounded-xl border bg-card p-4 space-y-3">
              <div className="flex items-start justify-between">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-foreground truncate">
                    {q.customerName || "No Name"}
                  </p>
                  {q.customerPhone && (
                    <p className="text-sm text-muted-foreground">📞 {q.customerPhone}</p>
                  )}
                  <p className="text-xs text-muted-foreground">
                    {q.quotationNo}
                    {q.productType && ` · ${PRODUCT_LIST.find(p => p.id === q.productType)?.label || q.productType}`}
                  </p>
                </div>
                <p className="text-sm font-bold text-primary whitespace-nowrap ml-2">
                  ₹{displayTotal.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {formatDateIN(q.createdAt)}{pCfg.hasShutterCalc ? ` · ${shutterCount} shutter${shutterCount !== 1 ? "s" : ""}` : ""}
                </p>
                {q.followUpDate && (q.followUpStatus || "pending") === "pending" && (() => {
                  const d = daysUntilIST(q.followUpDate);
                  const overdue = d !== null && d < 0;
                  const today = d === 0;
                  return (
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${overdue ? "bg-destructive/15 text-destructive" : today ? "bg-amber-100 text-amber-900" : "bg-blue-100 text-blue-800"}`}>
                      {overdue ? `${Math.abs(d!)}d overdue` : today ? "Follow-up TODAY" : `Remind ${formatDateIN(q.followUpDate)}`}
                    </span>
                  );
                })()}
              </div>
              {q.followUpNote && (
                <p className="text-xs bg-muted/60 rounded-lg px-2.5 py-1.5 text-foreground/80">
                  {q.followUpNote}
                </p>
              )}

              <Button className="w-full h-12 font-bold" onClick={() => handleView(q)}>
                <Eye className="mr-2 h-5 w-5" /> View Quotation
              </Button>

              <div className="flex flex-wrap gap-1.5">
                {q.customerPhone && q.customerPhone.length === 10 && (
                  <a
                    href={`tel:+91${q.customerPhone}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[hsl(142,70%,40%)] text-white text-xs font-bold"
                  >
                    <Phone className="h-3.5 w-3.5" /> Call
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    window.open(buildWhatsAppHref(q.customerPhone, buildQuotationFollowUpMessage(q)), "_blank", "noopener,noreferrer");
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[hsl(142,70%,30%)] text-white text-xs font-bold"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> Follow-Up WA
                </button>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8 text-xs font-bold"
                  onClick={() => {
                    setFuQuote(q);
                    setFuDate(q.followUpDate || addDaysIST(1));
                    setFuNote(q.followUpNote || "");
                  }}
                >
                  <CalendarClock className="h-3.5 w-3.5 mr-1 text-primary" /> Remind
                </Button>
                <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => handleEdit(q.id)}>
                  <Edit className="h-3.5 w-3.5 mr-1" /> Edit
                </Button>
                {DOC_TYPES.map((d) => (
                  <Button
                    key={d.id}
                    variant="secondary"
                    size="sm"
                    className="h-8 text-xs font-bold"
                    onClick={() => askConvert(q, d.id)}
                  >
                    <Receipt className="h-3.5 w-3.5 mr-1" /> {d.short}
                  </Button>
                ))}
                <Button variant="ghost" size="sm" className="h-8 text-xs text-destructive" onClick={() => askDelete(q)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
            );
          })
        )}
      </div>

      <Dialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <DialogContent className="max-w-[92vw] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-5 w-5 text-destructive" />
              Bill banane ke liye password
            </DialogTitle>
            <DialogDescription className="text-sm">
              {pending && `${DOC_TYPES.find((d) => d.id === pending.docType)!.label} — ${pending.q.quotationNo}`}
              {" "}— password daalo (1 se 6 tak ginti).
            </DialogDescription>
          </DialogHeader>
          <Input
            className="h-14 text-base tracking-widest text-center"
            inputMode="numeric"
            type="password"
            placeholder="••••••"
            value={pwd}
            onChange={(e) => setPwd(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && confirmConvert()}
          />
          <DialogFooter className="flex-row gap-2">
            <Button variant="outline" className="flex-1 h-12" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button className="flex-1 h-12 font-bold" onClick={confirmConvert}>
              Create
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!pendingDelete} onOpenChange={(o) => !o && setPendingDelete(null)}>
        <DialogContent className="max-w-[92vw] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-5 w-5 text-destructive" />
              Quotation delete
            </DialogTitle>
            <DialogDescription className="text-sm">
              {pendingDelete?.quotationNo} — password daalo (1 se 6 tak ginti).
            </DialogDescription>
          </DialogHeader>
          <Input
            className="h-14 text-base tracking-widest text-center"
            inputMode="numeric"
            type="password"
            placeholder="••••••"
            value={delPwd}
            onChange={(e) => setDelPwd(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && confirmDeleteQuotation()}
          />
          <DialogFooter className="flex-row gap-2">
            <Button variant="outline" className="flex-1 h-12" onClick={() => setPendingDelete(null)}>
              Cancel
            </Button>
            <Button variant="destructive" className="flex-1 h-12 font-bold" onClick={confirmDeleteQuotation}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!fuQuote} onOpenChange={(o) => !o && setFuQuote(null)}>
        <DialogContent className="max-w-[92vw] sm:max-w-sm rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-extrabold">Quotation Follow-Up Reminder</DialogTitle>
            <DialogDescription className="text-xs">
              {fuQuote ? `${fuQuote.customerName || "Customer"} · ${fuQuote.quotationNo}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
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
            <Input type="date" className="h-11" value={fuDate} onChange={(e) => setFuDate(e.target.value)} />
            <Input
              className="h-11"
              placeholder="Note (e.g. Call after 5pm)"
              value={fuNote}
              onChange={(e) => setFuNote(e.target.value)}
            />
          </div>
          <DialogFooter className="flex-row gap-2">
            <Button variant="outline" className="flex-1 h-11" onClick={() => setFuQuote(null)}>
              Cancel
            </Button>
            <Button
              className="flex-1 h-11 font-bold"
              onClick={() => {
                if (!fuQuote) return;
                updateQuotationFollowUp(fuQuote.id, {
                  followUpDate: fuDate,
                  followUpNote: fuNote,
                  followUpStatus: "pending",
                });
                setQuotations(loadAllQuotations());
                setFuQuote(null);
                toast.success("Follow-up reminder save ho gaya!");
              }}
            >
              Save Reminder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
