import { formatDateIN, todayIST } from "./utils";

export interface OrderPayment {
  id: string;
  amount: number;
  date: string; // ISO
  note?: string;
}

export type OrderStatus = "confirmed" | "in_progress" | "completed";

export interface ConfirmedOrder {
  id: string;
  orderNo: string;
  quotationId?: string;
  quotationNo?: string;
  customerName: string;
  customerPhone?: string;
  siteAddress?: string;
  totalAmount: number;
  payments: OrderPayment[];
  status: OrderStatus;
  note?: string;
  /** Fitting date (YYYY-MM-DD) — reminder starts 3 days before */
  fittingDate?: string;
  /** ISO timestamp when last WhatsApp payment reminder was opened */
  lastReminderAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** Days left until fitting date in Asia/Kolkata (negative = overdue). null if no date. */
export function daysToFitting(o: ConfirmedOrder): number | null {
  if (!o.fittingDate) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(o.fittingDate.trim());
  if (!m) return null;
  const [ty, tm, td] = todayIST().split("-").map(Number);
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const fitUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Math.round((fitUtc - todayUtc) / 86400000);
}

/** Orders needing a reminder: fitting within next 3 days or overdue, not completed. */
export function fittingReminders(list: ConfirmedOrder[], withinDays = 3): ConfirmedOrder[] {
  return list
    .filter((o) => o.status !== "completed")
    .filter((o) => {
      const d = daysToFitting(o);
      return d !== null && d <= withinDays;
    })
    .sort((a, b) => (daysToFitting(a) ?? 0) - (daysToFitting(b) ?? 0));
}

export function fittingLabel(o: ConfirmedOrder): string {
  const d = daysToFitting(o);
  if (d === null) return "";
  if (d < 0) return `${Math.abs(d)} din late`;
  if (d === 0) return "Aaj fitting";
  if (d === 1) return "Kal fitting";
  return `${d} din baaki`;
}


const KEY = "bawa_orders";
export const ORDER_DELETE_CODE = "123456";

export function loadOrders(): ConfirmedOrder[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const list = JSON.parse(raw) as ConfirmedOrder[];
      return list.map((o) => ({ ...o, payments: o.payments || [] }));
    }
  } catch {}
  return [];
}

function persist(list: ConfirmedOrder[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
}

export function nextOrderNo(): string {
  const all = loadOrders();
  let max = 0;
  all.forEach((o) => {
    const n = parseInt(String(o.orderNo || "").replace(/\D/g, ""), 10);
    if (!isNaN(n) && n > max) max = n;
  });
  return `ORD-${String(max + 1).padStart(4, "0")}`;
}

export function saveOrder(order: ConfirmedOrder) {
  const all = loadOrders();
  const idx = all.findIndex((o) => o.id === order.id);
  const updated = { ...order, updatedAt: new Date().toISOString() };
  if (idx >= 0) all[idx] = updated;
  else all.unshift(updated);
  persist(all);
}

export function deleteOrder(id: string) {
  persist(loadOrders().filter((o) => o.id !== id));
}

/** Create (or update) a confirmed order from a quotation. */
export function confirmOrderFromQuotation(data: {
  quotationId?: string;
  quotationNo?: string;
  customerName: string;
  customerPhone?: string;
  siteAddress?: string;
  totalAmount: number;
  advance?: number;
  advanceNote?: string;
}): ConfirmedOrder {
  const all = loadOrders();
  const existing = data.quotationId ? all.find((o) => o.quotationId === data.quotationId) : undefined;
  const now = new Date().toISOString();
  const payments: OrderPayment[] = existing ? [...existing.payments] : [];
  if (data.advance && data.advance > 0) {
    payments.push({ id: crypto.randomUUID(), amount: data.advance, date: now, note: data.advanceNote || "Advance" });
  }
  const order: ConfirmedOrder = {
    id: existing?.id ?? crypto.randomUUID(),
    orderNo: existing?.orderNo ?? nextOrderNo(),
    quotationId: data.quotationId,
    quotationNo: data.quotationNo,
    customerName: data.customerName || "Unnamed",
    customerPhone: data.customerPhone,
    siteAddress: data.siteAddress,
    totalAmount: data.totalAmount,
    payments,
    status: existing?.status ?? "confirmed",
    note: existing?.note,
    createdAt: existing?.createdAt ?? now,
    updatedAt: now,
  };
  saveOrder(order);
  return order;
}

export function totalReceived(o: ConfirmedOrder): number {
  return (o.payments || []).reduce((t, p) => t + (p.amount || 0), 0);
}

export function balanceOf(o: ConfirmedOrder): number {
  return Math.max(0, Math.round(o.totalAmount - totalReceived(o)));
}

export function inr(n: number): string {
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

export function orderText(o: ConfirmedOrder): string {
  const lines = [
    `${o.orderNo} — ${o.customerName}`,
    o.quotationNo ? `Quotation: ${o.quotationNo}` : "",
    `Total: ${inr(o.totalAmount)}`,
    `Received: ${inr(totalReceived(o))}`,
    `Balance: ${inr(balanceOf(o))}`,
    "",
    "Payments:",
    ...(o.payments || []).map(
      (p, i) => `${i + 1}. ${inr(p.amount)} — ${formatDateIN(p.date)}${p.note ? ` (${p.note})` : ""}`
    ),
  ].filter(Boolean);
  return lines.join("\n");
}
