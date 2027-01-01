import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useCloudRefresh } from "@/hooks/use-cloud-refresh";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ChevronRight,
  MessageCircle,
  Phone,
  Search,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  buildCrmCustomers,
  makeCustomerKey,
  type CustomerProfile,
} from "@/lib/crm";
import { gstinState, isValidGstin, upsertParty, type Party } from "@/lib/billing";
import { inr } from "@/lib/orders";
import { formatDateIN } from "@/lib/utils";

type FilterId = "all" | "due" | "active" | "quoted" | "gst";

const FILTERS: { id: FilterId; label: string }[] = [
  { id: "all", label: "All" },
  { id: "due", label: "Payment Due" },
  { id: "active", label: "Active Orders" },
  { id: "quoted", label: "Quoted" },
  { id: "gst", label: "With GST" },
];

const emptyParty = (): Party => ({
  name: "",
  phone: "",
  gstin: "",
  address: "",
  shippingAddress: "",
  state: "Punjab",
});

export default function CustomersPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [customers, setCustomers] = useState<CustomerProfile[]>(() => buildCrmCustomers());
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterId>(() => {
    const f = searchParams.get("filter");
    return FILTERS.some((x) => x.id === f) ? (f as FilterId) : "all";
  });
  const [addOpen, setAddOpen] = useState(false);
  const [draft, setDraft] = useState<Party>(emptyParty);

  useCloudRefresh(() => setCustomers(buildCrmCustomers()));

  useEffect(() => {
    const f = searchParams.get("filter");
    if (f && FILTERS.some((x) => x.id === f)) {
      setFilter(f as FilterId);
    }
    if (searchParams.get("add") === "1") {
      setDraft(emptyParty());
      setAddOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete("add");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (filter === "due" && c.totalBalance <= 0) return false;
      if (filter === "active" && c.activeOrdersCount <= 0) return false;
      if (filter === "quoted" && c.quotations.length <= 0) return false;
      if (filter === "gst" && !c.gstin) return false;
      if (!q) return true;
      return [c.name, c.phone, c.gstin, c.address, c.shippingAddress].some(
        (v) => v && v.toLowerCase().includes(q),
      );
    });
  }, [customers, query, filter]);

  const counts = useMemo(
    () => ({
      all: customers.length,
      due: customers.filter((c) => c.totalBalance > 0).length,
      active: customers.filter((c) => c.activeOrdersCount > 0).length,
      quoted: customers.filter((c) => c.quotations.length > 0).length,
      gst: customers.filter((c) => !!c.gstin).length,
    }),
    [customers],
  );

  const handleSaveCustomer = () => {
    if (!draft.name.trim()) {
      toast.error("Customer ka naam daalo");
      return;
    }
    const cleanGstin = draft.gstin.trim().toUpperCase();
    if (cleanGstin && !isValidGstin(cleanGstin)) {
      toast.error("GSTIN format sahi nahi hai (15 characters)");
      return;
    }
    const saved = upsertParty({
      ...draft,
      gstin: cleanGstin,
      state: draft.state || gstinState(cleanGstin) || "Punjab",
    });
    const updated = buildCrmCustomers();
    setCustomers(updated);
    setAddOpen(false);
    setDraft(emptyParty());
    toast.success(`${saved.name} add ho gaya`);
    const targetKey = makeCustomerKey(saved);
    const found = updated.find(
      (c) => c.key === targetKey || (saved.name && c.name.toLowerCase() === saved.name.toLowerCase()),
    );
    if (found) navigate(`/customers/${encodeURIComponent(found.key)}`);
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-20 bg-primary text-primary-foreground shadow-sm">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Users className="h-5 w-5 shrink-0" />
            <div className="min-w-0">
              <h1 className="text-lg font-extrabold leading-tight truncate">Customers (CRM)</h1>
              <p className="text-[11px] opacity-85">
                {customers.length} customers · {counts.due} payment due
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            className="h-10 font-bold shrink-0"
            onClick={() => {
              setDraft(emptyParty());
              setAddOpen(true);
            }}
          >
            <UserPlus className="mr-1.5 h-4 w-4" /> Add
          </Button>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-4 space-y-4">
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            id="customers-search"
            className="h-12 pl-10 pr-10 text-base rounded-2xl bg-card shadow-sm"
            placeholder="Search name, phone, GSTIN or address…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              onClick={() => setQuery("")}
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Filter Chips */}
        <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`shrink-0 h-9 px-3.5 rounded-full text-xs font-bold border transition-colors ${
                filter === f.id
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-foreground/80 border-border hover:bg-muted"
              }`}
            >
              {f.label} ({counts[f.id]})
            </button>
          ))}
        </div>

        {/* Customer List */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl border bg-card py-12 px-4 text-center space-y-2">
            <Users className="h-8 w-8 mx-auto text-muted-foreground" />
            <p className="text-sm font-semibold text-muted-foreground">Koi customer nahi mila.</p>
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {filtered.map((c) => {
              const quoteCount = c.quotations.length;
              const billCount = c.bills.length;
              const orderCount = c.orders.length;
              return (
                <div
                  key={c.key}
                  className="rounded-2xl border bg-card p-4 shadow-sm hover:shadow-md transition-shadow space-y-3"
                >
                  <button
                    type="button"
                    className="w-full text-left flex items-start justify-between gap-2"
                    onClick={() => navigate(`/customers/${encodeURIComponent(c.key)}`)}
                  >
                    <div className="min-w-0">
                      <p className="text-base font-extrabold truncate">{c.name}</p>
                      <p className="text-xs text-muted-foreground truncate mt-0.5">
                        {[c.phone, c.gstin].filter(Boolean).join(" · ") || c.address || "No phone / GST"}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      {c.totalBalance > 0 ? (
                        <span className="inline-block rounded-full bg-destructive/10 text-destructive px-2.5 py-0.5 text-xs font-extrabold tabular-nums">
                          Due {inr(c.totalBalance)}
                        </span>
                      ) : orderCount > 0 ? (
                        <span className="inline-block rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-2.5 py-0.5 text-xs font-bold">
                          Settled
                        </span>
                      ) : (
                        <ChevronRight className="h-5 w-5 text-muted-foreground" />
                      )}
                      {c.lastActivityAt && (
                        <p className="text-[10px] text-muted-foreground mt-1">{formatDateIN(c.lastActivityAt)}</p>
                      )}
                    </div>
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/70">
                    <button
                      type="button"
                      onClick={() => navigate(`/customers/${encodeURIComponent(c.key)}`)}
                      className="text-xs font-semibold text-muted-foreground truncate"
                    >
                      {quoteCount} Quote{quoteCount === 1 ? "" : "s"} · {billCount} Bill{billCount === 1 ? "" : "s"} ·{" "}
                      {orderCount} Order{orderCount === 1 ? "" : "s"}
                    </button>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {c.phone && (
                        <>
                          <Button asChild size="icon" variant="outline" className="h-9 w-9">
                            <a href={`tel:+91${c.phone}`} aria-label={`Call ${c.name}`}>
                              <Phone className="h-4 w-4 text-primary" />
                            </a>
                          </Button>
                          <Button asChild size="icon" variant="outline" className="h-9 w-9">
                            <a
                              href={`https://wa.me/91${c.phone}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`WhatsApp ${c.name}`}
                            >
                              <MessageCircle className="h-4 w-4 text-emerald-600" />
                            </a>
                          </Button>
                        </>
                      )}
                      <Button
                        size="sm"
                        variant="secondary"
                        className="h-9 font-bold text-xs px-3"
                        onClick={() => navigate(`/customers/${encodeURIComponent(c.key)}`)}
                      >
                        Open
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="max-w-[94vw] sm:max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-extrabold">Add New Customer</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-sm font-semibold">Customer / Company Name *</Label>
              <Input
                className="h-11 mt-1"
                placeholder="e.g. Sharma Traders"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </div>
            <div>
              <Label className="text-sm font-semibold">Phone (10 digits)</Label>
              <Input
                className="h-11 mt-1"
                inputMode="numeric"
                maxLength={10}
                placeholder="9876543210"
                value={draft.phone || ""}
                onChange={(e) => setDraft({ ...draft, phone: e.target.value.replace(/\D/g, "").slice(0, 10) })}
              />
            </div>
            <div>
              <Label className="text-sm font-semibold">GSTIN (optional)</Label>
              <Input
                className="h-11 mt-1 uppercase"
                maxLength={15}
                placeholder="03ABCDE1234F1Z5"
                value={draft.gstin}
                onChange={(e) =>
                  setDraft({ ...draft, gstin: e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, "") })
                }
              />
              {draft.gstin && isValidGstin(draft.gstin) && (
                <p className="text-xs text-muted-foreground mt-1">{gstinState(draft.gstin)}</p>
              )}
            </div>
            <div>
              <Label className="text-sm font-semibold">Billing Address</Label>
              <Textarea
                className="min-h-[70px] mt-1"
                value={draft.address || ""}
                onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              />
            </div>
            <div>
              <Label className="text-sm font-semibold">Site / Shipping Address</Label>
              <Textarea
                className="min-h-[60px] mt-1"
                value={draft.shippingAddress || ""}
                onChange={(e) => setDraft({ ...draft, shippingAddress: e.target.value })}
              />
            </div>
          </div>
          <DialogFooter className="flex-row gap-2 pt-2">
            <Button variant="outline" className="flex-1 h-11" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button className="flex-1 h-11 font-bold" onClick={handleSaveCustomer}>
              Save Customer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
