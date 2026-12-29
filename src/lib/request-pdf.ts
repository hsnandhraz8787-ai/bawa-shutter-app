import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { COMPANY } from "./constants";
import { MaterialRequestPayload, payloadToLines } from "./material-requests";

import { formatDateTimeIN } from "./utils";

export interface RequestRecord {
  id: string;
  worker_username: string;
  worker_name: string | null;
  payload: MaterialRequestPayload;
  created_at: string;
}

export function generateRequestPdf(records: RequestRecord[]): Blob {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const W = doc.internal.pageSize.getWidth();

  doc.setFillColor(20, 60, 140);
  doc.rect(0, 0, W, 22, "F");
  doc.setTextColor(255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text(COMPANY.name, 10, 10);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.text("WORKER MATERIAL REQUESTS", 10, 17);
  doc.text(`Printed: ${formatDateTimeIN(new Date())}`, W - 10, 16, { align: "right" });

  let y = 28;
  doc.setTextColor(0);

  records.forEach((r, idx) => {
    if (y > 250) { doc.addPage(); y = 15; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setFillColor(235, 240, 250);
    doc.rect(10, y - 5, W - 20, 7, "F");
    const dt = formatDateTimeIN(r.created_at);
    doc.text(`${idx + 1}. ${r.worker_name || r.worker_username} (${r.worker_username}) — ${dt}`, 12, y);
    y += 3;

    const lines = payloadToLines(r.payload);
    const rows: [string][] = lines.length ? lines.map((l) => [l]) : [["(empty)"]];

    autoTable(doc, {
      startY: y,
      theme: "grid",
      styles: { fontSize: 9, cellPadding: 1.5 },
      headStyles: { fillColor: [20, 60, 140], textColor: 255 },
      head: [["Items"]],
      body: rows,
      margin: { left: 10, right: 10 },
    });
    y = (doc as any).lastAutoTable.finalY + 6;
  });

  return doc.output("blob");
}
