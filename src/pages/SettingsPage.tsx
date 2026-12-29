import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { loadSettings, saveSettings, AppSettings } from "@/lib/settings";
import { nextBillNo } from "@/lib/billing";
import { PRODUCT_LIST, type ProductType } from "@/lib/products";
import { PDF_THEMES } from "@/lib/pdf-themes";
import { ArrowLeft, Save, LogOut, CloudUpload, Download, Hash, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/contexts/AuthContext";
import { downloadBackup } from "@/lib/cloud-sync";
import { useCloudRefresh } from "@/hooks/use-cloud-refresh";

export default function SettingsPage() {
  const navigate = useNavigate();
  const { user, username, hasPasswordProvider, setOrUpdatePassword, signOut } = useAuth();
  const [s, setS] = useState<AppSettings>(loadSettings);
  const [labourRate, setLabourRate] = useState<number>(28);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwdBusy, setPwdBusy] = useState(false);
  const dirtyRef = useRef(false);

  const set = (patch: Partial<AppSettings>) => {
    dirtyRef.current = true;
    setS((prev) => ({ ...prev, ...patch }));
  };

  useCloudRefresh(() => {
    if (!dirtyRef.current) {
      setS(loadSettings());
    }
  });

  useEffect(() => {
    try {
      const localRate = Number(localStorage.getItem("bawa_labour_rate"));
      if (Number.isFinite(localRate) && localRate > 0) setLabourRate(localRate);
    } catch {
      // ignore storage errors
    }
  }, []);

  const previewStart = Math.max(1, Math.floor(Number(s.billStartNo) || 194));
  const previewNext = (() => {
    const current = nextBillNo("tax_invoice");
    const currentNum = parseInt(current, 10) || previewStart;
    return Math.max(previewStart, currentNum);
  })();

  const handleSave = () => {
    const cleanStart = Math.max(1, Math.floor(Number(s.billStartNo) || 194));
    const nextSettings: AppSettings = { ...s, billStartNo: cleanStart };
    saveSettings(nextSettings);
    setS(nextSettings);
    dirtyRef.current = false;
    try {
      localStorage.setItem("bawa_labour_rate", String(labourRate));
    } catch {
      // ignore storage errors
    }
    toast.success("Settings saved & synced!");
  };

  const handleSetPassword = async () => {
    if (newPassword.length < 6) {
      toast.error("Password kam se kam 6 characters ka hona chahiye.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Dono password match nahi kar rahe.");
      return;
    }
    setPwdBusy(true);
    const { error } = await setOrUpdatePassword(newPassword);
    setPwdBusy(false);
    if (error) {
      toast.error(error);
    } else {
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Email login password save ho gaya!");
    }
  };

  return (
    <div className="min-h-screen bg-background pb-8">
      <div className="bg-primary text-primary-foreground px-4 py-5 flex items-center gap-3 sticky top-0 z-10">
        <Button variant="ghost" size="icon" className="text-primary-foreground" onClick={() => navigate("/")}>
          <ArrowLeft className="h-6 w-6" />
        </Button>
        <h1 className="text-xl font-extrabold flex-1">Settings</h1>
        {user && (
          <Button variant="ghost" size="icon" className="text-primary-foreground" onClick={() => void signOut()} title="Sign out">
            <LogOut className="h-5 w-5" />
          </Button>
        )}
      </div>

      <div className="max-w-lg md:max-w-3xl lg:max-w-5xl mx-auto px-4 mt-4 space-y-6">
        <Button variant="outline" className="w-full h-12 font-bold" onClick={() => navigate("/cloud")}>
          <CloudUpload className="mr-2 h-4 w-4" /> Cloud Sync &amp; Backup
        </Button>

        {/* Bill / Invoice Sequence */}
        <div className="rounded-2xl border-2 border-primary/30 bg-card p-4 space-y-3">
          <div className="flex items-center gap-2 text-primary">
            <Hash className="h-4 w-4" />
            <p className="text-sm font-extrabold">Bill / Invoice Numbering</p>
          </div>
          <div>
            <Label htmlFor="bill-start-no" className="text-sm font-semibold">Starting Bill Number</Label>
            <Input
              id="bill-start-no"
              type="number"
              inputMode="numeric"
              min={1}
              className="h-12 text-lg mt-1 font-bold"
              value={s.billStartNo || ""}
              onChange={(e) => set({ billStartNo: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
            />
            <p className="text-xs text-muted-foreground mt-1.5">
              Next Tax Invoice No.: <b className="text-primary">{previewNext}</b> (sequence kabhi break ya repeat nahi hoga — bill delete karne par bhi).
            </p>
          </div>
        </div>

        {/* Account & Backup */}
        <div className="rounded-2xl border-2 border-border bg-card p-4 space-y-3">
          <div>
            <p className="text-sm font-extrabold">Backup &amp; Account</p>
            <p className="text-xs text-muted-foreground">
              {user ? `Signed in as owner: ${username}` : "Not signed in"}
            </p>
          </div>
          <Button
            variant="outline"
            className="w-full h-11 font-bold"
            onClick={() => {
              downloadBackup();
              toast.success("Backup JSON download ho gaya");
            }}
          >
            <Download className="mr-2 h-4 w-4" /> Download Full Backup (JSON)
          </Button>
          {user && (
            <Button variant="ghost" className="w-full h-10 text-destructive font-semibold" onClick={() => void signOut()}>
              <LogOut className="mr-2 h-4 w-4" /> Sign Out
            </Button>
          )}
        </div>

        {/* Set / Change Email Login Password */}
        {user && (
          <div className="rounded-2xl border-2 border-border bg-card p-4 space-y-3">
            <div className="flex items-center gap-2 text-primary">
              <KeyRound className="h-4 w-4" />
              <p className="text-sm font-extrabold">
                {hasPasswordProvider ? "Change Login Password" : "Set Email Login Password"}
              </p>
            </div>
            <p className="text-xs text-muted-foreground">
              {hasPasswordProvider
                ? "Apna email login password yahan se badal sakte ho."
                : "Email + Password se login karne ke liye yahan apna naya password set karo."}
            </p>
            <Input
              type="password"
              placeholder="New password (min 6 characters)"
              className="h-11 text-base"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Input
              type="password"
              placeholder="Confirm new password"
              className="h-11 text-base"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <Button variant="outline" className="w-full h-11 font-bold" disabled={pwdBusy} onClick={() => void handleSetPassword()}>
              {pwdBusy ? "Saving…" : hasPasswordProvider ? "Update Password" : "Set Password"}
            </Button>
          </div>
        )}

        <div>
          <Label className="text-sm font-semibold">Default Product</Label>
          <Select value={s.defaultProduct} onValueChange={(v) => set({ defaultProduct: v as ProductType })}>
            <SelectTrigger className="h-12 text-base mt-1"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PRODUCT_LIST.map((p) => <SelectItem key={p.id} value={p.id}>{p.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div>
          <Label className="text-sm font-semibold">UPI ID (for QR code)</Label>
          <Input className="h-12 text-base mt-1" value={s.upiId} onChange={(e) => set({ upiId: e.target.value })} placeholder="example@upi" />
        </div>

        <div>
          <p className="text-sm font-bold text-primary mb-2">Rolling Shutter Rates</p>
          <div className="grid grid-cols-2 gap-3">
            {([
              ["Sq Ft Rate (Rs)", "sqFtRate"],
              ["Sq Meter Rate (Rs/sq m)", "sqmRate"],
              ["Bearing Rate (Rs)", "bearingRate"],
              ["Gearbox Price (Rs)", "gearboxPrice"],
              ["Motor Price (Rs)", "motorPrice"],
              ["Top Cover Rate (Rs/ft)", "topCoverRate"],
              ["Grill Rate (Rs/sq ft)", "grillRate"],
              ["Perforated Rate (Rs/sq ft)", "perforatedRate"],
            ] as const).map(([label, key]) => (
              <div key={key}>
                <Label className="text-sm font-semibold">{label}</Label>
                <Input type="number" inputMode="numeric" className="h-12 text-lg mt-1" value={s[key] || ""} onChange={(e) => set({ [key]: +e.target.value })} />
              </div>
            ))}
          </div>
        </div>

        <div>
          <Label className="text-sm font-semibold">Labour Rate (Rs / sq ft)</Label>
          <Input type="number" inputMode="numeric" className="h-12 text-lg mt-1" value={labourRate} onChange={(e) => setLabourRate(+e.target.value)} />
        </div>

        <div>
          <p className="text-sm font-bold text-primary mb-2">PDF Theme</p>
          <div className="grid grid-cols-3 gap-2">
            {PDF_THEMES.map((t) => (
              <button
                key={t.id}
                onClick={() => set({ pdfTheme: t.id })}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border-2 transition-all ${s.pdfTheme === t.id ? "border-primary bg-primary/10" : "border-border hover:border-primary/40"}`}
              >
                <div className="w-full h-6 rounded-md" style={{ backgroundColor: `rgb(${t.headerBg.join(",")})` }} />
                <span className="text-[10px] font-medium leading-tight text-center">{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label className="text-sm font-semibold">Additional Details (appears on quotation)</Label>
          <Textarea className="mt-1 min-h-[120px] text-base" value={s.additionalDetails} onChange={(e) => set({ additionalDetails: e.target.value })} />
        </div>

        <div>
          <Label className="text-sm font-semibold">Payment Terms (appears on quotation)</Label>
          <Textarea className="mt-1 min-h-[90px] text-base" value={s.paymentTerms} onChange={(e) => set({ paymentTerms: e.target.value })} />
        </div>

        <Button className="w-full h-14 text-base font-bold" onClick={handleSave}>
          <Save className="mr-2 h-5 w-5" /> Save Settings
        </Button>
      </div>
    </div>
  );
}
