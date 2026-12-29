import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Download, ExternalLink, FileText, Truck } from "lucide-react";
import { GST_STATE_CODES, calcBillTotals, type Bill } from "@/lib/billing";
import {
  EWAY_PORTAL_URL,
  cleanVehicleNo,
  defaultEwayInput,
  downloadEwayBillJson,
  downloadEwayBillSummaryPdf,
  validateEwayBillInput,
  type EwayTransportInput,
  type TransMode,
  type VehicleType,
} from "@/lib/eway-bill";

interface Props {
  bill: Bill | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const PREFS_KEY = "bawa_eway_prefs";

function loadPrefs(): Partial<Pick<EwayTransportInput, "fromPincode" | "transporterId" | "transporterName">> {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function savePrefs(t: EwayTransportInput) {
  try {
    localStorage.setItem(
      PREFS_KEY,
      JSON.stringify({
        fromPincode: t.fromPincode,
        transporterId: t.transporterId,
        transporterName: t.transporterName,
      }),
    );
  } catch {
    // ignore storage errors
  }
}

export default function EwayBillDialog({ bill, open, onOpenChange }: Props) {
  const [form, setForm] = useState<EwayTransportInput | null>(null);

  useEffect(() => {
    if (bill && open) {
      const prefs = loadPrefs();
      setForm({
        ...defaultEwayInput(bill),
        ...(prefs.fromPincode ? { fromPincode: prefs.fromPincode } : {}),
        ...(prefs.transporterId ? { transporterId: prefs.transporterId } : {}),
        ...(prefs.transporterName ? { transporterName: prefs.transporterName } : {}),
      });
    }
  }, [bill, open]);

  if (!bill || !form) return null;

  const totals = calcBillTotals(bill);
  const set = <K extends keyof EwayTransportInput>(k: K, v: EwayTransportInput[K]) =>
    setForm((prev) => (prev ? { ...prev, [k]: v } : prev));

  const runValidated = (action: () => void, successMsg: string) => {
    const errs = validateEwayBillInput(bill, form);
    if (errs.length) {
      toast.error(errs[0]);
      return;
    }
    savePrefs(form);
    action();
    toast.success(successMsg);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[95vw] sm:max-w-lg rounded-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-extrabold text-primary">
            <Truck className="h-5 w-5" /> E-Way Bill Tayyar Karo
          </DialogTitle>
          <DialogDescription className="text-xs">
            Bill No. <b>{bill.billNo}</b> · {bill.partyName || "Party"} · Total{" "}
            <b>₹{totals.grandTotal.toLocaleString("en-IN")}</b>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="rounded-xl bg-muted p-3 text-xs space-y-1">
            <p className="font-bold text-foreground">Kaise banega (10 second):</p>
            <p className="text-muted-foreground">
              1. Neeche Vehicle No. &amp; PIN code bharo → <b>Download E-Way JSON</b> dabao.
              <br />
              2. Portal par login karo → <b>e-Waybill → Generate Bulk</b> → yeh JSON upload karo!
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label className="text-xs font-bold">From PIN (Ludhiana)</Label>
              <Input
                inputMode="numeric"
                maxLength={6}
                className="h-11 text-base mt-1"
                value={form.fromPincode}
                onChange={(e) => set("fromPincode", e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
            </div>
            <div>
              <Label className="text-xs font-bold">To PIN (Buyer) *</Label>
              <Input
                inputMode="numeric"
                maxLength={6}
                placeholder="e.g. 141001"
                className="h-11 text-base mt-1"
                value={form.toPincode}
                onChange={(e) => set("toPincode", e.target.value.replace(/\D/g, "").slice(0, 6))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label className="text-xs font-bold">Buyer State</Label>
              <Select value={form.toStateCode} onValueChange={(v) => set("toStateCode", v)}>
                <SelectTrigger className="h-11 text-sm mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(GST_STATE_CODES).map(([code, name]) => (
                    <SelectItem key={code} value={code}>
                      {code} — {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs font-bold">Supply Type</Label>
              <Select value={form.subSupplyType} onValueChange={(v) => set("subSupplyType", v)}>
                <SelectTrigger className="h-11 text-sm mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Supply (Sale)</SelectItem>
                  <SelectItem value="4">Job Work</SelectItem>
                  <SelectItem value="5">For Own Use</SelectItem>
                  <SelectItem value="8">Others</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label className="text-xs font-bold">Transport Mode</Label>
              <Select value={form.transMode} onValueChange={(v) => set("transMode", v as TransMode)}>
                <SelectTrigger className="h-11 text-sm mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Road</SelectItem>
                  <SelectItem value="2">Rail</SelectItem>
                  <SelectItem value="3">Air</SelectItem>
                  <SelectItem value="4">Ship</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs font-bold">Distance (km)</Label>
              <Input
                inputMode="numeric"
                placeholder="0 = auto"
                className="h-11 text-base mt-1"
                value={form.transDistance}
                onChange={(e) => set("transDistance", e.target.value.replace(/\D/g, "").slice(0, 4))}
              />
            </div>
          </div>

          {form.transMode === "1" && (
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <Label className="text-xs font-bold">Vehicle No. *</Label>
                <Input
                  placeholder="PB10AB1234"
                  className="h-11 text-base uppercase mt-1"
                  value={form.vehicleNo}
                  onChange={(e) => set("vehicleNo", cleanVehicleNo(e.target.value))}
                />
              </div>
              <div>
                <Label className="text-xs font-bold">Vehicle Type</Label>
                <Select value={form.vehicleType} onValueChange={(v) => set("vehicleType", v as VehicleType)}>
                  <SelectTrigger className="h-11 text-sm mt-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="R">Regular</SelectItem>
                    <SelectItem value="O">ODC (Oversized)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label className="text-xs font-bold">Transporter Name (opt.)</Label>
              <Input
                className="h-11 text-sm mt-1"
                value={form.transporterName}
                onChange={(e) => set("transporterName", e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs font-bold">Transporter ID / GSTIN</Label>
              <Input
                className="h-11 text-sm uppercase mt-1"
                maxLength={15}
                value={form.transporterId}
                onChange={(e) => set("transporterId", e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ""))}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <Label className="text-xs font-bold">LR / Doc No. (opt.)</Label>
              <Input
                className="h-11 text-sm mt-1"
                value={form.transDocNo}
                onChange={(e) => set("transDocNo", e.target.value)}
              />
            </div>
            <div>
              <Label className="text-xs font-bold">LR / Doc Date</Label>
              <Input
                type="date"
                className="h-11 text-sm mt-1"
                value={form.transDocDate}
                onChange={(e) => set("transDocDate", e.target.value)}
              />
            </div>
          </div>
        </div>

        <DialogFooter className="flex-col sm:flex-col gap-2 pt-2">
          <Button
            className="w-full h-12 font-bold"
            onClick={() =>
              runValidated(
                () => downloadEwayBillJson(bill, form),
                "E-Way Bill JSON download ho gaya — portal par Generate Bulk mein upload karo!",
              )
            }
          >
            <Download className="mr-2 h-4 w-4" /> Download E-Way Bill JSON
          </Button>
          <div className="grid grid-cols-2 gap-2 w-full">
            <Button
              variant="outline"
              className="h-11 font-semibold"
              onClick={() =>
                runValidated(
                  () => downloadEwayBillSummaryPdf(bill, form),
                  "E-Way Bill Draft PDF download ho gaya!",
                )
              }
            >
              <FileText className="mr-1.5 h-4 w-4" /> Draft PDF
            </Button>
            <Button asChild variant="secondary" className="h-11 font-semibold">
              <a href={EWAY_PORTAL_URL} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="mr-1.5 h-4 w-4" /> Open Portal
              </a>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
