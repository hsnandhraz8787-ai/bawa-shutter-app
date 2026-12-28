import { describe, expect, it } from "vitest";
import { calculateGstCarryForward, findDuplicatePurchase, loadPurchases, PurchaseBill, savePurchase } from "@/lib/purchases";

describe("GST carry-forward", () => {
  it("uses July credit to exactly offset August GST", () => {
    const result = calculateGstCarryForward([
      { key: "2026-08", saleTaxable: 0, saleGst: 50000, purchaseTaxable: 0, purchaseGst: 0 },
      { key: "2026-07", saleTaxable: 0, saleGst: 0, purchaseTaxable: 0, purchaseGst: 50000 },
    ]);

    expect(result[0].closingBalance).toBe(-50000);
    expect(result[1].openingBalance).toBe(-50000);
    expect(result[1].closingBalance).toBe(0);
  });

  it("shows only the excess as payable", () => {
    const result = calculateGstCarryForward([
      { key: "2026-07", saleTaxable: 0, saleGst: 0, purchaseTaxable: 0, purchaseGst: 50000 },
      { key: "2026-08", saleTaxable: 0, saleGst: 65000, purchaseTaxable: 0, purchaseGst: 0 },
    ]);

    expect(result[1].closingBalance).toBe(15000);
  });
});

describe("purchase duplicate detection", () => {
  const saved: PurchaseBill = {
    id: "saved",
    supplierName: "ABC Steel",
    supplierGstin: "03ABCDE1234F1Z5",
    billNo: "INV-101",
    billDate: "2026-08-01",
    taxable: 1000,
    gst: 180,
    total: 1180,
    createdAt: "2026-08-01T00:00:00.000Z",
  };

  it("matches normalized GSTIN and bill number", () => {
    expect(findDuplicatePurchase({ ...saved, id: "new", billNo: " inv-101 " }, [saved])?.id).toBe("saved");
  });

  it("does not block editing the same purchase", () => {
    expect(findDuplicatePurchase(saved, [saved])).toBeUndefined();
  });

  it("detects a repeat when one copy has no GSTIN but the supplier name matches", () => {
    expect(findDuplicatePurchase({ ...saved, id: "new", supplierGstin: "", supplierName: " abc steel " }, [saved])?.id).toBe("saved");
  });

  it("keeps different GSTINs distinct even when supplier names match", () => {
    expect(findDuplicatePurchase({ ...saved, id: "new", supplierGstin: "07ABCDE1234F1Z5" }, [saved])).toBeUndefined();
  });

  it("timestamps purchase corrections without changing their creation date", () => {
    localStorage.clear();
    savePurchase(saved);
    const original = loadPurchases()[0];
    savePurchase({ ...original, gst: 225 });
    const corrected = loadPurchases()[0];

    expect(corrected.createdAt).toBe(saved.createdAt);
    expect(corrected.updatedAt).toBeDefined();
    expect(corrected.gst).toBe(225);
  });
});