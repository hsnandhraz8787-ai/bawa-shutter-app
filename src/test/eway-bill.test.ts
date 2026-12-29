import { describe, expect, it } from "vitest";
import type { Bill } from "@/lib/billing";
import {
  EWAY_SCHEMA_VERSION,
  buildEwayBillPayload,
  cleanVehicleNo,
  defaultEwayInput,
  extractPincode,
  isEwayRecommended,
  resolveStateCode,
  toNicDate,
  validateEwayBillInput,
} from "@/lib/eway-bill";

function makeBill(overrides: Partial<Bill> = {}): Bill {
  return {
    id: "b1",
    docType: "tax_invoice",
    billNo: "INV-2026-001",
    billDate: "2026-12-29",
    partyName: "Sharma Traders",
    partyGstin: "03ABCDE1234F1Z5",
    partyPhone: "9876543210",
    partyAddress: "Model Town, Ludhiana, Punjab 141002",
    shippingAddress: "",
    placeOfSupply: "Punjab",
    items: [
      {
        id: "i1",
        description: "MS Rolling Shutter",
        hsn: "7308",
        qty: 100,
        unit: "SQFT",
        rate: 500,
        amount: 50000,
        gstRate: 18,
      },
    ],
    notes: "",
    roundOff: true,
    createdAt: "2026-12-29T06:00:00.000Z",
    updatedAt: "2026-12-29T06:00:00.000Z",
    ...overrides,
  };
}

describe("eway-bill helpers", () => {
  it("extracts the last valid 6-digit Indian PIN code from an address", () => {
    expect(extractPincode("Plot 12, Industrial Area, Ludhiana - 141008")).toBe("141008");
    expect(extractPincode("Shop 123456 near Sector 17, Chandigarh 160017")).toBe("160017");
    expect(extractPincode("No pin here 012345")).toBe("");
    expect(extractPincode(undefined)).toBe("");
  });

  it("resolves state code from GSTIN, placeOfSupply, and falls back to Punjab (3)", () => {
    expect(resolveStateCode("07ABCDE1234F1Z5", "Punjab")).toBe(7);
    expect(resolveStateCode("", "Haryana")).toBe(6);
    expect(resolveStateCode("", "delhi")).toBe(7);
    expect(resolveStateCode("", "")).toBe(3);
  });

  it("formats ISO dates to DD/MM/YYYY for NIC", () => {
    expect(toNicDate("2026-12-29")).toBe("29/12/2026");
    expect(toNicDate("2026-01-05")).toBe("05/01/2026");
  });

  it("normalizes vehicle numbers by uppercasing and stripping separators", () => {
    expect(cleanVehicleNo("pb-10 ab 1234")).toBe("PB10AB1234");
    expect(cleanVehicleNo("DL 01 C AA 9999 EXTRA")).toBe("DL01CAA9999EXTR");
  });

  it("flags bills with grand total >= 50000 for E-Way Bill", () => {
    expect(isEwayRecommended(makeBill())).toBe(true);
    const small = makeBill({
      items: [
        {
          id: "i1",
          description: "Spring",
          hsn: "7320",
          qty: 2,
          unit: "NOS",
          rate: 1000,
          amount: 2000,
          gstRate: 18,
        },
      ],
    });
    expect(isEwayRecommended(small)).toBe(false);
  });

  it("validates required E-Way Bill fields", () => {
    const bill = makeBill();
    const base = { ...defaultEwayInput(bill), vehicleNo: "PB10AB1234" };
    expect(validateEwayBillInput(bill, base)).toEqual([]);

    // Missing HSN
    const noHsn = makeBill({
      items: [{ ...bill.items[0], hsn: "" }],
    });
    expect(validateEwayBillInput(noHsn, base).some((e) => e.toLowerCase().includes("hsn"))).toBe(true);

    // Invalid PIN
    expect(
      validateEwayBillInput(bill, { ...base, toPincode: "123" }).some((e) => e.includes("To (Buyer) PIN")),
    ).toBe(true);

    // Road without vehicleNo or transporterId
    expect(
      validateEwayBillInput(bill, { ...base, vehicleNo: "", transporterId: "" }).some((e) =>
        e.includes("Vehicle No."),
      ),
    ).toBe(true);

    // Road with transporterId only is allowed
    expect(
      validateEwayBillInput(bill, { ...base, vehicleNo: "", transporterId: "03ABCDE1234F1Z5" }),
    ).toEqual([]);

    // Rail without LR/Doc No.
    expect(
      validateEwayBillInput(bill, { ...base, transMode: "2", transDocNo: "" }).some((e) =>
        e.includes("LR / Doc No."),
      ),
    ).toBe(true);

    // Invalid GSTIN
    const badGstin = makeBill({ partyGstin: "INVALID" });
    expect(
      validateEwayBillInput(badGstin, base).some((e) => e.includes("GSTIN")),
    ).toBe(true);
  });

  it("builds intra-state NIC Bulk Upload JSON payload with CGST + SGST split", () => {
    const bill = makeBill();
    const transport = { ...defaultEwayInput(bill), fromPincode: "141008", toPincode: "141002", vehicleNo: "pb 10 xy 4321" };
    const payload = buildEwayBillPayload(bill, transport);

    expect(payload.version).toBe(EWAY_SCHEMA_VERSION);
    expect(payload.billLists).toHaveLength(1);
    const entry = payload.billLists[0];
    expect(entry.supplyType).toBe("O");
    expect(entry.docType).toBe("INV");
    expect(entry.docDate).toBe("29/12/2026");
    expect(entry.fromStateCode).toBe(3);
    expect(entry.toStateCode).toBe(3);
    expect(entry.fromPincode).toBe(141008);
    expect(entry.toPincode).toBe(141002);
    expect(entry.vehicleNo).toBe("PB10XY4321");
    expect(entry.vehicleType).toBe("R");
    expect(entry.totalValue).toBe(50000);
    expect(entry.cgstValue).toBe(4500);
    expect(entry.sgstValue).toBe(4500);
    expect(entry.igstValue).toBe(0);
    expect(entry.totInvValue).toBe(59000);
    expect(entry.itemList[0]).toMatchObject({
      itemNo: 1,
      hsnCode: 7308,
      quantity: 100,
      qtyUnit: "SQF",
      taxableAmount: 50000,
      cgstRate: 9,
      sgstRate: 9,
      igstRate: 0,
    });
  });

  it("builds inter-state Delivery Challan payload with IGST and URP when GSTIN is blank", () => {
    const bill = makeBill({
      docType: "delivery_challan",
      partyGstin: "",
      placeOfSupply: "Haryana",
      shippingAddress: "Plot 5, Panipat, Haryana 132103",
      discountAmount: 100,
      roundOff: false,
    });
    const transport = {
      ...defaultEwayInput(bill),
      fromPincode: "141008",
      toPincode: "132103",
      toStateCode: "06",
      transMode: "1" as const,
      vehicleNo: "HR06AB1111",
    };
    const entry = buildEwayBillPayload(bill, transport).billLists[0];
    expect(entry.docType).toBe("CHL");
    expect(entry.toGstin).toBe("URP");
    expect(entry.toStateCode).toBe(6);
    expect(entry.transactionType).toBe(2);
    expect(entry.cgstValue).toBe(0);
    expect(entry.sgstValue).toBe(0);
    expect(entry.igstValue).toBe(9000);
    expect(entry.otherValue).toBe(-100);
    expect(entry.totInvValue).toBe(58900);
    expect(entry.itemList[0].igstRate).toBe(18);
  });
});
