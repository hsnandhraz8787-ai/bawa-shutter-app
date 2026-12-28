// Worker-facing material slip PDF — simplified, no extras.
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { COMPANY } from "./constants";
import { STRIP_TYPES, StripType } from "./material-costing";

export interface SlipShutter {
  index: number;
  widthFt: number;
  heightFt: number;
  stripType: StripType;
  stripCount: number;
  stripWeight: number;
}

const ftToFtInch = (ft: number) => {
  const f = Math.floor(ft);
  const inches = Math.round((ft - f) * 12 * 10) / 10;
  return inches === 0 ? `${f} ft` : `${f} ft ${inches}″`;
};

export async function generateMaterialSlipPdf(
  jobNo: string,
  dateStr: string,
  customerName: string,
  shutters: SlipShutter[],
  labourRate: number,
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  let y = 12;

  doc.setFillColor(20, 60, 140);
  doc.rect(0, 0, W, 22, "F");
  doc.setTextColor(255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(COMPANY.name, 10, 10);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text("WORKER SLIP", 10, 17);
  doc.setFontSize(9);
  doc.text(`Job: ${jobNo}`, W - 10, 10, { align: "right" });
  doc.text(`Date: ${dateStr}`, W - 10, 16, { align: "right" });

  y = 28;
  doc.setTextColor(0);
  if (customerName) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(`Customer: ${customerName}`, 10, y);
    y += 6;
  }

  let totalSqFt = 0, totalStrips = 0, totalWt = 0;

  autoTable(doc, {
    startY: y,
    theme: "grid",
    styles: { fontSize: 9, cellPadding: 1.8 },
    headStyles: { fillColor: [20, 60, 140], textColor: 255, fontStyle: "bold" },
    head: [["#", "Width", "Height", "Strip", "Count", "Weight", "Area"]],
    body: shutters.map((s) => {
      const sq = Math.round(s.widthFt * s.heightFt * 10) / 10;
      totalSqFt += sq; totalStrips += s.stripCount; totalWt += s.stripWeight;
      return [
        String(s.index + 1),
        ftToFtInch(s.widthFt),
        ftToFtInch(s.heightFt),
        STRIP_TYPES[s.stripType].label,
        String(s.stripCount),
        `${s.stripWeight} kg`,
        `${sq} sq ft`,
      ];
    }),
    margin: { left: 10, right: 10 },
  });
  y = (doc as any).lastAutoTable.finalY + 6;

  const labourAmount = Math.round(totalSqFt * labourRate);
  autoTable(doc, {
    startY: y,
    theme: "grid",
    styles: { fontSize: 10, cellPadding: 2 },
    headStyles: { fillColor: [20, 60, 140], textColor: 255 },
    head: [["Summary", "Value"]],
    body: [
      ["Total Shutters", String(shutters.length)],
      ["Total Area", `${Math.round(totalSqFt * 10) / 10} sq ft`],
      ["Total Strips", String(totalStrips)],
      ["Total Strip Weight", `${Math.round(totalWt * 10) / 10} kg`],
      ["Labour Rate", `Rs ${labourRate} / sq ft`],
      [
        { content: "Labour Amount", styles: { fontStyle: "bold", fillColor: [240, 245, 255] } },
        { content: `Rs ${labourAmount.toLocaleString("en-IN")}`, styles: { fontStyle: "bold", fillColor: [240, 245, 255] } },
      ],
    ],
    margin: { left: 10, right: 10 },
  });

  return doc.output("blob");
}
