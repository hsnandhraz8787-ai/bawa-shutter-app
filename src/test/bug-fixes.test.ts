import { describe, expect, it, beforeEach } from "vitest";
import { parseMoney, formatDateIN } from "@/lib/utils";
import { monthKey } from "@/lib/purchases";
import { calcCustomItemsGstTotal, calcShutter, calcShutterGrossLineTotal, ShutterInput } from "@/lib/calculation";
import { calcMaterialCosting, getDefaultOverrides } from "@/lib/material-costing";
import { amountInWords, billFromQuotation, deleteParty, findParty, upsertParty } from "@/lib/billing";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import type { SavedQuotation } from "@/lib/quotations";

const baseShutter: ShutterInput = {
  id: "s1",
  widthFeet: 10,
  heightFeet: 8,
  inputUnit: "feet",
  widthComplete: true,
  heightComplete: true,
  hasGearbox: false,
  hasMotorShaft: false,
  photos: [],
};

describe("shared parsing & date helpers", () => {
  it("parses money strings with commas, spaces, and rupee symbols", () => {
    expect(parseMoney("50,000")).toBe(50000);
    expect(parseMoney("₹ 1,25,450.75")).toBe(125450.75);
    expect(parseMoney("")).toBe(0);
    expect(parseMoney("abc")).toBe(0);
    expect(parseMoney(1234)).toBe(1234);
  });

  it("formats YYYY-MM-DD dates without shifting to the previous month", () => {
    expect(monthKey("2026-09-01")).toBe("2026-09");
    expect(monthKey("2026-01-01")).toBe("2026-01");
    expect(monthKey("not-a-date")).toBe("unknown");
    expect(formatDateIN("2026-09-01")).toContain("2026");
    expect(formatDateIN("2026-09-01")).toContain("9");
    expect(formatDateIN("")).toBe("-");
    expect(formatDateIN("bad-date")).toBe("bad-date");
  });
});

describe("calculation & material costing consistency", () => {
  it("computes bearingRate from raw area at slab boundaries", () => {
    // 10.4133... * 12 = 124.96 sq ft (rounds to 125.0 display, raw < 125 so rate stays 750)
    const calc = calcShutter(
      { ...baseShutter, widthFeet: 10.4133, heightFeet: 12 },
      DEFAULT_SETTINGS,
    );
    expect(calc.areaSqFt).toBe(125);
    expect(calc.bearingRate).toBe(750);
    expect(calc.bearingAmount).toBe(calc.bearingQty * 750);
  });

  it("rounds custom item GST per item consistently", () => {
    expect(
      calcCustomItemsGstTotal([
        { amount: 101, gstEnabled: true }, // 18.18 -> 18
        { amount: 101, gstEnabled: true }, // 18.18 -> 18
        { amount: 500, gstEnabled: false },
      ]),
    ).toBe(36);
  });

  it("returns zeroed material costing for empty shutter dimensions", () => {
    const costing = calcMaterialCosting(0, 0, false, false, getDefaultOverrides());
    expect(costing.finalTotal).toBe(0);
    expect(costing.totalMaterialCost).toBe(0);
    expect(costing.gearboxCost).toBe(0);
  });
});

describe("billing conversions & safety", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("excludes stale shutter entries when converting an area-priced quotation", () => {
    const q: SavedQuotation = {
      id: "q1",
      quotationNo: "BRS-1",
      customerName: "Test Customer",
      productType: "garage_door",
      shutters: [{ ...baseShutter, widthFeet: 10, heightFeet: 8 }],
      areaPricingByProduct: {
        garage_door: { widthFt: 10, heightFt: 7, ratePerSqFt: 300, gstEnabled: true },
      },
      customDetails: "Garage custom detail",
      customPaymentTerms: "50% advance",
      grandTotal: 24780,
      createdAt: "2026-09-01T00:00:00.000Z",
      updatedAt: "2026-09-01T00:00:00.000Z",
    };

    const bill = billFromQuotation(q, "tax_invoice");
    expect(bill.items).toHaveLength(1);
    expect(bill.items[0].description).toContain("Garage Door");
    expect(bill.items[0].unit).toBe("SQFT");
    expect(bill.items[0].gstRate).toBe(18);
    expect(bill.notes).toContain("Garage custom detail");
    expect(bill.notes).toContain("50% advance");
  });

  it("does not turn per-shutter GST rounding difference into a bogus discount", () => {
    const s: ShutterInput = {
      ...baseShutter,
      widthFeet: 1,
      heightFeet: 1,
      sqFtRate: 100,
      bearingRate: 1,
      topCoverRate: 0.17 / 2, // force fractional subtotal
      gstEnabled: true,
      sameSizeEnabled: true,
      sameSizeCount: 3,
    };
    const unit = calcShutter(s, DEFAULT_SETTINGS);
    const q: SavedQuotation = {
      id: "q2",
      quotationNo: "BRS-2",
      customerName: "Same Size Customer",
      productType: "rolling_shutter",
      shutters: [s],
      grandTotal: calcShutterGrossLineTotal(unit.subtotal, s),
      createdAt: "2026-09-01T00:00:00.000Z",
      updatedAt: "2026-09-01T00:00:00.000Z",
    };

    const bill = billFromQuotation(q, "tax_invoice");
    expect(bill.discountAmount).toBe(0);
    expect(bill.items[0].qty).toBe(3);
  });

  it("parses comma-formatted netAfterDiscountStr when converting to bill", () => {
    const q: SavedQuotation = {
      id: "q3",
      quotationNo: "BRS-3",
      customerName: "Discount Customer",
      productType: "rolling_shutter",
      shutters: [{ ...baseShutter, widthFeet: 10, heightFeet: 10, sqFtRate: 500, gstEnabled: true }],
      netAfterDiscountStr: "50,000",
      grandTotal: 65000,
      createdAt: "2026-09-01T00:00:00.000Z",
      updatedAt: "2026-09-01T00:00:00.000Z",
    };

    const bill = billFromQuotation(q, "tax_invoice");
    expect(bill.discountAmount).toBeGreaterThan(0);
    expect(bill.discountAmount).toBeLessThan(30000);
  });

  it("formats amountInWords including paise", () => {
    expect(amountInWords(1234.5)).toBe("One Thousand Two Hundred Thirty Four Rupees and Fifty Paise Only");
    expect(amountInWords(0)).toBe("Zero Rupees Only");
    expect(amountInWords(10.999)).toBe("Eleven Rupees Only");
  });

  it("handles party records with missing gstin or name without crashing", () => {
    localStorage.setItem("bawa_parties", JSON.stringify([{ id: "old-1", name: "Old Party" }]));
    expect(findParty("03ABCDE1234F1Z5")).toBeNull();
    expect(() => upsertParty({ gstin: "", name: "Old Party", phone: "9876543210" })).not.toThrow();
    expect(() => deleteParty("old-1")).not.toThrow();
  });
});
