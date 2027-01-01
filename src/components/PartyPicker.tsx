import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Plus, Search, Trash2, Users, Pencil } from "lucide-react";
import {
  loadParties,
  upsertParty,
  deleteParty,
  gstinState,
  isValidGstin,
  type Party,
} from "@/lib/billing";

interface Props {
  /** Called when a party is picked */
  onSelect: (p: Party) => void;
  /** Prefill values for "Add new party" (e.g. what's already typed in the form) */
  prefill?: Partial<Party>;
  label?: string;
  className?: string;
}

const emptyParty = (): Party => ({ gstin: "", name: "", address: "", shippingAddress: "", phone: "", state: "" });

export default function PartyPicker({ onSelect, prefill, label = "Party", className }: Props) {
  const [open, setOpen] = useState(false);
  const [parties, setParties] = useState<Party[]>(() => loadParties());
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState<Party | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return parties;
    return parties.filter((p) =>
      [p.name, p.gstin, p.phone, p.address].filter(Boolean).some((v) => v!.toLowerCase().includes(q)),
    );
  }, [parties, query]);

  const startAdd = () =>
    setDraft({
      ...emptyParty(),
      ...prefill,
      gstin: (prefill?.gstin || "").toUpperCase(),
    });

  const save = () => {
    if (!draft) return;
    if (!draft.name.trim()) {
      toast.error("Party ka naam daalo");
      return;
    }
    if (draft.gstin && !isValidGstin(draft.gstin)) {
      toast.error("GST number sahi nahi hai");
      return;
    }
    const saved = upsertParty({ ...draft, state: draft.state || gstinState(draft.gstin) || "" });
    setParties(loadParties());
    setDraft(null);
    toast.success("Party save ho gayi");
    onSelect(saved);
    setOpen(false);
  };

  const remove = (p: Party) => {
    deleteParty(p.id || p.gstin);
    setParties(loadParties());
    toast.success("Party delete ho gayi");
  };

  const pick = (p: Party) => {
    onSelect(p);
    setOpen(false);
    toast.success(`${p.name} select ho gayi`);
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className={className ?? "w-full h-12 font-bold border-primary/40 text-primary"}
        onClick={() => {
          setParties(loadParties());
          setDraft(null);
          setOpen(true);
        }}
      >
        <Users className="mr-2 h-5 w-5" /> {label}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-[94vw] rounded-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base">{draft ? "Add / Edit Party" : "Select Party"}</DialogTitle>
          </DialogHeader>

          {draft ? (
            <div className="space-y-3">
              <div>
                <Label className="text-sm font-bold">Party Name</Label>
                <Input
                  className="h-12 text-base mt-1"
                  placeholder="Company / person name"
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </div>
              <div>
                <Label className="text-sm font-bold">GST Number (optional)</Label>
                <Input
                  className="h-12 text-base mt-1 uppercase"
                  placeholder="03ABCDE1234F1Z5"
                  maxLength={15}
                  value={draft.gstin}
                  onChange={(e) =>
                    setDraft({ ...draft, gstin: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, "") })
                  }
                />
                {!!draft.gstin && isValidGstin(draft.gstin) && (
                  <p className="text-xs text-muted-foreground mt-1">{gstinState(draft.gstin)}</p>
                )}
              </div>
              <div>
                <Label className="text-sm font-bold">Phone</Label>
                <Input
                  className="h-12 text-base mt-1"
                  inputMode="numeric"
                  maxLength={10}
                  value={draft.phone || ""}
                  onChange={(e) => setDraft({ ...draft, phone: e.target.value.replace(/[^0-9]/g, "").slice(0, 10) })}
                />
              </div>
              <div>
                <Label className="text-sm font-bold">Billing Address</Label>
                <Textarea
                  className="min-h-[70px] text-base mt-1"
                  value={draft.address || ""}
                  onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                />
              </div>
              <div>
                <Label className="text-sm font-bold">Site / Shipping Address</Label>
                <Textarea
                  className="min-h-[70px] text-base mt-1"
                  value={draft.shippingAddress || ""}
                  onChange={(e) => setDraft({ ...draft, shippingAddress: e.target.value })}
                />
              </div>
              <DialogFooter className="flex-row gap-2">
                <Button variant="outline" className="flex-1 h-12" onClick={() => setDraft(null)}>
                  Cancel
                </Button>
                <Button className="flex-1 h-12 font-bold" onClick={save}>
                  Save & Use
                </Button>
              </DialogFooter>
            </div>
          ) : (
            <div className="space-y-3">
              <Button className="w-full h-12 font-bold" onClick={startAdd}>
                <Plus className="mr-2 h-5 w-5" /> Add New Party
              </Button>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                <Input
                  className="h-12 pl-11 text-base"
                  placeholder="Search name, GST or phone"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              {filtered.length === 0 && (
                <p className="text-center text-muted-foreground py-8 text-sm">Koi party save nahi hai.</p>
              )}
              {filtered.map((p) => (
                <div key={p.id || p.gstin} className="rounded-xl border p-3 flex items-center gap-2">
                  <button type="button" className="flex-1 text-left min-w-0" onClick={() => pick(p)}>
                    <p className="font-bold truncate">{p.name}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {[p.gstin, p.phone].filter(Boolean).join(" · ") || "No GST"}
                    </p>
                  </button>
                  <Button variant="ghost" size="icon" className="h-11 w-11" onClick={() => setDraft(p)}>
                    <Pencil className="h-4 w-4 text-muted-foreground" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-11 w-11" onClick={() => remove(p)}>
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
