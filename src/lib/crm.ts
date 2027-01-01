import {
  balanceOf,
  fittingReminders,
  loadOrders,
  saveOrder,
  totalReceived as orderTotalReceived,
  type ConfirmedOrder,
} from "./orders";
import {
  calcBillTotals,
  loadBills,
  loadParties,
  newBill,
  type Bill,
  type DocType,
  type Party,
} from "./billing";
import { loadAllQuotations, saveQuotation, type SavedQuotation } from "./quotations";
import { loadSites, type SiteRecord } from "./site-measurements";
import { monthKey } from "./purchases";
import { COMPANY } from "./constants";
import { loadSettings } from "./settings";
import { dateKeyIST, formatDateIN, parseMoney, todayIST } from "./utils";

export type CustomerStatus = "pending_payment" | "active_order" | "quoted" | "completed" | "lead";

export interface CustomerPaymentRow {
  id: string;
  orderId: string;
  orderNo: string;
  amount: number;
  date: string;
  note?: string;
}

export interface CustomerTimelineItem {
  id: string;
  type: "quotation" | "bill" | "order" | "payment" | "measurement";
  title: string;
  subtitle: string;
  amount?: number;
  date: string; // ISO or YYYY-MM-DD
  sortTime: number;
  customerKey: string;
  customerName: string;
  refId: string;
}

export interface CustomerProfile {
  key: string;
  name: string;
  phone: string;
  gstin: string;
  address: string;
  shippingAddress: string;
  state: string;
  party?: Party;
  quotations: SavedQuotation[];
  bills: Bill[];
  orders: ConfirmedOrder[];
  payments: CustomerPaymentRow[];
  measurements: SiteRecord[];
  totalQuoted: number;
  totalBilled: number;
  totalOrdered: number;
  totalReceived: number;
  totalBalance: number;
  activeOrdersCount: number;
  lastActivityAt: string;
  lastActivityTime: number;
  status: CustomerStatus;
  timeline: CustomerTimelineItem[];
}

export interface CrmDashboardStats {
  currentMonthKey: string;
  totalCustomers: number;
  customersWithBalance: number;
  totalPendingBalance: number;
  totalQuotations: number;
  totalBills: number;
  totalOrders: number;
  activeOrdersCount: number;
  thisMonthSales: number;
  thisMonthInvoicesCount: number;
  totalBilled: number;
  totalOrdered: number;
  totalReceived: number;
  fittingReminders: ConfirmedOrder[];
  topDueCustomers: CustomerProfile[];
  recentTimeline: CustomerTimelineItem[];
}

export function normalizePhone(phone?: string): string {
  const digits = String(phone || "").replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  return digits.length >= 7 ? digits : "";
}

export function normalizeName(name?: string): string {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

export function normalizeGstin(gstin?: string): string {
  return String(gstin || "")
    .trim()
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "");
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

function toTimestamp(value?: string): number {
  if (!value) return 0;
  const trimmed = value.trim();
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnly) {
    return Date.UTC(Number(dateOnly[1]), Number(dateOnly[2]) - 1, Number(dateOnly[3]), 6, 30, 0);
  }
  const t = new Date(trimmed).getTime();
  return Number.isFinite(t) ? t : 0;
}

export function quotationDisplayTotal(q: SavedQuotation): number {
  const net = parseMoney(q.netAfterDiscountStr);
  return net > 0 ? net : Math.round(Number(q.grandTotal) || 0);
}

export function makeCustomerKey(info: { gstin?: string; phone?: string; name?: string }): string {
  const g = normalizeGstin(info.gstin);
  if (g.length === 15) return `gst_${g}`;
  const p = normalizePhone(info.phone);
  if (p.length === 10) return `ph_${p}`;
  const n = normalizeName(info.name);
  if (!n) return "nm_unnamed";
  const slug = n.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 32) || "party";
  return `nm_${slug}-${fnv1aHex(n)}`;
}

interface MutableGroup {
  key: string;
  name: string;
  phone: string;
  gstin: string;
  address: string;
  shippingAddress: string;
  state: string;
  party?: Party;
  quotations: SavedQuotation[];
  bills: Bill[];
  orders: ConfirmedOrder[];
  measurements: SiteRecord[];
}

/**
 * Non-destructively aggregates existing parties, quotations, bills, orders,
 * payments, and site measurements into unified Customer CRM profiles.
 */
export function buildCrmCustomers(): CustomerProfile[] {
  const parties = loadParties();
  const quotations = loadAllQuotations();
  const bills = loadBills();
  const orders = loadOrders();
  const sites = loadSites();

  const groups = new Map<string, MutableGroup>();
  const byGstin = new Map<string, string>();
  const byPhone = new Map<string, string>();
  const byName = new Map<string, string>();

  const registerAliases = (key: string, info: { gstin?: string; phone?: string; name?: string }) => {
    const g = normalizeGstin(info.gstin);
    const p = normalizePhone(info.phone);
    const n = normalizeName(info.name);
    if (g.length === 15 && !byGstin.has(g)) byGstin.set(g, key);
    if (p.length === 10 && !byPhone.has(p)) byPhone.set(p, key);
    if (n && !byName.has(n)) byName.set(n, key);
  };

  const getOrCreate = (info: {
    name?: string;
    phone?: string;
    gstin?: string;
    address?: string;
    shippingAddress?: string;
    state?: string;
  }): MutableGroup => {
    const g = normalizeGstin(info.gstin);
    const p = normalizePhone(info.phone);
    const n = normalizeName(info.name);

    const existingKey =
      (g.length === 15 && byGstin.get(g)) ||
      (p.length === 10 && byPhone.get(p)) ||
      (n && byName.get(n)) ||
      undefined;

    if (existingKey && groups.has(existingKey)) {
      const grp = groups.get(existingKey)!;
      if (!grp.name && info.name?.trim()) grp.name = info.name.trim();
      if (!grp.phone && p) grp.phone = p;
      if (!grp.gstin && g) grp.gstin = g;
      if (!grp.address && info.address?.trim()) grp.address = info.address.trim();
      if (!grp.shippingAddress && info.shippingAddress?.trim()) grp.shippingAddress = info.shippingAddress.trim();
      if (!grp.state && info.state?.trim()) grp.state = info.state.trim();
      registerAliases(existingKey, info);
      return grp;
    }

    const baseKey = makeCustomerKey(info);
    const key = groups.has(baseKey) ? `${baseKey}-${fnv1aHex(g + p + n + groups.size)}` : baseKey;
    const grp: MutableGroup = {
      key,
      name: info.name?.trim() || "Unnamed Customer",
      phone: p,
      gstin: g,
      address: info.address?.trim() || "",
      shippingAddress: info.shippingAddress?.trim() || "",
      state: info.state?.trim() || "",
      quotations: [],
      bills: [],
      orders: [],
      measurements: [],
    };
    groups.set(key, grp);
    registerAliases(key, info);
    return grp;
  };

  // Seed saved parties first so their details take priority
  for (const p of parties) {
    if (!p.name?.trim() && !p.gstin?.trim() && !p.phone?.trim()) continue;
    const grp = getOrCreate({
      name: p.name,
      phone: p.phone,
      gstin: p.gstin,
      address: p.address,
      shippingAddress: p.shippingAddress,
      state: p.state,
    });
    if (!grp.party) grp.party = p;
  }

  for (const b of bills) {
    if (!b.partyName?.trim() && !b.partyGstin?.trim() && !b.partyPhone?.trim()) continue;
    const grp = getOrCreate({
      name: b.partyName,
      phone: b.partyPhone,
      gstin: b.partyGstin,
      address: b.partyAddress,
      shippingAddress: b.shippingAddress,
      state: b.placeOfSupply,
    });
    grp.bills.push(b);
  }

  for (const o of orders) {
    if (!o.customerName?.trim() && !o.customerPhone?.trim()) continue;
    const grp = getOrCreate({
      name: o.customerName,
      phone: o.customerPhone,
      shippingAddress: o.siteAddress,
    });
    grp.orders.push(o);
  }

  for (const q of quotations) {
    if (!q.customerName?.trim() && !q.customerPhone?.trim()) continue;
    const grp = getOrCreate({
      name: q.customerName,
      phone: q.customerPhone,
      address: q.billingAddress,
      shippingAddress: q.siteAddress,
    });
    grp.quotations.push(q);
  }

  // Match site measurements conservatively by exact normalized name or 10-digit phone
  for (const s of sites) {
    const sNorm = normalizeName(s.siteName);
    if (!sNorm) continue;
    const sPhone = normalizePhone(s.siteName);
    const matchedKey =
      (sPhone.length === 10 && byPhone.get(sPhone)) ||
      byName.get(sNorm) ||
      [...groups.values()].find((g) => {
        const gn = normalizeName(g.name);
        return gn.length >= 4 && sNorm.includes(gn);
      })?.key;
    if (matchedKey && groups.has(matchedKey)) {
      groups.get(matchedKey)!.measurements.push(s);
    }
  }

  const profiles: CustomerProfile[] = [];
  for (const grp of groups.values()) {
    const quotationsSorted = [...grp.quotations].sort(
      (a, b) => toTimestamp(b.updatedAt || b.createdAt) - toTimestamp(a.updatedAt || a.createdAt),
    );
    const billsSorted = [...grp.bills].sort(
      (a, b) => toTimestamp(b.billDate || b.createdAt) - toTimestamp(a.billDate || a.createdAt),
    );
    const ordersSorted = [...grp.orders].sort(
      (a, b) => toTimestamp(b.createdAt) - toTimestamp(a.createdAt),
    );
    const measurementsSorted = [...grp.measurements].sort(
      (a, b) => toTimestamp(b.date || b.createdAt) - toTimestamp(a.date || a.createdAt),
    );

    const payments: CustomerPaymentRow[] = [];
    for (const o of ordersSorted) {
      for (const p of o.payments || []) {
        payments.push({
          id: p.id,
          orderId: o.id,
          orderNo: o.orderNo,
          amount: Number(p.amount) || 0,
          date: p.date || o.createdAt,
          note: p.note,
        });
      }
    }
    payments.sort((a, b) => toTimestamp(b.date) - toTimestamp(a.date));

    const totalQuoted = quotationsSorted.reduce((sum, q) => sum + quotationDisplayTotal(q), 0);
    const totalBilled = billsSorted
      .filter((b) => (b.docType || "tax_invoice") === "tax_invoice")
      .reduce((sum, b) => sum + calcBillTotals(b).grandTotal, 0);
    const totalOrdered = ordersSorted.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0);
    const totalReceived = ordersSorted.reduce((sum, o) => sum + orderTotalReceived(o), 0);
    const totalBalance = ordersSorted.reduce((sum, o) => sum + balanceOf(o), 0);
    const activeOrdersCount = ordersSorted.filter((o) => o.status !== "completed").length;

    const timeline: CustomerTimelineItem[] = [];
    for (const q of quotationsSorted) {
      const dt = q.updatedAt || q.createdAt;
      timeline.push({
        id: `q-${q.id}`,
        type: "quotation",
        title: `Quotation ${q.quotationNo}`,
        subtitle: grp.name,
        amount: quotationDisplayTotal(q),
        date: dt,
        sortTime: toTimestamp(dt),
        customerKey: grp.key,
        customerName: grp.name,
        refId: q.id,
      });
    }
    for (const b of billsSorted) {
      const dt = b.billDate || b.createdAt;
      const docTypeLabel =
        b.docType === "proforma"
          ? "Proforma"
          : b.docType === "delivery_challan"
            ? "Challan"
            : "Tax Invoice";
      timeline.push({
        id: `b-${b.id}`,
        type: "bill",
        title: `${docTypeLabel} #${b.billNo}`,
        subtitle: grp.name,
        amount: calcBillTotals(b).grandTotal,
        date: dt,
        sortTime: toTimestamp(dt),
        customerKey: grp.key,
        customerName: grp.name,
        refId: b.id,
      });
    }
    for (const o of ordersSorted) {
      timeline.push({
        id: `o-${o.id}`,
        type: "order",
        title: `Order ${o.orderNo}`,
        subtitle:
          o.status === "completed"
            ? `${grp.name} · Complete`
            : o.status === "in_progress"
              ? `${grp.name} · In Progress`
              : `${grp.name} · Confirmed`,
        amount: Number(o.totalAmount) || 0,
        date: o.createdAt,
        sortTime: toTimestamp(o.createdAt),
        customerKey: grp.key,
        customerName: grp.name,
        refId: o.id,
      });
    }
    for (const p of payments) {
      timeline.push({
        id: `p-${p.orderId}-${p.id}`,
        type: "payment",
        title: `Payment (${p.orderNo})`,
        subtitle: p.note ? `${grp.name} · ${p.note}` : grp.name,
        amount: p.amount,
        date: p.date,
        sortTime: toTimestamp(p.date),
        customerKey: grp.key,
        customerName: grp.name,
        refId: p.orderId,
      });
    }
    for (const s of measurementsSorted) {
      const dt = s.date || s.createdAt;
      timeline.push({
        id: `m-${s.id}`,
        type: "measurement",
        title: `Site Naap ${s.siteNo || ""}`.trim(),
        subtitle: `${s.siteName} · ${s.rows.length} shutter${s.rows.length === 1 ? "" : "s"}`,
        date: dt,
        sortTime: toTimestamp(dt),
        customerKey: grp.key,
        customerName: grp.name,
        refId: s.id,
      });
    }
    timeline.sort((a, b) => b.sortTime - a.sortTime);

    let status: CustomerStatus = "lead";
    if (totalBalance > 0) status = "pending_payment";
    else if (activeOrdersCount > 0) status = "active_order";
    else if (ordersSorted.length > 0 || billsSorted.length > 0) status = "completed";
    else if (quotationsSorted.length > 0) status = "quoted";

    const lastActivity = timeline[0];

    profiles.push({
      key: grp.key,
      name: grp.name,
      phone: grp.phone,
      gstin: grp.gstin,
      address: grp.address,
      shippingAddress: grp.shippingAddress,
      state: grp.state,
      party: grp.party,
      quotations: quotationsSorted,
      bills: billsSorted,
      orders: ordersSorted,
      payments,
      measurements: measurementsSorted,
      totalQuoted,
      totalBilled,
      totalOrdered,
      totalReceived,
      totalBalance,
      activeOrdersCount,
      lastActivityAt: lastActivity?.date || "",
      lastActivityTime: lastActivity?.sortTime || 0,
      status,
      timeline,
    });
  }

  return profiles.sort((a, b) => {
    if (b.lastActivityTime !== a.lastActivityTime) return b.lastActivityTime - a.lastActivityTime;
    return a.name.localeCompare(b.name);
  });
}

export function getCrmCustomer(key: string): CustomerProfile | null {
  if (!key) return null;
  const decoded = decodeURIComponent(key);
  return buildCrmCustomers().find((c) => c.key === decoded || c.key === key) ?? null;
}

export function getCrmDashboardStats(customersInput?: CustomerProfile[]): CrmDashboardStats {
  const customers = customersInput ?? buildCrmCustomers();
  const bills = loadBills();
  const orders = loadOrders();
  const quotations = loadAllQuotations();
  const currentMonthKey = todayIST().slice(0, 7);

  let thisMonthSales = 0;
  let thisMonthInvoicesCount = 0;
  let totalBilled = 0;

  for (const b of bills) {
    if ((b.docType || "tax_invoice") !== "tax_invoice") continue;
    const total = calcBillTotals(b).grandTotal;
    totalBilled += total;
    if (monthKey(b.billDate || b.createdAt) === currentMonthKey) {
      thisMonthSales += total;
      thisMonthInvoicesCount += 1;
    }
  }

  const totalOrdered = orders.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0);
  const totalReceived = orders.reduce((s, o) => s + orderTotalReceived(o), 0);
  const totalPendingBalance = orders.reduce((s, o) => s + balanceOf(o), 0);
  const activeOrdersCount = orders.filter((o) => o.status !== "completed").length;

  const topDueCustomers = [...customers]
    .filter((c) => c.totalBalance > 0)
    .sort((a, b) => b.totalBalance - a.totalBalance)
    .slice(0, 5);

  const recentTimeline = customers
    .flatMap((c) => c.timeline)
    .sort((a, b) => b.sortTime - a.sortTime)
    .slice(0, 8);

  return {
    currentMonthKey,
    totalCustomers: customers.length,
    customersWithBalance: customers.filter((c) => c.totalBalance > 0).length,
    totalPendingBalance,
    totalQuotations: quotations.length,
    totalBills: bills.length,
    totalOrders: orders.length,
    activeOrdersCount,
    thisMonthSales,
    thisMonthInvoicesCount,
    totalBilled,
    totalOrdered,
    totalReceived,
    fittingReminders: fittingReminders(orders, 3),
    topDueCustomers,
    recentTimeline,
  };
}

/** Add a payment safely to an existing confirmed order (auto-syncs via localStorage patch). */
export function recordOrderPayment(
  orderId: string,
  amount: number,
  note?: string,
  dateIso?: string,
): ConfirmedOrder | null {
  const amt = Math.round((Number(amount) || 0) * 100) / 100;
  if (amt <= 0) return null;
  const order = loadOrders().find((o) => o.id === orderId);
  if (!order) return null;
  const updated: ConfirmedOrder = {
    ...order,
    payments: [
      ...(order.payments || []),
      {
        id: crypto.randomUUID(),
        amount: amt,
        date: dateIso || new Date().toISOString(),
        note: note?.trim() || undefined,
      },
    ],
  };
  saveOrder(updated);
  return updated;
}

/** Build a ready-to-edit Bill pre-filled with customer details (does not save until user saves). */
export function buildPrefilledBillForCustomer(
  c: Pick<CustomerProfile, "name" | "phone" | "gstin" | "address" | "shippingAddress" | "state">,
  docType: DocType = "tax_invoice",
): Bill {
  return {
    ...newBill(docType),
    partyName: c.name,
    partyPhone: c.phone || "",
    partyGstin: c.gstin || "",
    partyAddress: c.address || "",
    shippingAddress: c.shippingAddress || "",
    placeOfSupply: c.state || "Punjab",
  };
}

/** Shareable WhatsApp summary of a customer's account ledger. */
export function formatCustomerSummaryText(c: CustomerProfile): string {
  const lines = [
    `BAWA ROLLING SHUTTER — Account Summary`,
    `Customer: ${c.name}`,
    c.phone ? `Phone: ${c.phone}` : "",
    c.gstin ? `GSTIN: ${c.gstin}` : "",
    "",
    `Quotations: ${c.quotations.length}`,
    `Tax Bills: ${c.bills.filter((b) => (b.docType || "tax_invoice") === "tax_invoice").length} (₹${Math.round(c.totalBilled).toLocaleString("en-IN")})`,
    `Orders Total: ₹${Math.round(c.totalOrdered).toLocaleString("en-IN")}`,
    `Received: ₹${Math.round(c.totalReceived).toLocaleString("en-IN")}`,
    `Balance Due: ₹${Math.round(c.totalBalance).toLocaleString("en-IN")}`,
  ];
  if (c.payments.length > 0) {
    lines.push("", "Recent Payments:");
    c.payments.slice(0, 5).forEach((p, idx) => {
      lines.push(
        `${idx + 1}. ₹${Math.round(p.amount).toLocaleString("en-IN")} — ${formatDateIN(p.date)}${p.note ? ` (${p.note})` : ""}`,
      );
    });
  }
  return lines.filter((l) => l !== undefined).join("\n").trim();
}

/* ---------------- Reminders & Follow-Ups ---------------- */

/** Calendar days from today (Asia/Kolkata) to a YYYY-MM-DD date. Negative = overdue. */
export function daysUntilIST(dateStr?: string): number | null {
  const key = dateKeyIST(dateStr);
  if (!key) return null;
  const [ty, tm, td] = todayIST().split("-").map(Number);
  const [dy, dm, dd] = key.split("-").map(Number);
  return Math.round((Date.UTC(dy, dm - 1, dd) - Date.UTC(ty, tm - 1, td)) / 86400000);
}

export function buildCallHref(phone?: string): string | null {
  const clean = normalizePhone(phone);
  return clean.length === 10 ? `tel:+91${clean}` : null;
}

export function buildWhatsAppHref(phone?: string, message?: string): string {
  const clean = normalizePhone(phone);
  const base = clean.length === 10 ? `https://wa.me/91${clean}` : "https://wa.me/";
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

/** Build a ready-to-send WhatsApp payment reminder including exact pending ₹ and UPI ID. */
export function buildPaymentReminderMessage(
  customer: Pick<CustomerProfile, "name" | "totalOrdered" | "totalReceived" | "totalBalance" | "orders">,
  order?: ConfirmedOrder,
): string {
  const settings = loadSettings();
  const due = order ? balanceOf(order) : customer.totalBalance;
  const received = order ? orderTotalReceived(order) : customer.totalReceived;
  const total = order ? order.totalAmount : customer.totalOrdered;
  const ref = order ? `Order ${order.orderNo}` : `${customer.orders.length} Order${customer.orders.length === 1 ? "" : "s"}`;

  const lines = [
    `Namaste ${customer.name} ji,`,
    "",
    `Yeh ${COMPANY.name} ki taraf se ek polite payment reminder hai.`,
    "",
    `Reference: ${ref}`,
    `Total Amount: ₹${Math.round(total).toLocaleString("en-IN")}`,
    `Received: ₹${Math.round(received).toLocaleString("en-IN")}`,
    `*Pending Balance: ₹${Math.round(due).toLocaleString("en-IN")}*`,
  ];
  if (settings.upiId?.trim()) {
    lines.push("", `UPI ID (GPay / PhonePe / Paytm): ${settings.upiId.trim()}`);
  }
  lines.push(
    "",
    `Kripya balance payment jaldi clear kar dein. Agar koi sawaal ho to humein ${COMPANY.phone} par call kar sakte hain.`,
    `Dhanyawad!`,
    `— ${COMPANY.name}`,
  );
  return lines.join("\n");
}

/** Mark the latest WhatsApp reminder timestamp on an order (or customer's pending orders). */
export function markOrderReminderSent(orderIds: string[]) {
  const nowIso = new Date().toISOString();
  const idSet = new Set(orderIds);
  for (const o of loadOrders()) {
    if (idSet.has(o.id)) {
      saveOrder({ ...o, lastReminderAt: nowIso });
    }
  }
}

/** Build a ready-to-send WhatsApp quotation follow-up message. */
export function buildQuotationFollowUpMessage(q: SavedQuotation): string {
  const amt = quotationDisplayTotal(q);
  const name = q.customerName?.trim() || "Sir/Madam";
  const lines = [
    `Namaste ${name} ji,`,
    "",
    `${COMPANY.name} ki taraf se aapke quotation *${q.quotationNo}* (₹${Math.round(amt).toLocaleString("en-IN")}, date ${formatDateIN(q.createdAt)}) ke baare mein follow-up kar rahe hain.`,
    "",
    `Kya aap rolling shutter ka order finalize karna chahenge? Agar koi size change, rate adjustment ya sawaal ho to kripya ${COMPANY.phone} par call ya message karein.`,
    "",
    `Dhanyawad!`,
    `— ${COMPANY.name}`,
  ];
  return lines.join("\n");
}

/** Safely update only the optional follow-up fields on an existing saved quotation. */
export function updateQuotationFollowUp(
  quotationId: string,
  patch: Pick<SavedQuotation, "followUpDate" | "followUpNote" | "followUpStatus">,
): SavedQuotation | null {
  const q = loadAllQuotations().find((x) => x.id === quotationId);
  if (!q) return null;
  const updated: SavedQuotation = {
    ...q,
    followUpDate: patch.followUpDate !== undefined ? patch.followUpDate || undefined : q.followUpDate,
    followUpNote: patch.followUpNote !== undefined ? patch.followUpNote.trim() || undefined : q.followUpNote,
    followUpStatus: patch.followUpStatus !== undefined ? patch.followUpStatus : q.followUpStatus ?? "pending",
  };
  saveQuotation(updated);
  return updated;
}

export interface QuotationFollowUpItem {
  quotation: SavedQuotation;
  customerKey: string;
  amount: number;
  phone: string;
  daysUntil: number | null; // negative = overdue, 0 = today, positive = upcoming
  ageDays: number;
  state: "overdue" | "today" | "upcoming" | "unscheduled" | "closed";
  confirmed: boolean;
}

/** All quotations formatted for CRM follow-up tracking (excludes none — classifies closed/confirmed cleanly). */
export function getQuotationFollowUps(): QuotationFollowUpItem[] {
  const quotations = loadAllQuotations();
  const orders = loadOrders();
  const confirmedIds = new Set(orders.map((o) => o.quotationId).filter(Boolean));
  const customers = buildCrmCustomers();
  const quoteToCustomerKey = new Map<string, string>();
  for (const c of customers) {
    for (const q of c.quotations) quoteToCustomerKey.set(q.id, c.key);
  }

  const items: QuotationFollowUpItem[] = quotations.map((q) => {
    const confirmed = confirmedIds.has(q.id) || q.followUpStatus === "won";
    const closed = confirmed || q.followUpStatus === "lost";
    const daysUntil = q.followUpDate ? daysUntilIST(q.followUpDate) : null;
    const createdDays = daysUntilIST(q.createdAt);
    const ageDays = createdDays !== null ? Math.max(0, -createdDays) : 0;

    let state: QuotationFollowUpItem["state"] = "unscheduled";
    if (closed) state = "closed";
    else if (daysUntil !== null) {
      if (daysUntil < 0) state = "overdue";
      else if (daysUntil === 0) state = "today";
      else state = "upcoming";
    }

    return {
      quotation: q,
      customerKey:
        quoteToCustomerKey.get(q.id) ??
        makeCustomerKey({ phone: q.customerPhone, name: q.customerName }),
      amount: quotationDisplayTotal(q),
      phone: normalizePhone(q.customerPhone),
      daysUntil,
      ageDays,
      state,
      confirmed,
    };
  });

  const rank: Record<QuotationFollowUpItem["state"], number> = {
    overdue: 0,
    today: 1,
    upcoming: 2,
    unscheduled: 3,
    closed: 4,
  };

  return items.sort((a, b) => {
    if (rank[a.state] !== rank[b.state]) return rank[a.state] - rank[b.state];
    if (a.daysUntil !== null && b.daysUntil !== null && a.daysUntil !== b.daysUntil) {
      return a.daysUntil - b.daysUntil;
    }
    return toTimestamp(b.quotation.updatedAt || b.quotation.createdAt) - toTimestamp(a.quotation.updatedAt || a.quotation.createdAt);
  });
}

export interface PendingPaymentItem {
  customer: CustomerProfile;
  dueAmount: number;
  lastPaymentDate: string;
  lastReminderAt: string;
  pendingOrders: ConfirmedOrder[];
}

/** Pending payment list sorted highest due amount first. */
export function getPendingPaymentList(customersInput?: CustomerProfile[]): PendingPaymentItem[] {
  const customers = customersInput ?? buildCrmCustomers();
  return customers
    .filter((c) => c.totalBalance > 0)
    .map((c) => {
      const pendingOrders = c.orders.filter((o) => balanceOf(o) > 0);
      const lastReminderAt = pendingOrders
        .map((o) => o.lastReminderAt || "")
        .filter(Boolean)
        .sort()
        .pop() || "";
      return {
        customer: c,
        dueAmount: c.totalBalance,
        lastPaymentDate: c.payments[0]?.date || "",
        lastReminderAt,
        pendingOrders,
      };
    })
    .sort((a, b) => b.dueAmount - a.dueAmount);
}

