import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { COMPANY } from "./constants";
import {
  GST_STATE_CODES,
  HOME_STATE_CODE,
  calcBillTotals,
  isInterState,
  isValidGstin,
  round2,
  type Bill,
  type BillUnit,
} from "./billing";

export const EWAY_PORTAL_URL = "https://ewaybillgst.gov.in";
export const EWAY_SCHEMA_VERSION = "1.0.0421";

export type TransMode = "1" | "2" | "3" | "4"; // 1=Road, 2=Rail, 3=Air, 4=Ship
export type VehicleType = "R" | "O"; // R=Regular, O=ODC

export interface EwayTransportInput {
  fromPincode: string;
  toPincode: string;
  toStateCode: string;
  subSupplyType: string; // 1=Supply, 4=Job Work, 8=Others, etc.
  transMode: TransMode;
  transDistance: string; // km as integer string
  vehicleNo: string;
  vehicleType: VehicleType;
  transporterName: string;
  transporterId: string;
  transDocNo: string;
  transDocDate: string; // YYYY-MM-DD
}

const UNIT_MAP: Record<BillUnit, string> = {
  NOS: "NOS",
  KG: "KGS",
  SQFT: "SQF",
  SQM: "SQM",
  FT: "OTH",
  MTR: "MTR",
};

/** Extract the last 6-digit Indian PIN code found in an address string. */
export function extractPincode(address?: string): string {
  if (!address) return "";
  const matches = address.match(/\b[1-9]\d{5}\b/g);
  return matches ? matches[matches.length - 1] : "";
}

/** Resolve numeric GST state code from GSTIN, then Place of Supply text, defaulting to home state. */
export function resolveStateCode(gstin?: string, placeOfSupply?: string): number {
  const g = (gstin || "").trim().slice(0, 2);
  if (g && GST_STATE_CODES[g]) return parseInt(g, 10);
  const pos = (placeOfSupply || "").trim().toLowerCase();
  if (pos) {
    const found = Object.entries(GST_STATE_CODES).find(
      ([, name]) => name.toLowerCase() === pos || name.toLowerCase().includes(pos) || pos.includes(name.toLowerCase()),
    );
    if (found) return parseInt(found[0], 10);
  }
  return parseInt(HOME_STATE_CODE, 10);
}

/** Convert YYYY-MM-DD to NIC required DD/MM/YYYY format. */
export function toNicDate(isoDate?: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((isoDate || "").trim());
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${now.getFullYear()}`;
}

export function cleanVehicleNo(value: string): string {
  return (value || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 15);
}

export function isEwayRecommended(bill: Bill): boolean {
  const totals = calcBillTotals(bill);
  return totals.grandTotal >= 50000;
}

export function defaultEwayInput(bill: Bill): EwayTransportInput {
  const companyPin = extractPincode(COMPANY.address) || "141008";
  const toPin = extractPincode(bill.shippingAddress) || extractPincode(bill.partyAddress) || "";
  const stateCode = String(resolveStateCode(bill.partyGstin, bill.placeOfSupply)).padStart(2, "0");
  return {
    fromPincode: companyPin,
    toPincode: toPin,
    toStateCode: stateCode,
    subSupplyType: "1",
    transMode: "1",
    transDistance: "0",
    vehicleNo: "",
    vehicleType: "R",
    transporterName: "",
    transporterId: "",
    transDocNo: "",
    transDocDate: bill.billDate || new Date().toISOString().slice(0, 10),
  };
}

export function validateEwayBillInput(bill: Bill, transport: EwayTransportInput): string[] {
  const errors: string[] = [];
  if (!bill.billNo?.trim()) errors.push("Bill number zaroori hai.");
  if (!bill.partyName?.trim()) errors.push("Party ka naam zaroori hai.");
  if (!bill.items.some((i) => i.description.trim() || i.amount > 0)) {
    errors.push("Bill mein kam se kam 1 item hona chahiye.");
  }
  const missingHsn = bill.items.some((i) => (i.description.trim() || i.amount > 0) && !/^\d{4,8}$/.test((i.hsn || "").trim()));
  if (missingHsn) errors.push("Har item ka valid HSN code (4–8 digits) zaroori hai.");
  if (!/^[1-9]\d{5}$/.test((transport.fromPincode || "").trim())) {
    errors.push("Valid 6-digit From PIN code daalo (e.g. 141008).");
  }
  if (!/^[1-9]\d{5}$/.test((transport.toPincode || "").trim())) {
    errors.push("Valid 6-digit To (Buyer) PIN code daalo.");
  }
  const buyerGstin = (bill.partyGstin || "").trim().toUpperCase();
  if (buyerGstin && buyerGstin !== "URP" && !isValidGstin(buyerGstin)) {
    errors.push("Buyer GSTIN galat format mein hai (khaali rakho agar Unregistered / URP hai).");
  }
  const dist = parseInt(transport.transDistance || "0", 10);
  if (isNaN(dist) || dist < 0 || dist > 4000) {
    errors.push("Distance 0 se 4000 km ke beech hona chahiye (0 = portal auto-calculate).");
  }
  const veh = cleanVehicleNo(transport.vehicleNo);
  const tid = (transport.transporterId || "").trim().toUpperCase();
  if (transport.transMode === "1" && !veh && !tid) {
    errors.push("Road transport ke liye Vehicle No. ya Transporter ID daalo.");
  }
  if (transport.transMode !== "1" && !transport.transDocNo.trim()) {
    errors.push("Rail / Air / Ship ke liye LR / Doc No. zaroori hai.");
  }
  return errors;
}

/** Build official NIC e-Way Bill Bulk Upload JSON payload (schema v1.0.0421). */
export function buildEwayBillPayload(bill: Bill, transport: EwayTransportInput) {
  const totals = calcBillTotals(bill);
  const inter = isInterState(bill.partyGstin) || parseInt(transport.toStateCode, 10) !== parseInt(HOME_STATE_CODE, 10);
  const fromState = parseInt(HOME_STATE_CODE, 10);
  const toState = parseInt(transport.toStateCode, 10) || resolveStateCode(bill.partyGstin, bill.placeOfSupply);
  const toGstin = (bill.partyGstin || "").trim().toUpperCase() || "URP";
  const docType = bill.docType === "delivery_challan" ? "CHL" : "INV";
  const distance = Math.max(0, Math.min(4000, parseInt(transport.transDistance || "0", 10) || 0));
  const vehicleNo = cleanVehicleNo(transport.vehicleNo);

  const itemList = bill.items
    .filter((i) => i.description.trim() || i.amount > 0)
    .map((item, idx) => {
      const hsnNum = parseInt((item.hsn || "").replace(/\D/g, ""), 10) || 0;
      const gstRate = Number(item.gstRate) || 0;
      return {
        itemNo: idx + 1,
        productName: (item.description || `Item ${idx + 1}`).slice(0, 100),
        productDesc: (item.description || `Item ${idx + 1}`).slice(0, 100),
        hsnCode: hsnNum,
        quantity: round2(Number(item.qty) || 1),
        qtyUnit: UNIT_MAP[item.unit] || "OTH",
        taxableAmount: round2(Number(item.amount) || 0),
        sgstRate: inter ? 0 : round2(gstRate / 2),
        cgstRate: inter ? 0 : round2(gstRate / 2),
        igstRate: inter ? round2(gstRate) : 0,
        cessRate: 0,
        cessNonAdvol: 0,
      };
    });

  // Ensure NIC tax totals match the chosen inter-state / intra-state split
  const cgstValue = inter ? 0 : round2(totals.gstTotal / 2);
  const sgstValue = inter ? 0 : round2(totals.gstTotal - cgstValue);
  const igstValue = inter ? round2(totals.gstTotal) : 0;

  return {
    version: EWAY_SCHEMA_VERSION,
    billLists: [
      {
        userGstin: COMPANY.gst,
        supplyType: "O",
        subSupplyType: parseInt(transport.subSupplyType, 10) || 1,
        subSupplyDesc: "",
        docType,
        docNo: (bill.billNo || "").trim().slice(0, 16),
        docDate: toNicDate(bill.billDate),
        fromGstin: COMPANY.gst,
        fromTrdName: COMPANY.name.slice(0, 100),
        fromAddr1: COMPANY.address.slice(0, 100),
        fromAddr2: "",
        fromPlace: "Ludhiana",
        fromPincode: parseInt(transport.fromPincode, 10),
        fromStateCode: fromState,
        actFromStateCode: fromState,
        toGstin,
        toTrdName: (bill.partyName || "").trim().slice(0, 100),
        toAddr1: (bill.partyAddress || "").trim().slice(0, 100),
        toAddr2: (bill.shippingAddress || "").trim().slice(0, 100),
        toPlace: (bill.placeOfSupply || GST_STATE_CODES[String(toState).padStart(2, "0")] || "").slice(0, 50),
        toPincode: parseInt(transport.toPincode, 10),
        toStateCode: toState,
        actToStateCode: toState,
        transactionType: bill.shippingAddress?.trim() && bill.shippingAddress.trim() !== bill.partyAddress?.trim() ? 2 : 1,
        totalValue: round2(totals.taxable),
        cgstValue,
        sgstValue,
        igstValue,
        cessValue: 0,
        cessNonAdvolValue: 0,
        otherValue: round2(totals.roundOff - totals.discount),
        totInvValue: round2(totals.grandTotal),
        transMode: parseInt(transport.transMode, 10),
        transDistance: distance,
        transporterName: (transport.transporterName || "").trim().slice(0, 100),
        transporterId: (transport.transporterId || "").trim().toUpperCase(),
        transDocNo: (transport.transDocNo || "").trim().slice(0, 15),
        transDocDate: transport.transDocNo.trim() ? toNicDate(transport.transDocDate) : "",
        vehicleNo,
        vehicleType: transport.transMode === "1" ? transport.vehicleType : "",
        mainHsnCode: itemList[0]?.hsnCode || 0,
        itemList,
      },
    ],
  };
}

export function downloadEwayBillJson(bill: Bill, transport: EwayTransportInput): void {
  const payload = buildEwayBillPayload(bill, transport);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `EWayBill_${(bill.billNo || "bill").replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

const MODE_LABELS: Record<TransMode, string> = {
  "1": "Road",
  "2": "Rail",
  "3": "Air",
  "4": "Ship",
};

/** Printable draft summary PDF (Part A + Part B) for checking before portal upload. */
export function downloadEwayBillSummaryPdf(bill: Bill, transport: EwayTransportInput): void {
  const payload = buildEwayBillPayload(bill, transport).billLists[0];
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pw = doc.internal.pageSize.getWidth();
  const ml = 12;

  doc.setFillColor(20, 60, 140);
  doc.rect(0, 0, pw, 22, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("E-WAY BILL DRAFT / TRANSPORT SLIP", pw / 2, 10, { align: "center" });
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(`${COMPANY.name}  |  Upload JSON on ewaybillgst.gov.in for official EWB No.`, pw / 2, 16, { align: "center" });

  doc.setTextColor(0, 0, 0);
  let y = 30;
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("Part A — Invoice & Party Details", ml, y);
  y += 4;

  autoTable(doc, {
    startY: y,
    margin: { left: ml, right: ml },
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 2.5 },
    body: [
      ["Doc Type / No.", `${payload.docType} / ${payload.docNo}`, "Doc Date", payload.docDate],
      ["From GSTIN", payload.fromGstin, "From PIN", String(payload.fromPincode)],
      ["From Name", payload.fromTrdName, "From State", `0${payload.fromStateCode} - Punjab`],
      ["To GSTIN", payload.toGstin, "To PIN", String(payload.toPincode)],
      ["To Name", payload.toTrdName, "To Place", payload.toPlace || "-"],
      ["Taxable Value", `Rs. ${payload.totalValue.toFixed(2)}`, "Total Invoice", `Rs. ${payload.totInvValue.toFixed(2)}`],
      ["CGST / SGST", `Rs. ${payload.cgstValue.toFixed(2)} / ${payload.sgstValue.toFixed(2)}`, "IGST", `Rs. ${payload.igstValue.toFixed(2)}`],
    ],
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  doc.setFont("helvetica", "bold");
  doc.text("Part B — Transport Details", ml, y);
  y += 4;

  autoTable(doc, {
    startY: y,
    margin: { left: ml, right: ml },
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 2.5 },
    body: [
      ["Mode", MODE_LABELS[transport.transMode], "Distance", `${payload.transDistance} km`],
      ["Vehicle No.", payload.vehicleNo || "-", "Vehicle Type", payload.vehicleType === "O" ? "ODC" : "Regular"],
      ["Transporter", payload.transporterName || "-", "Transporter ID", payload.transporterId || "-"],
      ["LR / Doc No.", payload.transDocNo || "-", "LR Date", payload.transDocDate || "-"],
    ],
  });

  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;
  doc.setFont("helvetica", "bold");
  doc.text("Items", ml, y);
  y += 4;

  autoTable(doc, {
    startY: y,
    margin: { left: ml, right: ml },
    theme: "grid",
    headStyles: { fillColor: [20, 60, 140], textColor: 255 },
    styles: { fontSize: 9, cellPadding: 2.5 },
    head: [["#", "Description", "HSN", "Qty", "Taxable (Rs)"]],
    body: payload.itemList.map((it) => [
      String(it.itemNo),
      it.productName,
      String(it.hsnCode),
      `${it.quantity} ${it.qtyUnit}`,
      it.taxableAmount.toFixed(2),
    ]),
  });

  doc.save(`EWayBill-Draft-${(bill.billNo || "bill").replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`);
}
