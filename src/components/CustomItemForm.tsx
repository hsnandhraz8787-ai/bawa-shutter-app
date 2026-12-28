import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Trash2, Pencil, Check, X, PackagePlus } from "lucide-react";

export interface CustomItem {
  id: string;
  name: string;
  quantity: number;
  rate: number;
  amount: number;
  gstEnabled?: boolean;
}

interface Props {
  items: CustomItem[];
  onChange: (items: CustomItem[]) => void;
}

function emptyItem(): Omit<CustomItem, "id"> {
  return { name: "", quantity: 1, rate: 0, amount: 0, gstEnabled: false };
}

export default function CustomItemForm({ items, onChange }: Props) {
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState(emptyItem());
  const [manualAmount, setManualAmount] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const autoAmount = draft.quantity * draft.rate;

  const handleAdd = () => {
    if (!draft.name.trim()) return;
    const item: CustomItem = {
      id: editingId ?? crypto.randomUUID(),
      name: draft.name.trim(),
      quantity: draft.quantity,
      rate: draft.rate,
      amount: manualAmount ? draft.amount : autoAmount,
      gstEnabled: draft.gstEnabled,
    };
    if (editingId) onChange(items.map((i) => (i.id === editingId ? item : i)));
    else onChange([...items, item]);
    resetForm();
  };

  const resetForm = () => {
    setDraft(emptyItem());
    setManualAmount(false);
    setEditingId(null);
    setShowForm(false);
  };

  const startEdit = (item: CustomItem) => {
    setDraft({ name: item.name, quantity: item.quantity, rate: item.rate, amount: item.amount, gstEnabled: !!item.gstEnabled });
    setManualAmount(item.amount !== item.quantity * item.rate);
    setEditingId(item.id);
    setShowForm(true);
  };

  const removeItem = (id: string) => onChange(items.filter((i) => i.id !== id));

  const customTotal = items.reduce((t, i) => t + i.amount, 0);

  return (
    <div className="space-y-3">
      {items.length > 0 && (
        <div className="rounded-2xl border bg-card p-4 space-y-2">
          <h3 className="text-base font-extrabold text-primary">Additional Items</h3>
          {items.map((item) => (
            <div key={item.id} className="flex items-center justify-between py-2 border-b last:border-0">
              <div className="flex-1 min-w-0">
                <p className="text-base font-semibold truncate">
                  {item.name}
                  {item.gstEnabled && <span className="ml-2 text-[10px] font-bold uppercase text-primary">+GST 18%</span>}
                </p>
                <p className="text-sm text-muted-foreground">
                  {item.quantity} × ₹{item.rate.toLocaleString("en-IN")} = ₹{item.amount.toLocaleString("en-IN")}
                </p>
              </div>
              <div className="flex gap-1 shrink-0">
                <Button variant="ghost" size="icon" className="h-11 w-11" onClick={() => startEdit(item)}>
                  <Pencil className="h-5 w-5 text-muted-foreground" />
                </Button>
                <Button variant="ghost" size="icon" className="h-11 w-11" onClick={() => removeItem(item.id)}>
                  <Trash2 className="h-5 w-5 text-destructive" />
                </Button>
              </div>
            </div>
          ))}
          <p className="text-base font-extrabold text-right pt-1">
            Items Total: ₹{customTotal.toLocaleString("en-IN")}
          </p>
        </div>
      )}

      {showForm && (
        <div className="rounded-2xl border bg-card p-4 space-y-4">
          <h3 className="text-base font-extrabold text-primary">
            {editingId ? "Edit Item" : "Add Custom Item"}
          </h3>
          <div>
            <Label className="text-base font-bold">Item Name</Label>
            <Input
              placeholder="e.g. Gate, Grill, Repair Work"
              className="h-14 text-lg mt-1.5"
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </div>
          {/* Quantity */}
          <div>
            <Label className="text-base font-bold">Quantity</Label>
            <Input
              type="number"
              inputMode="numeric"
              className="h-14 text-lg mt-1.5"
              value={draft.quantity || ""}
              onChange={(e) => setDraft({ ...draft, quantity: +e.target.value })}
            />
          </div>
          {/* Rate */}
          <div>
            <Label className="text-base font-bold">Rate (₹)</Label>
            <Input
              type="number"
              inputMode="numeric"
              className="h-14 text-lg mt-1.5"
              value={draft.rate || ""}
              onChange={(e) => setDraft({ ...draft, rate: +e.target.value })}
            />
          </div>
          {/* Amount */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <Label className="text-base font-bold">Amount (₹)</Label>
              <label className="flex items-center gap-2 cursor-pointer">
                <span className="text-sm text-muted-foreground">Manual</span>
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-input accent-primary"
                  checked={manualAmount}
                  onChange={(e) => {
                    setManualAmount(e.target.checked);
                    if (!e.target.checked) setDraft({ ...draft, amount: autoAmount });
                  }}
                />
              </label>
            </div>
            <Input
              type="number"
              inputMode="numeric"
              className="h-14 text-lg"
              value={manualAmount ? (draft.amount || "") : autoAmount || ""}
              disabled={!manualAmount}
              onChange={(e) => setDraft({ ...draft, amount: +e.target.value })}
            />
            {!manualAmount && (
              <p className="text-xs text-muted-foreground mt-1">Auto: Qty × Rate</p>
            )}
          </div>
          <label className="flex items-center gap-3 cursor-pointer p-3 rounded-xl bg-muted">
            <input
              type="checkbox"
              className="h-5 w-5 rounded border-input accent-primary"
              checked={!!draft.gstEnabled}
              onChange={(e) => setDraft({ ...draft, gstEnabled: e.target.checked })}
            />
            <span className="text-base font-semibold">Add GST 18% on this item</span>
          </label>
          <div className="space-y-2">
            <Button className="w-full h-14 text-base font-bold" onClick={handleAdd} disabled={!draft.name.trim()}>
              <Check className="mr-2 h-5 w-5" />
              {editingId ? "Update Item" : "Add Item"}
            </Button>
            <Button variant="outline" className="w-full h-14 text-base font-semibold" onClick={resetForm}>
              <X className="mr-2 h-5 w-5" /> Cancel
            </Button>
          </div>
        </div>
      )}

      {!showForm && (
        <Button
          className="w-full h-14 text-base font-bold"
          variant="outline"
          onClick={() => { setEditingId(null); setDraft(emptyItem()); setShowForm(true); }}
        >
          <PackagePlus className="mr-2 h-5 w-5" /> Add Custom Item
        </Button>
      )}
    </div>
  );
}
