import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCloudRefresh } from "@/hooks/use-cloud-refresh";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ArrowLeft, Plus, Receipt, Trash2, Download, Share2, Search, RotateCcw, ShieldAlert, Eye, Percent, Truck } from "lucide-react";
import {
  loadBills,
  deleteBill,
  convertToTaxInvoice,

  loadTrash,
  restoreBill,
  purgeBill,
  DELETE_PASSWORD,
  calcBillTotals,
  docLabel,
  DOC_TYPES,
  type DocType,
  type Bill,
} from "@/lib/billing";
import { downloadBillPdf, shareBillPdf, viewBillPdf, shareBillsPdf } from "@/lib/bill-pdf";
import { isEwayRecommended } from "@/lib/eway-bill";
import { monthKey, monthLabel } from "@/lib/purchases";
import { formatDateIN } from "@/lib/utils";
import PartyPicker from "@/components/PartyPicker";
import EwayBillDialog from "@/components/EwayBillDialog";
import { newBill, saveBill } from "@/lib/billing";

type PendingAction = { type: "trash" | "purge"; id: string; label: string } | null;

export default function BillingPage() {
  const navigate = useNavigate();
  const [bills, setBills] = useState<Bill[]>(() => loadBills());
  const [trash, setTrash] = useState(() => loadTrash());
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<DocType | "bin">("tax_invoice");
  const [pending, setPending] = useState<PendingAction>(null);
  const [pwd, setPwd] = useState("");
  const [ewayBill, setEwayBill] = useState<Bill | null>(null);
  useCloudRefresh(() => { setBills(loadBills()); setTrash(loadTrash()); });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list =
      tab === "bin" ? trash : bills.filter((b) => (b.docType || "tax_invoice") === tab);
    if (!q) return list;
    return list.filter((b) =>
      [b.billNo, b.partyName, b.partyGstin, b.partyPhone]
        .filter(Boolean)
        .some((v) => v!.toLowerCase().includes(q)),
    );
  }, [bills, trash, query, tab]);

  const monthGroups = useMemo(() => {
    const map = new Map<
      string,
      { key: string; label: string; items: Bill[]; total: number; taxable: number; gst: number }
    >();
    for (const b of filtered) {
      const key = monthKey(b.billDate || b.createdAt);
      const label = key === "unknown" ? "Other" : monthLabel(key);
      if (!map.has(key)) map.set(key, { key, label, items: [], total: 0, taxable: 0, gst: 0 });
      const g = map.get(key)!;
      const t = calcBillTotals(b);
      g.items.push(b);
      g.total += t.grandTotal;
      g.taxable += t.taxable;
      g.gst += t.gstTotal;
    }
    return [...map.values()].sort((a, b) => (a.key < b.key ? 1 : -1));
  }, [filtered]);

  const shareMonth = async (label: string, items: Bill[]) => {
    try {
      toast.info(`${items.length} bill PDF ban rahe hain...`);
      await shareBillsPdf(items, label);
    } catch {
      toast.error("Share nahi ho paya");
    }
  };

  const askDelete = (type: "trash" | "purge", id: string, label: string) => {
    setPwd("");
    setPending({ type, id, label });
  };

  const confirmDelete = () => {
    if (!pending) return;
    if (pwd.trim() !== DELETE_PASSWORD) {
      toast.error("Galat password");
      return;
    }
    if (pending.type === "trash") {
      deleteBill(pending.id);
      toast.success("Bill Recycle Bin mein chala gaya");
    } else {
      purgeBill(pending.id);
      toast.success("Bill hamesha ke liye delete ho gaya");
    }
    setBills(loadBills());
    setTrash(loadTrash());
    setPending(null);
    setPwd("");
  };

  const convertNow = (b: Bill) => {
    const created = convertToTaxInvoice(b.id);
    if (!created) return toast.error("Convert nahi ho paya");
    setBills(loadBills());
    setTrash(loadTrash());
    setTab("tax_invoice");
    toast.success(`Tax Invoice No. ${created.billNo} ban gaya`);
    navigate(`/billing/${created.id}`);
  };

  const restore = (id: string) => {
    restoreBill(id);
    setBills(loadBills());
    setTrash(loadTrash());
    toast.success("Bill restore ho gaya");
  };


  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-10 bg-primary text-primary-foreground px-4 py-3 flex items-center gap-3">
        <Button variant="ghost" size="icon" className="text-primary-foreground h-11 w-11" onClick={() => navigate("/")}>
          <ArrowLeft className="h-6 w-6" />
        </Button>
        <div className="flex-1">
          <h1 className="text-lg font-extrabold">Billing</h1>
          <p className="text-xs opacity-80">Invoice · Proforma · Challan</p>
        </div>
        <Receipt className="h-6 w-6" />
      </header>

      <main className="px-4 py-4 space-y-4">
        <Button
          className="w-full h-14 text-base font-bold"
          onClick={() => {
            const docType: DocType = tab === "bin" ? "tax_invoice" : tab;
            navigate(`/billing/new?type=${docType}`);
          }}
        >
          <Plus className="mr-2 h-5 w-5" /> Create New {tab === "bin" ? "Bill" : DOC_TYPES.find((d) => d.id === tab)!.short}
        </Button>

        <PartyPicker
          label="Parties (Add / Manage)"
          onSelect={(p) => {
            const b = {
              ...newBill(tab === "bin" ? "tax_invoice" : tab),
              partyName: p.name,
              partyGstin: p.gstin || "",
              partyPhone: p.phone || "",
              partyAddress: p.address || "",
              shippingAddress: p.shippingAddress || "",
              placeOfSupply: p.state || "Punjab",
            };
            saveBill(b);
            navigate(`/billing/${b.id}`);
          }}
        />

        <div className="grid grid-cols-3 gap-2">
          {DOC_TYPES.map((d) => (
            <Button
              key={d.id}
              variant={tab === d.id ? "default" : "outline"}
              className="h-12 text-xs font-bold"
              onClick={() => setTab(d.id)}
            >
              {d.short} ({bills.filter((b) => (b.docType || "tax_invoice") === d.id).length})
            </Button>
          ))}
        </div>
        <Button
          variant={tab === "bin" ? "default" : "outline"}
          className="w-full h-12 font-semibold"
          onClick={() => setTab("bin")}
        >
          <Trash2 className="mr-2 h-4 w-4" /> Recycle Bin ({trash.length})
        </Button>
        <Button variant="outline" className="w-full h-12 font-semibold" onClick={() => navigate("/gst")}>
          <Percent className="mr-2 h-4 w-4" /> GST Summary (Sale · Purchase · Net)
        </Button>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
          <Input
            className="h-14 pl-11 text-base"
            placeholder="Search bill no, party or GSTIN"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {filtered.length === 0 && (
          <p className="text-center text-muted-foreground py-12 text-base">
            {tab === "bin" ? "Recycle Bin khaali hai." : "No documents yet."}
          </p>
        )}

        {monthGroups.map((g) => (
          <section key={g.key} className="space-y-3">
            <div className="rounded-2xl bg-secondary px-4 py-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-base font-extrabold truncate">{g.label}</p>
                  <p className="text-xs text-muted-foreground">
                    {g.items.length} bill{g.items.length > 1 ? "s" : ""} · ₹{Math.round(g.total).toLocaleString("en-IN")}
                  </p>
                  <p className="text-xs font-semibold">
                    Sale ₹{Math.round(g.taxable).toLocaleString("en-IN")} · GST ₹
                    {Math.round(g.gst).toLocaleString("en-IN")}
                  </p>
                </div>
              </div>
              {tab !== "bin" && (
                <Button className="w-full h-12 font-bold" onClick={() => shareMonth(g.label, g.items)}>
                  <Share2 className="mr-2 h-5 w-5" /> Share {g.label} bills
                </Button>
              )}
            </div>

            {g.items.map((b) => {
              const t = calcBillTotals(b);
              const deletedAt = (b as any).deletedAt as string | undefined;
              return (
                <div key={b.id} className="rounded-2xl border bg-card p-4 space-y-2">
                  <div
                    className="flex items-start justify-between gap-2"
                    onClick={() => tab !== "bin" && navigate(`/billing/${b.id}`)}
                  >
                    <div className="min-w-0">
                      <p className="text-base font-extrabold truncate">{b.partyName || "Unnamed party"}</p>
                      <p className="text-sm text-muted-foreground">
                        {docLabel(b.docType)} · {b.billNo} · {formatDateIN(b.billDate)}
                      </p>
                      {tab === "bin" && deletedAt && (
                        <p className="text-xs text-destructive">
                          Deleted: {formatDateIN(deletedAt)}
                        </p>
                      )}
                      {tab !== "bin" && b.partyGstin && (
                        <p className="text-xs text-muted-foreground">{b.partyGstin}</p>
                      )}
                      {tab !== "bin" && (b.docType || "tax_invoice") !== "proforma" && isEwayRecommended(b) && (
                        <span className="inline-flex items-center gap-1 mt-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                          <Truck className="h-3 w-3" /> E-Way ₹50k+
                        </span>
                      )}
                    </div>
                    <p className="text-lg font-extrabold text-primary shrink-0">
                      ₹{t.grandTotal.toLocaleString("en-IN")}
                    </p>
                  </div>

                  {tab !== "bin" ? (
                    <div className="space-y-2 pt-1">
                      <Button className="w-full h-12 font-bold" onClick={() => viewBillPdf(b)}>
                        <Eye className="mr-2 h-5 w-5" /> View
                      </Button>
                      {(b.docType || "tax_invoice") !== "proforma" && (
                        <Button
                          variant="outline"
                          className={
                            isEwayRecommended(b)
                              ? "w-full h-12 font-bold border-amber-500/70 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/60"
                              : "w-full h-12 font-bold"
                          }
                          onClick={() => setEwayBill(b)}
                        >
                          <Truck className="mr-2 h-5 w-5" /> E-Way Bill
                        </Button>
                      )}
                      {(b.docType || "tax_invoice") === "proforma" && (
                        <Button
                          variant="secondary"
                          className="w-full h-12 font-bold"
                          onClick={() => convertNow(b)}
                        >
                          <Receipt className="mr-2 h-5 w-5" /> Convert to Tax Invoice
                        </Button>
                      )}

                      <div className="flex gap-2">
                        <Button variant="outline" className="flex-1 h-12 font-semibold" onClick={() => navigate(`/billing/${b.id}`)}>
                          Edit
                        </Button>
                        <Button variant="outline" size="icon" className="h-12 w-12" onClick={() => downloadBillPdf(b)}>
                          <Download className="h-5 w-5" />
                        </Button>
                        <Button variant="outline" size="icon" className="h-12 w-12" onClick={() => shareBillPdf(b)}>
                          <Share2 className="h-5 w-5" />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-12 w-12"
                          onClick={() => askDelete("trash", b.id, `${docLabel(b.docType)} ${b.billNo}`)}
                        >
                          <Trash2 className="h-5 w-5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2 pt-1">
                      <Button variant="outline" className="flex-1 h-12 font-semibold" onClick={() => restore(b.id)}>
                        <RotateCcw className="mr-2 h-4 w-4" /> Restore
                      </Button>
                      <Button
                        variant="outline"
                        className="flex-1 h-12 font-semibold text-destructive"
                        onClick={() => askDelete("purge", b.id, `${docLabel(b.docType)} ${b.billNo}`)}
                      >
                        <Trash2 className="mr-2 h-4 w-4" /> Delete forever
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        ))}
      </main>

      <Dialog open={!!pending} onOpenChange={(o) => !o && setPending(null)}>
        <DialogContent className="max-w-[92vw] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-5 w-5 text-destructive" />
              {pending?.type === "purge" ? "Permanent delete" : "Delete bill"}
            </DialogTitle>
            <DialogDescription className="text-sm">
              {pending?.label} —{" "}
              {pending?.type === "purge"
                ? "yeh bill hamesha ke liye delete ho jayega."
                : "bill Recycle Bin mein chala jayega."}{" "}
              Password daalo (1 se 6 tak ginti).
            </DialogDescription>
          </DialogHeader>
          <Input
            className="h-14 text-base tracking-widest text-center"
            inputMode="numeric"
            type="password"
            placeholder="••••••"
            value={pwd}
            onChange={(e) => setPwd(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && confirmDelete()}
          />
          <DialogFooter className="flex-row gap-2">
            <Button variant="outline" className="flex-1 h-12" onClick={() => setPending(null)}>
              Cancel
            </Button>
            <Button variant="destructive" className="flex-1 h-12 font-bold" onClick={confirmDelete}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <EwayBillDialog bill={ewayBill} open={!!ewayBill} onOpenChange={(o) => !o && setEwayBill(null)} />
    </div>
  );
}
