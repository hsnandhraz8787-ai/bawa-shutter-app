/**
 * Material Costing Module
 * Auto-calculates weights based on shutter dimensions, but allows full manual override.
 * Gearbox is a fixed-cost item (not weight-based) with on/off toggle.
 * Labour is calculated as rate × area (sq ft).
 * Extra Expense is a fixed cost for misc items.
 *
 * NEW FORMULAS:
 * - Strip (0.80 mm): 0.285 kg per sq ft → Strip = totalSqFt × 0.285
 * - Shaft: 35% of strip weight → Shaft = Strip × 0.35
 * - Side Guide: 3 sizes (3"/4"/6") with different kg per 10ft pair
 * - Brackets: user picks 7 / 9 / 12 / 20 kg
 */

export interface MaterialItem {
  id: string;
  name: string;
  weight: number;
  weightManual: boolean;
  rate: number;
  cost: number;
  formula?: string; // human-readable formula for transparency
}

export interface MaterialCosting {
  items: MaterialItem[];
  finalWidth: number;
  finalHeight: number;
  areaSqFt: number;
  labourRate: number;
  labourArea: number;
  labourCost: number;
  extraExpense: number;
  gearboxCost: number;
  gearboxEnabled: boolean;
  totalMaterialCost: number;
  finalTotal: number;
}

// Default rates (₹/kg or ₹/unit)
export const DEFAULT_MATERIAL_RATES: Record<string, number> = {
  strip: 98,
  side_guide: 82,
  bottom_plate: 85,
  shaft: 80,
  top_cover: 95,
  brackets: 80,
  gearbox: 1750,
};

// Side guide sizes — kg per 10 ft pair
export const SIDE_GUIDE_SIZES = {
  "3in": { label: '3"', kgPer10ftPair: 22 },
  "4in": { label: '4"', kgPer10ftPair: 28 },
  "6in": { label: '6"', kgPer10ftPair: 48 },
} as const;
export type SideGuideSize = keyof typeof SIDE_GUIDE_SIZES;

// Bracket weight options (kg)
export const BRACKET_OPTIONS = [7, 9, 12, 20] as const;
export type BracketOption = typeof BRACKET_OPTIONS[number];

// Strip thickness options — kg per ft (single strip)
export const STRIP_TYPES = {
  "0.70": { label: "0.70 mm", kgPerFt: 0.250 },
  "0.80": { label: "0.80 mm", kgPerFt: 0.285 },
} as const;
export type StripType = keyof typeof STRIP_TYPES;

// Constants
const STRIPS_PER_10FT = 35;             // 35 strips per 10 ft of side-guide height
const SHAFT_RATIO = 0.35;               // 35% of strip weight
const BOTTOM_PLATE_KG_PER_FT = 1.2;
const TOP_COVER_KG_PER_FT = 1.2;
const WIDTH_EXTRA_FT = 0.67;

/**
 * Compute final dimensions for material costing based on size type.
 */
export function getCostingDimensions(
  widthFt: number,
  heightFt: number,
  widthComplete: boolean,
  heightComplete: boolean
): { finalWidth: number; finalHeight: number } {
  const finalWidth = widthComplete ? widthFt : widthFt + WIDTH_EXTRA_FT;
  const finalHeight = heightComplete ? Math.max(0, heightFt - 1.5) : heightFt;
  return { finalWidth, finalHeight };
}

export interface AutoWeightResult {
  values: Record<string, number>;
  formulas: Record<string, string>;
}

export function calcAutoWeights(
  finalWidth: number,
  finalHeight: number,
  sideGuideSize: SideGuideSize,
  bracketWeight: BracketOption,
  stripType: StripType = "0.70"
): AutoWeightResult {
  const stripCount = Math.round((finalHeight / 10) * STRIPS_PER_10FT);
  const kgPerFt = STRIP_TYPES[stripType].kgPerFt;
  const singleStrip = finalWidth * kgPerFt;
  const strip = stripCount * singleStrip;
  const shaft = strip * SHAFT_RATIO;
  const sgKg = SIDE_GUIDE_SIZES[sideGuideSize].kgPer10ftPair;
  const sideGuide = (finalHeight / 10) * sgKg;
  const bottomPlate = finalWidth * BOTTOM_PLATE_KG_PER_FT;
  const topCover = (finalWidth + 1) * TOP_COVER_KG_PER_FT;

  const r = (n: number) => Math.round(n * 10) / 10;

  return {
    values: {
      strip: r(strip),
      side_guide: r(sideGuide),
      bottom_plate: r(bottomPlate),
      shaft: r(shaft),
      top_cover: r(topCover),
      brackets: bracketWeight,
    },
    formulas: {
      strip: `${stripCount} strips × (${finalWidth.toFixed(2)} ft width × ${kgPerFt} kg/ft) = ${r(strip)} kg`,
      shaft: `${r(strip)} × 0.35 = ${r(shaft)} kg`,
      side_guide: `(${finalHeight.toFixed(1)} ÷ 10) × ${sgKg} = ${r(sideGuide)} kg`,
      bottom_plate: `${finalWidth.toFixed(2)} × 1.2 = ${r(bottomPlate)} kg`,
      top_cover: `(${finalWidth.toFixed(2)} + 1) × 1.2 = ${r(topCover)} kg`,
      brackets: `Fixed: ${bracketWeight} kg`,
    },
  };
}

const ITEM_NAMES: Record<string, string> = {
  strip: "Strip",
  side_guide: "Side Guide",
  bottom_plate: "Bottom Plate",
  shaft: "Shaft",
  top_cover: "Top Cover",
  brackets: "Brackets",
};

export const MATERIAL_KEYS = ["strip", "side_guide", "bottom_plate", "shaft", "top_cover", "brackets"] as const;
export type MaterialKey = typeof MATERIAL_KEYS[number];

export interface MaterialOverrides {
  weights: Partial<Record<MaterialKey, number>>;
  rates: Partial<Record<MaterialKey, number>>;
  stripType: StripType;
  sideGuideSize: SideGuideSize;
  bracketWeight: BracketOption;
  labourRate: number;
  extraExpense: number;
  gearboxEnabled: boolean;
  gearboxRate: number;
}

export function getDefaultOverrides(): MaterialOverrides {
  return {
    weights: {},
    rates: {},
    stripType: "0.70",
    sideGuideSize: "4in",
    bracketWeight: 7,
    labourRate: 28,
    extraExpense: 1000,
    gearboxEnabled: true,
    gearboxRate: 1750,
  };
}

export function calcMaterialCosting(
  widthFt: number,
  heightFt: number,
  widthComplete: boolean,
  heightComplete: boolean,
  overrides: MaterialOverrides
): MaterialCosting {
  // Backward compat — older saved drafts may not have these fields
  const stripType: StripType = (overrides?.stripType ?? "0.70");
  const sideGuideSize: SideGuideSize = (overrides?.sideGuideSize ?? "4in");
  const bracketWeight: BracketOption = (overrides?.bracketWeight ?? 7);
  const labourRate = overrides?.labourRate ?? 28;
  const gearboxEnabled = overrides?.gearboxEnabled ?? true;
  const extraExpense = Math.round(overrides?.extraExpense ?? 0);

  if (!widthFt || !heightFt || widthFt <= 0 || heightFt <= 0) {
    return {
      items: MATERIAL_KEYS.map((key) => ({
        id: key,
        name: key === "strip" ? `Strip (${STRIP_TYPES[stripType].label})` : ITEM_NAMES[key],
        weight: 0,
        weightManual: false,
        rate: overrides?.rates?.[key] ?? DEFAULT_MATERIAL_RATES[key],
        cost: 0,
        formula: "Enter width & height",
      })),
      finalWidth: 0,
      finalHeight: 0,
      areaSqFt: 0,
      labourRate,
      labourArea: 0,
      labourCost: 0,
      extraExpense,
      gearboxCost: 0,
      gearboxEnabled,
      totalMaterialCost: 0,
      finalTotal: 0,
    };
  }

  const { finalWidth, finalHeight } = getCostingDimensions(widthFt, heightFt, widthComplete, heightComplete);
  const auto = calcAutoWeights(finalWidth, finalHeight, sideGuideSize, bracketWeight, stripType);

  const items: MaterialItem[] = MATERIAL_KEYS.map((key) => {
    const rate = overrides?.rates?.[key] ?? DEFAULT_MATERIAL_RATES[key];
    const weightManual = overrides?.weights?.[key] !== undefined;
    const weight = weightManual ? overrides.weights[key]! : (auto.values[key] ?? 0);
    const cost = Math.round(weight * rate);
    const name = key === "strip" ? `Strip (${STRIP_TYPES[stripType].label})` : ITEM_NAMES[key];
    return {
      id: key,
      name,
      weight,
      weightManual,
      rate,
      cost,
      formula: weightManual ? `Manual: ${weight} kg` : auto.formulas[key],
    };
  });

  const totalMaterialCost = items.reduce((s, i) => s + i.cost, 0);

  const labourArea = Math.round(finalWidth * finalHeight * 10) / 10;
  const labourCost = Math.round(labourArea * labourRate);

  const gearboxRate = overrides?.gearboxRate ?? 1750;
  const gearboxCost = gearboxEnabled ? Math.round(gearboxRate) : 0;

  const finalTotal = totalMaterialCost + labourCost + gearboxCost + extraExpense;

  return {
    items,
    finalWidth: Math.round(finalWidth * 100) / 100,
    finalHeight: Math.round(finalHeight * 100) / 100,
    areaSqFt: labourArea,
    labourRate,
    labourArea,
    labourCost,
    extraExpense,
    gearboxCost,
    gearboxEnabled,
    totalMaterialCost,
    finalTotal,
  };
}
