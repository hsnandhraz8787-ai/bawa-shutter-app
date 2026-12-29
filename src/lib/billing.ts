export type BillUnit = "NOS" | "KG" | "SQFT" | "SQM" | "FT" | "MTR";

export const BILL_UNITS: BillUnit[] = ["NOS", "KG", "SQFT", "SQM", "FT", "MTR"];

export interface BillItem {
  id: string;
  description: string;
  hsn: string;
  /** Optional size helper (feet) */
  widthFt?: number;
  heightFt?: number;
  pieces?: number;
  /** Optional weight in kg for the whole line */
  weightKg?: number;
  qty: number;
  unit: BillUnit;
  rate: number;
  amount: number;
  gstRate: number; // 0, 5, 12, 18, 28
}

export type DocType = "tax_invoice" | "proforma" | "delivery_challan";

export const DOC_TYPES: { id: DocType; label: string; short: string }[] = [
  { id: "tax_invoice", label: "Tax Invoice", short: "Invoice" },
  { id: "proforma", label: "Proforma Invoice", short: "Proforma" },
  { id: "delivery_challan", label: "Delivery Challan", short: "Challan" },
];

export const docLabel = (t?: DocType) => DOC_TYPES.find((d) => d.id === (t || "tax_invoice"))!.label;

export interface Bill {
  id: string;
  docType: DocType;
  billNo: string;
  billDate: string; // yyyy-mm-dd
  partyName: string;
  partyGstin: string;
  partyPhone: string;
  partyAddress: string;
  shippingAddress: string;
  placeOfSupply: string;
  items: BillItem[];
  notes: string;
  roundOff: boolean;
  discountAmount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface BillTotals {
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  gstTotal: number;
  discount: number;
  roundOff: number;
  grandTotal: number;
}

/* ---------------- unit conversion helpers ---------------- */

export const SQFT_PER_SQM = 10.7639104;
export const FT_PER_MTR = 3.280839895;

export const sqftToSqm = (sqft: number) => sqft / SQFT_PER_SQM;
export const sqmToSqft = (sqm: number) => sqm * SQFT_PER_SQM;
export const ftToMtr = (ft: number) => ft / FT_PER_MTR;
export const mtrToFt = (m: number) => m * FT_PER_MTR;

/** Area of a line item in sq ft from width/height/pieces */
export function areaSqFt(item: Pick<BillItem, "widthFt" | "heightFt" | "pieces">): number {
  const w = item.widthFt || 0;
  const h = item.heightFt || 0;
  const p = item.pieces || 1;
  return round2(w * h * p);
}

/** Rate per kg for a line (amount / weight) */
export function ratePerKg(amount: number, weightKg?: number): number | null {
  if (!weightKg || weightKg <= 0) return null;
  return round2(amount / weightKg);
}

/** kg per sq ft for a line */
export function kgPerSqFt(weightKg?: number, sqft?: number): number | null {
  if (!weightKg || !sqft || sqft <= 0) return null;
  return round2(weightKg / sqft);
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

/* ---------------- GSTIN helpers ---------------- */

export const GST_STATE_CODES: Record<string, string> = {
  "01": "Jammu & Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh",
  "05": "Uttarakhand", "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh",
  "10": "Bihar", "11": "Sikkim", "12": "Arunachal Pradesh", "13": "Nagaland", "14": "Manipur",
  "15": "Mizoram", "16": "Tripura", "17": "Meghalaya", "18": "Assam", "19": "West Bengal",
  "20": "Jharkhand", "21": "Odisha", "22": "Chhattisgarh", "23": "Madhya Pradesh",
  "24": "Gujarat", "26": "Dadra & Nagar Haveli and Daman & Diu", "27": "Maharashtra",
  "29": "Karnataka", "30": "Goa", "31": "Lakshadweep", "32": "Kerala", "33": "Tamil Nadu",
  "34": "Puducherry", "35": "Andaman & Nicobar Islands", "36": "Telangana",
  "37": "Andhra Pradesh", "38": "Ladakh", "97": "Other Territory",
};

const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

export function isValidGstin(gstin: string): boolean {
  return GSTIN_RE.test((gstin || "").trim().toUpperCase());
}

export function gstinState(gstin: string): string | null {
  const code = (gstin || "").trim().slice(0, 2);
  return GST_STATE_CODES[code] ?? null;
}

export function gstinPan(gstin: string): string | null {
  const g = (gstin || "").trim().toUpperCase();
  return g.length >= 12 ? g.slice(2, 12) : null;
}

/** Home state of the business (Punjab = 03) → decides CGST/SGST vs IGST */
export const HOME_STATE_CODE = "03";

export function isInterState(gstin: string): boolean {
  const code = (gstin || "").trim().slice(0, 2);
  if (!code || !GST_STATE_CODES[code]) return false;
  return code !== HOME_STATE_CODE;
}

/* ---------------- party directory (auto-fill by GSTIN) ---------------- */

export interface Party {
  id?: string;
  gstin: string;
  name: string;
  address?: string;
  shippingAddress?: string;
  phone?: string;
  state?: string;
}

const PARTY_KEY = "bawa_parties";

export function loadParties(): Party[] {
  try {
    const raw = localStorage.getItem(PARTY_KEY);
    if (raw) {
      const list: Party[] = JSON.parse(raw);
      return list.map((p) => ({ ...p, id: p.id || p.gstin || crypto.randomUUID() }));
    }
  } catch {}
  return [];
}

function persistParties(list: Party[]) {
  localStorage.setItem(PARTY_KEY, JSON.stringify(list));
}

/** Add or update a party. Matches on id first, then GSTIN, then name. */
export function upsertParty(p: Party): Party {
  const all = loadParties();
  const gstin = (p.gstin || "").toUpperCase();
  const name = (p.name || "").trim();
  const next: Party = { ...p, gstin, id: p.id || gstin || crypto.randomUUID() };
  const idx = all.findIndex(
    (x) =>
      (next.id && x.id === next.id) ||
      (!!gstin && (x.gstin || "").toUpperCase() === gstin) ||
      (!gstin && !(x.gstin || "") && (x.name || "").trim().toLowerCase() === name.toLowerCase()),
  );
  if (idx >= 0) all[idx] = { ...all[idx], ...next, id: all[idx].id };
  else all.unshift(next);
  persistParties(all);
  return next;
}

export function saveParty(p: Party) {
  if (!p.gstin && !p.name) return;
  upsertParty(p);
}

export function deleteParty(id: string) {
  const target = (id || "").toUpperCase();
  persistParties(loadParties().filter((p) => p.id !== id && (p.gstin || "").toUpperCase() !== target));
}

export function findParty(gstin: string): Party | null {
  const key = (gstin || "").trim().toUpperCase();
  if (!key) return null;
  return loadParties().find((p) => (p.gstin || "").toUpperCase() === key) ?? null;
}


function addrFromPradr(pr: any): string | undefined {
  if (!pr) return undefined;
  const a = pr.addr || pr;
  const parts = [a.bnm, a.bno, a.flno, a.st, a.loc, a.dst, a.stcd, a.pncd].filter(Boolean);
  return parts.length ? parts.join(", ") : undefined;
}

/** Lookup company details for a GSTIN — local directory first, then online (multiple public sources) */
export async function lookupGstin(
  gstin: string,
): Promise<{ name: string; address?: string; state?: string; source: "local" | "online" } | null> {
  const key = (gstin || "").trim().toUpperCase();
  if (!isValidGstin(key)) return null;

  const local = findParty(key);
  if (local?.name) {
    return { name: local.name, address: local.address, state: local.state ?? gstinState(key) ?? undefined, source: "local" };
  }

  const endpoints = [
    `https://sheet.gstincheck.co.in/check/free/${key}`,
    `https://api.mygstpay.com/gstin/${key}`,
    `https://commonapi.mastersindia.co/commonapis/searchgstin?gstin=${key}`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, { headers: { Accept: "application/json" } });
      if (!res.ok) continue;
      const json: any = await res.json();
      const data = json?.data ?? json;
      const name: string | undefined = data?.tradeNam || data?.lgnm || data?.tradeName || data?.legalName;
      if (!name) continue;
      const address = addrFromPradr(data?.pradr) || data?.address;
      return { name, address, state: gstinState(key) ?? undefined, source: "online" };
    } catch {}
  }

  return null;
}


/* ---------------- totals ---------------- */

export function calcItemAmount(item: BillItem): number {
  return round2((item.qty || 0) * (item.rate || 0));
}

export function calcBillTotals(bill: Bill): BillTotals {
  const inter = isInterState(bill.partyGstin);
  let taxable = 0;
  let gst = 0;
  for (const it of bill.items) {
    const amt = it.amount || 0;
    taxable += amt;
    gst += (amt * (it.gstRate || 0)) / 100;
  }
  taxable = round2(taxable);
  gst = round2(gst);
  const discount = round2(Math.max(0, bill.discountAmount || 0));
  const cgst = inter ? 0 : round2(gst / 2);
  const sgst = inter ? 0 : round2(gst - cgst);
  const igst = inter ? gst : 0;
  const raw = taxable + gst - discount;
  const grand = bill.roundOff ? Math.round(raw) : round2(raw);
  return {
    taxable,
    cgst,
    sgst,
    igst,
    gstTotal: gst,
    discount,
    roundOff: round2(grand - raw),
    grandTotal: grand,
  };
}

/* ---------------- storage ---------------- */

const BILLS_KEY = "bawa_bills";

export function loadBills(): Bill[] {
  try {
    const raw = localStorage.getItem(BILLS_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

export function saveBill(bill: Bill): Bill {
  const all = loadBills();
  const trash = loadTrash();
  const idx = all.findIndex((b) => b.id === bill.id);
  const docType: DocType = bill.docType || "tax_invoice";
  let billNo = (bill.billNo || "").trim();

  if (idx < 0 && docType === "tax_invoice") {
    const num = extractBillNumber(billNo);
    const existingNums = new Set(
      [...all, ...trash]
        .filter((b) => (b.docType || "tax_invoice") === "tax_invoice")
        .map((b) => extractBillNumber(b.billNo))
        .filter((n) => n > 0),
    );
    if (!billNo || num <= 0 || existingNums.has(num)) {
      billNo = nextBillNo("tax_invoice");
    }
  } else if (!billNo) {
    billNo = nextBillNo(docType);
  }

  const next = { ...bill, docType, billNo, updatedAt: new Date().toISOString() };
  if (idx >= 0) all[idx] = next;
  else all.unshift(next);
  localStorage.setItem(BILLS_KEY, JSON.stringify(all));

  if (docType === "tax_invoice") {
    const savedNum = extractBillNumber(next.billNo);
    if (savedNum > 0) {
      const cfg = loadSettings();
      if (savedNum > (cfg.lastBillNo || 0)) {
        saveSettings({ ...cfg, lastBillNo: savedNum });
      }
    }
  }

  return next;
}

/* ---------------- recycle bin ---------------- */

const TRASH_KEY = "bawa_bills_trash";

export type TrashedBill = Bill & { deletedAt: string };

export function loadTrash(): TrashedBill[] {
  try {
    const raw = localStorage.getItem(TRASH_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [];
}

function saveTrash(list: TrashedBill[]) {
  localStorage.setItem(TRASH_KEY, JSON.stringify(list));
}

/** Move a bill to the recycle bin (kept forever until permanently deleted). */
export function deleteBill(id: string) {
  const bill = loadBills().find((b) => b.id === id);
  localStorage.setItem(BILLS_KEY, JSON.stringify(loadBills().filter((b) => b.id !== id)));
  if (bill) saveTrash([{ ...bill, deletedAt: new Date().toISOString() }, ...loadTrash()]);
}

/** Restore a bill from the recycle bin back into the active list. */
export function restoreBill(id: string) {
  const item = loadTrash().find((b) => b.id === id);
  saveTrash(loadTrash().filter((b) => b.id !== id));
  if (item) {
    const { deletedAt, ...bill } = item;
    saveBill(bill as Bill);
  }
}

/** Permanently remove a bill from the recycle bin. */
export function purgeBill(id: string) {
  saveTrash(loadTrash().filter((b) => b.id !== id));
}

export function emptyTrash() {
  saveTrash([]);
}

/** Password required for any delete action. */
export const DELETE_PASSWORD = "123456";

/** Password required to create / convert a bill (billing is a sensitive area). */
export const BILL_ACCESS_PASSWORD = "123456";


export function getBill(id: string): Bill | null {
  return loadBills().find((b) => b.id === id) ?? null;
}

/**
 * Convert a Proforma Invoice into a Tax Invoice.
 * A new Tax Invoice (own number series) is created and the proforma
 * is moved to the Recycle Bin. Returns the new bill.
 */
export function convertToTaxInvoice(id: string): Bill | null {
  const src = loadBills().find((b) => b.id === id);
  if (!src) return null;
  const now = new Date().toISOString();
  const converted: Bill = {
    ...src,
    id: crypto.randomUUID(),
    docType: "tax_invoice",
    billNo: nextBillNo("tax_invoice"),
    billDate: new Date().toISOString().slice(0, 10),
    items: src.items.map((it) => ({ ...it, id: crypto.randomUUID() })),
    createdAt: now,
    updatedAt: now,
  };
  saveBill(converted);
  deleteBill(id);
  return converted;
}


/** Separate running series per document type. */
export const BILL_START_NO = 194;

export const DOC_SERIES: Record<DocType, { prefix: string; start: number }> = {
  tax_invoice: { prefix: "", start: BILL_START_NO },
  proforma: { prefix: "PI-", start: 1 },
  delivery_challan: { prefix: "DC-", start: 1 },
};

/** Extract trailing numeric sequence from a bill number (e.g. "194" or "INV-194" -> 194). */
export function extractBillNumber(billNo?: string): number {
  const m = /(\d+)\s*$/.exec((billNo || "").trim());
  if (!m) return 0;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

/** Next number for a given document type — sequence never breaks or repeats. */
export function nextBillNo(docType: DocType = "tax_invoice"): string {
  const { prefix, start } = DOC_SERIES[docType];
  const all = [...loadBills(), ...loadTrash()].filter((b) => (b.docType || "tax_invoice") === docType);
  let max = 0;
  for (const b of all) {
    max = Math.max(max, extractBillNumber(b.billNo));
  }
  if (docType === "tax_invoice") {
    const cfg = loadSettings();
    const configuredStart = Math.max(1, Math.floor(Number(cfg.billStartNo) || start));
    const lastRecorded = Math.max(0, Math.floor(Number(cfg.lastBillNo) || 0));
    max = Math.max(max, lastRecorded);
    return `${prefix}${Math.max(configuredStart, max + 1)}`;
  }
  return `${prefix}${max === 0 ? start : max + 1}`;
}


export function newBillItem(): BillItem {
  return {
    id: crypto.randomUUID(),
    description: "",
    hsn: "",
    pieces: 1,
    qty: 1,
    unit: "NOS",
    rate: 0,
    amount: 0,
    gstRate: 18,
  };
}

export function newBill(docType: DocType = "tax_invoice"): Bill {
  return {
    id: crypto.randomUUID(),
    docType,
    billNo: nextBillNo(docType),
    billDate: new Date().toISOString().slice(0, 10),
    partyName: "",
    partyGstin: "",
    partyPhone: "",
    partyAddress: "",
    shippingAddress: "",
    placeOfSupply: "Punjab",
    items: [newBillItem()],
    notes: "",
    roundOff: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/** Amount in words (Indian system) */
export function amountInWords(n: number): string {
  const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten",
    "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (x: number): string => (x < 20 ? a[x] : `${b[Math.floor(x / 10)]}${x % 10 ? " " + a[x % 10] : ""}`);
  const abs = Math.abs(Number.isFinite(n) ? n : 0);
  const num = Math.floor(abs);
  const paise = Math.round((abs - num) * 100);
  const finalNum = paise === 100 ? num + 1 : num;
  const finalPaise = paise === 100 ? 0 : paise;
  if (finalNum === 0 && finalPaise === 0) return "Zero Rupees Only";
  const parts: string[] = [];
  const crore = Math.floor(finalNum / 10000000);
  const lakh = Math.floor((finalNum % 10000000) / 100000);
  const thousand = Math.floor((finalNum % 100000) / 1000);
  const hundred = Math.floor((finalNum % 1000) / 100);
  const rest = finalNum % 100;
  if (crore) parts.push(`${two(crore)} Crore`);
  if (lakh) parts.push(`${two(lakh)} Lakh`);
  if (thousand) parts.push(`${two(thousand)} Thousand`);
  if (hundred) parts.push(`${two(hundred)} Hundred`);
  if (rest) parts.push(two(rest));
  const rupeePart = parts.length ? `${parts.join(" ")} Rupees` : "";
  const paisePart = finalPaise > 0 ? `${two(finalPaise)} Paise` : "";
  if (rupeePart && paisePart) return `${rupeePart} and ${paisePart} Only`;
  return `${rupeePart || paisePart} Only`;
}

/* ---------------- quotation → bill ---------------- */

import type { SavedQuotation } from "./quotations";
import { calcShutter, calcShutterLineTotal, getShutterCount } from "./calculation";
import { createAreaPricingItem, emptyAreaPricing, isAreaPricedProduct } from "./area-pricing";
import { getProductConfig } from "./products";
import { loadSettings, saveSettings } from "./settings";
import { parseMoney } from "./utils";

const SHUTTER_HSN = "83024190";

/** Build a ready-to-edit tax invoice from a saved quotation */
export function billFromQuotation(q: SavedQuotation, docType: DocType = "tax_invoice"): Bill {
  const cfg = q.settingsSnapshot ?? loadSettings();
  const productCfg = getProductConfig(q.productType ?? cfg.defaultProduct);
  const items: BillItem[] = [];

  if (productCfg.hasShutterCalc) {
    (q.shutters || []).forEach((s, idx) => {
      const c = calcShutter(s, cfg);
      if (!c.subtotal) return;
      const shutterCount = getShutterCount(s);
      items.push({
        ...newBillItem(),
        description: `Rolling Shutter ${c.finalWidthFt} ft x ${c.finalHeightFt} ft${shutterCount > 1 ? ` (${shutterCount} shutters)` : q.shutters.length > 1 ? ` (No. ${idx + 1})` : ""}`,
        hsn: SHUTTER_HSN,
        widthFt: c.finalWidthFt,
        heightFt: c.finalHeightFt,
        pieces: shutterCount,
        qty: shutterCount,
        unit: "NOS",
        rate: Math.round(c.subtotal),
        amount: round2(calcShutterLineTotal(c.subtotal, s)),
        gstRate: s.gstEnabled ? 18 : 0,
      });
    });
  }

  if (q.productType && isAreaPricedProduct(q.productType)) {
    const areaInput = q.areaPricingByProduct?.[q.productType] ?? emptyAreaPricing();
    const areaItem = createAreaPricingItem(q.productType, areaInput);
    if (areaItem) {
      items.push({
        ...newBillItem(),
        description: areaItem.name,
        widthFt: areaInput.widthFt,
        heightFt: areaInput.heightFt,
        pieces: 1,
        qty: areaItem.quantity,
        unit: "SQFT",
        rate: areaItem.rate,
        amount: round2(areaItem.amount),
        gstRate: areaItem.gstEnabled ? 18 : 0,
      });
    }
  }

  (q.customItems || []).forEach((ci) => {
    items.push({
      ...newBillItem(),
      description: ci.name,
      qty: ci.quantity || 1,
      unit: "NOS",
      rate: ci.rate,
      amount: round2(ci.amount),
      gstRate: ci.gstEnabled ? 18 : 0,
    });
  });

  const base = newBill(docType);
  const quotationNotes = [
    `Against Quotation ${q.quotationNo}`,
    q.customDetails?.trim() ? `Additional Details:\n${q.customDetails.trim()}` : "",
    q.customPaymentTerms?.trim() ? `Payment Terms:\n${q.customPaymentTerms.trim()}` : "",
    q.discountNote?.trim() ? `Discount Note: ${q.discountNote.trim()}` : "",
  ].filter(Boolean).join("\n\n");
  const converted: Bill = {
    ...base,
    partyName: q.customerName || "",
    partyPhone: q.customerPhone || "",
    partyAddress: q.billingAddress || "",
    shippingAddress: q.siteAddress || "",
    items: items.length ? items : base.items,
    notes: quotationNotes,
  };
  const explicitNet = parseMoney(q.netAfterDiscountStr);
  if (explicitNet > 0) {
    const beforeDiscount = calcBillTotals({ ...converted, discountAmount: 0 }).grandTotal;
    return {
      ...converted,
      discountAmount: round2(Math.max(0, beforeDiscount - explicitNet)),
    };
  }
  return {
    ...converted,
    discountAmount: 0,
  };
}
