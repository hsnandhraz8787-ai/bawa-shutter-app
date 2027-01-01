import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCloudRefresh } from "@/hooks/use-cloud-refresh";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { ArrowLeft, Plus, Trash2, Ruler, Save, Share2, FolderOpen, Search, Camera, X, FileText } from "lucide-react";
import {
  SiteRecord, MeasureRow, loadSites, saveSite, deleteSite, newSite, newRow, siteText, DELETE_CODE, fmtDate,
} from "@/lib/site-measurements";
import { setActiveQuotationId } from "@/lib/quotations";
import { COMPANY } from "@/lib/constants";
import logo from "@/assets/logo.png";

const DRAFT_KEY = "bawa_site_draft";

async function fileToCompressedDataUrl(file: File): Promise<string> {
  const dataUrl: string = await new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = rej;
    fr.readAsDataURL(file);
  });
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const max = 1000;
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) return res(dataUrl);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      res(canvas.toDataURL("image/jpeg", 0.7));
    };
    img.onerror = () => res(dataUrl);
    img.src = dataUrl;
  });
}

export default function SiteMeasurementsPage() {
  const navigate = useNavigate();
  const [sites, setSites] = useState<SiteRecord[]>(() => loadSites());
  const [draft, setDraft] = useState<SiteRecord>(() => {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw) {
        const d = JSON.parse(raw) as SiteRecord;
        return { ...newSite(), ...d, photos: d.photos || [], gearSide: d.gearSide || "right" };
      }
    } catch {}
    return newSite();
  });
  const [listOpen, setListOpen] = useState(false);
  const [query, setQuery] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const [delId, setDelId] = useState<string | null>(null);
  const [delRowId, setDelRowId] = useState<string | null>(null);
  const [code, setCode] = useState("");

  useEffect(() => { setSites(loadSites()); }, []);
  useCloudRefresh(() => setSites(loadSites()));

  // Auto-save: draft har keystroke par, named site file me (debounced)
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage quota errors on draft
    }
    if (!draft.siteName.trim()) return; // naam compulsory
    const t = setTimeout(() => {
      saveSite(draft);
      setSites(loadSites());
    }, 800);
    return () => clearTimeout(t);
  }, [draft]);

  const updateRow = (id: string, patch: Partial<MeasureRow>) =>
    setDraft((d) => ({ ...d, rows: d.rows.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
  const removeRow = (id: string) =>
    setDraft((d) => ({ ...d, rows: d.rows.filter((r) => r.id !== id) }));
  const addRow = () =>
    setDraft((d) => ({ ...d, rows: [...d.rows, { ...newRow(), place: `Shutter ${d.rows.length + 1}` }] }));

  const confirmDeleteRow = () => {
    if (code !== DELETE_CODE) { toast.error("Galat code"); return; }
    if (delRowId) { removeRow(delRowId); toast.success("Size deleted"); }
    setDelRowId(null); setCode("");
  };

  const makeQuotation = () => {
    if (!draft.siteName.trim()) { toast.error("Site ka naam likhna zaroori hai"); return; }
    const rows = draft.rows.filter((r) => parseFloat(r.width) > 0 && parseFloat(r.height) > 0);
    if (!rows.length) { toast.error("Kam se kam ek size (width x height) bharo"); return; }
    const shutters = rows.map((r) => ({
      id: crypto.randomUUID(),
      widthFeet: parseFloat(r.width) || 0,
      heightFeet: parseFloat(r.height) || 0,
      inputUnit: "feet" as const,
      widthRaw: parseFloat(r.width) || 0,
      heightRaw: parseFloat(r.height) || 0,
      widthComplete: !!r.fullWidth,
      heightComplete: !!r.fullHeight,
      hasGearbox: (parseFloat(r.width) || 0) > 9,
      hasMotorShaft: false,
      photos: [],
      label: r.place || "",
    }));
    const quotationDraft = {
      id: crypto.randomUUID(),
      quotationNo: `BRS-${Date.now().toString(36).toUpperCase()}`,
      customerName: draft.siteName,
      customerPhone: "",
      billingAddress: "",
      siteAddress: draft.siteName,
      productType: "rolling_shutter",
      shutters,
      customItems: [],
      // Additional Details null — quotation me default Rolling Shutter wali details hi aayengi
      customDetails: null,
    };
    localStorage.setItem("bawa_draft", JSON.stringify(quotationDraft));

    setActiveQuotationId(null);
    toast.success("Quotation ban gayi — size load ho gaye");
    navigate("/quote");
  };

  const handleSave = () => {
    if (!draft.siteName.trim()) {
      toast.error("Site ka naam likhna zaroori hai");
      return;
    }
    saveSite(draft);
    setSites(loadSites());
    toast.success("Site measurement saved");
  };

  const handleNew = () => { setDraft(newSite()); toast.success("New site"); };

  const openSite = (s: SiteRecord) => { setDraft(s); setListOpen(false); };

  const confirmDelete = () => {
    if (code !== DELETE_CODE) { toast.error("Galat code"); return; }
    if (delId) {
      deleteSite(delId);
      setSites(loadSites());
      if (draft.id === delId) setDraft(newSite());
      toast.success("Deleted");
    }
    setDelId(null); setCode("");
  };

  const share = (s: SiteRecord) => {
    window.open(`https://wa.me/?text=${encodeURIComponent(siteText(s))}`, "_blank");
  };

  const onPhotos = async (files: FileList | null) => {
    if (!files?.length) return;
    const urls: string[] = [];
    for (const f of Array.from(files)) urls.push(await fileToCompressedDataUrl(f));
    setDraft((d) => ({ ...d, photos: [...(d.photos || []), ...urls] }));
    toast.success(`${urls.length} photo added`);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sites;
    return sites.filter((s) =>
      (s.siteName || "").toLowerCase().includes(q) ||
      (s.siteNo || "").toLowerCase().includes(q) ||
      (s.date || "").includes(q) ||
      fmtDate(s.date).includes(q)
    );
  }, [sites, query]);

  const renderRowCard = (s: SiteRecord) => (
    <div key={s.id} className="rounded-2xl border bg-card p-3 flex items-center justify-between gap-2">
      <button className="text-left flex-1" onClick={() => openSite(s)}>
        <p className="font-bold text-sm">
          <span className="text-primary">{s.siteNo}</span> · {s.siteName || "Untitled site"}
        </p>
        <p className="text-xs text-muted-foreground">
          {s.rows.length} size • {fmtDate(s.date)}
          {s.photos?.length ? ` • ${s.photos.length} photo` : ""}
        </p>
      </button>
      <Button variant="ghost" size="icon" className="h-10 w-10" onClick={() => share(s)}>
        <Share2 className="h-4 w-4" />
      </Button>
      <Button variant="ghost" size="icon" className="h-10 w-10" onClick={() => { setDelId(s.id); setCode(""); }}>
        <Trash2 className="h-4 w-4 text-destructive" />
      </Button>
    </div>
  );

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="bg-primary text-primary-foreground px-4 py-3 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" className="text-primary-foreground h-11 w-11" onClick={() => navigate("/")}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <img src={logo} alt={COMPANY.name} className="h-10 w-10 rounded-lg object-contain bg-white/10" />
          <h1 className="text-lg font-extrabold leading-tight">Site Measurement</h1>
        </div>
        <Button variant="ghost" size="icon" className="text-primary-foreground h-11 w-11" onClick={() => setListOpen(true)} title="Saved sites">
          <FolderOpen className="h-5 w-5" />
        </Button>
      </div>

      <div className="w-full max-w-lg md:max-w-3xl lg:max-w-5xl mx-auto px-4 mt-4 space-y-4">
        <div className="rounded-2xl border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-sm font-extrabold text-primary">{draft.siteNo}</span>
            <span className="text-xs text-muted-foreground">Measurement No.</span>
          </div>
          <div>
            <Label className="text-sm font-bold">Site Name *</Label>
            <Input
              className="h-12 text-base mt-1"
              placeholder="e.g. Sharma Ji Market, Gali No 4"
              value={draft.siteName}
              onChange={(e) => setDraft({ ...draft, siteName: e.target.value })}
            />
            {!draft.siteName.trim() && (
              <p className="text-xs text-destructive mt-1 font-semibold">Naam likhna zaroori hai — bina naam save nahi hoga.</p>
            )}
          </div>
          <div>
            <Label className="text-sm font-bold">Date</Label>
            <Input type="date" className="h-12 text-base mt-1"
              value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Ruler className="h-5 w-5 text-primary" />
          <h2 className="text-base font-extrabold text-primary">Shutter Sizes ({draft.rows.length})</h2>
        </div>

        <Button className="w-full h-14 text-base font-bold" onClick={addRow}>
          <Plus className="mr-2 h-5 w-5" /> Add Size
        </Button>


        {draft.rows.map((r, i) => (
          <div key={r.id} className="rounded-2xl border bg-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-primary">{r.place?.trim() || `Shutter ${i + 1}`}</span>
              {draft.rows.length > 1 && (
                <Button variant="ghost" size="icon" className="h-9 w-9" onClick={() => { setDelRowId(r.id); setCode(""); }}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
            <div>
              <Label className="text-sm font-bold">Shutter Name / Place</Label>
              <Input className="h-12 text-base mt-1" placeholder={`Shutter ${i + 1}`}
                value={r.place} onChange={(e) => updateRow(r.id, { place: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-sm font-bold">Width</Label>
                <div className="flex gap-2 mt-1">
                  <Input className="h-12 text-base" inputMode="decimal" placeholder="e.g. 10.5 ft"
                    value={r.width} onChange={(e) => updateRow(r.id, { width: e.target.value })} />
                  <Button type="button" className="h-12 px-3 font-extrabold"
                    variant={r.fullWidth ? "default" : "outline"}
                    onClick={() => updateRow(r.id, { fullWidth: !r.fullWidth })}
                    title="Full Size">
                    FS
                  </Button>
                </div>
              </div>
              <div>
                <Label className="text-sm font-bold">Height</Label>
                <div className="flex gap-2 mt-1">
                  <Input className="h-12 text-base" inputMode="decimal" placeholder="e.g. 9 ft"
                    value={r.height} onChange={(e) => updateRow(r.id, { height: e.target.value })} />
                  <Button type="button" className="h-12 px-3 font-extrabold"
                    variant={r.fullHeight ? "default" : "outline"}
                    onClick={() => updateRow(r.id, { fullHeight: !r.fullHeight })}
                    title="Full Size">
                    FS
                  </Button>
                </div>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Default: Under Size. FS button dabane par woh side full shutter (full size) mani jayegi.
            </p>
          </div>
        ))}

        <div className="rounded-2xl border bg-card p-4">
          <Label className="text-sm font-bold">Gear / Motor Side</Label>
          <div className="grid grid-cols-2 gap-3 mt-2">
            <Button type="button" className="h-12 font-bold"
              variant={draft.gearSide === "right" ? "default" : "outline"}
              onClick={() => setDraft({ ...draft, gearSide: "right" })}>
              Right Side
            </Button>
            <Button type="button" className="h-12 font-bold"
              variant={draft.gearSide === "left" ? "default" : "outline"}
              onClick={() => setDraft({ ...draft, gearSide: "left" })}>
              Left Side
            </Button>
          </div>
        </div>



        <div className="rounded-2xl border bg-card p-4 space-y-3">
          <Label className="text-sm font-bold">Site Photos</Label>
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden"
            onChange={(e) => { onPhotos(e.target.files); e.currentTarget.value = ""; }} />
          <Button variant="outline" className="w-full h-12 font-bold" onClick={() => fileRef.current?.click()}>
            <Camera className="mr-2 h-5 w-5" /> Upload Photo
          </Button>
          {!!draft.photos?.length && (
            <div className="grid grid-cols-3 gap-2">
              {draft.photos.map((p, i) => (
                <div key={i} className="relative">
                  <img src={p} alt={`Site measurement photo ${i + 1}`} className="h-24 w-full object-cover rounded-lg border" />
                  <button
                    className="absolute -top-2 -right-2 bg-destructive text-destructive-foreground rounded-full h-7 w-7 flex items-center justify-center"
                    onClick={() => setDraft((d) => ({ ...d, photos: d.photos.filter((_, j) => j !== i) }))}
                    aria-label="Remove photo"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border bg-card p-4 space-y-2">
          <Label className="text-sm font-bold">Site Notes (Gearbox / Motor side, extra details)</Label>
          <Textarea className="min-h-[130px] text-base"
            placeholder="Gearbox right side, motor left side, bijli point upar, patti ka rang…"
            value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Button className="h-14 text-base font-bold" onClick={handleSave}>
            <Save className="mr-2 h-5 w-5" /> Save Site
          </Button>
          <Button variant="outline" className="h-14 text-base font-bold" onClick={() => share(draft)}>
            <Share2 className="mr-2 h-5 w-5" /> Share
          </Button>
        </div>
        <Button className="w-full h-14 text-base font-bold" variant="secondary" onClick={makeQuotation}>
          <FileText className="mr-2 h-5 w-5" /> Is Site ki Quotation Banao
        </Button>
        <Button variant="ghost" className="w-full h-12 font-bold" onClick={handleNew}>
          + New Site
        </Button>

        <Button variant="outline" className="w-full h-14 text-base font-bold" onClick={() => setListOpen(true)}>
          <FolderOpen className="mr-2 h-5 w-5" /> Saved Sites Folder ({sites.length})
        </Button>

      </div>

      {/* Saved sites */}
      <Dialog open={listOpen} onOpenChange={setListOpen}>
        <DialogContent className="max-h-[80vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Saved Sites</DialogTitle></DialogHeader>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input className="h-12 text-base pl-9" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
          {filtered.length === 0 && <p className="text-sm text-muted-foreground">Koi measurement nahi mila.</p>}
          <div className="space-y-2">{filtered.map(renderRowCard)}</div>
        </DialogContent>
      </Dialog>

      {/* Delete size password */}
      <Dialog open={!!delRowId} onOpenChange={(o) => { if (!o) { setDelRowId(null); setCode(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Size — Code Daalo</DialogTitle></DialogHeader>
          <Label className="text-sm font-bold">Security Code</Label>
          <Input type="password" inputMode="numeric" className="h-12 text-base"
            placeholder="******" value={code} onChange={(e) => setCode(e.target.value)} />
          <DialogFooter>
            <Button variant="destructive" className="h-12 font-bold" onClick={confirmDeleteRow}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete password */}
      <Dialog open={!!delId} onOpenChange={(o) => { if (!o) { setDelId(null); setCode(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Site — Code Daalo</DialogTitle></DialogHeader>
          <Label className="text-sm font-bold">Security Code</Label>
          <Input type="password" inputMode="numeric" className="h-12 text-base"
            placeholder="******" value={code} onChange={(e) => setCode(e.target.value)} />
          <DialogFooter>
            <Button variant="destructive" className="h-12 font-bold" onClick={confirmDelete}>Delete</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
