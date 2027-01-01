import { ShutterInput } from "./calculation";
import type { CustomItem } from "@/components/CustomItemForm";
import type { ProductType } from "./products";
import type { AreaPricingByProduct } from "./area-pricing";
import type { AppSettings } from "./settings";
import type { MaterialOverrides } from "./material-costing";

export interface SavedQuotation {
  id: string;
  quotationNo: string;
  customerName: string;
  customerPhone?: string;
  billingAddress?: string;
  siteAddress?: string;
  productType?: ProductType;
  shutters: ShutterInput[];
  customItems?: CustomItem[];
  areaPricingByProduct?: AreaPricingByProduct;
  materialOverridesList?: MaterialOverrides[];
  customDetails?: string;
  customPaymentTerms?: string;
  netAfterDiscountStr?: string;
  discountNote?: string;
  settingsSnapshot?: AppSettings;
  grandTotal: number;
  /** Optional CRM follow-up reminder (YYYY-MM-DD in Asia/Kolkata) */
  followUpDate?: string;
  followUpNote?: string;
  followUpStatus?: "pending" | "won" | "lost";
  createdAt: string;
  updatedAt: string;
}

const STORAGE_KEY = "bawa_quotations";
const ACTIVE_KEY = "bawa_active_quotation";

export function loadAllQuotations(): SavedQuotation[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

function saveAllQuotations(quotations: SavedQuotation[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(quotations));
}

export function saveQuotation(q: SavedQuotation) {
  const all = loadAllQuotations();
  const idx = all.findIndex((x) => x.id === q.id);
  if (idx >= 0) {
    all[idx] = { ...q, updatedAt: new Date().toISOString() };
  } else {
    all.unshift(q);
  }
  saveAllQuotations(all);
}

export function deleteQuotation(id: string) {
  const all = loadAllQuotations().filter((q) => q.id !== id);
  saveAllQuotations(all);
}

export function getActiveQuotationId(): string | null {
  return localStorage.getItem(ACTIVE_KEY);
}

export function setActiveQuotationId(id: string | null) {
  if (id) localStorage.setItem(ACTIVE_KEY, id);
  else localStorage.removeItem(ACTIVE_KEY);
}
