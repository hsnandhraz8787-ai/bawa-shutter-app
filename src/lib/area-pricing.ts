import type { CustomItem } from "@/components/CustomItemForm";
import type { ProductType } from "./products";
import { PRODUCT_LIST } from "./products";

export const AREA_PRICED_PRODUCTS = ["polycarbonate_shutter", "garage_door"] as const;
export type AreaPricedProduct = (typeof AREA_PRICED_PRODUCTS)[number];

export interface AreaPricingInput {
  widthFt: number;
  heightFt: number;
  ratePerSqFt: number;
  gstEnabled: boolean;
}

export type AreaPricingByProduct = Partial<Record<AreaPricedProduct, AreaPricingInput>>;

export function isAreaPricedProduct(productType: ProductType): productType is AreaPricedProduct {
  return productType === "polycarbonate_shutter" || productType === "garage_door";
}

export function emptyAreaPricing(): AreaPricingInput {
  return { widthFt: 0, heightFt: 0, ratePerSqFt: 0, gstEnabled: false };
}

export function calculateAreaPrice(input: AreaPricingInput): { areaSqFt: number; amount: number } {
  const widthFt = Number.isFinite(input.widthFt) && input.widthFt > 0 ? input.widthFt : 0;
  const heightFt = Number.isFinite(input.heightFt) && input.heightFt > 0 ? input.heightFt : 0;
  const rate = Number.isFinite(input.ratePerSqFt) && input.ratePerSqFt > 0 ? input.ratePerSqFt : 0;
  const areaSqFt = Math.round(widthFt * heightFt * 100) / 100;
  const amount = Math.round(areaSqFt * rate * 100) / 100;
  return { areaSqFt, amount };
}

export function createAreaPricingItem(
  productType: ProductType,
  input: AreaPricingInput,
): CustomItem | null {
  if (!isAreaPricedProduct(productType)) return null;
  const config = PRODUCT_LIST.find((product) => product.id === productType);
  if (!config) return null;
  const { areaSqFt, amount } = calculateAreaPrice(input);
  if (areaSqFt <= 0 || amount <= 0) return null;

  return {
    id: `area-${productType}`,
    name: `${config.label} (${input.widthFt} × ${input.heightFt} ft)`,
    quantity: areaSqFt,
    rate: input.ratePerSqFt,
    amount,
    gstEnabled: input.gstEnabled,
  };
}