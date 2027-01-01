import { useState, useMemo, useEffect, useCallback, useRef } from "react";
import { toast } from "sonner";
import { useLocation, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";

import ShutterForm from "@/components/ShutterForm";
import CustomItemForm, { CustomItem } from "@/components/CustomItemForm";
import AreaPricingForm from "@/components/AreaPricingForm";
import QuotationPreview from "@/components/QuotationPreview";
import PartyPicker from "@/components/PartyPicker";
import MaterialCostingModule from "@/components/MaterialCostingModule";
import { ShutterInput, ShutterCalc, calcCustomItemsGstTotal, calcShutter, calcShutterGstLineTotal, calcShutterLineTotal, getShutterCount } from "@/lib/calculation";
import { createAreaPricingItem, emptyAreaPricing, isAreaPricedProduct, type AreaPricingByProduct } from "@/lib/area-pricing";
import { MaterialOverrides, getDefaultOverrides, calcMaterialCosting } from "@/lib/material-costing";
import { loadSettings, saveSettings } from "@/lib/settings";
import { generatePdf } from "@/lib/pdf";
import { COMPANY } from "@/lib/constants";
import { PRODUCT_LIST, getProductConfig, ProductType } from "@/lib/products";
import { PDF_THEMES } from "@/lib/pdf-themes";
import { parseMoney, todayDisplayIN } from "@/lib/utils";
import logo from "@/assets/logo.png";
import {
  saveQuotation,
  loadAllQuotations,
  getActiveQuotationId,
  setActiveQuotationId,
  SavedQuotation,
} from "@/lib/quotations";
import { ArrowLeft, ClipboardCheck, Plus, FileText, Share2, History, Settings, Download, Pencil, Palette, Cloud } from "lucide-react";
import { confirmOrderFromQuotation } from "@/lib/orders";
import { useCloudRefresh } from "@/hooks/use-cloud-refresh";

function newShutter(): ShutterInput {
  return {
    id: crypto.randomUUID(),
    widthFeet: 0,
    heightFeet: 0,
    inputUnit: "feet" as const,
    widthComplete: false,
    heightComplete: false,
    hasGearbox: false,
    hasMotorShaft: false,
    photos: [],
  };
}

export default function Index() {
  const navigate = useNavigate();
  const location = useLocation();
  const prefillCustomer = (
    location.state as {
      prefillCustomer?: { name?: string; phone?: string; billingAddress?: string; siteAddress?: string };
    } | null
  )?.prefillCustomer;

  const loadInitial = () => {
    if (prefillCustomer) return null;
    const activeId = getActiveQuotationId();
    if (activeId) {
      const all = loadAllQuotations();
      const found = all.find((q) => q.id === activeId);
      if (found) return found;
    }
    try {
      const raw = localStorage.getItem("bawa_draft");
      if (raw) return JSON.parse(raw);
    } catch {}
    return null;
  };

  const initial = useMemo(loadInitial, []);
  const [settings, setSettingsState] = useState(() => loadSettings());
  const [pricingSettings, setPricingSettings] = useState(() => initial?.settingsSnapshot ?? loadSettings());

  useCloudRefresh(() => {
    const latest = loadSettings();
    setSettingsState(latest);
    if (!initial?.settingsSnapshot) {
      setPricingSettings(latest);
    }
  });

  const updatePdfTheme = (themeId: string) => {
    const updated = { ...settings, pdfTheme: themeId };
    setSettingsState(updated);
    setPricingSettings((previous) => ({ ...previous, pdfTheme: themeId }));
    saveSettings(updated);
  };

  const [quotationId] = useState(() => initial?.id ?? crypto.randomUUID());
  const [quotationNo] = useState(() => initial?.quotationNo ?? `BRS-${Date.now().toString(36).toUpperCase()}`);
  const [customerName, setCustomerName] = useState(() => prefillCustomer?.name ?? initial?.customerName ?? "");
  const [customerPhone, setCustomerPhone] = useState(() => prefillCustomer?.phone ?? initial?.customerPhone ?? "");
  const [billingAddress, setBillingAddress] = useState(
    () => prefillCustomer?.billingAddress ?? (initial as any)?.billingAddress ?? "",
  );
  const [siteAddress, setSiteAddress] = useState(
    () => prefillCustomer?.siteAddress ?? (initial as any)?.siteAddress ?? "",
  );
  const [productType, setProductType] = useState<ProductType>(() => initial?.productType ?? settings.defaultProduct);
  const [shutters, setShutters] = useState<ShutterInput[]>(() => initial?.shutters ?? [newShutter()]);
  const [customItems, setCustomItems] = useState<CustomItem[]>(() => initial?.customItems ?? []);
  const [areaPricingByProduct, setAreaPricingByProduct] = useState<AreaPricingByProduct>(() => initial?.areaPricingByProduct ?? {});
  const [materialOverridesList, setMaterialOverridesList] = useState<MaterialOverrides[]>(() => {
    const fromInitial = (initial as any)?.materialOverridesList as MaterialOverrides[] | undefined;
    if (fromInitial && Array.isArray(fromInitial)) return fromInitial;
    const single = (initial as any)?.materialOverrides as MaterialOverrides | undefined;
    const count = (initial?.shutters?.length) ?? 1;
    return Array.from({ length: count }, () => single ?? getDefaultOverrides());
  });

  // Keep overrides list in sync with shutters length
  useEffect(() => {
    setMaterialOverridesList((prev) => {
      if (prev.length === shutters.length) return prev;
      if (prev.length < shutters.length) {
        return [...prev, ...Array.from({ length: shutters.length - prev.length }, () => getDefaultOverrides())];
      }
      return prev.slice(0, shutters.length);
    });
  }, [shutters.length]);

  const updateOverrideAt = (idx: number, ov: MaterialOverrides) => {
    setMaterialOverridesList((prev) => prev.map((o, i) => (i === idx ? ov : o)));
  };
  const [showCosting, setShowCosting] = useState(false);
  const [editDetails, setEditDetails] = useState(false);
  const [customDetails, setCustomDetails] = useState<string | null>(() => initial?.customDetails ?? null);
  const [editPaymentTerms, setEditPaymentTerms] = useState(false);
  const [customPaymentTerms, setCustomPaymentTerms] = useState<string | null>(() => initial?.customPaymentTerms ?? null);
  const [netAfterDiscountStr, setNetAfterDiscountStr] = useState<string>(() => (initial as any)?.netAfterDiscountStr ?? "");
  const [discountNote, setDiscountNote] = useState<string>(() => (initial as any)?.discountNote ?? "");
  const [advanceStr, setAdvanceStr] = useState<string>("");
  const [advanceNote, setAdvanceNote] = useState<string>("");
  const [confirmOpen, setConfirmOpen] = useState(false);


  const netAfterDiscount = Math.max(0, parseMoney(netAfterDiscountStr));

  const productConfig = getProductConfig(productType);

  // Track product changes to reset details
  const currentDetails = customDetails?.trim() ? customDetails : productConfig.additionalDetails;
  const currentPaymentTerms = customPaymentTerms ?? pricingSettings.paymentTerms;

  const areaItem = useMemo(() => {
    if (!isAreaPricedProduct(productType)) return null;
    return createAreaPricingItem(productType, areaPricingByProduct[productType] ?? emptyAreaPricing());
  }, [productType, areaPricingByProduct]);
  const quotedCustomItems = useMemo(
    () => areaItem ? [...customItems, areaItem] : customItems,
    [areaItem, customItems],
  );

  useEffect(() => { setActiveQuotationId(null); }, []);

  useEffect(() => {
    const draft = { id: quotationId, quotationNo, customerName, customerPhone, billingAddress, siteAddress, productType, shutters, customItems, areaPricingByProduct, customDetails, customPaymentTerms, materialOverridesList, netAfterDiscountStr, discountNote, settingsSnapshot: pricingSettings, createdAt: initial?.createdAt };
    try {
      localStorage.setItem("bawa_draft", JSON.stringify(draft));
    } catch {
      // ignore storage quota errors so editing never crashes
    }
  }, [quotationId, quotationNo, customerName, customerPhone, billingAddress, siteAddress, productType, shutters, customItems, areaPricingByProduct, customDetails, customPaymentTerms, materialOverridesList, netAfterDiscountStr, discountNote, pricingSettings, initial?.createdAt]);


  const calcs: ShutterCalc[] = useMemo(
    () => productConfig.hasShutterCalc ? shutters.map((s) => calcShutter(s, pricingSettings)) : [],
    [shutters, pricingSettings, productConfig.hasShutterCalc]
  );

  const costings = useMemo(
    () => productConfig.hasShutterCalc
      ? shutters.map((s, i) => calcMaterialCosting(
          s.widthFeet, s.heightFeet, s.widthComplete, s.heightComplete,
          materialOverridesList[i] ?? getDefaultOverrides(),
        ))
      : [],
    [shutters, materialOverridesList, productConfig.hasShutterCalc]
  );

  const costingGrandTotal = costings.reduce((t, c, i) => t + calcShutterLineTotal(c.finalTotal, shutters[i] ?? { sameSizeEnabled: false }), 0);
  const totalShutterCount = shutters.reduce((total, shutter) => total + getShutterCount(shutter), 0);

  const customItemsTotal = quotedCustomItems.reduce((t, i) => t + i.amount, 0);
  const subtotalBeforeGst = calcs.reduce((t, c) => t + calcShutterLineTotal(c.subtotal, c.input), 0) + customItemsTotal;
  const gstShutter = calcs.reduce((t, c) => t + calcShutterGstLineTotal(c.subtotal, c.input), 0);
  const gstCustom = calcCustomItemsGstTotal(quotedCustomItems);
  const gstTotal = Math.round(gstShutter + gstCustom);
  const grandTotal = Math.round(subtotalBeforeGst) + gstTotal;

  const saveOnce = useCallback(() => {
    const now = new Date().toISOString();
    const q: SavedQuotation = {
      id: quotationId, quotationNo, customerName, customerPhone, billingAddress, siteAddress, productType, shutters, customItems,
      areaPricingByProduct, materialOverridesList, customDetails: currentDetails, customPaymentTerms: currentPaymentTerms,
      netAfterDiscountStr, discountNote, settingsSnapshot: pricingSettings,
      grandTotal, createdAt: initial?.createdAt || now, updatedAt: now,
    };
    saveQuotation(q);
  }, [quotationId, quotationNo, customerName, customerPhone, billingAddress, siteAddress, productType, shutters, customItems, areaPricingByProduct, materialOverridesList, currentDetails, currentPaymentTerms, netAfterDiscountStr, discountNote, pricingSettings, grandTotal, initial?.createdAt]);

  const updateShutter = (idx: number, data: ShutterInput) => {
    setShutters((prev) => prev.map((s, i) => (i === idx ? data : s)));
  };

  const removeShutter = (idx: number) => {
    setShutters((prev) => prev.filter((_, i) => i !== idx));
  };

  const pdfCacheRef = useRef<{ key: string; blob: Blob } | null>(null);
  const pdfGenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pdfCacheKey = useMemo(
    () => JSON.stringify({ customerName, customerPhone, billingAddress, siteAddress, quotationNo, productType, shutters: shutters.map(s => ({ ...s, photos: s.photos.length })), customItems: quotedCustomItems, areaPricingByProduct, settings: pricingSettings, currentDetails, currentPaymentTerms, materialOverridesList, netAfterDiscount, discountNote }),
    [customerName, customerPhone, billingAddress, siteAddress, quotationNo, productType, shutters, quotedCustomItems, areaPricingByProduct, pricingSettings, currentDetails, currentPaymentTerms, materialOverridesList, netAfterDiscount, discountNote]
  );

  const dateStr = todayDisplayIN();
  const allPhotos = productConfig.hasShutterCalc ? shutters.flatMap((s) => s.photos) : [];

  useEffect(() => {
    if (pdfGenTimer.current) clearTimeout(pdfGenTimer.current);
    pdfCacheRef.current = null;
    pdfGenTimer.current = setTimeout(async () => {
      const hasData = (productConfig.hasShutterCalc && shutters.some((s) => s.widthFeet > 0 && s.heightFeet > 0)) || quotedCustomItems.length > 0;
      if (hasData) {
        try {
          const blob = await generatePdf(customerName, customerPhone, quotationNo, dateStr, calcs, pricingSettings, allPhotos, quotedCustomItems, productConfig.label, currentDetails, pricingSettings.upiId, grandTotal, costings, billingAddress, siteAddress, currentPaymentTerms, gstTotal, netAfterDiscount, discountNote);
          pdfCacheRef.current = { key: pdfCacheKey, blob };
        } catch {}
      }
    }, 1500);
    return () => { if (pdfGenTimer.current) clearTimeout(pdfGenTimer.current); };
  }, [pdfCacheKey]);

  const clearDraft = () => localStorage.removeItem("bawa_draft");

  const getPdfBlob = async () => {
    if (pdfCacheRef.current?.key === pdfCacheKey) return pdfCacheRef.current.blob;
    return generatePdf(customerName, customerPhone, quotationNo, dateStr, calcs, pricingSettings, allPhotos, quotedCustomItems, productConfig.label, currentDetails, pricingSettings.upiId, grandTotal, costings, billingAddress, siteAddress, currentPaymentTerms, gstTotal, netAfterDiscount, discountNote);
  };

  const hasValidShutter = productConfig.hasShutterCalc && shutters.some((s) => s.widthFeet > 0 && s.heightFeet > 0);
  const hasCustomItems = quotedCustomItems.length > 0;
  const canGenerate = hasValidShutter || hasCustomItems;

  const handleDownloadPdf = async () => {
    if (!canGenerate) { toast.error("Please enter shutter size or add at least one item"); return; }
    try {
      saveOnce();
      clearDraft();
      const blob = await getPdfBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Quotation_${quotationNo}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch {
      toast.error("PDF download nahi ho paya");
    }
  };

  const handlePdf = async () => {
    if (!canGenerate) { toast.error("Please enter shutter size or add at least one item"); return; }
    try {
      saveOnce();
      clearDraft();
      const blob = await getPdfBlob();
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      toast.error("PDF nahi ban paya");
    }
  };

  const handleWhatsApp = async () => {
    if (!canGenerate) { toast.error("Please enter shutter size or add at least one item"); return; }
    try {
      saveOnce();
      clearDraft();
      const blob = await getPdfBlob();
      const file = new File([blob], `Quotation_${quotationNo}.pdf`, { type: "application/pdf" });
      // Try native share first (works on mobile)
      if (navigator.share) {
        try {
          await navigator.share({ files: [file], title: "Quotation", text: `Quotation from ${COMPANY.name}` });
          return;
        } catch (err) {
          if (err instanceof Error && err.name === "AbortError") return;
        }
      }
      // Fallback: open WhatsApp with or without number
      const msg = encodeURIComponent(
        `Hello from ${COMPANY.name}!\n\nProduct: ${productConfig.label}\nCustomer: ${customerName}\nQuotation No: ${quotationNo}\nTotal: ₹${(netAfterDiscount > 0 ? netAfterDiscount : grandTotal).toLocaleString("en-IN")}\n\nPlease find your quotation details above. Thank you!`
      );
      if (customerPhone && customerPhone.length === 10) {
        window.open(`https://wa.me/91${customerPhone}?text=${msg}`, "_blank");
      } else {
        // No number — open WhatsApp with just message (user picks contact)
        window.open(`https://wa.me/?text=${msg}`, "_blank");
      }
    } catch {
      toast.error("PDF share nahi ho paya");
    }
  };

  const handleOrderConfirm = () => {
    if (!customerName.trim()) { toast.error("Customer name likhna zaroori hai"); return; }
    const finalTotal = netAfterDiscount > 0 ? netAfterDiscount : grandTotal;
    if (finalTotal <= 0) { toast.error("Pehle shutter/size add karo"); return; }
    setConfirmOpen(true);
  };

  const doOrderConfirm = () => {
    const finalTotal = netAfterDiscount > 0 ? netAfterDiscount : grandTotal;
    saveOnce();
    setActiveQuotationId(quotationId);
    confirmOrderFromQuotation({
      quotationId, quotationNo, customerName, customerPhone, siteAddress,
      totalAmount: finalTotal,
      advance: Math.max(0, parseMoney(advanceStr)),
      advanceNote,
    });
    setConfirmOpen(false);
    toast.success("Order confirm — balance sheet me add ho gaya");
    navigate("/orders");
  };


  const handleNewQuotation = () => {
    setActiveQuotationId(null);
    clearDraft();
    window.location.reload();
  };

  const handleProductChange = (val: ProductType) => {
    setProductType(val);
    setCustomDetails(null); // reset edited details when switching product
    setEditDetails(false);
  };

  return (
    <div className="min-h-screen bg-background pb-8">
      {/* Header */}
      <div className="bg-primary text-primary-foreground px-4 py-3 flex items-center justify-between sticky top-0 z-10 shadow-sm">
        <div className="flex items-center gap-2 min-w-0">
          <Button
            variant="ghost"
            size="icon"
            className="text-primary-foreground h-10 w-10 shrink-0"
            onClick={() => navigate("/")}
            title="Back to Dashboard"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <img src={logo} alt={COMPANY.name} className="h-10 w-10 rounded-lg object-contain bg-white/10 shrink-0" />
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-extrabold tracking-tight leading-tight truncate">New Quotation</h1>
            <p className="text-[11px] opacity-80 truncate">{COMPANY.name}</p>
          </div>
        </div>
        <div className="flex gap-1 shrink-0">
          <Button variant="ghost" size="icon" className="text-primary-foreground h-10 w-10" onClick={() => navigate("/cloud")} title="Cloud Sync & Backup">
            <Cloud className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" className="text-primary-foreground h-10 w-10" onClick={() => navigate("/saved")} title="Saved Quotations">
            <History className="h-5 w-5" />
          </Button>
          <Button variant="ghost" size="icon" className="text-primary-foreground h-10 w-10" onClick={() => navigate("/settings")} title="Settings">
            <Settings className="h-5 w-5" />
          </Button>
        </div>
      </div>

      <div className="w-full max-w-lg md:max-w-3xl lg:max-w-5xl mx-auto px-4 mt-4 space-y-5">
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground font-medium">{quotationNo}</p>
          <Button variant="ghost" size="sm" className="text-sm font-semibold" onClick={handleNewQuotation}>
            + New Quotation
          </Button>
        </div>

        {/* Product Selection */}
        <div>
          <Label className="text-base font-bold">Product Type</Label>
          <Select value={productType} onValueChange={handleProductChange}>
            <SelectTrigger className="h-14 text-lg mt-1.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRODUCT_LIST.map((p) => (
                <SelectItem key={p.id} value={p.id} className="text-base">{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Party (saved customers) */}
        <PartyPicker
          label="Select / Add Party"
          prefill={{ name: customerName, phone: customerPhone, address: billingAddress, shippingAddress: siteAddress }}
          onSelect={(p) => {
            setCustomerName(p.name);
            if (p.phone) setCustomerPhone(p.phone);
            if (p.address) setBillingAddress(p.address);
            if (p.shippingAddress) setSiteAddress(p.shippingAddress);
          }}
        />

        {/* Customer Name */}
        <div>
          <Label className="text-base font-bold">Customer Name</Label>
          <Input
            placeholder="Enter customer name"
            className="h-14 text-lg mt-1.5"
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
          />
        </div>

        {/* Customer Phone */}
        <div>
          <Label className="text-base font-bold">Customer Phone</Label>
          <Input
            placeholder="Enter 10-digit phone number"
            className="h-14 text-lg mt-1.5"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={customerPhone}
            onChange={(e) => {
              const cleaned = e.target.value.replace(/[^0-9]/g, "").slice(0, 10);
              setCustomerPhone(cleaned);
            }}
          />
          {customerPhone.length > 0 && customerPhone.length < 10 && (
            <p className="text-xs text-destructive mt-1">Please enter a valid 10-digit number</p>
          )}
          {customerPhone.length === 10 && (
            <div className="flex gap-2 mt-2">
              <a
                href={`tel:+91${customerPhone}`}
                className="flex-1 inline-flex items-center justify-center gap-2 h-11 rounded-xl bg-[hsl(142,70%,40%)] text-white font-bold text-sm"
              >
                📞 Call
              </a>
              <a
                href={`https://wa.me/91${customerPhone}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-2 h-11 rounded-xl bg-[hsl(142,70%,30%)] text-white font-bold text-sm"
              >
                💬 WhatsApp
              </a>
            </div>
          )}
        </div>

        {/* Billing Address */}
        <div>
          <Label className="text-base font-bold">Billing Address</Label>
          <Textarea
            placeholder="Enter billing address"
            className="min-h-[80px] text-base mt-1.5"
            value={billingAddress}
            onChange={(e) => setBillingAddress(e.target.value)}
          />
        </div>

        {/* Site Address */}
        <div>
          <Label className="text-base font-bold">Site Address</Label>
          <Textarea
            placeholder="Enter site address (where work will be done)"
            className="min-h-[80px] text-base mt-1.5"
            value={siteAddress}
            onChange={(e) => setSiteAddress(e.target.value)}
          />
        </div>


        {/* Shutter forms with per-shutter material costing */}
        {productConfig.hasShutterCalc && (
          <>
            {shutters.map((s, i) => (
              <ShutterForm
                key={s.id}
                index={i}
                data={s}
                onChange={(d) => updateShutter(i, d)}
                onRemove={() => removeShutter(i)}
                canRemove={shutters.length > 1}
              />
            ))}
            <Button className="w-full h-14 text-base font-bold" variant="outline" onClick={() => setShutters((p) => [...p, newShutter()])}>
              <Plus className="mr-2 h-5 w-5" /> Add Shutter
            </Button>

            {/* Material Costing — all shutters, at the end */}
            <Button
              variant="outline"
              className="w-full h-14 text-base font-bold justify-between border-primary/40 text-primary"
              onClick={() => setShowCosting((v) => !v)}
            >
              <span>🧮 Material Costing (Owner only)</span>
              <span className="text-sm">{showCosting ? "Hide" : "Show"}</span>
            </Button>

            {showCosting && (
              <div className="space-y-4">
                {shutters.map((s, i) => (
                  <MaterialCostingModule
                    key={s.id}
                    shutterIndex={i}
                    widthFt={s.widthFeet ?? 0}
                    heightFt={s.heightFeet ?? 0}
                    widthComplete={s.widthComplete ?? false}
                    heightComplete={s.heightComplete ?? false}
                    overrides={materialOverridesList[i] ?? getDefaultOverrides()}
                    onChange={(ov) => updateOverrideAt(i, ov)}
                  />
                ))}
              </div>
            )}

            {/* Costing Grand Total */}
            {totalShutterCount > 1 && costingGrandTotal > 0 && (
              <div className="rounded-2xl border-2 border-primary bg-primary/5 p-4 space-y-2">
                <h3 className="text-base font-extrabold text-primary">📊 Costing Summary (All Shutters)</h3>
                {costings.map((c, i) => {
                  if (c.finalTotal <= 0) return null;
                  const quantity = getShutterCount(shutters[i] ?? { sameSizeEnabled: false });
                  return (
                    <div key={i} className="flex justify-between text-sm">
                      <span className="text-muted-foreground">
                        Shutter {i + 1} ({shutters[i].widthFeet} × {shutters[i].heightFeet} ft){quantity > 1 ? ` · ${quantity} × ₹${c.finalTotal.toLocaleString("en-IN")}` : ""}
                      </span>
                      <span className="font-bold tabular-nums">₹{calcShutterLineTotal(c.finalTotal, shutters[i] ?? { sameSizeEnabled: false }).toLocaleString("en-IN")}</span>
                    </div>
                  );
                })}
                <div className="flex justify-between text-base font-extrabold pt-2 border-t border-primary/30">
                  <span>Grand Total</span>
                  <span className="text-primary tabular-nums">₹{costingGrandTotal.toLocaleString("en-IN")}</span>
                </div>
              </div>
            )}

          </>
        )}

        {isAreaPricedProduct(productType) && (
          <AreaPricingForm
            productId={productType}
            productLabel={productConfig.label}
            data={areaPricingByProduct[productType] ?? emptyAreaPricing()}
            onChange={(data) => setAreaPricingByProduct((previous) => ({ ...previous, [productType]: data }))}
          />
        )}

        {/* Custom Items - always available */}
        <CustomItemForm items={customItems} onChange={setCustomItems} />

        {/* Editable Additional Details */}
        <div className="rounded-2xl border bg-card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-primary">Additional Details</p>
            <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={() => setEditDetails(!editDetails)}>
              <Pencil className="h-3.5 w-3.5" />
              {editDetails ? "Done" : "Edit"}
            </Button>
          </div>
          {editDetails ? (
            <Textarea
              className="min-h-[100px] text-sm"
              value={customDetails ?? productConfig.additionalDetails}
              onChange={(e) => setCustomDetails(e.target.value)}
            />
          ) : (
            <div className="text-sm text-muted-foreground whitespace-pre-line">
              {currentDetails}
            </div>
          )}
        </div>

        {/* Net After Discount */}
        <div className="rounded-2xl border bg-card p-4 space-y-3">
          <p className="text-sm font-bold text-primary">Done / Net After Discount</p>
          <div>
            <Label className="text-sm font-bold">Final Amount (₹)</Label>
            <Input
              className="h-12 text-base mt-1"
              inputMode="decimal"
              placeholder={grandTotal ? `e.g. ${grandTotal}` : "e.g. 88000"}
              value={netAfterDiscountStr}
              onChange={(e) => setNetAfterDiscountStr(e.target.value)}
            />
          </div>
          {netAfterDiscount > 0 && grandTotal > 0 && (
            <p className="text-sm font-semibold text-muted-foreground">
              Discount: ₹{(grandTotal - netAfterDiscount).toLocaleString("en-IN")}
            </p>
          )}
          <div>
            <Label className="text-sm font-bold">Note (optional)</Label>
            <Input
              className="h-12 text-base mt-1"
              placeholder="e.g. Done with net after discount"
              value={discountNote}
              onChange={(e) => setDiscountNote(e.target.value)}
            />
          </div>
        </div>

        {/* Order Confirm */}
        <div className="rounded-2xl border bg-card p-4 space-y-3">
          <p className="text-sm font-bold text-primary">Order Confirm</p>
          <p className="text-xs text-muted-foreground">
            Order Confirm dabao — advance poochha jayega aur order seedha Balance Sheet me chala jayega.
          </p>
          <Button className="w-full h-14 text-base font-bold" onClick={handleOrderConfirm}>
            <ClipboardCheck className="mr-2 h-5 w-5" /> Order Confirm
          </Button>
        </div>

        <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <DialogContent>
            <DialogHeader><DialogTitle>Advance kitna aaya?</DialogTitle></DialogHeader>
            <div className="space-y-3">
              <div className="text-sm text-muted-foreground">
                {customerName || "Customer"} • Total ₹{(netAfterDiscount > 0 ? netAfterDiscount : grandTotal).toLocaleString("en-IN")}
              </div>
              <div>
                <Label className="text-sm font-bold">Advance Received (₹)</Label>
                <Input
                  className="h-12 text-base mt-1"
                  inputMode="decimal"
                  placeholder="e.g. 25000"
                  value={advanceStr}
                  onChange={(e) => setAdvanceStr(e.target.value)}
                />
              </div>
              <div>
                <Label className="text-sm font-bold">Payment Note (optional)</Label>
                <Input
                  className="h-12 text-base mt-1"
                  placeholder="e.g. UPI / Cash advance"
                  value={advanceNote}
                  onChange={(e) => setAdvanceNote(e.target.value)}
                />
              </div>
            </div>
            <DialogFooter>
              <Button className="w-full h-12 font-bold" onClick={doOrderConfirm}>
                Confirm &amp; Balance Sheet kholo
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>


        {/* Editable Payment Terms */}

        <div className="rounded-2xl border bg-card p-4 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-sm font-bold text-primary">Payment Terms</p>
            <Button variant="ghost" size="sm" className="h-8 gap-1 text-xs" onClick={() => setEditPaymentTerms(!editPaymentTerms)}>
              <Pencil className="h-3.5 w-3.5" />
              {editPaymentTerms ? "Done" : "Edit"}
            </Button>
          </div>
          {editPaymentTerms ? (
            <Textarea
              className="min-h-[90px] text-sm"
              value={customPaymentTerms ?? pricingSettings.paymentTerms}
              onChange={(e) => setCustomPaymentTerms(e.target.value)}
            />
          ) : (
            <div className="text-sm text-muted-foreground whitespace-pre-line">
              {currentPaymentTerms}
            </div>
          )}
        </div>

        {/* Quotation Preview */}
        {canGenerate && (
          <QuotationPreview
            customerName={customerName}
            customerPhone={customerPhone}
            billingAddress={billingAddress}
            siteAddress={siteAddress}
            quotationNo={quotationNo}
            productLabel={productConfig.label}
            calcs={calcs}
            customItems={quotedCustomItems}
            grandTotal={grandTotal}
            gstTotal={gstTotal}
            netAfterDiscount={netAfterDiscount}
            discountNote={discountNote}
            paymentTerms={currentPaymentTerms}
            upiId={settings.upiId}
            settings={pricingSettings}
          />
        )}

        {/* PDF Style Selector */}
        <div className="rounded-2xl border bg-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-primary" />
            <p className="text-sm font-bold text-primary">PDF Style</p>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {PDF_THEMES.map((t) => (
              <button
                key={t.id}
                onClick={() => updatePdfTheme(t.id)}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border-2 transition-all ${
                  settings.pdfTheme === t.id
                    ? "border-primary bg-primary/10"
                    : "border-border hover:border-primary/40"
                }`}
              >
                <div
                  className="w-full h-6 rounded-md"
                  style={{ backgroundColor: `rgb(${t.headerBg.join(",")})` }}
                />
                <span className="text-[10px] font-medium leading-tight text-center">{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Button className="h-14 text-base font-bold" onClick={handlePdf}>
              <FileText className="mr-2 h-5 w-5" /> View PDF
            </Button>
            <Button className="h-14 text-base font-bold" variant="outline" onClick={handleDownloadPdf}>
              <Download className="mr-2 h-5 w-5" /> Download
            </Button>
          </div>
          <div className="rounded-2xl border bg-card p-4 space-y-3">
            <p className="text-sm font-bold text-primary">📲 Share on WhatsApp</p>
            <Input
              type="tel"
              inputMode="numeric"
              maxLength={10}
              placeholder="Customer mobile number"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
              className="h-12 text-base"
            />
            <Button
              className="w-full h-14 text-base font-bold bg-[hsl(142,70%,40%)] hover:bg-[hsl(142,70%,35%)] text-primary-foreground"
              onClick={handleWhatsApp}
            >
              <Share2 className="mr-2 h-5 w-5" /> Send on WhatsApp
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
