import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { calculateAreaPrice, type AreaPricingInput } from "@/lib/area-pricing";

interface Props {
  productLabel: string;
  productId: string;
  data: AreaPricingInput;
  onChange: (data: AreaPricingInput) => void;
}

const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export default function AreaPricingForm({ productLabel, productId, data, onChange }: Props) {
  const set = (patch: Partial<AreaPricingInput>) => onChange({ ...data, ...patch });
  const total = calculateAreaPrice(data);
  const id = `area-price-${productId}`;

  return (
    <section className="rounded-2xl border bg-card p-4 space-y-4">
      <h2 className="text-lg font-extrabold text-primary">{productLabel} — Sq Ft Price</h2>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor={`${id}-width`} className="text-base font-bold">Width (ft)</Label>
          <Input
            id={`${id}-width`}
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            className="h-14 text-lg mt-1.5"
            value={data.widthFt || ""}
            onChange={(e) => set({ widthFt: Math.max(0, Number(e.target.value) || 0) })}
          />
        </div>
        <div>
          <Label htmlFor={`${id}-height`} className="text-base font-bold">Height (ft)</Label>
          <Input
            id={`${id}-height`}
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            className="h-14 text-lg mt-1.5"
            value={data.heightFt || ""}
            onChange={(e) => set({ heightFt: Math.max(0, Number(e.target.value) || 0) })}
          />
        </div>
      </div>
      <div>
        <Label htmlFor={`${id}-rate`} className="text-base font-bold">Rate per Sq Ft (₹)</Label>
        <Input
          id={`${id}-rate`}
          type="number"
          inputMode="decimal"
          min={0}
          step="0.01"
          className="h-14 text-lg mt-1.5"
          value={data.ratePerSqFt || ""}
          onChange={(e) => set({ ratePerSqFt: Math.max(0, Number(e.target.value) || 0) })}
        />
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
        <div>
          <p className="text-sm text-muted-foreground">Area</p>
          <p className="font-bold">{fmt(total.areaSqFt)} sq ft</p>
        </div>
        <div className="text-right">
          <p className="text-sm text-muted-foreground">Total</p>
          <p className="text-xl font-extrabold text-primary">₹{fmt(total.amount)}</p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {fmt(total.areaSqFt)} sq ft × ₹{fmt(data.ratePerSqFt)} = ₹{fmt(total.amount)}
      </p>
      <label className="flex items-center gap-3 cursor-pointer">
        <Switch checked={data.gstEnabled} onCheckedChange={(checked) => set({ gstEnabled: checked })} />
        <span className="text-sm font-semibold">Add GST 18%</span>
      </label>
    </section>
  );
}