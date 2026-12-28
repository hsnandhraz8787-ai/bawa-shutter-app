import { DEFAULT_SETTINGS } from "./constants";
import type { ProductType } from "./products";

export interface AppSettings {
  sqFtRate: number;
  sqmRate: number;
  bearingRate: number;
  gearboxPrice: number;
  motorPrice: number;
  topCoverRate: number;
  grillRate: number;
  perforatedRate: number;
  additionalDetails: string;
  paymentTerms: string;
  defaultProduct: ProductType;
  upiId: string;
  pdfTheme: string;
}

const STORAGE_KEY = "bawa_settings";

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {}
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(s: AppSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}
