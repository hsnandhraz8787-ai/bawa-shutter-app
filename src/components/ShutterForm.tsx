import { ShutterInput, InputUnit, calcAutoBearingRate } from "@/lib/calculation";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Camera, Trash2, ChevronDown, ChevronUp, Mic, MicOff } from "lucide-react";
import { loadSettings } from "@/lib/settings";
import { useVoiceInput, VoiceResult } from "@/hooks/use-voice-input";
import React, { useRef, useState, useCallback, useEffect } from "react";

interface Props {
  index: number;
  data: ShutterInput;
  onChange: (data: ShutterInput) => void;
  onRemove: () => void;
  canRemove: boolean;
}

function inchesToFeet(inches: number): number {
  return Math.round((inches / 12) * 100) / 100;
}

export default function ShutterForm({ index, data, onChange, onRemove, canRemove }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const defaults = loadSettings();
  const [showRates, setShowRates] = useState(false);
  const [showOptions, setShowOptions] = useState(false);

  const prevWidthRef = useRef(data.widthFeet);
  useEffect(() => {
    const prev = prevWidthRef.current;
    const curr = data.widthFeet;
    if (data.priceMode !== "sqm" && prev <= 9 && curr > 9 && !data.hasGearbox && !data.hasMotorShaft) {
      set({ hasGearbox: true });
    }
    prevWidthRef.current = curr;
  }, [data.widthFeet, data.hasGearbox, data.hasMotorShaft, data.priceMode]);

  const set = (patch: Partial<ShutterInput>) => onChange({ ...data, ...patch });

  const unit = data.inputUnit || "feet";

  const handleVoiceResult = useCallback((result: VoiceResult) => {
    const patch: Partial<ShutterInput> = {};
    const currentUnit = data.inputUnit || "feet";
    if (result.width !== undefined) {
      if (currentUnit === "inches") {
        patch.widthFeet = Math.round((result.width / 12) * 100) / 100;
        patch.widthRaw = result.width;
      } else {
        patch.widthFeet = result.width;
      }
    }
    if (result.height !== undefined) {
      if (currentUnit === "inches") {
        patch.heightFeet = Math.round((result.height / 12) * 100) / 100;
        patch.heightRaw = result.height;
      } else {
        patch.heightFeet = result.height;
      }
    }
    if (result.motor !== undefined) patch.hasMotorShaft = result.motor;
    if (result.gearbox !== undefined) patch.hasGearbox = result.gearbox;
    // Keep motor and gearbox mutually exclusive when set via voice
    if (result.motor === true) patch.hasGearbox = false;
    if (result.gearbox === true) patch.hasMotorShaft = false;
    if (result.completeSize) { patch.widthComplete = true; patch.heightComplete = true; }
    if (result.bearingRate !== undefined) patch.bearingRate = result.bearingRate;
    onChange({ ...data, ...patch });
  }, [data, onChange]);

  const { isListening, transcript, summary, startListening, stopListening } = useVoiceInput(handleVoiceResult);

  const handleUnitChange = (newUnit: InputUnit) => {
    set({ inputUnit: newUnit, widthFeet: 0, heightFeet: 0, widthRaw: undefined, heightRaw: undefined });
  };

  const handleDimensionChange = (dimension: "width" | "height", rawValue: number) => {
    if (unit === "inches") {
      const feet = inchesToFeet(rawValue);
      if (dimension === "width") set({ widthFeet: feet, widthRaw: rawValue });
      else set({ heightFeet: feet, heightRaw: rawValue });
    } else {
      if (dimension === "width") set({ widthFeet: rawValue, widthRaw: undefined });
      else set({ heightFeet: rawValue, heightRaw: undefined });
    }
  };

  const displayWidth = unit === "inches" ? (data.widthRaw ?? "") : (data.widthFeet || "");
  const displayHeight = unit === "inches" ? (data.heightRaw ?? "") : (data.heightFeet || "");

  const handlePhotos = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const remaining = 5 - data.photos.length;
    const toProcess = files.slice(0, remaining);
    if (!toProcess.length) {
      e.target.value = "";
      return;
    }
    const results: string[] = [];
    let settled = 0;
    const finish = () => {
      settled++;
      if (settled === toProcess.length && results.length) {
        onChange({ ...data, photos: [...data.photos, ...results] });
      }
    };
    toProcess.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === "string") results.push(reader.result);
        finish();
      };
      reader.onerror = finish;
      reader.readAsDataURL(file);
    });
    e.target.value = "";
  };

  // Calculate area for auto bearing rate display
  const widthFt = data.widthComplete ? data.widthFeet : data.widthFeet + 8 / 12;
  const heightFt = data.heightComplete ? data.heightFeet : data.heightFeet + 1.6;
  const areaSqFt = data.widthFeet && data.heightFeet ? widthFt * heightFt : 0;
  const autoBearingRate = areaSqFt > 0 ? calcAutoBearingRate(areaSqFt) : defaults.bearingRate;

  const rateFields: { label: string; key: keyof ShutterInput; defaultVal: number }[] = [
    { label: "Strip Rate (per sq ft)", key: "sqFtRate", defaultVal: defaults.sqFtRate },
    { label: `Bearing Rate (auto: ₹${autoBearingRate})`, key: "bearingRate", defaultVal: autoBearingRate },
    { label: "Gearbox Price", key: "gearboxPrice", defaultVal: defaults.gearboxPrice },
    { label: "Motor + Shaft Price", key: "motorShaftPrice", defaultVal: defaults.motorPrice },
    { label: "Top Cover Rate (per ft)", key: "topCoverRate", defaultVal: defaults.topCoverRate },
  ];

  const optionSummary = [
    data.hasGearbox && `Gearbox${data.widthFeet > 9 ? " (auto)" : ""}`,
    data.hasMotorShaft && "Motor",
    data.gstEnabled && "GST",
    data.hasGrill && "Grill",
    data.hasPerforated && "Perforated",
  ].filter(Boolean).join(", ");



  return (
    <div className="rounded-2xl border bg-card p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-extrabold text-primary">Shutter {index + 1}</h3>
        {canRemove && (
          <Button variant="ghost" size="icon" className="h-11 w-11" onClick={onRemove}>
            <Trash2 className="h-5 w-5 text-destructive" />
          </Button>
        )}
      </div>

      {/* Voice Input */}
      <div className="space-y-2">
        <Button
          variant={isListening ? "destructive" : "outline"}
          className="w-full h-12 gap-2 text-base font-semibold"
          onClick={isListening ? stopListening : startListening}
        >
          {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          {isListening ? "Stop Listening" : "🎤 Voice Input (Hindi/English)"}
        </Button>
        {isListening && (
          <p className="text-sm text-center text-primary animate-pulse font-semibold">
            🎤 Listening... Say "width 10 height 8 gearbox"
          </p>
        )}
        {transcript && !isListening && (
          <p className="text-sm text-center text-muted-foreground">Heard: "{transcript}"</p>
        )}
        {summary && !isListening && (
          <div className="text-sm bg-muted rounded-xl p-3 space-y-1">
            <p className="font-bold text-primary">Detected:</p>
            {summary.width !== undefined && <p>Width: {summary.width} ft</p>}
            {summary.height !== undefined && <p>Height: {summary.height} ft</p>}
            {summary.gearbox !== undefined && <p>Gearbox: {summary.gearbox ? "Yes" : "No"}</p>}
            {summary.motor !== undefined && <p>Motor: {summary.motor ? "Yes" : "No"}</p>}
            {summary.completeSize && <p>Complete Size: Yes</p>}
            {summary.bearingRate !== undefined && <p>Bearing Rate: ₹{summary.bearingRate}</p>}
          </div>
        )}
      </div>

      {/* Unit Toggle + Rate Mode */}
      <div className="flex items-center gap-3 p-3 rounded-xl bg-muted">
        <span className={`text-base font-semibold ${unit === "feet" ? "text-primary" : "text-muted-foreground"}`}>Feet</span>
        <Switch
          checked={unit === "inches"}
          onCheckedChange={(checked) => handleUnitChange(checked ? "inches" : "feet")}
        />
        <span className={`text-base font-semibold ${unit === "inches" ? "text-primary" : "text-muted-foreground"}`}>Inches</span>
      </div>

      {/* Sq Ft / Sq Meter rate mode */}
      <div className="flex items-center gap-3 p-3 rounded-xl bg-muted">
        <span className={`text-base font-semibold ${(data.priceMode ?? "sqft") === "sqft" ? "text-primary" : "text-muted-foreground"}`}>Sq Ft Rate</span>
        <Switch
          checked={(data.priceMode ?? "sqft") === "sqm"}
          onCheckedChange={(checked) =>
            set(checked
              ? { priceMode: "sqm", hasGearbox: false, hasMotorShaft: false, hasGrill: false, hasPerforated: false }
              : { priceMode: "sqft" })
          }
        />
        <span className={`text-base font-semibold ${(data.priceMode ?? "sqft") === "sqm" ? "text-primary" : "text-muted-foreground"}`}>Sq Meter Rate</span>
      </div>

      {(data.priceMode ?? "sqft") === "sqm" && (
        <div>
          <Label className="text-base font-bold">Square Meter Rate (₹/sq m) — default ₹{defaults.sqmRate}</Label>
          <Input
            type="number"
            inputMode="numeric"
            className="h-14 text-lg mt-1.5"
            placeholder={String(defaults.sqmRate)}
            value={data.sqmRate ?? ""}
            onChange={(e) => set({ sqmRate: e.target.value === "" ? undefined : +e.target.value })}
          />
          <p className="text-xs text-muted-foreground mt-1">Single flat rate — bearing, top cover, gearbox sab included</p>
        </div>
      )}

      {/* Width */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <Label className="text-base font-bold">Width ({unit})</Label>
          <label className="flex items-center gap-2 cursor-pointer">
            <span className="text-xs text-muted-foreground">Complete Size</span>
            <Switch
              className="h-5 w-9 data-[state=checked]:bg-primary [&>span]:h-4 [&>span]:w-4 [&>span]:data-[state=checked]:translate-x-4"
              checked={data.widthComplete}
              onCheckedChange={(v) => set({ widthComplete: v })}
            />
          </label>
        </div>
        <Input
          type="number"
          inputMode="decimal"
          placeholder={unit === "feet" ? "e.g. 6" : "e.g. 120"}
          className="h-14 text-lg"
          value={displayWidth}
          onChange={(e) => handleDimensionChange("width", +e.target.value)}
        />
        <p className="text-xs text-muted-foreground mt-1">
          {data.widthComplete ? "No extra added" : unit === "inches" && data.widthRaw ? `= ${data.widthFeet} ft (+8″ auto)` : "+8″ added auto"}
        </p>
      </div>

      {/* Height */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <Label className="text-base font-bold">Height ({unit})</Label>
          <label className="flex items-center gap-2 cursor-pointer">
            <span className="text-xs text-muted-foreground">Complete Size</span>
            <Switch
              className="h-5 w-9 data-[state=checked]:bg-primary [&>span]:h-4 [&>span]:w-4 [&>span]:data-[state=checked]:translate-x-4"
              checked={data.heightComplete}
              onCheckedChange={(v) => set({ heightComplete: v })}
            />
          </label>
        </div>
        <Input
          type="number"
          inputMode="decimal"
          placeholder={unit === "feet" ? "e.g. 8" : "e.g. 96"}
          className="h-14 text-lg"
          value={displayHeight}
          onChange={(e) => handleDimensionChange("height", +e.target.value)}
        />
        <p className="text-xs text-muted-foreground mt-1">
          {data.heightComplete ? "No extra added" : unit === "inches" && data.heightRaw ? `= ${data.heightFeet} ft (+1.6 ft auto)` : "+1.6 ft added auto"}
        </p>
      </div>

      <div className="space-y-3 rounded-xl bg-muted p-3">
        <div className="flex items-center gap-3">
          <Checkbox
            id={`same-size-${index}`}
            checked={!!data.sameSizeEnabled}
            onCheckedChange={(checked) => set({ sameSizeEnabled: checked === true })}
          />
          <Label htmlFor={`same-size-${index}`} className="text-base font-semibold">Same Size Shutters</Label>
        </div>
        {data.sameSizeEnabled && (
          <div>
            <Label htmlFor={`same-size-count-${index}`} className="text-sm font-bold">Number of Shutters</Label>
            <Input
              id={`same-size-count-${index}`}
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              placeholder="e.g. 10"
              className="h-12 text-base mt-1"
              value={data.sameSizeCount ?? ""}
              onChange={(e) => set({ sameSizeCount: e.target.value === "" ? undefined : +e.target.value })}
            />
          </div>
        )}
      </div>

      {/* Options — collapsed by default (hidden in Sq Meter mode) */}
      {(data.priceMode ?? "sqft") !== "sqm" && (
      <>
      <Button
        variant="outline"
        className="w-full h-12 justify-between text-base font-semibold"
        onClick={() => setShowOptions(!showOptions)}
      >
        <span className="truncate">
          Options{optionSummary ? ` · ${optionSummary}` : ""}
        </span>
        {showOptions ? <ChevronUp className="h-5 w-5 shrink-0" /> : <ChevronDown className="h-5 w-5 shrink-0" />}
      </Button>

      {showOptions && (
      <div className="space-y-3">

        <label className="flex items-center gap-3 cursor-pointer p-3 rounded-xl bg-muted">
          <Switch checked={data.hasGearbox} onCheckedChange={(v) => set({ hasGearbox: v, ...(v ? { hasMotorShaft: false } : {}) })} />
          <div className="flex flex-col">
            <span className="text-base font-semibold">Gearbox</span>
            {data.widthFeet > 9 && (
              <span className="text-xs text-muted-foreground">Auto-selected (width &gt; 9 ft)</span>
            )}
          </div>
        </label>
        <label className="flex items-center gap-3 cursor-pointer p-3 rounded-xl bg-muted">
          <Switch checked={data.hasMotorShaft} onCheckedChange={(v) => set({ hasMotorShaft: v, ...(v ? { hasGearbox: false } : {}) })} />
          <span className="text-base font-semibold">Motor + Shaft</span>
        </label>
        <label className="flex items-center gap-3 cursor-pointer p-3 rounded-xl bg-muted">
          <Switch checked={!!data.gstEnabled} onCheckedChange={(v) => set({ gstEnabled: v })} />
          <span className="text-base font-semibold">Add GST 18%</span>
        </label>
        <div className="rounded-xl bg-muted p-3 space-y-3">
          <label className="flex items-center gap-3 cursor-pointer">
            <Switch checked={!!data.hasGrill} onCheckedChange={(v) => set({ hasGrill: v })} />
            <span className="text-base font-semibold">Grill Section (separate rate)</span>
          </label>
          {data.hasGrill && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-sm font-bold">Grill Height (feet)</Label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    placeholder="e.g. 2"
                    className="h-12 text-base mt-1"
                    value={data.grillHeightFeet ?? ""}
                    onChange={(e) => set({ grillHeightFeet: e.target.value === "" ? undefined : +e.target.value })}
                  />
                </div>
                <div>
                  <Label className="text-sm font-bold">+ Inches</Label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    placeholder="e.g. 6"
                    className="h-12 text-base mt-1"
                    value={data.grillHeightInches ?? ""}
                    onChange={(e) => set({ grillHeightInches: e.target.value === "" ? undefined : +e.target.value })}
                  />
                </div>
              </div>
              <div>
                <Label className="text-sm font-bold">Grill Rate (per sq ft) — default ₹{defaults.grillRate}</Label>
                <Input
                  type="number"
                  inputMode="numeric"
                  className="h-12 text-base mt-1"
                  placeholder={String(defaults.grillRate)}
                  value={data.grillRate ?? ""}
                  onChange={(e) => set({ grillRate: e.target.value === "" ? undefined : +e.target.value })}
                />
              </div>
            </>
          )}
        </div>

        <div className="rounded-xl bg-muted p-3 space-y-3">
          <label className="flex items-center gap-3 cursor-pointer">
            <Switch checked={!!data.hasPerforated} onCheckedChange={(v) => set({ hasPerforated: v })} />
            <span className="text-base font-semibold">Perforated Section (separate rate)</span>
          </label>
          {data.hasPerforated && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-sm font-bold">Perforated Height (feet)</Label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    placeholder="e.g. 2"
                    className="h-12 text-base mt-1"
                    value={data.perforatedHeightFeet ?? ""}
                    onChange={(e) => set({ perforatedHeightFeet: e.target.value === "" ? undefined : +e.target.value })}
                  />
                </div>
                <div>
                  <Label className="text-sm font-bold">+ Inches</Label>
                  <Input
                    type="number"
                    inputMode="decimal"
                    placeholder="e.g. 6"
                    className="h-12 text-base mt-1"
                    value={data.perforatedHeightInches ?? ""}
                    onChange={(e) => set({ perforatedHeightInches: e.target.value === "" ? undefined : +e.target.value })}
                  />
                </div>
              </div>
              <div>
                <Label className="text-sm font-bold">Perforated Rate (per sq ft) — default ₹{defaults.perforatedRate}</Label>
                <Input
                  type="number"
                  inputMode="numeric"
                  className="h-12 text-base mt-1"
                  placeholder={String(defaults.perforatedRate)}
                  value={data.perforatedRate ?? ""}
                  onChange={(e) => set({ perforatedRate: e.target.value === "" ? undefined : +e.target.value })}
                />
              </div>
            </>
          )}
        </div>
      </div>
      )}


      {/* Per-shutter rate overrides */}
      <Button
        variant="ghost"
        className="w-full h-12 justify-between text-base font-semibold text-muted-foreground"
        onClick={() => setShowRates(!showRates)}
      >
        Custom Rates
        {showRates ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
      </Button>

      {showRates && (
        <div className="space-y-3 pt-1">
          {rateFields.map(({ label, key, defaultVal }) => (
            <div key={key}>
              <Label className="text-sm font-bold">{label}</Label>
              <Input
                type="number"
                inputMode="numeric"
                className="h-12 text-base mt-1"
                placeholder={String(defaultVal)}
                value={(data[key] as number | undefined) ?? ""}
                onChange={(e) => {
                  const val = e.target.value;
                  set({ [key]: val === "" ? undefined : +val } as any);
                }}
              />
            </div>
          ))}
        </div>
      )}
      </>
      )}

      {/* Photos */}
      <div>
        <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={handlePhotos} />
        <Button
          variant="outline"
          className="h-14 w-full text-base font-semibold"
          onClick={() => fileRef.current?.click()}
          disabled={data.photos.length >= 5}
        >
          <Camera className="mr-2 h-5 w-5" />
          Add Photos ({data.photos.length}/5)
        </Button>
        {data.photos.length > 0 && (
          <div className="flex gap-2 mt-3 overflow-x-auto">
            {data.photos.map((p, i) => (
              <div key={i} className="relative shrink-0">
                <img src={p} className="h-20 w-20 rounded-xl object-cover" alt="" />
                <button
                  className="absolute -top-1.5 -right-1.5 bg-destructive text-destructive-foreground rounded-full w-6 h-6 text-sm flex items-center justify-center font-bold"
                  onClick={() => set({ photos: data.photos.filter((_, j) => j !== i) })}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
