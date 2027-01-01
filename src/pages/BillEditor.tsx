import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { useCloudRefresh } from "@/hooks/use-cloud-refresh";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Download, Plus, Save, Share2, Trash2, Search, Calculator, Truck } from "lucide-react";
import {
  BILL_UNITS,
  areaSqFt,
  calcBillTotals,
  getBill,
  gstinState,
  isInterState,
  isValidGstin,
  kgPerSqFt,
  lookupGstin,
  newBill,
  DOC_TYPES,
  docLabel,
  newBillItem,
  nextBillNo,
  ratePerKg,
  round2,
  saveBill,
  saveParty,
  sqftToSqm,
  type Bill,
  type BillItem,
  type DocType,
} from "@/lib/billing";
import { downloadBillPdf, shareBillPdf } from "@/lib/bill-pdf";
import { isEwayRecommended } from "@/lib/eway-bill";
import PartyPicker from "@/components/PartyPicker";
import EwayBillDialog from "@/components/EwayBillDialog";

const GST_RATES = [0, 5, 12, 18, 28];

export default function BillEditor() {
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const requestedType = searchParams.get("type");
  const validType: DocType = DOC_TYPES.some((d) => d.id === requestedType)
    ? (requestedType as DocType)
    : "tax_invoice";
  const prefillBill = (location.state as { prefillBill?: Bill } | null)?.prefillBill;
  const existingOnMount = Boolean(id && id !== "new" && getBill(id));
  const [bill, setBill] = useState<Bill>(() =>
    id && id !== "new" ? getBill(id) ?? newBill(validType) : prefillBill ?? newBill(validType),
  );
  const isNewBillRef = useRef(!existingOnMount);
  const billNoEditedRef = useRef(false);
  const [looking, setLooking] = useState(false);
  const [openCalc, setOpenCalc] = useState<string | null>(null);
  const [ewayOpen, setEwayOpen] = useState(false);

  const totals = useMemo(() => calcBillTotals(bill), [bill]);
  const inter = isInterState(bill.partyGstin);
  const ewayRecommended = isEwayRecommended(bill);

  useCloudRefresh(() => {
    if (isNewBillRef.current && !billNoEditedRef.current) {
      setBill((b) => {
        const fresh = nextBillNo(b.docType);
        return b.billNo === fresh ? b : { ...b, billNo: fresh };
      });
    }
  });

  useEffect(() => {
    const st = gstinState(bill.partyGstin);
    if (st && st !== bill.placeOfSupply) setBill((b) => ({ ...b, placeOfSupply: st }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bill.partyGstin]);

  const set = <K extends keyof Bill>(k: K, v: Bill[K]) => setBill((b) => ({ ...b, [k]: v }));

  const updateItem = (itemId: string, patch: Partial<BillItem>) =>
    setBill((b) => ({
      ...b,
      items: b.items.map((i) => {
        if (i.id !== itemId) return i;
        const next = { ...i, ...patch };
        next.amount = round2((next.qty || 0) * (next.rate || 0));
        return next;
      }),
    }));

  const addItem = () => setBill((b) => ({ ...b, items: [...b.items, newBillItem()] }));
  const removeItem = (itemId: string) =>
    setBill((b) => ({ ...b, items: b.items.length > 1 ? b.items.filter((i) => i.id !== itemId) : b.items }));

  const doLookup = async () => {
    if (!isValidGstin(bill.partyGstin)) {
      toast.error("Enter a valid 15-digit GSTIN");
      return;
    }
    setLooking(true);
    const res = await lookupGstin(bill.partyGstin);
    setLooking(false);
    if (res) {
      setBill((b) => ({
        ...b,
        partyName: res.name,
        partyAddress: res.address || b.partyAddress,
        placeOfSupply: res.state || b.placeOfSupply,
      }));
      toast.success(res.source === "local" ? "Party filled from saved list" : "Company details fetched");
    } else {
      toast.info("Company not found online — type the name once, it will auto-fill next time");
    }
  };

  const persist = (goBack = false): Bill | null => {
    if (!bill.partyName.trim()) {
      toast.error("Party ka naam likho — bina naam ke bill save nahi hoga");
      return null;
    }
    const prevNo = bill.billNo;
    const saved = saveBill(bill);
    isNewBillRef.current = false;
    setBill(saved);
    if (bill.partyGstin && bill.partyName) {
      saveParty({
        gstin: bill.partyGstin,
        name: bill.partyName,
        address: bill.partyAddress,
        phone: bill.partyPhone,
        state: bill.placeOfSupply,
      });
    }
    if (saved.billNo !== prevNo) {
      toast.success(`Bill saved as No. ${saved.billNo} (previous number already used)`);
    } else {
      toast.success(`Bill No. ${saved.billNo} saved`);
    }
    if (goBack) navigate("/billing");
    return saved;
  };

  const saveAnd = async (fn: (b: Bill) => Promise<void>) => {
    const saved = persist();
    if (!saved) return;
    await fn(saved);
  };


  return (
    <div className="min-h-screen bg-background pb-32">
      <header className="sticky top-0 z-10 bg-primary text-primary-foreground px-4 py-3 flex items-center gap-3">
        <Button variant="ghost" size="icon" className="text-primary-foreground h-11 w-11" onClick={() => navigate("/billing")}>
          <ArrowLeft className="h-6 w-6" />
        </Button>
        <h1 className="text-lg font-extrabold flex-1">{docLabel(bill.docType)}</h1>
        <Button variant="ghost" size="icon" className="text-primary-foreground h-11 w-11" onClick={() => persist(true)}>
          <Save className="h-6 w-6" />
        </Button>
      </header>

      <main className="px-4 py-4 space-y-4">
        {/* Bill no + date */}
        <div className="rounded-2xl border bg-card p-4 space-y-4">
          <div>
            <Label className="text-base font-bold">Document Type</Label>
            <div className="grid grid-cols-3 gap-2 mt-1.5">
              {DOC_TYPES.map((d) => (
                <Button
                  key={d.id}
                  type="button"
                  variant={bill.docType === d.id ? "default" : "outline"}
                  className="h-12 text-xs font-bold"
                  onClick={() => {
                    billNoEditedRef.current = false;
                    setBill((b) => (b.docType === d.id ? b : { ...b, docType: d.id, billNo: nextBillNo(d.id) }));
                  }}
                >
                  {d.short}
                </Button>
              ))}
            </div>
          </div>
          <div>
            <Label className="text-base font-bold">Bill Number</Label>
            <Input
              className="h-14 text-lg mt-1.5"
              value={bill.billNo}
              onChange={(e) => {
                billNoEditedRef.current = true;
                set("billNo", e.target.value);
              }}
            />
          </div>
          <div>
            <Label className="text-base font-bold">Bill Date</Label>
            <Input type="date" className="h-14 text-lg mt-1.5" value={bill.billDate} onChange={(e) => set("billDate", e.target.value)} />
          </div>
        </div>

        {/* Party */}
        <div className="rounded-2xl border bg-card p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-primary">Party Details</h2>
          </div>
          <PartyPicker
            label="Select / Add Party"
            prefill={{
              name: bill.partyName,
              gstin: bill.partyGstin,
              phone: bill.partyPhone,
              address: bill.partyAddress,
              shippingAddress: bill.shippingAddress,
            }}
            onSelect={(p) =>
              setBill((b) => ({
                ...b,
                partyName: p.name,
                partyGstin: p.gstin || "",
                partyPhone: p.phone || "",
                partyAddress: p.address || "",
                shippingAddress: p.shippingAddress || b.shippingAddress,
                placeOfSupply: p.state || b.placeOfSupply,
              }))
            }
          />
          <div>
            <Label className="text-base font-bold">GST Number</Label>
            <div className="flex gap-2 mt-1.5">
              <Input
                className="h-14 text-lg uppercase"
                placeholder="03ABCDE1234F1Z5"
                maxLength={15}
                value={bill.partyGstin}
                onChange={(e) => set("partyGstin", e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""))}
              />
              <Button className="h-14 px-4 font-bold" onClick={doLookup} disabled={looking}>
                <Search className="h-5 w-5" />
              </Button>
            </div>
            {bill.partyGstin.length > 0 && !isValidGstin(bill.partyGstin) && (
              <p className="text-xs text-destructive mt-1">Invalid GSTIN format</p>
            )}
            {isValidGstin(bill.partyGstin) && (
              <p className="text-xs text-muted-foreground mt-1">
                {gstinState(bill.partyGstin)} · {inter ? "IGST applies" : "CGST + SGST applies"}
              </p>
            )}
          </div>
          <div>
            <Label className="text-base font-bold">Party Name</Label>
            <Input className="h-14 text-lg mt-1.5" placeholder="Company / person name" value={bill.partyName} onChange={(e) => set("partyName", e.target.value)} />
          </div>
          <div>
            <Label className="text-base font-bold">Phone</Label>
            <Input className="h-14 text-lg mt-1.5" inputMode="numeric" maxLength={10} value={bill.partyPhone}
              onChange={(e) => set("partyPhone", e.target.value.replace(/[^0-9]/g, "").slice(0, 10))} />
          </div>
          <div>
            <Label className="text-base font-bold">Billing Address</Label>
            <Textarea className="min-h-[80px] text-base mt-1.5" value={bill.partyAddress} onChange={(e) => set("partyAddress", e.target.value)} />
          </div>
          <div>
            <Label className="text-base font-bold">Shipping Address</Label>
            <Textarea className="min-h-[80px] text-base mt-1.5" placeholder="Leave blank if same as billing" value={bill.shippingAddress} onChange={(e) => set("shippingAddress", e.target.value)} />
          </div>
          <div>
            <Label className="text-base font-bold">Place of Supply</Label>
            <Input className="h-14 text-lg mt-1.5" value={bill.placeOfSupply} onChange={(e) => set("placeOfSupply", e.target.value)} />
          </div>
        </div>

        {/* Items */}
        {bill.items.map((item, idx) => {
          const sqft = areaSqFt(item);
          const sqm = round2(sqftToSqm(sqft));
          const perKg = ratePerKg(item.amount, item.weightKg);
          const kgSqft = kgPerSqFt(item.weightKg, sqft);
          return (
            <div key={item.id} className="rounded-2xl border bg-card p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-primary">Item {idx + 1}</h3>
                <div className="flex gap-1">
                  <Button variant="ghost" size="icon" className="h-11 w-11" onClick={() => setOpenCalc(openCalc === item.id ? null : item.id)}>
                    <Calculator className="h-5 w-5 text-muted-foreground" />
                  </Button>
                  {bill.items.length > 1 && (
                    <Button variant="ghost" size="icon" className="h-11 w-11" onClick={() => removeItem(item.id)}>
                      <Trash2 className="h-5 w-5 text-destructive" />
                    </Button>
                  )}
                </div>
              </div>

              <div>
                <Label className="text-base font-bold">Description</Label>
                <Input className="h-14 text-lg mt-1.5" placeholder="e.g. MS Rolling Shutter" value={item.description}
                  onChange={(e) => updateItem(item.id, { description: e.target.value })} />
              </div>

              <div>
                <Label className="text-base font-bold">HSN / SAC Code</Label>
                <Input className="h-14 text-lg mt-1.5" inputMode="numeric" placeholder="e.g. 7308" value={item.hsn}
                  onChange={(e) => updateItem(item.id, { hsn: e.target.value.replace(/[^0-9A-Za-z]/g, "").slice(0, 8) })} />
              </div>

              {openCalc === item.id && (
                <div className="rounded-xl bg-muted p-3 space-y-3">
                  <p className="text-sm font-bold">Size / Weight Calculator</p>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <Label className="text-xs font-bold">Width (ft)</Label>
                      <Input type="number" inputMode="decimal" className="h-12 mt-1" value={item.widthFt ?? ""}
                        onChange={(e) => updateItem(item.id, { widthFt: +e.target.value })} />
                    </div>
                    <div>
                      <Label className="text-xs font-bold">Height (ft)</Label>
                      <Input type="number" inputMode="decimal" className="h-12 mt-1" value={item.heightFt ?? ""}
                        onChange={(e) => updateItem(item.id, { heightFt: +e.target.value })} />
                    </div>
                    <div>
                      <Label className="text-xs font-bold">Pieces</Label>
                      <Input type="number" inputMode="numeric" className="h-12 mt-1" value={item.pieces ?? ""}
                        onChange={(e) => updateItem(item.id, { pieces: +e.target.value })} />
                    </div>
                  </div>
                  <div>
                    <Label className="text-xs font-bold">Total Weight (kg)</Label>
                    <Input type="number" inputMode="decimal" className="h-12 mt-1" value={item.weightKg ?? ""}
                      onChange={(e) => updateItem(item.id, { weightKg: +e.target.value })} />
                  </div>
                  <div className="text-sm space-y-1">
                    <div className="flex justify-between"><span className="text-muted-foreground">Area</span><span className="font-bold">{sqft} sq ft</span></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Area (metric)</span><span className="font-bold">{sqm} sq m</span></div>
                    {kgSqft !== null && <div className="flex justify-between"><span className="text-muted-foreground">Weight per sq ft</span><span className="font-bold">{kgSqft} kg</span></div>}
                    {perKg !== null && <div className="flex justify-between"><span className="text-muted-foreground">Rate per kg</span><span className="font-bold">₹{perKg}</span></div>}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Button variant="outline" className="h-12 text-sm font-bold" disabled={!sqft}
                      onClick={() => updateItem(item.id, { qty: sqft, unit: "SQFT" })}>Use Sq Ft</Button>
                    <Button variant="outline" className="h-12 text-sm font-bold" disabled={!sqm}
                      onClick={() => updateItem(item.id, { qty: sqm, unit: "SQM" })}>Use Sq M</Button>
                    <Button variant="outline" className="h-12 text-sm font-bold" disabled={!item.weightKg}
                      onClick={() => updateItem(item.id, { qty: item.weightKg || 0, unit: "KG" })}>Use Kg</Button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-base font-bold">Quantity</Label>
                  <Input type="number" inputMode="decimal" className="h-14 text-lg mt-1.5" value={item.qty || ""}
                    onChange={(e) => updateItem(item.id, { qty: +e.target.value })} />
                </div>
                <div>
                  <Label className="text-base font-bold">Unit</Label>
                  <Select value={item.unit} onValueChange={(v) => updateItem(item.id, { unit: v as BillItem["unit"] })}>
                    <SelectTrigger className="h-14 text-lg mt-1.5"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {BILL_UNITS.map((u) => <SelectItem key={u} value={u} className="text-base">{u}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-base font-bold">Rate (₹)</Label>
                  <Input type="number" inputMode="decimal" className="h-14 text-lg mt-1.5" value={item.rate || ""}
                    onChange={(e) => updateItem(item.id, { rate: +e.target.value })} />
                </div>
                <div>
                  <Label className="text-base font-bold">GST %</Label>
                  <Select value={String(item.gstRate)} onValueChange={(v) => updateItem(item.id, { gstRate: +v })}>
                    <SelectTrigger className="h-14 text-lg mt-1.5"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {GST_RATES.map((r) => <SelectItem key={r} value={String(r)} className="text-base">{r}%</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <p className="text-right text-base font-extrabold">Amount: ₹{item.amount.toLocaleString("en-IN")}</p>
            </div>
          );
        })}

        <Button variant="outline" className="w-full h-14 text-base font-bold" onClick={addItem}>
          <Plus className="mr-2 h-5 w-5" /> Add Item
        </Button>

        <div>
          <Label className="text-base font-bold">Notes</Label>
          <Textarea className="min-h-[70px] text-base mt-1.5" value={bill.notes} onChange={(e) => set("notes", e.target.value)} />
        </div>

        <div>
          <Label className="text-base font-bold">Discount / Quotation Adjustment (₹)</Label>
          <Input
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            className="h-14 text-lg mt-1.5"
            value={bill.discountAmount || ""}
            onChange={(e) => set("discountAmount", Math.max(0, Number(e.target.value) || 0))}
          />
        </div>

        <label className="flex items-center gap-3 p-3 rounded-xl bg-muted cursor-pointer">
          <input type="checkbox" className="h-5 w-5 accent-primary" checked={bill.roundOff} onChange={(e) => set("roundOff", e.target.checked)} />
          <span className="text-base font-semibold">Round off grand total</span>
        </label>

        {/* Totals */}
        <div className="rounded-2xl border-2 border-primary/20 bg-card p-4 space-y-1.5">
          <div className="flex justify-between text-sm"><span className="text-muted-foreground">Taxable Value</span><span className="font-semibold">₹{totals.taxable.toLocaleString("en-IN")}</span></div>
          {inter ? (
            <div className="flex justify-between text-sm"><span className="text-muted-foreground">IGST</span><span className="font-semibold">₹{totals.igst.toLocaleString("en-IN")}</span></div>
          ) : (
            <>
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">CGST</span><span className="font-semibold">₹{totals.cgst.toLocaleString("en-IN")}</span></div>
              <div className="flex justify-between text-sm"><span className="text-muted-foreground">SGST</span><span className="font-semibold">₹{totals.sgst.toLocaleString("en-IN")}</span></div>
            </>
          )}
          {totals.discount > 0 && (
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Discount</span>
              <span className="font-semibold">-₹{totals.discount.toLocaleString("en-IN")}</span>
            </div>
          )}
          {!!totals.roundOff && (
            <div className="flex justify-between text-sm"><span className="text-muted-foreground">Round Off</span><span className="font-semibold">₹{totals.roundOff}</span></div>
          )}
          <div className="border-t pt-2 mt-1 flex justify-between items-center">
            <span className="text-base font-bold">Grand Total</span>
            <span className="text-2xl font-extrabold text-primary">₹{totals.grandTotal.toLocaleString("en-IN")}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-14 text-base font-bold" onClick={() => saveAnd(downloadBillPdf)}>
            <Download className="mr-2 h-5 w-5" /> PDF
          </Button>
          <Button className="h-14 text-base font-bold" onClick={() => saveAnd(shareBillPdf)}>
            <Share2 className="mr-2 h-5 w-5" /> Share
          </Button>
        </div>
        {bill.docType !== "proforma" && (
          <Button
            type="button"
            variant="outline"
            className={
              ewayRecommended
                ? "w-full h-14 text-base font-bold border-amber-500/70 bg-amber-50 text-amber-900 hover:bg-amber-100 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-950/60"
                : "w-full h-14 text-base font-bold"
            }
            onClick={() => setEwayOpen(true)}
          >
            <Truck className="mr-2 h-5 w-5" /> E-Way Bill (JSON / Portal)
            {ewayRecommended && (
              <span className="ml-2 rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-extrabold">
                ₹50k+
              </span>
            )}
          </Button>
        )}
        <Button variant="secondary" className="w-full h-14 text-base font-bold" onClick={() => persist(true)}>
          <Save className="mr-2 h-5 w-5" /> Save Bill
        </Button>

      </main>

      <EwayBillDialog bill={bill} open={ewayOpen} onOpenChange={setEwayOpen} />
    </div>
  );
}
