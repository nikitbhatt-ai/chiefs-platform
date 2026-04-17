import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Inbox, Plus, Search, Phone, Mail, Car, ArrowRightLeft, Filter,
  Loader2, Eye, ChevronRight, ExternalLink
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import type { Lead } from "@shared/schema";

const sourceConfig: Record<string, { label: string; color: string }> = {
  cargurus: { label: "CarGurus", color: "bg-emerald-500/15 text-emerald-400" },
  carsforsale: { label: "CarsForSale", color: "bg-blue-500/15 text-blue-400" },
  carscom: { label: "Cars.com", color: "bg-violet-500/15 text-violet-400" },
  autotrader: { label: "AutoTrader", color: "bg-orange-500/15 text-orange-400" },
  manual: { label: "Manual", color: "bg-zinc-500/15 text-zinc-400" },
  other: { label: "Other", color: "bg-zinc-500/15 text-zinc-400" },
};

const statusConfig: Record<string, { label: string; color: string }> = {
  new: { label: "New", color: "bg-amber-500/15 text-amber-400" },
  contacted: { label: "Contacted", color: "bg-blue-500/15 text-blue-400" },
  converted: { label: "Converted", color: "bg-emerald-500/15 text-emerald-400" },
  lost: { label: "Lost", color: "bg-red-500/15 text-red-400" },
};

export default function Leads() {
  const [search, setSearch] = useState("");
  const [filterSource, setFilterSource] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [showNewLead, setShowNewLead] = useState(false);
  const [showDetail, setShowDetail] = useState<Lead | null>(null);
  const { toast } = useToast();

  const { data: leads = [], isLoading } = useQuery<Lead[]>({
    queryKey: ["/api/leads"],
    queryFn: () => apiRequest("GET", "/api/leads").then(r => r.json()),
  });

  const createLeadMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/leads", data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      setShowNewLead(false);
      toast({ title: "Lead created" });
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) =>
      apiRequest("PATCH", `/api/leads/${id}`, { status }).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
    },
  });

  const convertMutation = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/leads/${id}/convert`).then(r => r.json()),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/leads"] });
      queryClient.invalidateQueries({ queryKey: ["/api/customers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/deals"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setShowDetail(null);
      toast({ title: "Lead converted", description: `Created customer #${data.customer.id} and deal #${data.deal.id}` });
    },
    onError: (err: any) => {
      toast({ title: "Conversion failed", description: err.message, variant: "destructive" });
    },
  });

  const filtered = leads.filter(l => {
    if (filterSource !== "all" && l.source !== filterSource) return false;
    if (filterStatus !== "all" && l.status !== filterStatus) return false;
    if (search) {
      const q = search.toLowerCase();
      const name = `${l.firstName || ""} ${l.lastName || ""}`.toLowerCase();
      const vehicle = `${l.vehicleYear || ""} ${l.vehicleMake || ""} ${l.vehicleModel || ""}`.toLowerCase();
      return name.includes(q) || (l.email || "").toLowerCase().includes(q) || vehicle.includes(q) || (l.phone || "").includes(q);
    }
    return true;
  });

  // Sort: newest first
  const sorted = [...filtered].sort((a, b) => {
    const da = new Date(a.createdAt || 0).getTime();
    const db = new Date(b.createdAt || 0).getTime();
    return db - da;
  });

  const counts = {
    total: leads.length,
    new: leads.filter(l => l.status === "new").length,
    contacted: leads.filter(l => l.status === "contacted").length,
    converted: leads.filter(l => l.status === "converted").length,
  };

  return (
    <div className="p-6 space-y-6 max-w-[1400px]">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold font-display text-white" data-testid="text-leads-title">Leads Inbox</h1>
          <p className="text-xs text-zinc-500 font-body mt-1">
            Inbound from CarGurus, CarsForSale, and manual entry
          </p>
        </div>
        <Button
          size="sm"
          className="gap-1.5 bg-amber-500 hover:bg-amber-600 text-black font-body font-semibold text-xs"
          onClick={() => setShowNewLead(true)}
          data-testid="button-new-lead"
        >
          <Plus size={14} /> New Lead
        </Button>
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: "Total Leads", value: counts.total, color: "text-white" },
          { label: "New", value: counts.new, color: "text-amber-400" },
          { label: "Contacted", value: counts.contacted, color: "text-blue-400" },
          { label: "Converted", value: counts.converted, color: "text-emerald-400" },
        ].map(s => (
          <div key={s.label} className="bg-[#161624] rounded-lg border border-white/5 px-4 py-3">
            <div className="text-[10px] text-zinc-500 font-body uppercase tracking-wider">{s.label}</div>
            <div className={`text-xl font-bold font-display ${s.color} mt-1`} data-testid={`text-leads-count-${s.label.toLowerCase().replace(/\s/g, "-")}`}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <Input
            placeholder="Search by name, email, vehicle..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="pl-9 h-8 text-xs bg-[#161624] border-white/5"
            data-testid="input-leads-search"
          />
        </div>
        <Select value={filterSource} onValueChange={setFilterSource}>
          <SelectTrigger className="w-[140px] h-8 text-xs bg-[#161624] border-white/5" data-testid="select-filter-source">
            <Filter size={12} className="mr-1.5 text-zinc-500" />
            <SelectValue placeholder="Source" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Sources</SelectItem>
            <SelectItem value="cargurus">CarGurus</SelectItem>
            <SelectItem value="carsforsale">CarsForSale</SelectItem>
            <SelectItem value="carscom">Cars.com</SelectItem>
            <SelectItem value="autotrader">AutoTrader</SelectItem>
            <SelectItem value="manual">Manual</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-[140px] h-8 text-xs bg-[#161624] border-white/5" data-testid="select-filter-status">
            <Filter size={12} className="mr-1.5 text-zinc-500" />
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="new">New</SelectItem>
            <SelectItem value="contacted">Contacted</SelectItem>
            <SelectItem value="converted">Converted</SelectItem>
            <SelectItem value="lost">Lost</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Leads Table */}
      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="animate-spin text-zinc-600" size={24} />
        </div>
      ) : sorted.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center mb-3">
            <Inbox size={20} className="text-zinc-600" />
          </div>
          <div className="text-sm text-zinc-400 font-body">No leads yet</div>
          <div className="text-xs text-zinc-600 font-body mt-1">
            Leads from CarGurus and CarsForSale will appear here automatically
          </div>
        </div>
      ) : (
        <div className="bg-[#161624] rounded-lg border border-white/5 overflow-hidden">
          <table className="w-full text-xs font-body">
            <thead>
              <tr className="border-b border-white/5 text-zinc-500">
                <th className="text-left py-2.5 px-4 font-medium">Lead</th>
                <th className="text-left py-2.5 px-3 font-medium">Contact</th>
                <th className="text-left py-2.5 px-3 font-medium">Vehicle Interest</th>
                <th className="text-left py-2.5 px-3 font-medium">Source</th>
                <th className="text-left py-2.5 px-3 font-medium">Status</th>
                <th className="text-left py-2.5 px-3 font-medium">Received</th>
                <th className="text-right py-2.5 px-4 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map(lead => {
                const src = sourceConfig[lead.source] || sourceConfig.other;
                const sts = statusConfig[lead.status] || statusConfig.new;
                const name = `${lead.firstName || ""} ${lead.lastName || ""}`.trim() || "Unknown";
                const vehicle = [lead.vehicleYear, lead.vehicleMake, lead.vehicleModel].filter(Boolean).join(" ");
                const received = lead.createdAt ? new Date(lead.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "—";
                return (
                  <tr
                    key={lead.id}
                    className="border-b border-white/5 last:border-0 hover:bg-white/[0.02] transition-colors cursor-pointer"
                    onClick={() => setShowDetail(lead)}
                    data-testid={`row-lead-${lead.id}`}
                  >
                    <td className="py-2.5 px-4">
                      <div className="text-white font-medium">{name}</div>
                      {lead.requestType && (
                        <div className="text-[10px] text-zinc-500 mt-0.5 capitalize">{lead.requestType.replace(/_/g, " ")}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="space-y-0.5">
                        {lead.email && (
                          <div className="flex items-center gap-1.5 text-zinc-400">
                            <Mail size={10} className="text-zinc-600" />
                            <span className="truncate max-w-[160px]">{lead.email}</span>
                          </div>
                        )}
                        {lead.phone && (
                          <div className="flex items-center gap-1.5 text-zinc-400">
                            <Phone size={10} className="text-zinc-600" />
                            {lead.phone}
                          </div>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      {vehicle ? (
                        <div className="flex items-center gap-1.5 text-zinc-300">
                          <Car size={11} className="text-zinc-600" />
                          {vehicle}
                        </div>
                      ) : (
                        <span className="text-zinc-600">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3">
                      <Badge variant="secondary" className={`text-[10px] font-semibold ${src.color} border-0`}>
                        {src.label}
                      </Badge>
                    </td>
                    <td className="py-2.5 px-3" onClick={e => e.stopPropagation()}>
                      <Select
                        value={lead.status}
                        onValueChange={status => updateStatusMutation.mutate({ id: lead.id, status })}
                      >
                        <SelectTrigger className="h-6 w-[110px] text-[10px] border-0 bg-transparent px-0" data-testid={`select-status-${lead.id}`}>
                          <Badge variant="secondary" className={`text-[10px] font-semibold ${sts.color} border-0`}>
                            {sts.label}
                          </Badge>
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="new">New</SelectItem>
                          <SelectItem value="contacted">Contacted</SelectItem>
                          <SelectItem value="converted">Converted</SelectItem>
                          <SelectItem value="lost">Lost</SelectItem>
                        </SelectContent>
                      </Select>
                    </td>
                    <td className="py-2.5 px-3 text-zinc-500">{received}</td>
                    <td className="py-2.5 px-4 text-right" onClick={e => e.stopPropagation()}>
                      <div className="flex items-center justify-end gap-1">
                        {lead.status !== "converted" && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 px-2 text-[10px] text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 gap-1"
                            onClick={() => convertMutation.mutate(lead.id)}
                            disabled={convertMutation.isPending}
                            data-testid={`button-convert-${lead.id}`}
                          >
                            <ArrowRightLeft size={10} /> Convert
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 w-6 p-0 text-zinc-500 hover:text-white"
                          onClick={() => setShowDetail(lead)}
                          data-testid={`button-view-${lead.id}`}
                        >
                          <Eye size={12} />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Detail Dialog */}
      <Dialog open={!!showDetail} onOpenChange={open => !open && setShowDetail(null)}>
        <DialogContent className="max-w-lg bg-[#161624] border-white/5">
          <DialogHeader>
            <DialogTitle className="text-white font-display text-base">Lead Details</DialogTitle>
          </DialogHeader>
          {showDetail && (
            <div className="space-y-4 text-xs font-body">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="text-zinc-500 mb-1">Name</div>
                  <div className="text-white">{showDetail.firstName || ""} {showDetail.lastName || ""}</div>
                </div>
                <div>
                  <div className="text-zinc-500 mb-1">Source</div>
                  <Badge variant="secondary" className={`text-[10px] font-semibold ${(sourceConfig[showDetail.source] || sourceConfig.other).color} border-0`}>
                    {(sourceConfig[showDetail.source] || sourceConfig.other).label}
                  </Badge>
                </div>
                <div>
                  <div className="text-zinc-500 mb-1">Email</div>
                  <div className="text-zinc-300">{showDetail.email || "—"}</div>
                </div>
                <div>
                  <div className="text-zinc-500 mb-1">Phone</div>
                  <div className="text-zinc-300">{showDetail.phone || "—"}</div>
                </div>
              </div>

              {(showDetail.vehicleMake || showDetail.vehicleYear) && (
                <div className="bg-white/[0.03] rounded-md p-3 border border-white/5">
                  <div className="text-zinc-500 mb-1.5 flex items-center gap-1.5">
                    <Car size={11} /> Vehicle Interest
                  </div>
                  <div className="text-white font-medium">
                    {[showDetail.vehicleYear, showDetail.vehicleMake, showDetail.vehicleModel].filter(Boolean).join(" ") || "—"}
                  </div>
                  {showDetail.vehicleVin && (
                    <div className="text-zinc-500 mt-1">VIN: <span className="text-zinc-400 font-mono">{showDetail.vehicleVin}</span></div>
                  )}
                  {showDetail.vehicleStock && (
                    <div className="text-zinc-500 mt-0.5">Stock #: <span className="text-zinc-400">{showDetail.vehicleStock}</span></div>
                  )}
                </div>
              )}

              {showDetail.comments && (
                <div>
                  <div className="text-zinc-500 mb-1">Comments</div>
                  <div className="text-zinc-300 bg-white/[0.03] rounded-md p-2.5 border border-white/5 whitespace-pre-wrap">{showDetail.comments}</div>
                </div>
              )}

              {showDetail.requestType && (
                <div>
                  <div className="text-zinc-500 mb-1">Request Type</div>
                  <div className="text-zinc-300 capitalize">{showDetail.requestType.replace(/_/g, " ")}</div>
                </div>
              )}

              {showDetail.convertedCustomerId && (
                <div className="bg-emerald-500/10 rounded-md p-3 border border-emerald-500/20">
                  <div className="text-emerald-400 text-[11px] font-semibold">Converted</div>
                  <div className="text-zinc-400 text-[10px] mt-0.5">
                    Customer #{showDetail.convertedCustomerId} · Deal #{showDetail.convertedDealId}
                  </div>
                </div>
              )}

              <div className="text-[10px] text-zinc-600">
                Received {showDetail.createdAt ? new Date(showDetail.createdAt).toLocaleString() : "—"}
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            {showDetail && showDetail.status !== "converted" && (
              <Button
                size="sm"
                className="gap-1.5 bg-amber-500 hover:bg-amber-600 text-black font-body font-semibold text-xs"
                onClick={() => convertMutation.mutate(showDetail.id)}
                disabled={convertMutation.isPending}
                data-testid="button-convert-detail"
              >
                {convertMutation.isPending ? <Loader2 size={12} className="animate-spin" /> : <ArrowRightLeft size={12} />}
                Convert to Deal
              </Button>
            )}
            <Button size="sm" variant="ghost" className="text-xs" onClick={() => setShowDetail(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* New Lead Dialog */}
      <NewLeadDialog
        open={showNewLead}
        onOpenChange={setShowNewLead}
        onSubmit={data => createLeadMutation.mutate(data)}
        isPending={createLeadMutation.isPending}
      />
    </div>
  );
}

function NewLeadDialog({ open, onOpenChange, onSubmit, isPending }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: any) => void;
  isPending: boolean;
}) {
  const [form, setForm] = useState({
    firstName: "", lastName: "", email: "", phone: "",
    vehicleYear: "", vehicleMake: "", vehicleModel: "", vehicleVin: "",
    comments: "", requestType: "general",
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmit({ ...form, source: "manual", status: "new" });
    setForm({ firstName: "", lastName: "", email: "", phone: "", vehicleYear: "", vehicleMake: "", vehicleModel: "", vehicleVin: "", comments: "", requestType: "general" });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md bg-[#161624] border-white/5">
        <DialogHeader>
          <DialogTitle className="text-white font-display text-base">New Lead</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-[10px] text-zinc-500 mb-1">First Name</Label>
              <Input
                value={form.firstName}
                onChange={e => setForm(f => ({ ...f, firstName: e.target.value }))}
                className="h-8 text-xs bg-[#080810] border-white/5"
                placeholder="John"
                data-testid="input-lead-first-name"
              />
            </div>
            <div>
              <Label className="text-[10px] text-zinc-500 mb-1">Last Name</Label>
              <Input
                value={form.lastName}
                onChange={e => setForm(f => ({ ...f, lastName: e.target.value }))}
                className="h-8 text-xs bg-[#080810] border-white/5"
                placeholder="Doe"
                data-testid="input-lead-last-name"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-[10px] text-zinc-500 mb-1">Email</Label>
              <Input
                type="email"
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                className="h-8 text-xs bg-[#080810] border-white/5"
                placeholder="john@example.com"
                data-testid="input-lead-email"
              />
            </div>
            <div>
              <Label className="text-[10px] text-zinc-500 mb-1">Phone</Label>
              <Input
                value={form.phone}
                onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                className="h-8 text-xs bg-[#080810] border-white/5"
                placeholder="(555) 123-4567"
                data-testid="input-lead-phone"
              />
            </div>
          </div>

          <div className="border-t border-white/5 pt-3">
            <div className="text-[10px] text-zinc-500 mb-2 flex items-center gap-1"><Car size={10} /> Vehicle Interest</div>
            <div className="grid grid-cols-3 gap-2">
              <Input
                value={form.vehicleYear}
                onChange={e => setForm(f => ({ ...f, vehicleYear: e.target.value }))}
                className="h-8 text-xs bg-[#080810] border-white/5"
                placeholder="Year"
                data-testid="input-lead-year"
              />
              <Input
                value={form.vehicleMake}
                onChange={e => setForm(f => ({ ...f, vehicleMake: e.target.value }))}
                className="h-8 text-xs bg-[#080810] border-white/5"
                placeholder="Make"
                data-testid="input-lead-make"
              />
              <Input
                value={form.vehicleModel}
                onChange={e => setForm(f => ({ ...f, vehicleModel: e.target.value }))}
                className="h-8 text-xs bg-[#080810] border-white/5"
                placeholder="Model"
                data-testid="input-lead-model"
              />
            </div>
            <Input
              value={form.vehicleVin}
              onChange={e => setForm(f => ({ ...f, vehicleVin: e.target.value }))}
              className="h-8 text-xs bg-[#080810] border-white/5 mt-2"
              placeholder="VIN (optional)"
              data-testid="input-lead-vin"
            />
          </div>

          <div>
            <Label className="text-[10px] text-zinc-500 mb-1">Request Type</Label>
            <Select value={form.requestType} onValueChange={v => setForm(f => ({ ...f, requestType: v }))}>
              <SelectTrigger className="h-8 text-xs bg-[#080810] border-white/5" data-testid="select-lead-request-type">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="general">General Inquiry</SelectItem>
                <SelectItem value="pricing">Pricing</SelectItem>
                <SelectItem value="test_drive">Test Drive</SelectItem>
                <SelectItem value="finance">Finance</SelectItem>
                <SelectItem value="trade_in">Trade-In</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-[10px] text-zinc-500 mb-1">Comments</Label>
            <Textarea
              value={form.comments}
              onChange={e => setForm(f => ({ ...f, comments: e.target.value }))}
              className="text-xs bg-[#080810] border-white/5 min-h-[60px]"
              placeholder="Any notes about this lead..."
              data-testid="input-lead-comments"
            />
          </div>

          <DialogFooter>
            <Button
              type="submit"
              size="sm"
              className="gap-1.5 bg-amber-500 hover:bg-amber-600 text-black font-body font-semibold text-xs"
              disabled={isPending}
              data-testid="button-create-lead"
            >
              {isPending ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />}
              Create Lead
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
