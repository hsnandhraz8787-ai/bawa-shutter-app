import type { AppSettings } from "./settings";

export type InputUnit = "feet" | "inches";

export interface ShutterInput {
  id: string;
  widthFeet: number;
  heightFeet: number;
  inputUnit: InputUnit;
  widthRaw?: number; // original value in chosen unit
  heightRaw?: number;
  widthComplete: boolean;  // true = no +8" adjustment
  heightComplete: boolean; // true = no +1.6ft adjustment
  hasGearbox: boolean;
  hasMotorShaft: boolean;
  hasGrill?: boolean;
  grillHeightFeet?: number;   // grill portion height in feet
  grillHeightInches?: number; // additional inches for grill portion
  grillRate?: number;
  hasPerforated?: boolean;
  perforatedHeightFeet?: number;
  perforatedHeightInches?: number;
  perforatedRate?: number;
  photos: string[]; // base64
  // Per-shutter rate overrides (undefined = use global default)
  sqFtRate?: number;
  bearingRate?: number;
  gearboxPrice?: number;
  motorShaftPrice?: number;
  topCoverRate?: number;
  gstEnabled?: boolean;
  // Square meter mode: single flat rate per sq m, no hardware add-ons
  priceMode?: "sqft" | "sqm";
  sqmRate?: number;
  sameSizeEnabled?: boolean;
  sameSizeCount?: number;
}

export interface ShutterCalc {
  input: ShutterInput;
  finalWidthFt: number;
  finalHeightFt: number;
  areaSqFt: number;
  areaSqM: number;
  stripAreaSqFt: number;
  shutterAmount: number;
  grillHeightFt: number;
  grillAreaSqFt: number;
  grillAmount: number;
  perforatedHeightFt: number;
  perforatedAreaSqFt: number;
  perforatedAmount: number;
  bearingQty: number;
  bearingRate: number;
  bearingAmount: number;
  topCoverFt: number;
  topCoverAmount: number;
  gearboxAmount: number;
  motorShaftAmount: number;
  subtotal: number;
}

export const SQFT_PER_SQM = 10.7639;

export function calcCustomItemsGstTotal(items: { amount: number; gstEnabled?: boolean }[]): number {
  return items.reduce((t, i) => t + (i.gstEnabled ? Math.round((i.amount || 0) * 0.18) : 0), 0);
}

export function getShutterCount(input: Pick<ShutterInput, "sameSizeEnabled" | "sameSizeCount">): number {
  if (!input.sameSizeEnabled) return 1;
  const count = Number.isFinite(input.sameSizeCount) ? input.sameSizeCount ?? 1 : 1;
  return Math.max(1, Math.floor(count));
}

export function calcShutterLineTotal(unitAmount: number, input: Pick<ShutterInput, "sameSizeEnabled" | "sameSizeCount">): number {
  return Math.round(unitAmount) * getShutterCount(input);
}

export function calcShutterGstLineTotal(unitSubtotal: number, input: ShutterInput): number {
  if (!input.gstEnabled) return 0;
  return Math.round(Math.round(unitSubtotal) * 0.18) * getShutterCount(input);
}

export function calcShutterGrossLineTotal(unitSubtotal: number, input: ShutterInput): number {
  const roundedSubtotal = Math.round(unitSubtotal);
  const unitGst = input.gstEnabled ? Math.round(roundedSubtotal * 0.18) : 0;
  return (roundedSubtotal + unitGst) * getShutterCount(input);
}

/** Auto bearing rate based on area slab: base 750 up to 100 sqft, +50 per 25 sqft after */
export function calcAutoBearingRate(areaSqFt: number): number {
  if (areaSqFt <= 100) return 750;
  return 750 + Math.floor((areaSqFt - 100) / 25) * 50;
}

export function calcShutter(s: ShutterInput, cfg: AppSettings): ShutterCalc {
  // If either dimension is missing, return zeroed calc
  if (!s.widthFeet || !s.heightFeet) {
    return {
      input: s,
      finalWidthFt: 0,
      finalHeightFt: 0,
      areaSqFt: 0,
      areaSqM: 0,
      stripAreaSqFt: 0,
      shutterAmount: 0,
      grillHeightFt: 0,
      grillAreaSqFt: 0,
      grillAmount: 0,
      perforatedHeightFt: 0,
      perforatedAreaSqFt: 0,
      perforatedAmount: 0,
      bearingQty: 0,
      bearingRate: 0,
      bearingAmount: 0,
      topCoverFt: 0,
      topCoverAmount: 0,
      gearboxAmount: 0,
      motorShaftAmount: 0,
      subtotal: 0,
    };
  }

  // Use per-shutter rates if set, otherwise fall back to global defaults
  const rateSqFt = s.sqFtRate ?? cfg.sqFtRate;
  const priceGearbox = s.gearboxPrice ?? cfg.gearboxPrice;
  const priceMotorShaft = s.motorShaftPrice ?? cfg.motorPrice;
  const rateTopCover = s.topCoverRate ?? cfg.topCoverRate;
  const rateGrill = s.grillRate ?? cfg.grillRate;
  const ratePerforated = s.perforatedRate ?? cfg.perforatedRate;

  // Width: add 8 inches unless "Complete Size" is on
  const finalWidthFt = s.widthComplete ? s.widthFeet : s.widthFeet + 8 / 12;

  // Height: add 1.6 ft unless "Complete Size" is on
  const finalHeightFt = s.heightComplete ? s.heightFeet : s.heightFeet + 1.6;

  const areaSqFtRaw = finalWidthFt * finalHeightFt;

  // Bearing rate: per-shutter override → auto-calc from area slab
  const rateBearing = s.bearingRate ?? calcAutoBearingRate(areaSqFtRaw);

  const r2 = (v: number) => Math.round(v * 100) / 100;
  const r1 = (v: number) => Math.round(v * 10) / 10;

  const areaSqFt = r2(finalWidthFt * finalHeightFt);
  const areaSqM = r2(areaSqFt / SQFT_PER_SQM);

  // Square meter mode: single flat rate, no hardware add-ons
  if (s.priceMode === "sqm") {
    const rateSqm = s.sqmRate ?? cfg.sqmRate;
    const shutterAmount = Math.round(areaSqM * rateSqm);
    return {
      input: s,
      finalWidthFt: r1(finalWidthFt),
      finalHeightFt: r1(finalHeightFt),
      areaSqFt: r1(areaSqFt),
      areaSqM,
      stripAreaSqFt: 0,
      shutterAmount,
      grillHeightFt: 0,
      grillAreaSqFt: 0,
      grillAmount: 0,
      perforatedHeightFt: 0,
      perforatedAreaSqFt: 0,
      perforatedAmount: 0,
      bearingQty: 0,
      bearingRate: 0,
      bearingAmount: 0,
      topCoverFt: 0,
      topCoverAmount: 0,
      gearboxAmount: 0,
      motorShaftAmount: 0,
      subtotal: shutterAmount,
    };
  }

  // Grill portion (part of shutter height that uses grill rate instead of strip rate)
  let grillHeightFt = 0;
  if (s.hasGrill) {
    grillHeightFt = (s.grillHeightFeet || 0) + (s.grillHeightInches || 0) / 12;
  }
  let perforatedHeightFt = 0;
  if (s.hasPerforated) {
    perforatedHeightFt = (s.perforatedHeightFeet || 0) + (s.perforatedHeightInches || 0) / 12;
  }
  // Cap combined extras to total height
  const maxExtra = finalHeightFt;
  if (grillHeightFt + perforatedHeightFt > maxExtra) {
    const overflow = grillHeightFt + perforatedHeightFt - maxExtra;
    perforatedHeightFt = Math.max(0, perforatedHeightFt - overflow);
    if (grillHeightFt + perforatedHeightFt > maxExtra) {
      grillHeightFt = Math.max(0, maxExtra - perforatedHeightFt);
    }
  }
  const grillAreaSqFt = r2(finalWidthFt * grillHeightFt);
  const grillAmount = Math.round(grillAreaSqFt * rateGrill);
  const perforatedAreaSqFt = r2(finalWidthFt * perforatedHeightFt);
  const perforatedAmount = Math.round(perforatedAreaSqFt * ratePerforated);

  const stripAreaSqFt = r2(areaSqFt - grillAreaSqFt - perforatedAreaSqFt);
  const shutterAmount = Math.round(stripAreaSqFt * rateSqFt);

  // Bearings: skip entirely if Motor + Shaft is selected
  let bearingQty = 0;
  let bearingAmount = 0;
  if (!s.hasMotorShaft) {
    bearingQty = Math.floor(finalWidthFt / 2);
    if (s.hasGearbox) bearingQty += 1;
    bearingAmount = r2(bearingQty * rateBearing);
  }

  // Top cover: final width + 1 ft
  const topCoverFt = r2(finalWidthFt + 1);
  const topCoverAmount = r2(topCoverFt * rateTopCover);

  const gearboxAmount = s.hasGearbox ? priceGearbox : 0;
  const motorShaftAmount = s.hasMotorShaft ? priceMotorShaft : 0;

  const subtotal = r2(shutterAmount + grillAmount + perforatedAmount + bearingAmount + topCoverAmount + gearboxAmount + motorShaftAmount);

  return {
    input: s,
    finalWidthFt: r1(finalWidthFt),
    finalHeightFt: r1(finalHeightFt),
    areaSqFt: r1(areaSqFt),
    areaSqM,
    stripAreaSqFt: r1(stripAreaSqFt),
    shutterAmount,
    grillHeightFt: r1(grillHeightFt),
    grillAreaSqFt: r1(grillAreaSqFt),
    grillAmount,
    perforatedHeightFt: r1(perforatedHeightFt),
    perforatedAreaSqFt: r1(perforatedAreaSqFt),
    perforatedAmount,
    bearingQty,
    bearingRate: bearingQty > 0 ? rateBearing : 0,
    bearingAmount,
    topCoverFt: r1(topCoverFt),
    topCoverAmount,
    gearboxAmount,
    motorShaftAmount,
    subtotal,
  };
}
