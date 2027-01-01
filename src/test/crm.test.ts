import { beforeEach, describe, expect, it } from "vitest";
import {
  buildCrmCustomers,
  buildPrefilledBillForCustomer,
  formatCustomerSummaryText,
  getCrmCustomer,
  getCrmDashboardStats,
  makeCustomerKey,
  normalizePhone,
  recordOrderPayment,
} from "@/lib/crm";
import { saveBill, newBill, upsertParty } from "@/lib/billing";
import { saveOrder, type ConfirmedOrder } from "@/lib/orders";
import { saveQuotation, type SavedQuotation } from "@/lib/quotations";
import { saveSite, newSite } from "@/lib/site-measurements";

describe("CRM aggregation & customer 360 ledger", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("normalizes Indian phone numbers and creates stable URL-safe keys", () => {
    expect(normalizePhone("+91 98765-43210")).toBe("9876543210");
    expect(normalizePhone("09876543210")).toBe("9876543210");
    expect(makeCustomerKey({ gstin: "03abcde1234f1z5" })).toBe("gst_03ABCDE1234F1Z5");
    expect(makeCustomerKey({ phone: "+91 98765 43210" })).toBe("ph_9876543210");
    expect(makeCustomerKey({ name: "Sharma Traders" })).toMatch(/^nm_sharma-traders-[0-9a-f]{8}$/);
  });

  it("merges party, quotation, bill, order, payment, and measurement into ONE profile non-destructively", () => {
    upsertParty({
      name: "Sharma Traders",
      gstin: "03ABCDE1234F1Z5",
      phone: "9876543210",
      address: "Ludhiana 141008",
      state: "Punjab",
    });

    const quote: SavedQuotation = {
      id: "q1",
      quotationNo: "BRS-101",
      customerName: "sharma traders",
      customerPhone: "9876543210",
      shutters: [],
      grandTotal: 100000,
      createdAt: "2026-12-28T10:00:00.000Z",
      updatedAt: "2026-12-28T10:00:00.000Z",
    };
    saveQuotation(quote);

    const bill = saveBill({
      ...newBill("tax_invoice"),
      partyName: "Sharma Traders",
      partyGstin: "03ABCDE1234F1Z5",
      partyPhone: "9876543210",
      items: [
        {
          id: "i1",
          description: "MS Rolling Shutter",
          hsn: "7308",
          qty: 1,
          unit: "NOS",
          rate: 50000,
          amount: 50000,
          gstRate: 18,
        },
      ],
    });

    const order: ConfirmedOrder = {
      id: "o1",
      orderNo: "ORD-0001",
      quotationId: "q1",
      quotationNo: "BRS-101",
      customerName: "Sharma Traders",
      customerPhone: "9876543210",
      totalAmount: 100000,
      payments: [{ id: "p1", amount: 30000, date: "2026-12-29T06:00:00.000Z", note: "Advance" }],
      status: "in_progress",
      createdAt: "2026-12-28T12:00:00.000Z",
      updatedAt: "2026-12-29T06:00:00.000Z",
    };
    saveOrder(order);

    saveSite({
      ...newSite(),
      id: "s1",
      siteName: "Sharma Traders Main Gate",
    });

    const customers = buildCrmCustomers();
    expect(customers).toHaveLength(1);
    const c = customers[0];
    expect(c.quotations).toHaveLength(1);
    expect(c.bills).toHaveLength(1);
    expect(c.bills[0].billNo).toBe("194");
    expect(c.orders).toHaveLength(1);
    expect(c.payments).toHaveLength(1);
    expect(c.measurements).toHaveLength(1);
    expect(c.totalBilled).toBe(59000);
    expect(c.totalOrdered).toBe(100000);
    expect(c.totalReceived).toBe(30000);
    expect(c.totalBalance).toBe(70000);
    expect(c.status).toBe("pending_payment");
    expect(c.timeline).toHaveLength(5);

    // Profile lookup by key
    expect(getCrmCustomer(c.key)?.name).toBe("Sharma Traders");

    // Pre-filled bill uses next sequential number 195
    const nextBill = buildPrefilledBillForCustomer(c, "tax_invoice");
    expect(nextBill.billNo).toBe("195");
    expect(nextBill.partyGstin).toBe("03ABCDE1234F1Z5");

    // Original data unchanged
    expect(bill.id).toBe(c.bills[0].id);
  });

  it("records payment onto order and updates balance + dashboard stats", () => {
    saveOrder({
      id: "o2",
      orderNo: "ORD-0002",
      customerName: "Gupta Builders",
      customerPhone: "9999988888",
      totalAmount: 80000,
      payments: [],
      status: "confirmed",
      createdAt: "2027-01-01T06:00:00.000Z",
      updatedAt: "2027-01-01T06:00:00.000Z",
    });

    const updated = recordOrderPayment("o2", 25000, "UPI");
    expect(updated?.payments).toHaveLength(1);

    const stats = getCrmDashboardStats();
    expect(stats.totalCustomers).toBe(1);
    expect(stats.totalReceived).toBe(25000);
    expect(stats.totalPendingBalance).toBe(55000);
    expect(stats.topDueCustomers[0].name).toBe("Gupta Builders");

    const summary = formatCustomerSummaryText(stats.topDueCustomers[0]);
    expect(summary).toContain("Gupta Builders");
    expect(summary).toContain("55,000");
  });
});
