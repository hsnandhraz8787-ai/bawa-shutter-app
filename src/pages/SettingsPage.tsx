import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { loadSettings, saveSettings, AppSettings } from "@/lib/settings";
import { PRODUCT_LIST } from "@/lib/products";
import { PDF_THEMES } from "@/lib/pdf-themes";
import { ArrowLeft, Save, KeyRound, LogOut, CloudUpload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Switch } from "@/components/ui/switch";
import {
  BackupRow, createCloudBackup, downloadCloudBackup, isAutoBackupOn, listBackups, setAutoBackup,
} from "@/lib/cloud-backup";

const OWNER_USERNAME = "owner";

export default function SettingsPage() {
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const [s, setS] = useState<AppSettings>(loadSettings);

  const [labourRate, setLabourRate] = useState<number>(28);
  const [busy, setBusy] = useState(false);

  const [autoBackup, setAuto] = useState(isAutoBackupOn());
  const [backups, setBackups] = useState<BackupRow[]>([]);
  const [backupBusy, setBackupBusy] = useState(false);

  const refreshBackups = async () => setBackups(await listBackups());
  useEffect(() => { void refreshBackups(); }, []);

  const handleBackupNow = async () => {
    setBackupBusy(true);
    const { ok, error } = await createCloudBackup("manual");
    setBackupBusy(false);
    if (!ok) { toast.error(error || "Backup failed"); return; }
    toast.success("Cloud backup ban gaya");
    void refreshBackups();
  };

  const [curPwd, setCurPwd] = useState("");
  const [pwdValue, setPwdValue] = useState("");

  const set = (patch: Partial<AppSettings>) => setS((prev) => ({ ...prev, ...patch }));

  useEffect(() => {
    try {
      const localRate = Number(localStorage.getItem("bawa_labour_rate"));
      if (Number.isFinite(localRate) && localRate > 0) setLabourRate(localRate);
    } catch {}
  }, []);

  const handleSave = () => {
    saveSettings(s);
    try { localStorage.setItem("bawa_labour_rate", String(labourRate)); } catch {}
    toast.success("Settings saved on this device!");
  };

  const handleChangePassword = async () => {
    if (!curPwd) { toast.error("Current password daalo"); return; }
    if (pwdValue.length < 6) { toast.error("New password min 6 chars"); return; }
    setBusy(true);
    // Verify identity by signing in as owner, then update password.
    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: `${OWNER_USERNAME}@bawa.local`,
      password: curPwd,
    });
    if (signInErr) { setBusy(false); toast.error("Current password galat hai"); return; }
    const { data, error } = await supabase.functions.invoke("auth-admin", {
      body: { action: "change_password", username: OWNER_USERNAME, newPassword: pwdValue },
    });
    setBusy(false);
    if (error || (data as any)?.error) { toast.error((data as any)?.error || error?.message || "Failed"); return; }
    toast.success("Owner password updated");
    setCurPwd(""); setPwdValue("");
  };

  return (
    <div className="min-h-screen bg-background pb-8">
      <div className="bg-primary text-primary-foreground px-4 py-5 flex items-center gap-3 sticky top-0 z-10">
        <Button variant="ghost" size="icon" className="text-primary-foreground" onClick={() => navigate("/")}>
          <ArrowLeft className="h-6 w-6" />
        </Button>
        <h1 className="text-xl font-extrabold flex-1">Settings</h1>
        <Button variant="ghost" size="icon" className="text-primary-foreground" onClick={signOut}>
          <LogOut className="h-5 w-5" />
        </Button>
      </div>

      <div className="max-w-lg md:max-w-3xl lg:max-w-5xl mx-auto px-4 mt-4 space-y-6">
        <Button variant="outline" className="w-full h-12 font-bold" onClick={() => navigate("/cloud")}>
          <CloudUpload className="mr-2 h-4 w-4" /> Cloud Sync &amp; Backup
        </Button>

        <div className="rounded-2xl border-2 border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-extrabold">Monthly Auto-Backup</p>
              <p className="text-xs text-muted-foreground">Har mahine poora data cloud me backup ho jata hai</p>
            </div>
            <Switch
              checked={autoBackup}
              onCheckedChange={(v) => { setAuto(v); setAutoBackup(v); toast(v ? "Auto-backup ON" : "Auto-backup OFF"); }}
            />
          </div>
          <Button variant="outline" className="w-full h-11 font-bold" disabled={backupBusy} onClick={handleBackupNow}>
            {backupBusy ? "Backup ho raha hai…" : "Backup Now"}
          </Button>
          {backups.length > 0 && (
            <div className="space-y-1 max-h-52 overflow-auto">
              {backups.map((b) => (
                <div key={b.id} className="flex items-center justify-between text-xs rounded-lg bg-muted px-3 py-2">
                  <span className="font-semibold">{b.month} · {b.backup_type}</span>
                  <span className="text-muted-foreground">{b.record_count} rec</span>
                  <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => void downloadCloudBackup(b.id)}>
                    Download
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>


        <div>
          <Label className="text-sm font-semibold">Default Product</Label>
          <Select value={s.defaultProduct} onValueChange={(v: any) => set({ defaultProduct: v })}>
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
              <button key={t.id} onClick={() => set({ pdfTheme: t.id })}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border-2 transition-all ${s.pdfTheme === t.id ? "border-primary bg-primary/10" : "border-border hover:border-primary/40"}`}>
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

        {/* Owner password */}
        <div className="rounded-2xl border-2 border-primary/30 bg-card p-4 space-y-3">
          <h3 className="text-base font-extrabold text-primary flex items-center gap-2"><KeyRound className="h-5 w-5" /> Owner Login Password</h3>
          <p className="text-xs text-muted-foreground">Owner ID: <span className="font-bold">owner</span> (change nahi hoga). Sirf password change kar sakte ho.</p>
          <Input type="password" placeholder="Current password" className="h-12" value={curPwd} onChange={(e) => setCurPwd(e.target.value)} />
          <Input type="password" placeholder="New password (min 6)" className="h-12" value={pwdValue} onChange={(e) => setPwdValue(e.target.value)} />
          <Button onClick={handleChangePassword} disabled={busy} className="w-full h-12 font-bold">
            {busy ? "Updating…" : "Update Password"}
          </Button>
        </div>

      </div>

    </div>
  );
}
