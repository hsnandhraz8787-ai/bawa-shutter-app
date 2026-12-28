import { QRCodeSVG } from "qrcode.react";

interface Props {
  upiId: string;
  customerName: string;
  productName: string;
}

export default function UpiQrCode({ upiId, customerName, productName }: Props) {
  const note = encodeURIComponent(`${customerName || "Customer"} - ${productName}`);
  // No amount in QR - customer enters manually
  const upiUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent("Bawa Rolling Shutter")}&tn=${note}`;

  return (
    <div className="flex flex-col items-center gap-2 p-4 rounded-2xl bg-muted">
      <p className="text-sm font-bold text-primary">Scan & Pay</p>
      <QRCodeSVG value={upiUrl} size={140} level="M" />
      <p className="text-xs text-muted-foreground">UPI ID: {upiId}</p>
      <p className="text-xs text-muted-foreground">Bawa Rolling Shutter</p>
      <p className="text-[10px] text-muted-foreground/60">Customer enters amount manually</p>
    </div>
  );
}
