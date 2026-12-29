import { beforeEach, describe, expect, it } from "vitest";
import {
  BILL_START_NO,
  deleteBill,
  extractBillNumber,
  newBill,
  nextBillNo,
  purgeBill,
  saveBill,
} from "@/lib/billing";
import { DEFAULT_SETTINGS } from "@/lib/constants";
import { loadSettings, saveSettings } from "@/lib/settings";
import { isCloudMode, setCloudMode } from "@/lib/cloud-sync";

describe("bill sequential numbering from 194", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("defaults BILL_START_NO and payment terms accurately", () => {
    expect(BILL_START_NO).toBe(194);
    expect(DEFAULT_SETTINGS.billStartNo).toBe(194);
    expect(DEFAULT_SETTINGS.lastBillNo).toBe(193);
    expect(DEFAULT_SETTINGS.paymentTerms).toBe(
      "30% advance with order\n50% before delivery\n20% after installation",
    );
  });

  it("extracts trailing numeric bill sequence", () => {
    expect(extractBillNumber("194")).toBe(194);
    expect(extractBillNumber("INV-193")).toBe(193);
    expect(extractBillNumber("  195  ")).toBe(195);
    expect(extractBillNumber("")).toBe(0);
  });

  it("starts from 194 on a clean device and increments sequentially", () => {
    expect(nextBillNo("tax_invoice")).toBe("194");

    const b1 = saveBill({ ...newBill("tax_invoice"), partyName: "Party A" });
    expect(b1.billNo).toBe("194");
    expect(nextBillNo("tax_invoice")).toBe("195");

    const b2 = saveBill({ ...newBill("tax_invoice"), partyName: "Party B" });
    expect(b2.billNo).toBe("195");
    expect(nextBillNo("tax_invoice")).toBe("196");
  });

  it("never breaks or repeats after trash or permanent delete", () => {
    const b1 = saveBill({ ...newBill("tax_invoice"), partyName: "Party A" });
    expect(b1.billNo).toBe("194");

    deleteBill(b1.id);
    expect(nextBillNo("tax_invoice")).toBe("195");

    purgeBill(b1.id);
    expect(nextBillNo("tax_invoice")).toBe("195");
  });

  it("prevents duplicate bill numbers on new bills", () => {
    const b1 = saveBill({ ...newBill("tax_invoice"), billNo: "194", partyName: "Party A" });
    expect(b1.billNo).toBe("194");

    const dup = saveBill({ ...newBill("tax_invoice"), billNo: "194", partyName: "Party B" });
    expect(dup.billNo).toBe("195");
  });

  it("respects custom starting bill number setting without repeating existing bills", () => {
    const cfg = loadSettings();
    saveSettings({ ...cfg, billStartNo: 250 });
    expect(nextBillNo("tax_invoice")).toBe("250");

    const b = saveBill({ ...newBill("tax_invoice"), partyName: "Party C" });
    expect(b.billNo).toBe("250");
    expect(nextBillNo("tax_invoice")).toBe("251");

    // Trying to lower below existing max must never repeat 250
    saveSettings({ ...loadSettings(), billStartNo: 100 });
    expect(nextBillNo("tax_invoice")).toBe("251");
  });

  it("defaults cloud sync ON for every new device/browser", () => {
    expect(isCloudMode()).toBe(true);
    setCloudMode(false);
    expect(isCloudMode()).toBe(false);
    setCloudMode(true);
    expect(isCloudMode()).toBe(true);
  });
});
