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
  billStartNo: number;
  lastBillNo?: number;
}

const STORAGE_KEY = "bawa_settings";

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const merged = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      const start = Math.floor(Number(merged.billStartNo));
      const last = Math.floor(Number(merged.lastBillNo));
      return {
        ...merged,
        billStartNo: Number.isFinite(start) && start >= 1 ? start : DEFAULT_SETTINGS.billStartNo,
        lastBillNo: Number.isFinite(last) && last >= 0 ? last : DEFAULT_SETTINGS.lastBillNo,
      };
    }
  } catch {}
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(s: AppSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(s));
}
