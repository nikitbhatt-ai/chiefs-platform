import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Users, Building2, TrendingUp, Plus, ChevronRight, Phone, Mail, Car, Search, Loader2, Zap, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import NotesPanel from "@/components/NotesPanel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { useToast } from "@/hooks/use-toast";
import type { Customer, Deal } from "@shared/schema";

const dealStages = [
  { value: "prospect", label: "Prospect", color: "bg-zinc-500/15 text-zinc-400" },
  { value: "quote_sent", label: "Quote Sent", color: "bg-blue-500/15 text-blue-400" },
  { value: "po_received", label: "PO Received", color: "bg-amber-500/15 text-amber-400" },
  { value: "in_production", label: "In Production", color: "bg-violet-500/15 text-violet-400" },
  { value: "delivered", label: "Delivered", color: "bg-emerald-500/15 text-emerald-400" },
  { value: "lost", label: "Lost", color: "bg-red-500/15 text-red-400" },
];

const typeColors: Record<string, string> = {
  government: "bg-blue-500/15 text-blue-400",
  commercial: "bg-amber-500/15 text-amber-400",
  retail: "bg-zinc-500/15 text-zinc-400",
};

export default function CRM() {
  const [tab, setTab] = useState<"customers" | "deals">("customers");
  const [search, setSearch] = useState("");
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [showNewDeal, setShowNewDeal] = useState(false);
  const [notesCustomer, setNotesCustomer] = useState<Customer | null>(null);
  const { toast } = useToast();

  const { data: customers = [], isLoading: custLoading } = useQuery<Customer[]>({
    queryKey: ["/api/customers"],
    queryFn: () => apiRequest("GET", "/api/customers").then(r => r.json()),
  });

  const { data: deals = [], isLoading: dealLoading } = useQuery<Deal[]>({
    queryKey: ["/api/deals"],
    queryFn: () => apiRequest("GET", "/api/deals").then(r => r.json()),
  });

  const createCustomerMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/customers", data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/customers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setShowNewCustomer(false);
      toast({ title: "Customer created" });
    },
  });

  const createDealMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/deals", data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/deals"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setShowNewDeal(false);
      toast({ title: "Deal created" });
    },
  });

  const updateDealMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiRequest("PATCH", `/api/deals/${id}`, data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/deals"] });
    },
  });

  const filteredCustomers = customers.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    (c.email || "").toLowerCase().includes(search.toLowerCase())
  );

  const filteredDeals = deals.filter(d => {
    const c = customers.find(cu => cu.id === d.customerId);
    return (
      (d.vehicleMake || "").toLowerCase().includes(search.toLowerCase()) ||
      (d.vehicleModel || "").toLowerCase().includes(search.toLowerCase()) ||
      (c?.name || "").toLowerCase().includes(search.toLowerCase()) ||
      (d.vin || "").toLowerCase().includes(search.toLowerCase())
    );
  });

  // Pipeline counts
  const pipelineByStage = dealStages.map(s => ({
    ...s,
    count: deals.filter(d => d.stage === s.value).length,
  }));

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-display font-bold text-white">CRM</h1>
          <p className="text-xs text-zinc-500 font-body mt-0.5">Customers, Contacts & Deal Pipeline</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" className="border-white/10 text-zinc-300 hover:text-white hover:bg-white/10 font-body text-xs" onClick={() => setShowNewDeal(true)} data-testid="button-new-deal">
            <Plus size={14} className="mr-1.5" /> New Deal
          </Button>
          <Button size="sm" className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold" onClick={() => setShowNewCustomer(true)} data-testid="button-new-customer">
            <Plus size={14} className="mr-1.5" /> New Customer
          </Button>
        </div>
      </div>

      {/* Pipeline Overview */}
      <div className="grid grid-cols-6 gap-2">
        {pipelineByStage.map(s => (
          <div key={s.value} className="bg-[#161624] border border-white/5 rounded-lg p-3 text-center">
            <div className="text-2xl font-bold font-display text-white">{s.count}</div>
            <div className="text-xs font-body mt-0.5">
              <span className={`badge-status ${s.color}`}>{s.label}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs + Search */}
      <div className="flex items-center justify-between">
        <div className="flex gap-1 bg-white/5 rounded-lg p-1">
          <button
            className={`px-4 py-1.5 rounded-md text-xs font-semibold font-body transition-colors ${tab === "customers" ? "bg-amber-500 text-black" : "text-zinc-400 hover:text-white"}`}
            onClick={() => setTab("customers")}
            data-testid="tab-customers"
          >
            <Users size={12} className="inline mr-1.5" />
            Customers ({customers.length})
          </button>
          <button
            className={`px-4 py-1.5 rounded-md text-xs font-semibold font-body transition-colors ${tab === "deals" ? "bg-amber-500 text-black" : "text-zinc-400 hover:text-white"}`}
            onClick={() => setTab("deals")}
            data-testid="tab-deals"
          >
            <TrendingUp size={12} className="inline mr-1.5" />
            Deals ({deals.length})
          </button>
        </div>
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            className="pl-8 pr-3 py-2 bg-white/5 border border-white/10 rounded-lg text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50 font-body w-56"
            placeholder={tab === "customers" ? "Search customers..." : "Search deals..."}
            value={search}
            onChange={e => setSearch(e.target.value)}
            data-testid="input-search"
          />
        </div>
      </div>

      {/* Customers Table */}
      {tab === "customers" && (
        <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5">
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Customer</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Type</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Contact</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Deals</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Tax Exempt</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body"></th>
              </tr>
            </thead>
            <tbody>
              {custLoading ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-zinc-600 text-sm font-body">Loading...</td></tr>
              ) : filteredCustomers.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-zinc-600 text-sm font-body">No customers found</td></tr>
              ) : filteredCustomers.map(c => (
                <tr key={c.id} className="border-b border-white/5 hover:bg-white/3 transition-colors" data-testid={`customer-row-${c.id}`}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-md bg-white/5 flex items-center justify-center flex-shrink-0">
                        <Building2 size={14} className="text-zinc-500" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-white font-display">{c.name}</div>
                        {c.address && <div className="text-xs text-zinc-600 font-body">{c.address}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge-status ${typeColors[c.type] || "bg-zinc-500/15 text-zinc-400"}`}>
                      {c.type}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="space-y-0.5">
                      {c.email && <div className="flex items-center gap-1.5 text-xs text-zinc-500 font-body"><Mail size={11} />{c.email}</div>}
                      {c.phone && <div className="flex items-center gap-1.5 text-xs text-zinc-500 font-body"><Phone size={11} />{c.phone}</div>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-zinc-400 text-sm font-body">
                    {deals.filter(d => d.customerId === c.id).length}
                  </td>
                  <td className="px-4 py-3">
                    {c.taxExempt ? (
                      <span className="badge-status bg-emerald-500/15 text-emerald-400">Yes</span>
                    ) : (
                      <span className="text-zinc-600 text-xs font-body">No</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <button onClick={() => setNotesCustomer(c)} className="flex items-center gap-1 text-xs text-zinc-500 hover:text-amber-400 transition-colors font-body" data-testid={`button-notes-customer-${c.id}`}>
                      <MessageSquare size={12} /> Notes
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Deals Table */}
      {tab === "deals" && (
        <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5">
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Deal</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Customer</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Vehicle</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Sales Rep</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Stage</th>
              </tr>
            </thead>
            <tbody>
              {dealLoading ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-zinc-600 text-sm font-body">Loading...</td></tr>
              ) : filteredDeals.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-8 text-center text-zinc-600 text-sm font-body">No deals found</td></tr>
              ) : filteredDeals.map(deal => {
                const customer = customers.find(c => c.id === deal.customerId);
                const stage = dealStages.find(s => s.value === deal.stage);
                return (
                  <tr key={deal.id} className="border-b border-white/5 hover:bg-white/3 transition-colors" data-testid={`deal-row-${deal.id}`}>
                    <td className="px-4 py-3">
                      <div className="text-sm font-semibold text-amber-400 font-display">Deal #{deal.id}</div>
                      {deal.vin && <div className="text-xs text-zinc-600 font-body">VIN: {deal.vin}</div>}
                    </td>
                    <td className="px-4 py-3 text-sm text-white font-body">{customer?.name || "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 text-sm text-zinc-300 font-body">
                        <Car size={13} className="text-zinc-500" />
                        {[deal.vehicleYear, deal.vehicleMake, deal.vehicleModel].filter(Boolean).join(" ") || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-400 font-body">{deal.salesRep || "—"}</td>
                    <td className="px-4 py-3">
                      <Select
                        value={deal.stage}
                        onValueChange={val => updateDealMutation.mutate({ id: deal.id, data: { stage: val } })}
                      >
                        <SelectTrigger className="w-36 h-7 text-xs border-white/10 bg-white/5 font-body">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {dealStages.map(s => (
                            <SelectItem key={s.value} value={s.value} className="text-xs font-body">{s.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Customer Notes Dialog */}
      {notesCustomer && (
        <Dialog open onOpenChange={() => setNotesCustomer(null)}>
          <DialogContent className="bg-[#161624] border-white/10 text-white max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-display text-base font-bold">Notes — {notesCustomer.name}</DialogTitle>
            </DialogHeader>
            <NotesPanel entityType="customer" entityId={notesCustomer.id} />
          </DialogContent>
        </Dialog>
      )}

      {/* New Customer Dialog */}
      <NewCustomerDialog
        open={showNewCustomer}
        onClose={() => setShowNewCustomer(false)}
        onSubmit={data => createCustomerMutation.mutate(data)}
        isPending={createCustomerMutation.isPending}
      />

      {/* New Deal Dialog */}
      <NewDealDialog
        open={showNewDeal}
        onClose={() => setShowNewDeal(false)}
        onSubmit={data => createDealMutation.mutate(data)}
        isPending={createDealMutation.isPending}
        customers={customers}
      />
    </div>
  );
}

function NewCustomerDialog({ open, onClose, onSubmit, isPending }: any) {
  const { register, handleSubmit, reset, setValue } = useForm();
  return (
    <Dialog open={open} onOpenChange={v => { if (!v) { reset(); onClose(); } }}>
      <DialogContent className="bg-[#161624] border border-white/10 text-white max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">New Customer</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(d => onSubmit(d))} className="space-y-3">
          <div>
            <Label className="text-xs text-zinc-400 font-body">Company Name *</Label>
            <Input {...register("name", { required: true })} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" data-testid="input-customer-name" />
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Type</Label>
            <Select onValueChange={v => setValue("type", v)} defaultValue="commercial">
              <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="government">Government</SelectItem>
                <SelectItem value="commercial">Commercial</SelectItem>
                <SelectItem value="retail">Retail</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Email</Label>
              <Input {...register("email")} type="email" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Phone</Label>
              <Input {...register("phone")} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Address</Label>
            <Input {...register("address")} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" className="text-zinc-400 font-body text-sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={isPending} className="bg-amber-500 text-black hover:bg-amber-400 font-body text-sm font-semibold" data-testid="button-submit-customer">
              {isPending ? "Creating..." : "Create Customer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function NewDealDialog({ open, onClose, onSubmit, isPending, customers }: any) {
  const { register, handleSubmit, reset, setValue, watch } = useForm();
  const { toast } = useToast();
  const vinValue = watch("vin", "");

  const vinDecodeMutation = useMutation({
    mutationFn: (v: string) =>
      apiRequest("GET", `/api/vin/decode/${v}`).then(r => r.json()),
    onSuccess: (data: any) => {
      if (data.year) setValue("vehicleYear", data.year);
      if (data.make) setValue("vehicleMake", data.make);
      if (data.model) setValue("vehicleModel", data.model);
      toast({ title: "VIN Decoded", description: `${data.year} ${data.make} ${data.model}` });
    },
    onError: () => {
      toast({ title: "Decode failed", description: "Check VIN and try again", variant: "destructive" });
    },
  });

  function handleVinDecode() {
    const cleaned = vinValue.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (cleaned.length !== 17) {
      toast({ title: "Invalid VIN", description: "VIN must be 17 characters", variant: "destructive" });
      return;
    }
    vinDecodeMutation.mutate(cleaned);
  }

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) { reset(); onClose(); } }}>
      <DialogContent className="bg-[#161624] border border-white/10 text-white max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">New Deal</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(d => onSubmit({ ...d, customerId: Number(d.customerId) }))} className="space-y-3">
          <div>
            <Label className="text-xs text-zinc-400 font-body">Customer *</Label>
            <Select onValueChange={v => setValue("customerId", v)}>
              <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm">
                <SelectValue placeholder="Select customer" />
              </SelectTrigger>
              <SelectContent>
                {customers.map((c: Customer) => (
                  <SelectItem key={c.id} value={String(c.id)} className="font-body text-sm">{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">VIN</Label>
            <div className="flex gap-2 mt-1">
              <Input
                {...register("vin")}
                placeholder="Enter 17-char VIN to auto-fill"
                className="bg-white/5 border-white/10 text-white font-mono text-sm tracking-wider flex-1"
                data-testid="input-deal-vin"
              />
              <Button
                type="button"
                size="sm"
                onClick={handleVinDecode}
                disabled={vinDecodeMutation.isPending || vinValue.replace(/[^A-Za-z0-9]/g, "").length !== 17}
                className="bg-violet-500/20 text-violet-300 border border-violet-500/30 hover:bg-violet-500/30 font-body text-xs h-9 px-3"
                data-testid="button-decode-deal-vin"
              >
                {vinDecodeMutation.isPending ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <><Zap size={12} className="mr-1" /> Decode</>
                )}
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Year</Label>
              <Input {...register("vehicleYear")} placeholder="2025" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Make</Label>
              <Input {...register("vehicleMake")} placeholder="Ford" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Model</Label>
              <Input {...register("vehicleModel")} placeholder="F-150" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Sales Rep</Label>
            <Input {...register("salesRep")} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" className="text-zinc-400 font-body text-sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={isPending} className="bg-amber-500 text-black hover:bg-amber-400 font-body text-sm font-semibold" data-testid="button-submit-deal">
              {isPending ? "Creating..." : "Create Deal"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
