import { useState, useEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RotateCcw } from "lucide-react";
import {
  MaterialOverrides,
  MaterialKey,
  calcMaterialCosting,
  calcAutoWeights,
  getCostingDimensions,
  DEFAULT_MATERIAL_RATES,
  SIDE_GUIDE_SIZES,
  SideGuideSize,
  BRACKET_OPTIONS,
  BracketOption,
  STRIP_TYPES,
  StripType,
} from "@/lib/material-costing";

interface Props {
  shutterIndex?: number;
  widthFt: number;
  heightFt: number;
  widthComplete: boolean;
  heightComplete: boolean;
  overrides: MaterialOverrides;
  onChange: (overrides: MaterialOverrides) => void;
}

const fmt = (n: number) => n.toLocaleString("en-IN");

function StableInput({
  value,
  placeholder,
  highlight,
  onChange,
}: {
  value: number | "";
  placeholder: string;
  highlight: boolean;
  onChange: (val: string) => void;
}) {
  const [local, setLocal] = useState(String(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setLocal(String(value));
  }, [value]);

  return (
    <Input
      type="number"
      inputMode="decimal"
      className={`h-9 text-sm text-right ${highlight ? "border-primary/50 bg-primary/5" : ""}`}
      placeholder={placeholder}
      value={local}
      onFocus={() => { focused.current = true; }}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={() => { focused.current = false; onChange(local); }}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
    />
  );
}

function NumberInput({ value, onChange, className = "h-9 w-24 text-sm text-right" }: { value: number; onChange: (v: number) => void; className?: string }) {
  const [local, setLocal] = useState(String(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setLocal(String(value));
  }, [value]);

  return (
    <Input
      type="number"
      inputMode="numeric"
      className={className}
      value={local}
      onFocus={() => { focused.current = true; }}
      onChange={(e) => setLocal(e.target.value)}
      onBlur={() => { focused.current = false; onChange(+local || 0); }}
      onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
    />
  );
}

export default function MaterialCostingModule({
  shutterIndex,
  widthFt,
  heightFt,
  widthComplete,
  heightComplete,
  overrides,
  onChange,
}: Props) {
  const stripType: StripType = overrides.stripType ?? "0.70";
  const sideGuideSize: SideGuideSize = overrides.sideGuideSize ?? "4in";
  const bracketWeight: BracketOption = overrides.bracketWeight ?? 7;

  const costing = calcMaterialCosting(widthFt, heightFt, widthComplete, heightComplete, overrides);
  const { finalWidth, finalHeight } = getCostingDimensions(widthFt, heightFt, widthComplete, heightComplete);
  const auto = calcAutoWeights(finalWidth, finalHeight, sideGuideSize, bracketWeight, stripType);

  const setWeight = (key: MaterialKey, val: string) => {
    const newWeights = { ...overrides.weights };
    if (val === "" || val === "0") delete newWeights[key];
    else newWeights[key] = +val;
    onChange({ ...overrides, weights: newWeights });
  };

  const setRate = (key: MaterialKey, val: string) => {
    const newRates = { ...overrides.rates };
    if (val === "") delete newRates[key];
    else newRates[key] = +val;
    onChange({ ...overrides, rates: newRates });
  };

  const resetWeight = (key: MaterialKey) => {
    const newWeights = { ...overrides.weights };
    delete newWeights[key];
    onChange({ ...overrides, weights: newWeights });
  };

  const hasDimensions = widthFt > 0 && heightFt > 0;

  return (
    <div className="rounded-2xl border bg-card p-4 space-y-4">
      <h3 className="text-lg font-extrabold text-primary">
        📦 {shutterIndex !== undefined ? `Shutter ${shutterIndex + 1} — ` : ""}Material Costing
      </h3>

      {!hasDimensions && (
        <p className="text-sm text-muted-foreground">Enter shutter dimensions above to auto-calculate weights.</p>
      )}

      {hasDimensions && (
        <div className="rounded-xl bg-muted/50 p-3 space-y-1 text-xs">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Final Size</span>
            <span className="font-bold">{finalWidth.toFixed(2)} × {finalHeight.toFixed(2)} ft</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Total Sq Ft</span>
            <span className="font-bold">{costing.areaSqFt} sq ft</span>
          </div>
        </div>
      )}

      {/* Strip type */}
      <div>
        <label className="text-xs font-semibold text-muted-foreground block mb-1">Strip Type</label>
        <Select
          value={stripType}
          onValueChange={(v) => onChange({ ...overrides, stripType: v as StripType, weights: { ...overrides.weights, strip: undefined as any, shaft: undefined as any } })}
        >
          <SelectTrigger className="h-10 text-sm"><SelectValue /></SelectTrigger>
          <SelectContent>
            {(Object.keys(STRIP_TYPES) as StripType[]).map((k) => (
              <SelectItem key={k} value={k} className="text-sm">
                {STRIP_TYPES[k].label} ({STRIP_TYPES[k].kgPerFt} kg/ft)
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Size selectors */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-semibold text-muted-foreground block mb-1">Side Guide Size</label>
          <Select
            value={sideGuideSize}
            onValueChange={(v) => onChange({ ...overrides, sideGuideSize: v as SideGuideSize, weights: { ...overrides.weights, side_guide: undefined as any } })}
          >
            <SelectTrigger className="h-10 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(Object.keys(SIDE_GUIDE_SIZES) as SideGuideSize[]).map((k) => (
                <SelectItem key={k} value={k} className="text-sm">
                  {SIDE_GUIDE_SIZES[k].label} ({SIDE_GUIDE_SIZES[k].kgPer10ftPair} kg/10ft pair)
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <label className="text-xs font-semibold text-muted-foreground block mb-1">Bracket Weight</label>
          <Select
            value={String(bracketWeight)}
            onValueChange={(v) => onChange({ ...overrides, bracketWeight: +v as BracketOption, weights: { ...overrides.weights, brackets: undefined as any } })}
          >
            <SelectTrigger className="h-10 text-sm"><SelectValue /></SelectTrigger>
            <SelectContent>
              {BRACKET_OPTIONS.map((b) => (
                <SelectItem key={b} value={String(b)} className="text-sm">{b} kg</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="overflow-x-auto -mx-2">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border">
              <th className="text-left py-2 px-2 font-bold text-muted-foreground">Item</th>
              <th className="text-right py-2 px-2 font-bold text-muted-foreground w-24">Wt (kg)</th>
              <th className="text-right py-2 px-2 font-bold text-muted-foreground w-24">Rate ₹</th>
              <th className="text-right py-2 px-2 font-bold text-muted-foreground w-24">Cost ₹</th>
            </tr>
          </thead>
          <tbody>
            {costing.items.map((item) => {
              const key = item.id as MaterialKey;
              const isWeightOverridden = overrides.weights[key] !== undefined;
              const autoWt = auto.values[key] ?? 0;
              const isRateOverridden = overrides.rates[key] !== undefined;

              return (
                <tr key={key} className="border-b border-border/50 align-top">
                  <td className="py-2 px-2">
                    <span className="font-semibold">{item.name}</span>
                    {hasDimensions && (
                      <span className="block text-[10px] text-muted-foreground/70 leading-tight mt-0.5">
                        {item.formula}
                      </span>
                    )}
                    {isWeightOverridden && (
                      <button
                        onClick={() => resetWeight(key)}
                        className="flex items-center gap-0.5 text-[10px] text-primary hover:underline mt-0.5"
                      >
                        <RotateCcw className="h-2.5 w-2.5" /> reset
                      </button>
                    )}
                  </td>
                  <td className="py-1 px-1">
                    <StableInput
                      value={isWeightOverridden ? overrides.weights[key]! : (hasDimensions ? autoWt : ("" as any))}
                      placeholder={hasDimensions ? String(autoWt) : "0"}
                      highlight={isWeightOverridden}
                      onChange={(val) => setWeight(key, val)}
                    />
                  </td>
                  <td className="py-1 px-1">
                    <StableInput
                      value={isRateOverridden ? overrides.rates[key]! : DEFAULT_MATERIAL_RATES[key]}
                      placeholder={String(DEFAULT_MATERIAL_RATES[key])}
                      highlight={isRateOverridden}
                      onChange={(val) => setRate(key, val)}
                    />
                  </td>
                  <td className="py-2 px-2 text-right font-bold tabular-nums">₹{fmt(item.cost)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Gearbox toggle */}
      <div className="flex items-center justify-between gap-3 py-1 border-b border-border/50">
        <div className="flex items-center gap-2">
          <Switch
            checked={overrides.gearboxEnabled}
            onCheckedChange={(v) => onChange({ ...overrides, gearboxEnabled: v })}
          />
          <span className="text-sm font-semibold">Gearbox</span>
        </div>
        <div className="flex items-center gap-2">
          <NumberInput value={overrides.gearboxRate} onChange={(val) => onChange({ ...overrides, gearboxRate: val })} />
          <span className="text-sm font-bold w-20 text-right tabular-nums">₹{fmt(costing.gearboxCost)}</span>
        </div>
      </div>

      {/* Extra Expense */}
      <div className="flex items-center justify-between gap-3 py-1 border-b border-border/50">
        <div>
          <span className="text-sm font-semibold">Extra Expense</span>
          <span className="block text-[10px] text-muted-foreground/60">Kharcha (बिजली, रॉड, misc)</span>
        </div>
        <NumberInput value={overrides.extraExpense} onChange={(val) => onChange({ ...overrides, extraExpense: val })} />
      </div>

      {/* Labour */}
      <div className="flex items-center justify-between gap-3 py-1">
        <div>
          <span className="text-sm font-semibold">Labour</span>
          <span className="block text-[10px] text-muted-foreground/60">
            {costing.labourArea} sq ft × ₹{overrides.labourRate}/sqft
          </span>
        </div>
        <div className="flex items-center gap-2">
          <NumberInput value={overrides.labourRate} onChange={(val) => onChange({ ...overrides, labourRate: val })} />
          <span className="text-sm font-bold w-20 text-right tabular-nums">₹{fmt(costing.labourCost)}</span>
        </div>
      </div>

      {/* Totals */}
      <div className="border-t-2 border-primary/20 pt-3 space-y-1.5">
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Material Total</span>
          <span className="font-bold">₹{fmt(costing.totalMaterialCost)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Gearbox</span>
          <span className="font-bold">₹{fmt(costing.gearboxCost)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Extra Expense</span>
          <span className="font-bold">₹{fmt(costing.extraExpense)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-muted-foreground">Labour</span>
          <span className="font-bold">₹{fmt(costing.labourCost)}</span>
        </div>
        <div className="flex justify-between text-base font-extrabold pt-1 border-t border-border">
          <span>Material Final Total</span>
          <span className="text-primary">₹{fmt(costing.finalTotal)}</span>
        </div>
        {(() => {
          const totalWeight = Math.round(costing.items.reduce((s, i) => s + i.weight, 0) * 10) / 10;
          const avgRate = totalWeight > 0 ? Math.round(costing.finalTotal / totalWeight) : 0;
          return (
            <div className="mt-2 rounded-xl bg-primary/10 p-3 space-y-1">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Total Weight</span>
                <span className="font-extrabold">{totalWeight} kg</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Average Rate (₹/kg)</span>
                <span className="font-extrabold text-primary">₹{fmt(avgRate)} / kg</span>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
