import type { ShutterCalc } from "@/lib/calculation";
import type { AppSettings } from "@/lib/settings";
import type { CustomItem } from "@/components/CustomItemForm";
import CalculationBreakdown from "@/components/CalculationBreakdown";
import UpiQrCode from "@/components/UpiQrCode";

interface Props {
  customerName: string;
  customerPhone?: string;
  billingAddress?: string;
  siteAddress?: string;
  quotationNo: string;
  productLabel: string;
  calcs: ShutterCalc[];
  customItems: CustomItem[];
  grandTotal: number;
  gstTotal?: number;
  netAfterDiscount?: number;
  discountNote?: string;
  paymentTerms?: string;
  upiId: string;
  settings: AppSettings;
}

export default function QuotationPreview({ customerName, customerPhone, billingAddress, siteAddress, quotationNo, productLabel, calcs, customItems, grandTotal, gstTotal, netAfterDiscount, discountNote, paymentTerms, upiId, settings }: Props) {

  const validCalcs = calcs.filter((c) => c.areaSqFt > 0);
  const customTotal = customItems.reduce((t, i) => t + i.amount, 0);
  const fmt = (n: number) => n.toLocaleString("en-IN");

  return (
    <div className="rounded-2xl border-2 border-primary/20 bg-card p-5 space-y-4">
      <div className="text-center space-y-1">
        <h2 className="text-lg font-extrabold text-primary">Quotation Preview</h2>
        <p className="text-sm text-muted-foreground">{quotationNo}</p>
        <p className="text-sm font-semibold text-primary">{productLabel}</p>
      </div>

      {(customerName || billingAddress || siteAddress) && (
        <div className="bg-muted rounded-xl p-3">
          {customerName && <>
            <p className="text-xs text-muted-foreground">Customer</p>
            <p className="text-base font-bold">{customerName}</p>
          </>}
          {customerPhone && customerPhone.length === 10 && (
            <p className="text-sm text-muted-foreground mt-1">Phone: +91 {customerPhone}</p>
          )}
          {billingAddress && billingAddress.trim() && (
            <div className="mt-2">
              <p className="text-xs text-muted-foreground">Billing Address</p>
              <p className="text-sm whitespace-pre-wrap">{billingAddress}</p>
            </div>
          )}
          {siteAddress && siteAddress.trim() && (
            <div className="mt-2">
              <p className="text-xs text-muted-foreground">Site Address</p>
              <p className="text-sm whitespace-pre-wrap">{siteAddress}</p>
            </div>
          )}
        </div>
      )}

      {/* Full Calculation Breakdown */}
      {validCalcs.length > 0 && (
        <div className="space-y-3">
          {validCalcs.map((c, i) => (
            <CalculationBreakdown key={i} calc={c} index={i} settings={settings} />
          ))}
        </div>
      )}

      {customItems.length > 0 && (
        <div className="bg-muted rounded-xl p-3 space-y-2">
          <p className="text-sm font-bold text-primary">Additional Items</p>
          {customItems.map((item) => (
            <div key={item.id} className="flex justify-between text-sm">
              <span className="text-muted-foreground">
                {item.name} (×{item.quantity})
              </span>
              <span className="font-medium">{fmt(item.amount)}</span>
            </div>
          ))}
          <div className="border-t border-border pt-1.5 flex justify-between text-sm font-bold">
            <span>Items Total</span>
            <span>{fmt(customTotal)}</span>
          </div>
        </div>
      )}

      <div className="bg-primary/10 rounded-2xl p-4 text-center space-y-1">
        {gstTotal && gstTotal > 0 ? (
          <>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Subtotal</span>
              <span className="font-semibold">₹{fmt(grandTotal - gstTotal)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">GST @ 18%</span>
              <span className="font-semibold">₹{fmt(gstTotal)}</span>
            </div>
            <div className="border-t border-primary/30 pt-1 mt-1" />
          </>
        ) : null}
        <p className="text-xs text-muted-foreground mb-1">Grand Total</p>
        <p className="text-3xl font-extrabold text-primary">
          ₹{fmt(grandTotal)}
        </p>
        {netAfterDiscount !== undefined && netAfterDiscount > 0 && netAfterDiscount !== grandTotal && (
          <div className="pt-2 mt-2 border-t border-primary/30 space-y-1">
            {grandTotal - netAfterDiscount > 0 && (
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Discount</span>
                <span className="font-semibold">-₹{fmt(grandTotal - netAfterDiscount)}</span>
              </div>
            )}
            <p className="text-xs text-muted-foreground">Net After Discount</p>
            <p className="text-2xl font-extrabold text-primary">₹{fmt(netAfterDiscount)}</p>
            {discountNote && discountNote.trim() && (
              <p className="text-xs text-muted-foreground whitespace-pre-line">{discountNote}</p>
            )}
          </div>
        )}
      </div>


      {paymentTerms && paymentTerms.trim() && (
        <div className="bg-muted rounded-xl p-3">
          <p className="text-sm font-bold text-primary mb-1">Payment Terms</p>
          <p className="text-sm whitespace-pre-line text-muted-foreground">{paymentTerms}</p>
        </div>
      )}

      {/* UPI QR Code - No amount */}
      {upiId && (
        <UpiQrCode
          upiId={upiId}
          customerName={customerName}
          productName={productLabel}
        />
      )}
    </div>
  );
}
