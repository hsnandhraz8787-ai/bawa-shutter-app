import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCloudRefresh } from "@/hooks/use-cloud-refresh";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import { ArrowLeft, Search, Share2, Trash2, Plus, IndianRupee, BellRing, CalendarDays, UserPlus } from "lucide-react";
import {
  ConfirmedOrder, OrderStatus, loadOrders, saveOrder, deleteOrder,
  totalReceived, balanceOf, inr, orderText, ORDER_DELETE_CODE,
  fittingReminders, fittingLabel, daysToFitting, nextOrderNo,
} from "@/lib/orders";
import { COMPANY } from "@/lib/constants";
import { parseMoney } from "@/lib/utils";
import logo from "@/assets/logo.png";

const STATUS_LABEL: Record<OrderStatus, string> = {
  confirmed: "Order Confirm",
  in_progress: "Banana Shuru",
  completed: "Complete",
};

export default function BalanceSheetPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState<ConfirmedOrder[]>(() => loadOrders());
  const [query, setQuery] = useState("");
  const [payFor, setPayFor] = useState<ConfirmedOrder | null>(null);
  const [payAmt, setPayAmt] = useState("");
  const [payNote, setPayNote] = useState("");
  const [delId, setDelId] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const [nName, setNName] = useState("");
  const [nPhone, setNPhone] = useState("");
  const [nTotal, setNTotal] = useState("");
  const [nRecv, setNRecv] = useState("");
  const [nNote, setNNote] = useState("");

  const addManual = () => {
    const total = parseMoney(nTotal);
    const recv = Math.max(0, parseMoney(nRecv));
    if (!nName.trim()) { toast.error("Customer ka naam likho"); return; }
    if (total <= 0) { toast.error("Total amount likho"); return; }
    const now = new Date().toISOString();
    saveOrder({
      id: crypto.randomUUID(),
      orderNo: nextOrderNo(),
      customerName: nName.trim(),
      customerPhone: nPhone.trim() || undefined,
      totalAmount: total,
      payments: recv > 0 ? [{ id: crypto.randomUUID(), amount: recv, date: now, note: nNote || "Received" }] : [],
      status: "confirmed",
      createdAt: now,
      updatedAt: now,
    });
    setNewOpen(false);
    setNName(""); setNPhone(""); setNTotal(""); setNRecv(""); setNNote("");
    setOrders(loadOrders());
    toast.success("Entry add ho gayi");
  };

  const refresh = () => setOrders(loadOrders());
  useCloudRefresh(refresh);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter((o) =>
      (o.customerName || "").toLowerCase().includes(q) ||
      (o.orderNo || "").toLowerCase().includes(q) ||
      (o.quotationNo || "").toLowerCase().includes(q) ||
      (o.customerPhone || "").includes(q)
    );
  }, [orders, query]);

  const totals = useMemo(() => {
    const total = filtered.reduce((t, o) => t + o.totalAmount, 0);
    const received = filtered.reduce((t, o) => t + totalReceived(o), 0);
    const balance = filtered.reduce((t, o) => t + balanceOf(o), 0);
    return { total, received, balance };
  }, [filtered]);

  const reminders = useMemo(() => fittingReminders(orders, 3), [orders]);

  const setFittingDate = (o: ConfirmedOrder, date: string) => {
    saveOrder({ ...o, fittingDate: date || undefined });
    refresh();
  };


  const addPayment = () => {
    const amt = parseMoney(payAmt);
    if (!payFor || amt <= 0) { toast.error("Amount likho"); return; }
    const updated: ConfirmedOrder = {
      ...payFor,
      payments: [...payFor.payments, { id: crypto.randomUUID(), amount: amt, date: new Date().toISOString(), note: payNote || undefined }],
    };
    saveOrder(updated);
    refresh();
    setPayFor(null); setPayAmt(""); setPayNote("");
    toast.success("Payment add ho gayi");
  };

  const cycleStatus = (o: ConfirmedOrder) => {
    const order: OrderStatus[] = ["confirmed", "in_progress", "completed"];
    const next = order[(order.indexOf(o.status) + 1) % order.length];
    saveOrder({ ...o, status: next });
    refresh();
  };

  const confirmDelete = () => {
    if (code !== ORDER_DELETE_CODE) { toast.error("Galat code"); return; }
    if (delId) { deleteOrder(delId); refresh(); toast.success("Deleted"); }
    setDelId(null); setCode("");
  };

  const share = (o: ConfirmedOrder) => {
    const phone = o.customerPhone && o.customerPhone.length === 10 ? `91${o.customerPhone}` : "";
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(orderText(o))}`, "_blank");
  };

  return (
    <div className="min-h-screen bg-background pb-20">
      <div className="bg-primary text-primary-foreground px-4 py-3 flex items-center gap-3 sticky top-0 z-10">
        <Button variant="ghost" size="icon" className="text-primary-foreground h-11 w-11" onClick={() => navigate("/")}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <img src={logo} alt={COMPANY.name} className="h-10 w-10 rounded-lg object-contain bg-white/10" />
        <h1 className="text-lg font-extrabold leading-tight">Balance Sheet (Confirmed Orders)</h1>
      </div>

      <div className="w-full max-w-lg md:max-w-3xl lg:max-w-5xl mx-auto px-4 mt-4 space-y-4">
        <div className="rounded-2xl border bg-card p-4 grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-[11px] text-muted-foreground font-semibold">Total</p>
            <p className="text-sm font-extrabold">{inr(totals.total)}</p>
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground font-semibold">Received</p>
            <p className="text-sm font-extrabold text-[hsl(142,70%,32%)]">{inr(totals.received)}</p>
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground font-semibold">Balance</p>
            <p className="text-sm font-extrabold text-destructive">{inr(totals.balance)}</p>
          </div>
        </div>

        {reminders.length > 0 && (
          <div className="rounded-2xl border-2 border-destructive/40 bg-destructive/5 p-4 space-y-2">
            <p className="flex items-center gap-2 text-sm font-extrabold text-destructive">
              <BellRing className="h-4 w-4" /> Fitting Reminder ({reminders.length})
            </p>
            {reminders.map((o) => (
              <p key={o.id} className="text-xs font-semibold">
                {o.customerName} — {new Date(`${o.fittingDate}T00:00:00`).toLocaleDateString("en-IN")}
                <span className={`ml-1 ${(daysToFitting(o) ?? 0) < 0 ? "text-destructive" : "text-muted-foreground"}`}>
                  ({fittingLabel(o)})
                </span>
              </p>
            ))}
          </div>
        )}

        <Button className="w-full h-12 font-bold" onClick={() => setNewOpen(true)}>
          <UserPlus className="mr-2 h-4 w-4" /> Naya Customer Entry (Payment Pending)
        </Button>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input className="h-12 text-base pl-9" placeholder="Search name / order no / quotation no…"
            value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>

        {filtered.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-8">
            Abhi koi confirm order nahi. Quotation page par "Order Confirm" dabane par yahan aayega.
          </p>
        )}

        {filtered.map((o) => {
          const rec = totalReceived(o);
          const bal = balanceOf(o);
          return (
            <div key={o.id} className="rounded-2xl border bg-card p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex-1">
                  <p className="font-bold text-sm">
                    <span className="text-primary">{o.orderNo}</span> · {o.customerName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {o.quotationNo ? `${o.quotationNo} • ` : ""}{new Date(o.createdAt).toLocaleDateString("en-IN")}
                  </p>
                  {o.siteAddress && <p className="text-xs text-muted-foreground">{o.siteAddress}</p>}
                </div>
                <Button variant="ghost" size="icon" className="h-10 w-10" onClick={() => share(o)}>
                  <Share2 className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-10 w-10" onClick={() => { setDelId(o.id); setCode(""); }}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>

              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl bg-muted p-2">
                  <p className="text-[11px] text-muted-foreground font-semibold">Total</p>
                  <p className="text-sm font-bold">{inr(o.totalAmount)}</p>
                </div>
                <div className="rounded-xl bg-muted p-2">
                  <p className="text-[11px] text-muted-foreground font-semibold">Received</p>
                  <p className="text-sm font-bold text-[hsl(142,70%,32%)]">{inr(rec)}</p>
                </div>
                <div className="rounded-xl bg-muted p-2">
                  <p className="text-[11px] text-muted-foreground font-semibold">Balance</p>
                  <p className="text-sm font-bold text-destructive">{inr(bal)}</p>
                </div>
              </div>

              {!!o.payments.length && (
                <div className="space-y-1">
                  {o.payments.map((p, i) => (
                    <p key={p.id} className="text-xs text-muted-foreground">
                      {i + 1}. {inr(p.amount)} • {new Date(p.date).toLocaleDateString("en-IN")}
                      {p.note ? ` • ${p.note}` : ""}
                    </p>
                  ))}
                </div>
              )}

              <div className="space-y-1">
                <Label className="text-xs font-bold flex items-center gap-1">
                  <CalendarDays className="h-3.5 w-3.5" /> Fitting Date (3 din pehle reminder)
                </Label>
                <Input type="date" className="h-12 text-base"
                  value={o.fittingDate || ""} onChange={(e) => setFittingDate(o, e.target.value)} />
                {o.fittingDate && (
                  <p className="text-xs font-semibold text-muted-foreground">{fittingLabel(o)}</p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button className="h-12 font-bold" onClick={() => { setPayFor(o); setPayAmt(""); setPayNote(""); }}>
                  <Plus className="mr-1 h-4 w-4" /> Payment
                </Button>
                <Button variant="outline" className="h-12 font-bold" onClick={() => cycleStatus(o)}>
                  {STATUS_LABEL[o.status]}
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Naya Entry — Payment Pending</DialogTitle></DialogHeader>
          <Label className="text-sm font-bold">Customer Name</Label>
          <Input className="h-12 text-base" placeholder="e.g. Ramesh Kumar" value={nName} onChange={(e) => setNName(e.target.value)} />
          <Label className="text-sm font-bold">Phone (optional)</Label>
          <Input className="h-12 text-base" inputMode="numeric" placeholder="10 digit" value={nPhone} onChange={(e) => setNPhone(e.target.value.replace(/\D/g, "").slice(0, 10))} />
          <Label className="text-sm font-bold">Total Lene Hain (₹)</Label>
          <Input className="h-12 text-base" inputMode="decimal" placeholder="e.g. 80000" value={nTotal} onChange={(e) => setNTotal(e.target.value)} />
          <Label className="text-sm font-bold">Ab Tak Aaye (₹)</Label>
          <Input className="h-12 text-base" inputMode="decimal" placeholder="e.g. 20000" value={nRecv} onChange={(e) => setNRecv(e.target.value)} />
          <Label className="text-sm font-bold">Note (optional)</Label>
          <Input className="h-12 text-base" placeholder="e.g. Cash / UPI" value={nNote} onChange={(e) => setNNote(e.target.value)} />
          <DialogFooter>
            <Button className="h-12 font-bold" onClick={addManual}>Add</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!payFor} onOpenChange={(open) => { if (!open) setPayFor(null); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Payment Received</DialogTitle></DialogHeader>
          <Label className="text-sm font-bold">Amount (₹)</Label>
          <Input className="h-12 text-base" inputMode="decimal" placeholder="e.g. 25000"
            value={payAmt} onChange={(e) => setPayAmt(e.target.value)} />
          <Label className="text-sm font-bold">Note (optional)</Label>
          <Input className="h-12 text-base" placeholder="e.g. Advance / UPI / Cash"
            value={payNote} onChange={(e) => setPayNote(e.target.value)} />
          <DialogFooter>
            <Button className="h-12 font-bold" onClick={addPayment}>
              <IndianRupee className="mr-1 h-4 w-4" /> Add
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!delId} onOpenChange={(o) => { if (!o) { setDelId(null); setCode(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Order — Code Daalo</DialogTitle></DialogHeader>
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
