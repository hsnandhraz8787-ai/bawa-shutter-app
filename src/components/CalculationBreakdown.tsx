import type { ShutterCalc } from "@/lib/calculation";
import { calcShutterLineTotal, getShutterCount } from "@/lib/calculation";
import type { AppSettings } from "@/lib/settings";

interface Props {
  calc: ShutterCalc;
  index: number;
  settings: AppSettings;
}

const fmt = (n: number) => n.toLocaleString("en-IN");

export default function CalculationBreakdown({ calc, index, settings }: Props) {
  if (calc.areaSqFt <= 0) return null;

  const si = calc.input;
  const rateSqFt = si.sqFtRate ?? settings.sqFtRate;
  const rateBearing = calc.bearingRate;
  const priceGearbox = si.gearboxPrice ?? settings.gearboxPrice;
  const priceMotorShaft = si.motorShaftPrice ?? settings.motorPrice;
  const rateTopCover = si.topCoverRate ?? settings.topCoverRate;
  const shutterCount = getShutterCount(si);
  const amountText = (amount: number) => shutterCount > 1 ? `₹${fmt(amount)} per shutter` : `₹${fmt(amount)}`;

  return (
    <div className="bg-muted rounded-2xl p-4 space-y-3">
      <h4 className="text-sm font-extrabold text-primary">
        Shutter {index + 1}{shutterCount > 1 ? ` — ${shutterCount} same-size shutters` : ""} — Calculation Breakdown
      </h4>

      {/* Size */}
      <div className="space-y-1.5 text-sm">
        <div className="flex justify-between">
          <span className="text-muted-foreground">Final Size</span>
          <span className="font-semibold">{calc.finalWidthFt} ft × {calc.finalHeightFt} ft</span>
        </div>

        {/* Area */}
        <div className="flex justify-between items-start">
          <div>
            <span className="text-muted-foreground">Area (Sq Ft)</span>
            <p className="text-xs text-muted-foreground/70">
              {calc.finalWidthFt} × {calc.finalHeightFt} = {calc.areaSqFt} sq ft
            </p>
          </div>
          <span className="font-semibold">{calc.areaSqFt} sq ft</span>
        </div>

        {si.priceMode === "sqm" ? (
          /* Square meter mode: single flat rate */
          <div className="border-t border-border pt-1.5 flex justify-between items-start">
            <div>
              <span className="text-muted-foreground">Shutter (Sq Meter Rate)</span>
              <p className="text-xs text-muted-foreground/70">
                {calc.areaSqM} sq m × ₹{fmt(si.sqmRate ?? settings.sqmRate)} = {amountText(calc.shutterAmount)}
              </p>
            </div>
            <span className="font-bold">₹{fmt(calc.shutterAmount)}</span>
          </div>
        ) : (
        <>
        {/* Shutter Cost */}
        <div className="border-t border-border pt-1.5 flex justify-between items-start">
          <div>
            <span className="text-muted-foreground">Shutter Strip</span>
            <p className="text-xs text-muted-foreground/70">
              {calc.stripAreaSqFt} sq ft × ₹{fmt(rateSqFt)} = {amountText(calc.shutterAmount)}
            </p>
          </div>
          <span className="font-bold">₹{fmt(calc.shutterAmount)}</span>
        </div>

        {/* Grill */}
        {calc.grillAmount > 0 && (
          <div className="flex justify-between items-start">
            <div>
              <span className="text-muted-foreground">Grill Section</span>
              <p className="text-xs text-muted-foreground/70">
                {calc.finalWidthFt} × {calc.grillHeightFt} = {calc.grillAreaSqFt} sq ft × ₹{fmt(si.grillRate ?? settings.grillRate)} = {amountText(calc.grillAmount)}
              </p>
            </div>
            <span className="font-bold">₹{fmt(calc.grillAmount)}</span>
          </div>
        )}

        {/* Perforated */}
        {calc.perforatedAmount > 0 && (
          <div className="flex justify-between items-start">
            <div>
              <span className="text-muted-foreground">Perforated Section</span>
              <p className="text-xs text-muted-foreground/70">
                {calc.finalWidthFt} × {calc.perforatedHeightFt} = {calc.perforatedAreaSqFt} sq ft × ₹{fmt(si.perforatedRate ?? settings.perforatedRate)} = {amountText(calc.perforatedAmount)}
              </p>
            </div>
            <span className="font-bold">₹{fmt(calc.perforatedAmount)}</span>
          </div>
        )}

        {/* Bearing */}
        {calc.bearingQty > 0 && (
          <div className="flex justify-between items-start">
            <div>
              <span className="text-muted-foreground">Bearings</span>
              <p className="text-xs text-muted-foreground/70">
                floor({calc.finalWidthFt} / 2){si.hasGearbox ? " + 1 (gearbox)" : ""} = {calc.bearingQty} pcs × ₹{fmt(rateBearing)} = {amountText(calc.bearingAmount)}
                {!si.bearingRate && <span className="ml-1 text-primary/60">(auto)</span>}
              </p>
            </div>
            <span className="font-bold">₹{fmt(calc.bearingAmount)}</span>
          </div>
        )}

        {/* Top Cover */}
        <div className="flex justify-between items-start">
          <div>
            <span className="text-muted-foreground">Top Cover</span>
            <p className="text-xs text-muted-foreground/70">
              {calc.finalWidthFt} + 1 = {calc.topCoverFt} r.ft × ₹{fmt(rateTopCover)} = {amountText(calc.topCoverAmount)}
            </p>
          </div>
          <span className="font-bold">₹{fmt(calc.topCoverAmount)}</span>
        </div>

        {/* Gearbox */}
        {calc.gearboxAmount > 0 && (
          <div className="flex justify-between items-start">
            <div>
              <span className="text-muted-foreground">Gearbox</span>
              <p className="text-xs text-muted-foreground/70">1 × ₹{fmt(priceGearbox)} = {amountText(calc.gearboxAmount)}</p>
            </div>
            <span className="font-bold">₹{fmt(calc.gearboxAmount)}</span>
          </div>
        )}

        {/* Motor + Shaft */}
        {calc.motorShaftAmount > 0 && (
          <div className="flex justify-between items-start">
            <div>
              <span className="text-muted-foreground">Motor + Shaft</span>
              <p className="text-xs text-muted-foreground/70">1 × ₹{fmt(priceMotorShaft)} = {amountText(calc.motorShaftAmount)}</p>
            </div>
            <span className="font-bold">₹{fmt(calc.motorShaftAmount)}</span>
          </div>
        )}
        </>
        )}
      </div>

      {/* Subtotal */}
      <div className="border-t-2 border-primary/20 pt-2 flex justify-between text-base font-extrabold">
        <div>
              <span>Subtotal{shutterCount > 1 ? ` (${shutterCount} shutters)` : ""}</span>
          {shutterCount > 1 && (
            <p className="text-xs font-normal text-muted-foreground">
              ₹{fmt(Math.round(calc.subtotal))} per shutter × {shutterCount} = ₹{fmt(calcShutterLineTotal(calc.subtotal, si))}
            </p>
          )}
        </div>
        <span className="text-primary">₹{fmt(calcShutterLineTotal(calc.subtotal, si))}</span>
      </div>
    </div>
  );
}
