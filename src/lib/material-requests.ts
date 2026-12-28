// Worker Material Request — clean structured payload
import { STRIP_TYPES, StripType } from "./material-costing";

export const SIDE_GUIDE_INCHES = ["3", "4", "6"] as const;
export const SPRING_NOS = ["No 5", "No 4", "No 3", "No 2", "No 0", "Double Zero"] as const;
export const BRACKET_SIZES = ["13 × 15", "14 × 16", "15 × 17"] as const;

export type SideGuideInch = typeof SIDE_GUIDE_INCHES[number];
export type SpringNo = typeof SPRING_NOS[number];
export type BracketSize = typeof BRACKET_SIZES[number];

export interface ShutterStrip {
  widthFt: number;
  heightFt: number;
  stripType: StripType;
}

export interface MaterialRequestPayload {
  customerName?: string;
  shutters: ShutterStrip[];
  sideGuide: { inch: SideGuideInch | ""; pairs: number; lengthFt: number };
  spring: { no: SpringNo | ""; pairs: number; fullBag: boolean; bags: number };
  bottomPlate: { lengthFt: number; pcs: number };
  sideLockKg: number;
  bracket: { size: BracketSize | ""; pairs: number };
  other: string;
  // legacy
  brackets?: Record<string, number>;
  springs?: Record<string, number>;
  springBags?: number;
}

export const emptyPayload = (): MaterialRequestPayload => ({
  customerName: "",
  shutters: [],
  sideGuide: { inch: "", pairs: 0, lengthFt: 0 },
  spring: { no: "", pairs: 0, fullBag: false, bags: 0 },
  bottomPlate: { lengthFt: 0, pcs: 0 },
  sideLockKg: 0,
  bracket: { size: "", pairs: 0 },
  other: "",
});

export function isEmptyPayload(p: MaterialRequestPayload) {
  const hasShutter = (p.shutters || []).some((s) => s.widthFt > 0 && s.heightFt > 0);
  const hasSG = (p.sideGuide?.pairs > 0) && p.sideGuide.inch;
  const hasSp = p.spring && ((p.spring.fullBag && p.spring.bags > 0) || (p.spring.pairs > 0 && p.spring.no));
  const hasBp = (p.bottomPlate?.pcs > 0) && p.bottomPlate.lengthFt > 0;
  const hasLock = (p.sideLockKg ?? 0) > 0;
  const hasBr = (p.bracket?.pairs > 0) && p.bracket.size;
  const hasOther = !!p.other?.trim();
  return !(hasShutter || hasSG || hasSp || hasBp || hasLock || hasBr || hasOther);
}

export const stripCountFor = (heightFt: number) => Math.round(heightFt * 3.5); // 10ft → 35 strips
export const stripWeight = (widthFt: number, heightFt: number, t: StripType) =>
  Math.round(stripCountFor(heightFt) * widthFt * STRIP_TYPES[t].kgPerFt * 100) / 100;

// Render items as plain lines for display / PDF
export function payloadToLines(p: MaterialRequestPayload): string[] {
  const out: string[] = [];

  (p.shutters || []).forEach((s, i) => {
    if (s.widthFt > 0 && s.heightFt > 0) {
      const sc = stripCountFor(s.heightFt);
      const sw = stripWeight(s.widthFt, s.heightFt, s.stripType);
      const sqft = Math.round(s.widthFt * s.heightFt * 10) / 10;
      out.push(`Shutter ${i + 1}: ${s.widthFt} × ${s.heightFt} ft (${STRIP_TYPES[s.stripType].label}) — ${sc} strips, ${sw} kg, ${sqft} sq ft`);
    }
  });

  if (p.sideGuide?.inch && p.sideGuide.pairs > 0) {
    const len = p.sideGuide.lengthFt > 0 ? ` × ${p.sideGuide.lengthFt} ft` : "";
    out.push(`Side Guide ${p.sideGuide.inch}″${len}: ${p.sideGuide.pairs} pair (${p.sideGuide.pairs * 2} pcs)`);
  }
  if (p.spring) {
    if (p.spring.fullBag && p.spring.bags > 0) {
      out.push(`Spring Full Bag (50 kg): ${p.spring.bags} bag${p.spring.bags > 1 ? "s" : ""}`);
    }
    if (p.spring.no && p.spring.pairs > 0) {
      out.push(`Spring ${p.spring.no}: ${p.spring.pairs} pair (${p.spring.pairs * 2} pcs)`);
    }
  }
  if (p.bottomPlate?.pcs > 0 && p.bottomPlate.lengthFt > 0) {
    out.push(`Bottom Plate: ${p.bottomPlate.pcs} pcs × ${p.bottomPlate.lengthFt} ft`);
  }
  if ((p.sideLockKg ?? 0) > 0) out.push(`Side Strip Lock: ${p.sideLockKg} kg`);
  if (p.bracket?.size && p.bracket.pairs > 0) {
    out.push(`Bracket ${p.bracket.size}: ${p.bracket.pairs} pair (${p.bracket.pairs * 2} pcs)`);
  }
  if (p.other?.trim()) out.push(`Other: ${p.other.trim()}`);

  if (out.length === 0) {
    if (p.brackets) Object.entries(p.brackets).forEach(([k, n]) => { if (n > 0) out.push(`Bracket ${k}: ${n} pair`); });
    if (p.springs) Object.entries(p.springs).forEach(([k, n]) => { if (n > 0) out.push(`Spring ${k}: ${n} pair`); });
    if ((p.springBags ?? 0) > 0) out.push(`Spring Bag: ${p.springBags} × 50 kg`);
  }
  return out;
}
