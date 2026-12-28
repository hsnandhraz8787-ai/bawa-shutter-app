import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { COMPANY } from "./constants";
import { getTheme, type PdfTheme } from "./pdf-themes";
import type { ShutterCalc } from "./calculation";
import { calcCustomItemsGstTotal, calcShutterGrossLineTotal, getShutterCount } from "./calculation";
import type { AppSettings } from "./settings";
import type { CustomItem } from "@/components/CustomItemForm";
import type { MaterialCosting } from "./material-costing";
import logoUrl from "@/assets/logo.png";

// Preload logo once at module load
let cachedLogoImg: HTMLImageElement | null = null;
const logoPromise = new Promise<HTMLImageElement>((resolve) => {
  const img = new Image();
  img.onload = () => { cachedLogoImg = img; resolve(img); };
  img.onerror = () => resolve(img);
  img.src = logoUrl;
});

function generateUpiUrl(upiId: string, customerName: string, productName: string): string {
  return `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent("Bawa Rolling Shutter")}&tn=${encodeURIComponent(`${customerName || "Customer"} - ${productName}`)}`;
}

async function generateQrDataUrl(text: string, size: number = 200): Promise<string | null> {
  try {
    const QRCode = await import("qrcode");
    const dataUrl = await QRCode.toDataURL(text, {
      width: size, margin: 1, errorCorrectionLevel: "M",
      color: { dark: "#000000", light: "#ffffff" },
    });
    return dataUrl;
  } catch { return null; }
}

/** Add diagonal "BAWA" watermark on current page */
function addWatermark(doc: jsPDF, theme: PdfTheme) {
  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const [r, g, b, a] = theme.watermarkColor;

  doc.saveGraphicsState();
  // Use GState for transparency
  const gState = new (doc as any).GState({ opacity: a / 255 });
  (doc as any).setGState(gState);

  doc.setTextColor(r, g, b);
  doc.setFontSize(72);
  doc.setFont("helvetica", "bold");

  // Diagonal watermark text centered
  const text = "BAWA";
  const cx = pw / 2;
  const cy = ph / 2;

  doc.setFontSize(90);
  doc.text(text, cx, cy, {
    align: "center",
    angle: 0,
  });

  doc.restoreGraphicsState();
  doc.setTextColor(0, 0, 0);
}

export async function generatePdf(
  customerName: string,
  customerPhone: string,
  quotationNo: string,
  date: string,
  calcs: ShutterCalc[],
  settings: AppSettings,
  photos: string[],
  customItems: CustomItem[] = [],
  productLabel: string = "Rolling Shutter",
  additionalDetails?: string,
  upiId?: string,
  grandTotalOverride?: number,
  costings?: MaterialCosting[],
  billingAddress?: string,
  siteAddress?: string,
  paymentTerms?: string,
  gstTotal?: number,
  netAfterDiscount?: number,
  discountNote?: string

): Promise<Blob> {
  const theme = getTheme(settings.pdfTheme ?? "classic_blue");
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pw = doc.internal.pageSize.getWidth();
  const ml = 10;
  const mr = 10;

  // Track pages for watermark
  const addWatermarkToAllPages = () => {
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      addWatermark(doc, theme);
    }
  };

  // Header background
  doc.setFillColor(...theme.headerBg);
  doc.rect(0, 0, pw, 34, "F");

  // Logo
  try {
    const logoImg = cachedLogoImg ?? await logoPromise;
    doc.addImage(logoImg, "PNG", 6, 3, 26, 26);
  } catch {}

  doc.setTextColor(...theme.headerText);
  doc.setFontSize(20);
  doc.setFont("helvetica", "bold");
  doc.text(COMPANY.name, pw / 2, 14, { align: "center" });
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.text(COMPANY.address, pw / 2, 20, { align: "center" });
  doc.text(`Ph: ${COMPANY.phone} | Email: ${COMPANY.email}`, pw / 2, 25, { align: "center" });
  doc.text(`GST: ${COMPANY.gst} | PAN: ${COMPANY.pan}`, pw / 2, 30, { align: "center" });

  doc.setTextColor(0, 0, 0);
  let y = 40;

  // Quotation info
  doc.setFontSize(14);
  doc.setFont("helvetica", "bold");
  doc.text("QUOTATION", pw / 2, y, { align: "center" });
  y += 6;
  doc.setFontSize(10);
  doc.setTextColor(...theme.accentColor);
  doc.text(productLabel, pw / 2, y, { align: "center" });
  doc.setTextColor(0, 0, 0);
  y += 8;
  doc.setFontSize(11);
  doc.setFont("helvetica", "normal");
  doc.text(`To: ${customerName || "—"}`, ml, y);
  doc.text(`No: ${quotationNo}`, pw - mr, y, { align: "right" });
  y += 6;
  if (customerPhone && customerPhone.length === 10) {
    doc.text(`Phone: ${customerPhone}`, ml, y);
  }
  doc.text(`Date: ${date}`, pw - mr, y, { align: "right" });
  y += 8;

  const drawAddress = (label: string, addr: string) => {
    if (!addr || !addr.trim()) return;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text(label, ml, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    const wrapped = doc.splitTextToSize(addr.trim(), pw - ml - mr);
    for (const ln of wrapped) {
      if (y > 270) { doc.addPage(); y = 14; }
      doc.text(ln, ml, y);
      y += 5;
    }
    y += 2;
  };
  drawAddress("Billing Address:", billingAddress ?? "");
  drawAddress("Site Address:", siteAddress ?? "");

  let grandTotal = grandTotalOverride ?? 0;
  const validCalcs = calcs.filter((c) => c.areaSqFt > 0);

  if (grandTotalOverride === undefined) {
    grandTotal = validCalcs.reduce((t, c) => t + calcShutterGrossLineTotal(c.subtotal, c.input), 0)
      + customItems.reduce((t, i) => t + i.amount, 0)
      + calcCustomItemsGstTotal(customItems);
  }

  const headStyle = { fillColor: theme.headerBg as [number, number, number], textColor: theme.headerText[0] === 255 ? 255 : theme.headerText, fontSize: 11 };

  validCalcs.forEach((c, idx) => {
    if (y > 240) { doc.addPage(); y = 14; }
    const si = c.input;
    const shutterCount = getShutterCount(si);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text(`Shutter ${idx + 1}  —  Size: ${c.finalWidthFt} ft × ${c.finalHeightFt} ft${shutterCount > 1 ? `  —  Qty: ${shutterCount} (amounts per shutter)` : ""}`, ml, y);
    y += 3;

    const rateSqFt = si.sqFtRate ?? settings.sqFtRate;
    const rateBearing = c.bearingRate;
    const priceGearbox = si.gearboxPrice ?? settings.gearboxPrice;
    const priceMotorShaft = si.motorShaftPrice ?? settings.motorPrice;
    const rateTopCover = si.topCoverRate ?? settings.topCoverRate;

    const rows: (string | number)[][] = [];
    if (si.priceMode === "sqm") {
      const rateSqm = si.sqmRate ?? settings.sqmRate;
      rows.push([`Shutter (Sq Meter Rate)${shutterCount > 1 ? " — per shutter" : ""}`, `${c.areaSqM} sq m`, rateSqm, c.shutterAmount]);
    } else {
      rows.push([`Shutter Strip${shutterCount > 1 ? " — per shutter" : ""}`, `${c.stripAreaSqFt} sq ft`, rateSqFt, c.shutterAmount]);
    }
    if (c.grillAmount > 0) {
      const rateGrill = si.grillRate ?? settings.grillRate;
      rows.push([`Grill Section${shutterCount > 1 ? " — per shutter" : ""}`, `${c.grillAreaSqFt} sq ft`, rateGrill, c.grillAmount]);
    }
    if (c.perforatedAmount > 0) {
      const ratePerf = si.perforatedRate ?? settings.perforatedRate;
      rows.push([`Perforated Section${shutterCount > 1 ? " — per shutter" : ""}`, `${c.perforatedAreaSqFt} sq ft`, ratePerf, c.perforatedAmount]);
    }
    if (c.bearingQty > 0) rows.push([`Bearing${shutterCount > 1 ? " — per shutter" : ""}`, c.bearingQty, rateBearing, c.bearingAmount]);
    if (c.topCoverAmount > 0) rows.push([`Top Cover${shutterCount > 1 ? " — per shutter" : ""}`, `${c.topCoverFt} r.ft`, rateTopCover, c.topCoverAmount]);
    if (c.gearboxAmount) rows.push([`Gearbox${shutterCount > 1 ? " — per shutter" : ""}`, 1, priceGearbox, c.gearboxAmount]);
    if (c.motorShaftAmount) rows.push([`Motor + Shaft${shutterCount > 1 ? " — per shutter" : ""}`, 1, priceMotorShaft, c.motorShaftAmount]);
    const unitSubtotal = Math.round(c.subtotal);
    const unitGst = c.input.gstEnabled ? Math.round(unitSubtotal * 0.18) : 0;
    const unitTotal = unitSubtotal + unitGst;
    rows.push([shutterCount > 1 ? "Subtotal (per shutter)" : "Subtotal", "", "", unitSubtotal]);
    if (c.input.gstEnabled) rows.push([shutterCount > 1 ? "GST @ 18% (per shutter)" : "GST @ 18%", "", "", unitGst]);
    if (shutterCount > 1 || c.input.gstEnabled) {
      rows.push([shutterCount > 1 ? `Total (${shutterCount} shutters)` : "Total (incl. GST)", shutterCount > 1 ? `Rs.${unitTotal} x ${shutterCount}` : "", "", calcShutterGrossLineTotal(c.subtotal, si)]);
    }

    autoTable(doc, {
      startY: y,
      margin: { left: ml, right: mr },
      head: [["Description", "Qty / Size", "Rate", "Amount"]],
      body: rows.map((r) => r.map(String)),
      styles: { fontSize: 10, cellPadding: 3 },
      headStyles: headStyle,
      columnStyles: { 2: { halign: "right" }, 3: { halign: "right" } },
      theme: "grid",
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  });

  // Custom items section
  if (customItems.length > 0) {
    if (y > 240) { doc.addPage(); y = 14; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Additional Items", ml, y);
    y += 3;

    const customRows = customItems.map((item) => [
      item.gstEnabled ? `${item.name} (+GST 18%)` : item.name,
      String(item.quantity),
      String(item.rate),
      String(item.amount),
    ]);
    customRows.push(["Items Total", "", "", String(customItems.reduce((t, i) => t + i.amount, 0))]);

    autoTable(doc, {
      startY: y,
      margin: { left: ml, right: mr },
      head: [["Item", "Qty", "Rate", "Amount"]],
      body: customRows,
      styles: { fontSize: 10, cellPadding: 3 },
      headStyles: headStyle,
      columnStyles: { 2: { halign: "right" }, 3: { halign: "right" } },
      theme: "grid",
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  }

  // Material Costing is owner-only — never include in customer PDF.

  // Subtotal / GST / Grand total
  const gst = gstTotal ?? 0;
  const subtotalBeforeGst = grandTotal - gst;
  if (y > 240) { doc.addPage(); y = 14; }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  if (gst > 0) {
    doc.text(`Subtotal: ${subtotalBeforeGst.toLocaleString("en-IN")}`, pw - mr, y, { align: "right" });
    y += 6;
    doc.text(`GST @ 18%: ${gst.toLocaleString("en-IN")}`, pw - mr, y, { align: "right" });
    y += 6;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(`Grand Total: ${grandTotal.toLocaleString("en-IN")}`, pw - mr, y, { align: "right" });
  y += 8;

  // Negotiated / net after discount
  if (netAfterDiscount !== undefined && netAfterDiscount > 0 && netAfterDiscount !== grandTotal) {
    const discount = grandTotal - netAfterDiscount;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    if (discount > 0) {
      doc.text(`Discount: -${discount.toLocaleString("en-IN")}`, pw - mr, y, { align: "right" });
      y += 6;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text(`Net Payable (After Discount): ${netAfterDiscount.toLocaleString("en-IN")}`, pw - mr, y, { align: "right" });
    y += 6;
    if (discountNote && discountNote.trim()) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text(discountNote.trim(), pw - mr, y, { align: "right" });
      y += 6;
    }
  }
  y += 4;



  // Additional details
  const detailsText = additionalDetails || settings.additionalDetails;
  doc.setFontSize(10);
  doc.setFont("helvetica", "bold");
  doc.text("Additional Details:", ml, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  const lines = detailsText.split("\n").filter(Boolean);
  for (const line of lines) {
    if (y > 270) { doc.addPage(); y = 14; }
    doc.text(line.trim(), ml, y);
    y += 5;
  }
  y += 4;

  // Payment Terms
  const termsText = (paymentTerms ?? settings.paymentTerms) || "";
  if (termsText.trim()) {
    if (y > 260) { doc.addPage(); y = 14; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.text("Payment Terms:", ml, y);
    y += 5;
    doc.setFont("helvetica", "normal");
    for (const line of termsText.split("\n").filter(Boolean)) {
      if (y > 270) { doc.addPage(); y = 14; }
      doc.text(line.trim(), ml, y);
      y += 5;
    }
    y += 4;
  }

  // Note
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text(gst > 0 ? "Note: Transport extra. GST included above." : "Note: Transport and GST extra.", ml, y);
  y += 8;

  // UPI QR section
  const effectiveUpiId = upiId || settings.upiId;
  if (effectiveUpiId && grandTotal > 0) {
    if (y > 200) { doc.addPage(); y = 14; }

    const upiUrl = generateUpiUrl(effectiveUpiId, customerName, productLabel);
    const qrDataUrl = await generateQrDataUrl(upiUrl, 300);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Scan & Pay", pw / 2, y, { align: "center" });
    y += 4;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("Customer enters amount manually", pw / 2, y, { align: "center" });
    y += 4;

    if (qrDataUrl) {
      const qrSize = 40;
      const qrX = (pw - qrSize) / 2;
      doc.addImage(qrDataUrl, "PNG", qrX, y, qrSize, qrSize);
      y += qrSize + 4;
    }

    doc.setFontSize(9);
    doc.text(`UPI ID: ${effectiveUpiId}`, pw / 2, y, { align: "center" });
    y += 4;
    doc.text("Bawa Rolling Shutter", pw / 2, y, { align: "center" });
    y += 8;
  }

  // Website link
  if (y > 265) { doc.addPage(); y = 14; }
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...theme.accentColor);
  const websiteText = "Visit our website: www.bawarollingshutter.com";
  doc.textWithLink(websiteText, pw / 2 - doc.getTextWidth(websiteText) / 2, y, {
    url: "https://www.bawarollingshutter.com",
  });
  doc.setTextColor(0, 0, 0);
  y += 8;

  // Bank details
  if (y > 260) { doc.addPage(); y = 14; }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Bank Details:", ml, y);
  y += 5;
  doc.setFont("helvetica", "normal");
  doc.text(`Bank: ${COMPANY.bank.name}`, ml, y); y += 5;
  doc.text(`A/C Name: ${COMPANY.bank.accountName}`, ml, y); y += 5;
  doc.text(`A/C No: ${COMPANY.bank.accountNumber}`, ml, y); y += 5;
  doc.text(`IFSC: ${COMPANY.bank.ifsc}`, ml, y); y += 8;

  // Photos page
  if (photos.length > 0) {
    doc.addPage();
    let py = 14;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Site Photos", pw / 2, py, { align: "center" });
    py += 8;
    for (const photo of photos) {
      if (py > 220) { doc.addPage(); py = 14; }
      try {
        const img = new Image();
        await new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
          img.src = photo;
        });
        const maxW = 80;
        const maxH = 100;
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w > 0 && h > 0) {
          const scale = Math.min(maxW / w, maxH / h);
          w = w * scale;
          h = h * scale;
        } else {
          w = maxW;
          h = 60;
        }
        if (py + h > 270) { doc.addPage(); py = 14; }
        doc.addImage(photo, "JPEG", 14, py, w, h);
        py += h + 5;
      } catch {}
    }
  }

  // Add watermark to ALL pages at the end
  addWatermarkToAllPages();

  return doc.output("blob");
}
