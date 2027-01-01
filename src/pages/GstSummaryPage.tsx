import { useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCloudRefresh } from "@/hooks/use-cloud-refresh";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { ArrowLeft, Upload, Trash2, Plus, Loader2, Percent, Eye, ImagePlus } from "lucide-react";
import { loadBills, calcBillTotals } from "@/lib/billing";
import {
  PurchaseBill, loadPurchases, savePurchase, deletePurchase, newPurchase,
  monthKey, monthLabel, inr, PURCHASE_DELETE_CODE, calculateGstCarryForward,
  findDuplicatePurchase, GstMonthAmounts, GstMonthBalance,
} from "@/lib/purchases";
import { supabase } from "@/integrations/supabase/client";
import { formatDateIN, parseMoney, todayIST } from "@/lib/utils";

export default function GstSummaryPage() {
  const navigate = useNavigate();
  const [purchases, setPurchases] = useState<PurchaseBill[]>(() => loadPurchases());
  const [scanning, setScanning] = useState(false);
  const [edit, setEdit] = useState<PurchaseBill | null>(null);
  const [delId, setDelId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [viewPhoto, setViewPhoto] = useState<string | null>(null);
  const [scanQueue, setScanQueue] = useState<PurchaseBill[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const editPhotoRef = useRef<HTMLInputElement>(null);

  const refresh = () => setPurchases(loadPurchases());
  useCloudRefresh(refresh);

  const rows = useMemo<GstMonthBalance[]>(() => {
    const map = new Map<string, GstMonthAmounts>();
    const get = (k: string) => {
      const existing = map.get(k);
      if (existing) return existing;
      const created = { key: k, saleTaxable: 0, saleGst: 0, purchaseTaxable: 0, purchaseGst: 0 };
      map.set(k, created);
      return created;
    };
    for (const b of loadBills()) {
      if ((b.docType || "tax_invoice") !== "tax_invoice") continue;
      const t = calcBillTotals(b);
      const r = get(monthKey(b.billDate || b.createdAt));
      r.saleTaxable += t.taxable;
      r.saleGst += t.gstTotal;
    }
    for (const p of purchases) {
      const r = get(monthKey(p.billDate));
      r.purchaseTaxable += p.taxable || 0;
      r.purchaseGst += p.gst || 0;
    }
    return calculateGstCarryForward([...map.values()]).sort((a, b) => b.key.localeCompare(a.key));
  }, [purchases]);

  const grand = useMemo(
    () =>
      rows.reduce(
        (t, r) => ({
          saleTaxable: t.saleTaxable + r.saleTaxable,
          saleGst: t.saleGst + r.saleGst,
          purchaseTaxable: t.purchaseTaxable + r.purchaseTaxable,
          purchaseGst: t.purchaseGst + r.purchaseGst,
        }),
        { saleTaxable: 0, saleGst: 0, purchaseTaxable: 0, purchaseGst: 0 },
      ),
    [rows],
  );

  const compressImage = (file: File): Promise<string> =>
    new Promise((resolve) => {
      const fr = new FileReader();
      fr.onload = () => {
        const img = new Image();
        img.onload = () => {
          const max = 1200;
          const scale = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement("canvas");
          c.width = Math.round(img.width * scale);
          c.height = Math.round(img.height * scale);
          c.getContext("2d")?.drawImage(img, 0, 0, c.width, c.height);
          resolve(c.toDataURL("image/jpeg", 0.7));
        };
        img.onerror = () => resolve(String(fr.result));
        img.src = String(fr.result);
      };
      fr.onerror = () => resolve("");
      fr.readAsDataURL(file);
    });

  const scanFile = async (file: File): Promise<PurchaseBill> => {
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(String(fr.result).split(",")[1] || "");
        fr.onerror = reject;
        fr.readAsDataURL(file);
      });
      const photoData = file.type.includes("pdf") ? undefined : await compressImage(file);
      const { data, error } = await supabase.functions.invoke("scan-purchase-bill", {
        body: { fileData: base64, mimeType: file.type },
      });
      if (error) throw error;
      if ((data as any)?.error) throw new Error((data as any).error);
      const d = data as any;
      return {
        ...newPurchase(),
        photoData,
        supplierName: d.supplierName || "",
        supplierGstin: d.supplierGstin || "",
        billNo: d.billNo || "",
        billDate: d.billDate || todayIST(),
        taxable: Number(d.taxable) || 0,
        gst: Number(d.gst) || 0,
        total: Number(d.total) || (Number(d.taxable) || 0) + (Number(d.gst) || 0),
      };
    } catch (e: any) {
      toast.error(e?.message || "Scan nahi ho paya, manually bhar do");
      return { ...newPurchase(), photoData: file.type.includes("pdf") ? undefined : await compressImage(file) };
    }
  };

  const onFiles = async (files: File[]) => {
    if (!files.length) return;
    setScanning(true);
    const scanned: PurchaseBill[] = [];
    let duplicates = 0;
    try {
      for (const file of files) {
        const purchase = await scanFile(file);
        if (findDuplicatePurchase(purchase, [...purchases, ...scanned])) {
          duplicates += 1;
          continue;
        }
        scanned.push(purchase);
      }
      if (duplicates) toast.warning(`${duplicates} duplicate bill skip kiye`);
      if (scanned.length) {
        const [first, ...remaining] = scanned;
        setScanQueue(remaining);
        setEdit(first);
        toast.success(`${scanned.length} bill scan hue — ek-ek check karke save karo`);
      } else if (duplicates) {
        toast.info("Saare selected bills pehle se saved hain");
      }
    } finally {
      setScanning(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const saveEdit = () => {
    if (!edit) return;
    if (!edit.supplierName.trim()) { toast.error("Supplier ka naam likho"); return; }
    if (findDuplicatePurchase(edit, purchases)) {
      toast.error("Ye supplier aur bill number pehle se saved hai");
      return;
    }
    savePurchase({ ...edit, total: edit.total || edit.taxable + edit.gst });
    refresh();
    const [next, ...remaining] = scanQueue;
    setScanQueue(remaining);
    setEdit(next || null);
    toast.success(next ? "Bill save hua — agla bill check karo" : "Purchase bill save ho gaya");
  };

  const confirmDelete = () => {
    if (code !== PURCHASE_DELETE_CODE) { toast.error("Galat code"); return; }
    if (delId) { deletePurchase(delId); refresh(); toast.success("Deleted"); }
    setDelId(null); setCode("");
  };

  const netLabel = (n: number) =>
    n >= 0 ? `Sarkar ko dena: ${inr(n)}` : `Aapka credit: ${inr(Math.abs(n))}`;

  return (
    <div className="min-h-screen bg-background pb-24">
      <header className="sticky top-0 z-10 bg-primary text-primary-foreground px-4 py-3 flex items-center gap-3">
        <Button variant="ghost" size="icon" className="text-primary-foreground h-11 w-11" onClick={() => navigate("/billing")}>
          <ArrowLeft className="h-6 w-6" />
        </Button>
        <div className="flex-1">
          <h1 className="text-lg font-extrabold">GST Summary</h1>
          <p className="text-xs opacity-80">Sale · Purchase · Net GST</p>
        </div>
        <Percent className="h-6 w-6" />
      </header>

      <main className="px-4 py-4 space-y-4 w-full max-w-lg md:max-w-3xl lg:max-w-5xl mx-auto">
        <input
          ref={fileRef}
          type="file"
          accept="image/*,application/pdf"
          multiple
          className="hidden"
          onChange={(e) => onFiles(Array.from(e.target.files || []))}
        />
        <Button className="w-full min-h-14 py-2 text-sm sm:text-base font-bold whitespace-normal text-center leading-tight" disabled={scanning} onClick={() => fileRef.current?.click()}>
          {scanning ? <Loader2 className="mr-2 h-5 w-5 shrink-0 animate-spin" /> : <Upload className="mr-2 h-5 w-5 shrink-0" />}
          <span>{scanning ? "Bills scan ho rahe hain..." : "Purchase Bills Upload (multiple auto scan)"}</span>
        </Button>
        <Button variant="outline" className="w-full h-12 font-semibold" onClick={() => setEdit(newPurchase())}>
          <Plus className="mr-2 h-4 w-4" /> Manually purchase bill add karo
        </Button>

        <div className="rounded-2xl border-2 border-primary/30 bg-card p-4 space-y-2">
          <p className="text-sm font-extrabold">Total (All months)</p>
          <div className="grid grid-cols-2 gap-2 text-sm">
            <p className="text-muted-foreground">Sale</p>
            <p className="text-right font-bold">{inr(grand.saleTaxable)}</p>
            <p className="text-muted-foreground">Output GST (sale)</p>
            <p className="text-right font-bold">{inr(grand.saleGst)}</p>
            <p className="text-muted-foreground">Purchase</p>
            <p className="text-right font-bold">{inr(grand.purchaseTaxable)}</p>
            <p className="text-muted-foreground">Input GST (purchase)</p>
            <p className="text-right font-bold">{inr(grand.purchaseGst)}</p>
          </div>
          <p className={`text-base font-extrabold ${(rows[0]?.closingBalance || 0) >= 0 ? "text-destructive" : "text-primary"}`}>
            Final balance: {netLabel(rows[0]?.closingBalance || 0)}
          </p>
        </div>

        {rows.map((r) => {
          return (
            <div key={r.key} className="rounded-2xl border bg-card p-4 space-y-2">
              <p className="text-base font-extrabold">{monthLabel(r.key)}</p>
              <div className="grid grid-cols-2 gap-1 text-sm">
                <p className="text-muted-foreground">Sale</p>
                <p className="text-right font-bold">{inr(r.saleTaxable)}</p>
                <p className="text-muted-foreground">GST liya (output)</p>
                <p className="text-right font-bold">{inr(r.saleGst)}</p>
                <p className="text-muted-foreground">Purchase</p>
                <p className="text-right font-bold">{inr(r.purchaseTaxable)}</p>
                <p className="text-muted-foreground">GST diya (input)</p>
                <p className="text-right font-bold">{inr(r.purchaseGst)}</p>
                <p className="text-muted-foreground">Pichhla balance</p>
                <p className="text-right font-bold">{r.openingBalance === 0 ? inr(0) : netLabel(r.openingBalance)}</p>
              </div>
              <p className={`text-sm font-extrabold ${r.closingBalance >= 0 ? "text-destructive" : "text-primary"}`}>
                Month ke baad: {netLabel(r.closingBalance)}
              </p>
            </div>
          );
        })}

        {purchases.length > 0 && (
          <section className="space-y-2">
            <p className="text-sm font-extrabold">Purchase Bills ({purchases.length})</p>
            {purchases.map((p) => (
              <div key={p.id} className="rounded-2xl border bg-card p-4 flex items-start gap-2">
                <div className="flex-1 min-w-0" onClick={() => setEdit(p)}>
                  <p className="font-bold text-sm truncate">{p.supplierName || "Unnamed"}</p>
                  <p className="text-xs text-muted-foreground">
                    {p.billNo ? `${p.billNo} • ` : ""}{formatDateIN(p.billDate)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Taxable {inr(p.taxable)} • GST {inr(p.gst)} • Total {inr(p.total)}
                  </p>
                </div>
                {p.photoData && (
                  <Button variant="ghost" size="icon" className="h-10 w-10" onClick={() => setViewPhoto(p.photoData || null)}>
                    <Eye className="h-4 w-4 text-primary" />
                  </Button>
                )}
                <Button variant="ghost" size="icon" className="h-10 w-10" onClick={() => { setDelId(p.id); setCode(""); }}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))}
          </section>
        )}
      </main>

      <Dialog open={!!edit} onOpenChange={(o) => { if (!o) { setEdit(null); setScanQueue([]); } }}>
        <DialogContent className="max-w-[92vw] rounded-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Purchase Bill</DialogTitle></DialogHeader>
          {edit && (
            <div className="space-y-3">
              <input
                ref={editPhotoRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f && edit) setEdit({ ...edit, photoData: await compressImage(f) });
                  if (editPhotoRef.current) editPhotoRef.current.value = "";
                }}
              />
              {edit.photoData ? (
                <img src={edit.photoData} alt="Bill photo" className="w-full rounded-xl border max-h-48 object-contain bg-muted cursor-pointer" onClick={() => setViewPhoto(edit.photoData || null)} />
              ) : (
                <Button variant="outline" className="w-full h-11" onClick={() => editPhotoRef.current?.click()}>
                  <ImagePlus className="mr-2 h-4 w-4" /> Bill ki photo add karo
                </Button>
              )}

              <div>
                <Label className="text-sm font-bold">Supplier Name</Label>
                <Input className="h-12 text-base" value={edit.supplierName}
                  onChange={(e) => setEdit({ ...edit, supplierName: e.target.value })} />
              </div>
              <div>
                <Label className="text-sm font-bold">Supplier GSTIN</Label>
                <Input className="h-12 text-base" value={edit.supplierGstin || ""}
                  onChange={(e) => setEdit({ ...edit, supplierGstin: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-sm font-bold">Bill No</Label>
                  <Input className="h-12 text-base" value={edit.billNo || ""}
                    onChange={(e) => setEdit({ ...edit, billNo: e.target.value })} />
                </div>
                <div>
                  <Label className="text-sm font-bold">Date</Label>
                  <Input type="date" className="h-12 text-base" value={edit.billDate}
                    onChange={(e) => setEdit({ ...edit, billDate: e.target.value })} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-sm font-bold">Taxable (₹)</Label>
                  <Input inputMode="decimal" className="h-12 text-base" value={edit.taxable || ""}
                    onChange={(e) => {
                      const taxable = Math.max(0, parseMoney(e.target.value));
                      const wasAuto = !edit.total || Math.abs(edit.total - (edit.taxable + edit.gst)) < 0.02;
                      setEdit({ ...edit, taxable, ...(wasAuto ? { total: Math.round((taxable + edit.gst) * 100) / 100 } : {}) });
                    }} />
                </div>
                <div>
                  <Label className="text-sm font-bold">GST (₹)</Label>
                  <Input inputMode="decimal" className="h-12 text-base" value={edit.gst || ""}
                    onChange={(e) => {
                      const gst = Math.max(0, parseMoney(e.target.value));
                      const wasAuto = !edit.total || Math.abs(edit.total - (edit.taxable + edit.gst)) < 0.02;
                      setEdit({ ...edit, gst, ...(wasAuto ? { total: Math.round((edit.taxable + gst) * 100) / 100 } : {}) });
                    }} />
                </div>
              </div>
              <div>
                <Label className="text-sm font-bold">Total (₹)</Label>
                <Input inputMode="decimal" className="h-12 text-base" value={edit.total || ""}
                  onChange={(e) => setEdit({ ...edit, total: Math.max(0, parseMoney(e.target.value)) })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button className="h-12 font-bold w-full" onClick={saveEdit}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!delId} onOpenChange={(o) => { if (!o) { setDelId(null); setCode(""); } }}>
        <DialogContent className="max-w-[92vw] rounded-2xl">
          <DialogHeader><DialogTitle>Delete — Code Daalo</DialogTitle></DialogHeader>
          <Input type="password" inputMode="numeric" className="h-12 text-base text-center tracking-widest"
            placeholder="••••••" value={code} onChange={(e) => setCode(e.target.value)} />
          <DialogFooter>
            <Button variant="destructive" className="h-12 font-bold w-full" onClick={confirmDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!viewPhoto} onOpenChange={(o) => { if (!o) setViewPhoto(null); }}>
        <DialogContent className="max-w-[94vw] rounded-2xl p-2">
          {viewPhoto && <img src={viewPhoto} alt="Bill photo" className="w-full rounded-xl object-contain max-h-[80vh]" />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
