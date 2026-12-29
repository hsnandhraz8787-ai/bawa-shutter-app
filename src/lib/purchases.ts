import { INDIA_TZ, dateKeyIST, todayIST } from "./utils";

export interface PurchaseBill {
  id: string;
  supplierName: string;
  supplierGstin?: string;
  billNo?: string;
  /** ISO date (YYYY-MM-DD) */
  billDate: string;
  taxable: number;
  gst: number;
  total: number;
  note?: string;
  /** Uploaded bill photo/PDF as data URL (compressed image) */
  photoData?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface GstMonthAmounts {
  key: string;
  saleTaxable: number;
  saleGst: number;
  purchaseTaxable: number;
  purchaseGst: number;
}

export interface GstMonthBalance extends GstMonthAmounts {
  /** Positive means payable to government; negative means input credit available. */
  openingBalance: number;
  currentBalance: number;
  closingBalance: number;
}

const KEY = "bawa_purchases";
export const PURCHASE_DELETE_CODE = "123456";

export function loadPurchases(): PurchaseBill[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as PurchaseBill[];
  } catch {}
  return [];
}

function persist(list: PurchaseBill[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function savePurchase(p: PurchaseBill) {
  const all = loadPurchases();
  const idx = all.findIndex((x) => x.id === p.id);
  const updatedAt = new Date().toISOString();
  if (idx >= 0) {
    const previous = all[idx];
    all[idx] = { ...previous, ...p, createdAt: previous.createdAt || p.createdAt, updatedAt };
  } else {
    all.unshift({ ...p, updatedAt: p.updatedAt || updatedAt });
  }
  persist(all);
}

const normalizeIdentity = (value?: string) => (value || "").trim().toUpperCase().replace(/\s+/g, " ");

/** A supplier's bill number is its stable identity. Existing entries being edited are excluded by id. */
export function findDuplicatePurchase(
  purchase: Pick<PurchaseBill, "id" | "supplierName" | "supplierGstin" | "billNo">,
  list: PurchaseBill[] = loadPurchases(),
): PurchaseBill | undefined {
  const billNo = normalizeIdentity(purchase.billNo);
  if (!billNo) return undefined;
  const supplierGstin = normalizeIdentity(purchase.supplierGstin);
  const supplierName = normalizeIdentity(purchase.supplierName);
  if (!supplierGstin && !supplierName) return undefined;

  return list.find((candidate) => {
    if (candidate.id === purchase.id) return false;
    const candidateGstin = normalizeIdentity(candidate.supplierGstin);
    const candidateName = normalizeIdentity(candidate.supplierName);
    const sameSupplier = supplierGstin && candidateGstin
      ? candidateGstin === supplierGstin
      : !!supplierName && candidateName === supplierName;
    return sameSupplier && normalizeIdentity(candidate.billNo) === billNo;
  });
}

/** Applies each month's GST movement to the balance carried from all earlier months. */
export function calculateGstCarryForward(rows: GstMonthAmounts[]): GstMonthBalance[] {
  let carried = 0;
  return [...rows]
    .sort((a, b) => a.key.localeCompare(b.key))
    .map((row) => {
      const openingBalance = carried;
      const currentBalance = row.saleGst - row.purchaseGst;
      carried = Math.round((openingBalance + currentBalance) * 100) / 100;
      return { ...row, openingBalance, currentBalance, closingBalance: carried };
    });
}

export function deletePurchase(id: string) {
  persist(loadPurchases().filter((p) => p.id !== id));
}

export function newPurchase(): PurchaseBill {
  return {
    id: crypto.randomUUID(),
    supplierName: "",
    billDate: todayIST(),
    taxable: 0,
    gst: 0,
    total: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export function monthKey(date: string): string {
  const key = dateKeyIST(date);
  return key ? key.slice(0, 7) : "unknown";
}

export function monthLabel(key: string): string {
  const [y, m] = key.split("-").map(Number);
  if (!y || !m) return key;
  return new Date(Date.UTC(y, m - 1, 1, 12, 0, 0)).toLocaleDateString("en-IN", {
    timeZone: INDIA_TZ,
    month: "long",
    year: "numeric",
  });
}

export function inr(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}
