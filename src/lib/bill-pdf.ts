import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { COMPANY } from "./constants";
import { calcBillTotals, amountInWords, isInterState, gstinState, docLabel, round2, type Bill } from "./billing";
import { formatDateIN } from "./utils";
import logoUrl from "@/assets/logo.png";
import signUrl from "@/assets/signature.png";

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

const logoP = loadImg(logoUrl);
const signP = loadImg(signUrl);

const fmt = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const stateLabel = (gstin: string) => {
  const code = (gstin || "").slice(0, 2);
  const st = gstinState(gstin);
  return st ? `${code}-${st}` : "";
};

export async function generateBillPdf(bill: Bill): Promise<jsPDF> {
  const [logo, sign] = await Promise.all([logoP, signP]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const pw = doc.internal.pageSize.getWidth();
  const M = 10;
  const W = pw - 2 * M;
  const totals = calcBillTotals(bill);
  const inter = isInterState(bill.partyGstin);
  const isChallan = bill.docType === "delivery_challan";

  doc.setDrawColor(120, 120, 120);
  doc.setLineWidth(0.2);

  // Accent colour (refined slate-teal, subtle & professional)
  const AC: [number, number, number] = [17, 74, 84];

  // Title
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.setTextColor(AC[0], AC[1], AC[2]);
  doc.text(docLabel(bill.docType), pw / 2, 14, { align: "center" });
  doc.setDrawColor(AC[0], AC[1], AC[2]);
  doc.setLineWidth(0.5);
  doc.line(pw / 2 - 24, 16, pw / 2 + 24, 16);
  doc.setLineWidth(0.2);
  doc.setDrawColor(120, 120, 120);

  /* ---------- company box ---------- */
  let y = 18;
  const compH = 26;
  doc.setFillColor(249, 250, 251);
  doc.rect(M, y, W, compH, "F");
  doc.setFillColor(AC[0], AC[1], AC[2]);
  doc.rect(M, y, 1.6, compH, "F");
  doc.setDrawColor(AC[0], AC[1], AC[2]);
  doc.rect(M, y, W, compH);
  doc.setDrawColor(120, 120, 120);
  if (logo) {
    try { doc.addImage(logo, "PNG", M + 3.5, y + 2, 22, 22); } catch {}
  }
  const cx = M + 28.5;
  doc.setTextColor(AC[0], AC[1], AC[2]);
  doc.setFontSize(12);
  doc.setFont("helvetica", "bold");
  doc.text(COMPANY.name, cx, y + 7);
  doc.setTextColor(60, 60, 60);
  doc.setFontSize(7.5);
  doc.setFont("helvetica", "normal");
  doc.text(COMPANY.address.toUpperCase(), cx, y + 12);
  doc.text("Phone: ", cx, y + 17);
  doc.setFont("helvetica", "bold");
  doc.text(COMPANY.phone, cx + 11, y + 17);
  doc.setFont("helvetica", "normal");
  doc.text("GSTIN: ", cx, y + 21.5);
  doc.setFont("helvetica", "bold");
  doc.text(COMPANY.gst, cx + 11, y + 21.5);
  doc.setFont("helvetica", "normal");
  doc.text("Email: ", pw / 2 + 20, y + 17);
  doc.setFont("helvetica", "bold");
  doc.text(COMPANY.email, pw / 2 + 30, y + 17);
  doc.setFont("helvetica", "normal");
  doc.text("State: ", pw / 2 + 20, y + 21.5);
  doc.setFont("helvetica", "bold");
  doc.text(stateLabel(COMPANY.gst), pw / 2 + 30, y + 21.5);
  doc.setTextColor(20, 20, 20);


  /* ---------- bill to / invoice details ---------- */
  y += compH;
  const half = W / 2;
  const headH = 6;
  doc.setFillColor(240, 240, 240);
  doc.rect(M, y, half, headH, "FD");
  doc.rect(M + half, y, half, headH, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("Bill To:", M + 2, y + 4.2);
  doc.text(isChallan ? "Challan Details:" : "Invoice Details:", M + half + 2, y + 4.2);

  const bodyTop = y + headH;
  doc.setFontSize(8.5);
  let ly = bodyTop + 4.5;
  doc.setFont("helvetica", "bold");
  doc.text(bill.partyName || "-", M + 2, ly);
  ly += 4;
  doc.setFont("helvetica", "normal");
  const addr = doc.splitTextToSize(bill.partyAddress || "-", half - 6);
  doc.text(addr, M + 2, ly);
  ly += addr.length * 3.8;
  if (bill.partyPhone) { doc.text(`Phone: ${bill.partyPhone}`, M + 2, ly + 1); ly += 4.5; }
  if (bill.partyGstin) {
    doc.text("GSTIN Number: ", M + 2, ly + 1);
    doc.setFont("helvetica", "bold");
    doc.text(bill.partyGstin, M + 25, ly + 1);
    doc.setFont("helvetica", "normal");
    ly += 4.5;
  }
  const st = bill.placeOfSupply || gstinState(bill.partyGstin) || "";
  if (st) { doc.text(`State: ${st}`, M + 2, ly + 1); ly += 4.5; }

  let ry = bodyTop + 4.5;
  const rx = M + half + 2;
  doc.text("No: ", rx, ry);
  doc.setFont("helvetica", "bold");
  doc.text(String(bill.billNo || "-"), rx + 8, ry);
  doc.setFont("helvetica", "normal");
  ry += 4.5;
  doc.text("Date: ", rx, ry);
  doc.setFont("helvetica", "bold");
  doc.text(formatDateIN(bill.billDate), rx + 10, ry);
  doc.setFont("helvetica", "normal");
  ry += 4.5;
  if (st) {
    doc.text("Place of Supply: ", rx, ry);
    doc.setFont("helvetica", "bold");
    doc.text(st, rx + 24, ry);
    doc.setFont("helvetica", "normal");
    ry += 4.5;
  }
  if (bill.shippingAddress?.trim()) {
    doc.text("Ship To:", rx, ry);
    ry += 4;
    const sl = doc.splitTextToSize(bill.shippingAddress, half - 6);
    doc.text(sl, rx, ry);
    ry += sl.length * 3.8;
  }

  const partyBottom = Math.max(ly, ry) + 2;
  doc.rect(M, bodyTop, half, partyBottom - bodyTop);
  doc.rect(M + half, bodyTop, half, partyBottom - bodyTop);

  /* ---------- items table ---------- */
  const qtyFmt = (n: number) => {
    const r = Math.round((Number(n) || 0) * 100) / 100;
    return r.toFixed(2).replace(/\.?0+$/, "");
  };
  const body = bill.items
    .filter((i) => i.description.trim() || i.amount)
    .map((i, idx) => {
      const gstAmt = (i.amount * (i.gstRate || 0)) / 100;
      return [
        String(idx + 1),
        i.description,
        i.hsn || "",
        `${qtyFmt(i.qty)} ${i.unit}`,
        fmt(i.rate),
        `${fmt(gstAmt)} (${i.gstRate}%)`,
        fmt(i.amount + gstAmt),
      ];
    });

  const totalQty = qtyFmt(bill.items.reduce((s, i) => s + (i.qty || 0), 0));
  const gstTotal = totals.gstTotal;

  autoTable(doc, {
    startY: partyBottom,
    head: isChallan
      ? [["#", "Item Name", "HSN/ SAC", "Quantity"]]
      : [["#", "Item Name", "HSN/ SAC", "Quantity", "Price/ Unit (Rs)", "GST (Rs)", "Amount (Rs)"]],
    body: isChallan ? body.map((r) => r.slice(0, 4)) : body,
    foot: isChallan
      ? [["", "Total", "", totalQty]]
      : [["", "Total", "", totalQty, "", fmt(gstTotal), fmt(totals.taxable + gstTotal)]],

    theme: "grid",
    styles: { fontSize: 7.5, cellPadding: 1.6, lineColor: [130, 130, 130], lineWidth: 0.2, textColor: [20, 20, 20] },
    headStyles: { fillColor: [240, 240, 240], textColor: [20, 20, 20], fontStyle: "bold", fontSize: 7.5, lineWidth: 0.2, lineColor: [130, 130, 130] },
    footStyles: { fillColor: [255, 255, 255], textColor: [20, 20, 20], fontStyle: "bold", lineWidth: 0.2, lineColor: [130, 130, 130] },
    columnStyles: {
      0: { cellWidth: 7, halign: "center" },
      2: { cellWidth: 20, halign: "center" },
      3: { cellWidth: 20, halign: "right" },
      4: { cellWidth: 24, halign: "right" },
      5: { cellWidth: 30, halign: "right" },
      6: { cellWidth: 26, halign: "right" },
    },
    margin: { left: M, right: M },
  });

  let ty = (doc as any).lastAutoTable.finalY;

  let leftEnd = ty;
  let ry2 = ty;
  if (!isChallan) {
  /* ---------- tax summary (left) + totals (right) ---------- */
  const leftW = W * 0.58;
  doc.setFillColor(240, 240, 240);
  doc.rect(M, ty, leftW, 5.5, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("Tax Summary:", M + 2, ty + 3.8);

  const hsnMap = new Map<string, { taxable: number; rate: number; tax: number }>();
  for (const i of bill.items) {
    if (!i.amount) continue;
    const k = `${i.hsn || "-"}|${i.gstRate}`;
    const prev = hsnMap.get(k) || { taxable: 0, rate: i.gstRate, tax: 0 };
    prev.taxable += i.amount;
    prev.tax += (i.amount * (i.gstRate || 0)) / 100;
    hsnMap.set(k, prev);
  }
  const sumRows = Array.from(hsnMap.entries()).map(([k, v]) => {
    const hsn = k.split("|")[0];
    const taxRounded = round2(v.tax);
    const cgstAmt = round2(taxRounded / 2);
    const sgstAmt = round2(taxRounded - cgstAmt);
    return inter
      ? [hsn, fmt(v.taxable), v.rate.toFixed(1), fmt(taxRounded), fmt(taxRounded)]
      : [hsn, fmt(v.taxable), (v.rate / 2).toFixed(1), fmt(cgstAmt), (v.rate / 2).toFixed(1), fmt(sgstAmt), fmt(taxRounded)];
  });
  const totalRow = inter
    ? ["TOTAL", fmt(totals.taxable), "", fmt(totals.igst), fmt(totals.igst)]
    : ["TOTAL", fmt(totals.taxable), "", fmt(totals.cgst), "", fmt(totals.sgst), fmt(gstTotal)];

  autoTable(doc, {
    startY: ty + 5.5,
    head: inter
      ? [["HSN/ SAC", "Taxable Amount (Rs)", "IGST Rate (%)", "IGST Amt (Rs)", "Total Tax (Rs)"]]
      : [["HSN/ SAC", "Taxable Amount (Rs)", "CGST Rate (%)", "CGST Amt (Rs)", "SGST Rate (%)", "SGST Amt (Rs)", "Total Tax (Rs)"]],
    body: [...sumRows, totalRow],
    theme: "grid",
    styles: { fontSize: 6.6, cellPadding: 1.2, lineColor: [130, 130, 130], lineWidth: 0.2, halign: "right", textColor: [20, 20, 20] },
    headStyles: { fillColor: [250, 250, 250], textColor: [20, 20, 20], fontStyle: "bold", halign: "center" },
    columnStyles: { 0: { halign: "center" } },
    tableWidth: leftW,
    margin: { left: M },
    didParseCell: (d) => {
      if (d.section === "body" && d.row.index === sumRows.length) d.cell.styles.fontStyle = "bold";
    },
  });
  leftEnd = (doc as any).lastAutoTable.finalY;

  // right totals block
  const rX = M + leftW;
  const rW = W - leftW;
  const rowH = 5.5;
  const kv = (k: string, v: string, bold = false) => {
    doc.rect(rX, ry2, rW, rowH);
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(7.6);
    doc.text(k, rX + 2, ry2 + 3.8);
    doc.text(":", rX + rW * 0.5, ry2 + 3.8);
    doc.text(v, rX + rW - 2, ry2 + 3.8, { align: "right" });
    ry2 += rowH;
  };
  kv("Sub Total", fmt(totals.taxable));
  if (inter) kv("IGST", fmt(totals.igst));
  else { kv("CGST", fmt(totals.cgst)); kv("SGST", fmt(totals.sgst)); }
  if (totals.discount > 0) kv("Discount", `- ${fmt(totals.discount)}`);
  if (totals.roundOff) kv("Round Off", fmt(totals.roundOff));
  kv("Total", fmt(totals.grandTotal), true);

  // amount in words
  doc.setFillColor(240, 240, 240);
  doc.rect(rX, ry2, rW, rowH, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.6);
  doc.text("Invoice Amount In Words:", rX + 2, ry2 + 3.8);
  ry2 += rowH;
  doc.setFont("helvetica", "normal");
  const words = doc.splitTextToSize(amountInWords(totals.grandTotal), rW - 4);
  const wh = Math.max(rowH, words.length * 3.6 + 2.5);
  doc.rect(rX, ry2, rW, wh);
  doc.text(words, rX + 2, ry2 + 3.8);
  ry2 += wh;
  }


  /* ---------- terms, bank, signature ---------- */
  const pageHeight = doc.internal.pageSize.getHeight();
  let by = Math.max(leftEnd, ry2) + 3;
  const terms =
    bill.notes.trim() ||
    (isChallan
      ? "Goods delivered as per order. Received in good condition."
      : bill.docType === "proforma"
        ? "This is a Proforma Invoice, not a tax invoice. Prices valid for 15 days."
        : "Thank you for doing business with us.");
  const tl = doc.splitTextToSize(terms, W - 4);
  const th = Math.max(6, tl.length * 3.8 + 2.5);
  const bankH = 30;
  if (by + 5.5 + th > pageHeight - 12) {
    doc.addPage();
    by = 14;
  }

  doc.setFillColor(240, 240, 240);
  doc.rect(M, by, W, 5.5, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("Terms And Conditions:", M + 2, by + 3.8);
  by += 5.5;
  doc.rect(M, by, W, th);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.6);
  doc.text(tl, M + 2, by + 4);
  by += th;

  if (by + 5.5 + bankH > pageHeight - 10) {
    doc.addPage();
    by = 14;
  }

  doc.setFillColor(240, 240, 240);
  if (!isChallan) doc.rect(M, by, half, 5.5, "FD");
  doc.rect(M + half, by, half, 5.5, "FD");
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  if (!isChallan) doc.text("Bank Details:", M + 2, by + 3.8);
  doc.text(`For ${COMPANY.name}:`, M + half + 2, by + 3.8);
  by += 5.5;

  doc.rect(M + half, by, half, bankH);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.6);
  if (!isChallan) {
    doc.rect(M, by, half, bankH);
    doc.text(`Name: ${COMPANY.bank.name}`, M + 2, by + 5);
    doc.text(`Account No.: ${COMPANY.bank.accountNumber}`, M + 2, by + 9.5);
    doc.text(`IFSC code: ${COMPANY.bank.ifsc}`, M + 2, by + 14);
    doc.text("Account Holder's Name: ", M + 2, by + 18.5);
    doc.setFont("helvetica", "bold");
    doc.text(COMPANY.bank.accountName, M + 33, by + 18.5);
  } else {
    doc.rect(M, by, half, bankH);
    doc.text("Receiver's Signature", M + 2, by + bankH - 2.5);
  }

  if (sign) {
    try {
      const sw = 42;
      const sh = (sign.height / sign.width) * sw;
      doc.addImage(sign, "PNG", M + half + (half - sw) / 2, by + 2, sw, sh);
    } catch {}
  }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.6);
  doc.text("Authorized Signatory", M + half + half / 2, by + bankH - 2.5, { align: "center" });

  return doc;
}

const fileName = (bill: Bill) => `${docLabel(bill.docType).replace(/\s+/g, "-")}-${bill.billNo || "new"}.pdf`;

export async function downloadBillPdf(bill: Bill) {
  const doc = await generateBillPdf(bill);
  doc.save(fileName(bill));
}

/** Open the bill PDF in a new tab for on-screen viewing. */
export async function viewBillPdf(bill: Bill) {
  const doc = await generateBillPdf(bill);
  const url = URL.createObjectURL(doc.output("blob"));
  window.open(url, "_blank");
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}


export async function shareBillPdf(bill: Bill) {
  const doc = await generateBillPdf(bill);
  const blob = doc.output("blob");
  const file = new File([blob], fileName(bill), { type: "application/pdf" });
  const title = `${docLabel(bill.docType)} ${bill.billNo}`;
  const nav = navigator as any;
  if (nav.canShare && nav.canShare({ files: [file] })) {
    try {
      await nav.share({ files: [file], title, text: title });
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      doc.save(fileName(bill));
    }
  } else {
    doc.save(fileName(bill));
  }
}

/** Share every bill of a month at once (WhatsApp etc.). Falls back to downloads. */
export async function shareBillsPdf(bills: Bill[], label: string) {
  if (!bills.length) return;
  const files: File[] = [];
  for (const b of bills) {
    const doc = await generateBillPdf(b);
    files.push(new File([doc.output("blob")], fileName(b), { type: "application/pdf" }));
  }
  const total = bills.length;
  const text = `${label} — ${total} bill${total > 1 ? "s" : ""}`;
  const nav = navigator as any;
  if (nav.canShare && nav.canShare({ files })) {
    try {
      await nav.share({ files, title: text, text });
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      throw err;
    }
    return;
  }
  if (nav.canShare && nav.canShare({ files: [files[0]] })) {
    for (const f of files) {
      try {
        await nav.share({ files: [f], title: text, text });
      } catch (err: any) {
        if (err?.name === "AbortError") return;
        throw err;
      }
    }
    return;
  }
  for (const f of files) {
    const url = URL.createObjectURL(f);
    const a = document.createElement("a");
    a.href = url;
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
}
