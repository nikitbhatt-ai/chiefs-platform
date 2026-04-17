import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Wrench, Plus, Clock, User, ChevronRight, LayoutGrid, List, Car, ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import type { WorkOrder, Deal, Customer } from "@shared/schema";

const WO_STAGES = [
  { value: "po_received", label: "PO Received", color: "text-amber-400", border: "border-l-amber-400", bg: "bg-amber-500/8" },
  { value: "parts_sourcing", label: "Parts Sourcing", color: "text-orange-400", border: "border-l-orange-400", bg: "bg-orange-500/8" },
  { value: "vehicle_in", label: "Vehicle In", color: "text-blue-400", border: "border-l-blue-400", bg: "bg-blue-500/8" },
  { value: "upfitting", label: "Upfitting", color: "text-violet-400", border: "border-l-violet-400", bg: "bg-violet-500/8" },
  { value: "qc_review", label: "QC Review", color: "text-yellow-400", border: "border-l-yellow-400", bg: "bg-yellow-500/8" },
  { value: "ready_for_pickup", label: "Ready for Pickup", color: "text-emerald-400", border: "border-l-emerald-400", bg: "bg-emerald-500/8" },
  { value: "delivered", label: "Delivered", color: "text-zinc-400", border: "border-l-zinc-500", bg: "bg-zinc-500/5" },
];

const DEFAULT_QC_ITEMS = [
  "All parts installed per quote",
  "Wiring inspected and secured",
  "Lights tested — all functional",
  "Siren/speaker tested",
  "Radio/antenna tested",
  "Vehicle cleaned",
  "Final mileage recorded",
  "Customer notification sent",
];

export default function WorkOrders() {
  const [view, setView] = useState<"kanban" | "list">("kanban");
  const [showNew, setShowNew] = useState(false);
  const [qcWO, setQcWO] = useState<WorkOrder | null>(null);
  const { toast } = useToast();

  const { data: workOrders = [], isLoading } = useQuery<WorkOrder[]>({
    queryKey: ["/api/work-orders"],
    queryFn: () => apiRequest("GET", "/api/work-orders").then(r => r.json()),
  });

  const { data: deals = [] } = useQuery<Deal[]>({
    queryKey: ["/api/deals"],
    queryFn: () => apiRequest("GET", "/api/deals").then(r => r.json()),
  });

  const { data: customers = [] } = useQuery<Customer[]>({
    queryKey: ["/api/customers"],
    queryFn: () => apiRequest("GET", "/api/customers").then(r => r.json()),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/work-orders", data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/work-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setShowNew(false);
      toast({ title: "Work order created" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiRequest("PATCH", `/api/work-orders/${id}`, data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/work-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
    },
  });

  const getCustomerForWO = (wo: WorkOrder) => {
    const deal = deals.find(d => d.id === wo.dealId);
    if (!deal) return null;
    return customers.find(c => c.id === deal.customerId);
  };

  return (
    <div className="p-6 space-y-5 h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between flex-shrink-0">
        <div>
          <h1 className="text-xl font-display font-bold text-white">Work Orders</h1>
          <p className="text-xs text-zinc-500 font-body mt-0.5">Vehicle upfitting production board</p>
        </div>
        <div className="flex items-center gap-2">
          {/* View toggle */}
          <div className="flex gap-1 bg-white/5 rounded-lg p-1">
            <button
              className={`p-1.5 rounded ${view === "kanban" ? "bg-amber-500 text-black" : "text-zinc-500 hover:text-white"} transition-colors`}
              onClick={() => setView("kanban")}
              data-testid="button-view-kanban"
            >
              <LayoutGrid size={14} />
            </button>
            <button
              className={`p-1.5 rounded ${view === "list" ? "bg-amber-500 text-black" : "text-zinc-500 hover:text-white"} transition-colors`}
              onClick={() => setView("list")}
              data-testid="button-view-list"
            >
              <List size={14} />
            </button>
          </div>
          <Button size="sm" className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold" onClick={() => setShowNew(true)} data-testid="button-new-wo">
            <Plus size={14} className="mr-1.5" /> New Work Order
          </Button>
        </div>
      </div>

      {/* Summary row */}
      <div className="grid grid-cols-7 gap-2 flex-shrink-0">
        {WO_STAGES.map(s => (
          <div key={s.value} className="bg-[#161624] border border-white/5 rounded-lg p-2.5 text-center">
            <div className={`text-xl font-bold font-display ${s.color}`}>
              {workOrders.filter(w => w.stage === s.value).length}
            </div>
            <div className="text-[10px] text-zinc-600 font-body mt-0.5 leading-tight">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Kanban / List */}
      {view === "kanban" ? (
        <div className="flex gap-3 overflow-x-auto flex-1 pb-2">
          {WO_STAGES.map(stage => (
            <div key={stage.value} className="kanban-col flex-shrink-0 w-[240px]">
              <div className={`px-3 py-2.5 border-b border-white/5`}>
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-semibold font-display ${stage.color}`}>{stage.label}</span>
                  <span className={`text-xs font-bold ${stage.color}`}>
                    {workOrders.filter(w => w.stage === stage.value).length}
                  </span>
                </div>
              </div>
              <div className="p-2 space-y-2 overflow-y-auto flex-1">
                {workOrders
                  .filter(w => w.stage === stage.value)
                  .map(wo => {
                    const customer = getCustomerForWO(wo);
                    const pct = Math.min(100, ((wo.actualHours || 0) / (wo.estimatedHours || 1)) * 100);
                    return (
                      <div key={wo.id} className={`kanban-card border-l-2 ${stage.border}`} data-testid={`kanban-card-${wo.id}`}>
                        <div className="flex items-start justify-between gap-1 mb-1.5">
                          <div className="text-xs font-bold font-display text-amber-400">{wo.woNumber}</div>
                          {wo.assignedTech && (
                            <div className="flex items-center gap-1 text-[10px] text-zinc-600 font-body">
                              <User size={9} />
                              {wo.assignedTech.split(" ")[0]}
                            </div>
                          )}
                        </div>
                        {customer && <div className="text-xs text-white font-body leading-tight mb-1">{customer.name}</div>}
                        {wo.vehicleInfo && <div className="text-[10px] text-zinc-600 font-body leading-tight mb-2">{wo.vehicleInfo}</div>}
                        <div className="h-1 bg-white/5 rounded-full overflow-hidden mb-1.5">
                          <div className={`h-full rounded-full transition-all ${pct >= 100 ? "bg-emerald-500" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-1 text-[10px] text-zinc-600 font-body">
                            <Clock size={9} />
                            {wo.actualHours}h / {wo.estimatedHours}h
                          </div>
                          <Select
                            value={wo.stage}
                            onValueChange={val => updateMutation.mutate({ id: wo.id, data: { stage: val } })}
                          >
                            <SelectTrigger className="h-5 w-[90px] text-[9px] border-white/10 bg-white/5 px-1.5 font-body">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {WO_STAGES.map(s => (
                                <SelectItem key={s.value} value={s.value} className="text-xs font-body">{s.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        {wo.stage === "qc_review" && (
                          <button
                            className="mt-2 w-full flex items-center justify-center gap-1.5 py-1 rounded bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 text-[10px] font-semibold font-body hover:bg-yellow-500/20 transition-colors"
                            onClick={() => setQcWO(wo)}
                            data-testid={`button-qc-${wo.id}`}
                          >
                            <ClipboardCheck size={11} />
                            QC Checklist
                          </button>
                        )}
                      </div>
                    );
                  })}
                {workOrders.filter(w => w.stage === stage.value).length === 0 && (
                  <div className="text-[11px] text-zinc-700 font-body text-center py-4">Empty</div>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* List view */
        <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden flex-1">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/5">
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">WO #</th>
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Customer</th>
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Vehicle</th>
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Tech</th>
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Stage</th>
                  <th className="text-right px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Hours</th>
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Progress</th>
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">QC</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan={8} className="px-4 py-8 text-center text-zinc-600 font-body text-sm">Loading...</td></tr>
                ) : workOrders.map(wo => {
                  const customer = getCustomerForWO(wo);
                  const stage = WO_STAGES.find(s => s.value === wo.stage);
                  const pct = Math.min(100, ((wo.actualHours || 0) / (wo.estimatedHours || 1)) * 100);
                  return (
                    <tr key={wo.id} className="border-b border-white/5 hover:bg-white/3 transition-colors" data-testid={`wo-list-row-${wo.id}`}>
                      <td className="px-4 py-3 text-amber-400 font-semibold font-body text-sm">{wo.woNumber}</td>
                      <td className="px-4 py-3 text-sm text-white font-body">{customer?.name || "—"}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-xs text-zinc-400 font-body">
                          <Car size={12} className="text-zinc-600" />
                          {wo.vehicleInfo || "—"}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-400 font-body">
                        <div className="flex items-center gap-1.5">
                          <User size={12} className="text-zinc-600" />
                          {wo.assignedTech || "Unassigned"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <Select
                          value={wo.stage}
                          onValueChange={val => updateMutation.mutate({ id: wo.id, data: { stage: val } })}
                        >
                          <SelectTrigger className={`w-36 h-7 text-xs border-white/10 bg-white/5 font-body ${stage?.color || ""}`}>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {WO_STAGES.map(s => (
                              <SelectItem key={s.value} value={s.value} className="text-xs font-body">{s.label}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-zinc-400 font-body">{wo.actualHours}h / {wo.estimatedHours}h</td>
                      <td className="px-4 py-3 w-28">
                        <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-500" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
                        </div>
                        <div className="text-[10px] text-zinc-600 font-body mt-0.5 text-right">{Math.round(pct)}%</div>
                      </td>
                      <td className="px-4 py-3">
                        {wo.stage === "qc_review" && (
                          <button
                            className="flex items-center gap-1 px-2 py-1 rounded bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 text-[10px] font-semibold font-body hover:bg-yellow-500/20 transition-colors"
                            onClick={() => setQcWO(wo)}
                            data-testid={`button-qc-list-${wo.id}`}
                          >
                            <ClipboardCheck size={11} />
                            QC
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New WO Dialog */}
      <NewWODialog
        open={showNew}
        onClose={() => setShowNew(false)}
        onSubmit={data => createMutation.mutate(data)}
        isPending={createMutation.isPending}
        deals={deals}
        customers={customers}
      />

      {/* QC Checklist Dialog */}
      {qcWO && (
        <QcChecklistDialog
          workOrder={qcWO}
          onClose={() => setQcWO(null)}
          onAdvance={() => {
            updateMutation.mutate({ id: qcWO.id, data: { stage: "ready_for_pickup" } });
            setQcWO(null);
          }}
        />
      )}
    </div>
  );
}

function QcChecklistDialog({ workOrder, onClose, onAdvance }: { workOrder: WorkOrder; onClose: () => void; onAdvance: () => void }) {
  const { user } = useAuth();
  const { toast } = useToast();

  const { data: existing, isLoading } = useQuery<any>({
    queryKey: [`/api/qc-checklists/${workOrder.id}`],
    queryFn: () => apiRequest("GET", `/api/qc-checklists/${workOrder.id}`).then(r => r.json()),
  });

  const [items, setItems] = useState<{ label: string; checked: boolean; checkedBy: string }[]>([]);
  const [initialized, setInitialized] = useState(false);

  // Initialize items once data loads
  if (!isLoading && !initialized) {
    if (existing && existing.id && existing.items) {
      const parsed = typeof existing.items === "string" ? JSON.parse(existing.items) : existing.items;
      setItems(parsed);
    } else {
      setItems(DEFAULT_QC_ITEMS.map(label => ({ label, checked: false, checkedBy: "" })));
    }
    setInitialized(true);
  }

  const saveMutation = useMutation({
    mutationFn: (data: any) => {
      if (existing && existing.id) {
        return apiRequest("PATCH", `/api/qc-checklists/${existing.id}`, data).then(r => r.json());
      }
      return apiRequest("POST", "/api/qc-checklists", { workOrderId: workOrder.id, ...data }).then(r => r.json());
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/qc-checklists/${workOrder.id}`] });
      toast({ title: "QC checklist saved" });
    },
  });

  const allChecked = items.length > 0 && items.every(i => i.checked);
  const checkedCount = items.filter(i => i.checked).length;

  const toggleItem = (idx: number) => {
    setItems(prev => prev.map((item, i) => {
      if (i !== idx) return item;
      const nowChecked = !item.checked;
      return {
        ...item,
        checked: nowChecked,
        checkedBy: nowChecked ? (user?.displayName || "Unknown") : "",
      };
    }));
  };

  const handleSave = () => {
    saveMutation.mutate({ items: JSON.stringify(items) });
  };

  const handleAdvance = () => {
    if (!allChecked) {
      toast({ title: "Cannot advance", description: "All QC items must be checked first.", variant: "destructive" });
      return;
    }
    saveMutation.mutate({ items: JSON.stringify(items) });
    onAdvance();
    toast({ title: "Work order advanced to Ready for Pickup" });
  };

  return (
    <Dialog open onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="bg-[#161624] border border-white/10 text-white max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2">
            <ClipboardCheck size={16} className="text-yellow-400" />
            QC Checklist — {workOrder.woNumber}
          </DialogTitle>
        </DialogHeader>

        {/* Progress bar */}
        <div className="mb-1">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs text-zinc-400 font-body">{checkedCount} / {items.length} items complete</span>
            {allChecked && (
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border font-body bg-emerald-500/10 border-emerald-500/20 text-emerald-400">
                All Clear
              </span>
            )}
          </div>
          <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${allChecked ? "bg-emerald-500" : "bg-yellow-500"}`}
              style={{ width: `${items.length ? (checkedCount / items.length) * 100 : 0}%` }}
            />
          </div>
        </div>

        {isLoading ? (
          <div className="py-8 text-center text-zinc-600 font-body text-sm">Loading checklist...</div>
        ) : (
          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
            {items.map((item, idx) => (
              <div
                key={idx}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors ${
                  item.checked
                    ? "bg-emerald-500/8 border-emerald-500/20"
                    : "bg-white/3 border-white/5 hover:bg-white/5"
                }`}
                onClick={() => toggleItem(idx)}
                data-testid={`qc-item-${idx}`}
              >
                <div className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors ${
                  item.checked ? "bg-emerald-500 border-emerald-500" : "border-white/20"
                }`}>
                  {item.checked && (
                    <svg viewBox="0 0 10 8" width="10" height="8" fill="none">
                      <path d="M1 4l3 3 5-6" stroke="black" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className={`text-xs font-body ${item.checked ? "text-zinc-400 line-through" : "text-white"}`}>
                    {item.label}
                  </div>
                  {item.checked && item.checkedBy && (
                    <div className="text-[10px] text-zinc-600 font-body mt-0.5">
                      Checked by {item.checkedBy}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        <DialogFooter className="gap-2 pt-2">
          <Button variant="ghost" className="text-zinc-400 font-body text-sm" onClick={onClose}>
            Close
          </Button>
          <Button
            variant="outline"
            className="border-white/10 text-white font-body text-sm hover:bg-white/5"
            onClick={handleSave}
            disabled={saveMutation.isPending}
            data-testid="button-qc-save"
          >
            {saveMutation.isPending ? "Saving..." : "Save Progress"}
          </Button>
          <Button
            className={`font-body text-sm font-semibold ${allChecked ? "bg-emerald-500 hover:bg-emerald-400 text-black" : "bg-white/10 text-zinc-500 cursor-not-allowed"}`}
            onClick={handleAdvance}
            disabled={!allChecked || saveMutation.isPending}
            data-testid="button-qc-advance"
          >
            Advance to Ready for Pickup
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function NewWODialog({ open, onClose, onSubmit, isPending, deals, customers }: any) {
  const { register, handleSubmit, reset, setValue, watch } = useForm();

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) { reset(); onClose(); } }}>
      <DialogContent className="bg-[#161624] border border-white/10 text-white max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">New Work Order</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(d => onSubmit({
          ...d,
          dealId: Number(d.dealId),
          estimatedHours: Number(d.estimatedHours) || 0,
          actualHours: 0,
        }))} className="space-y-3">
          <div>
            <Label className="text-xs text-zinc-400 font-body">WO Number *</Label>
            <Input {...register("woNumber", { required: true })} placeholder="WO-2026-XXXX" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Deal *</Label>
            <Select onValueChange={v => setValue("dealId", v)}>
              <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm">
                <SelectValue placeholder="Select deal" />
              </SelectTrigger>
              <SelectContent>
                {deals.map((d: Deal) => {
                  const c = customers.find((cu: Customer) => cu.id === d.customerId);
                  return (
                    <SelectItem key={d.id} value={String(d.id)} className="font-body text-sm">
                      {c?.name} — {[d.vehicleYear, d.vehicleMake, d.vehicleModel].filter(Boolean).join(" ") || `Deal #${d.id}`}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Vehicle Info</Label>
            <Input {...register("vehicleInfo")} placeholder="Year Make Model · VIN XXXXXXXXX" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Assigned Tech</Label>
              <Input {...register("assignedTech")} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Est. Hours</Label>
              <Input {...register("estimatedHours")} type="number" step="0.5" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Stage</Label>
            <Select onValueChange={v => setValue("stage", v)} defaultValue="po_received">
              <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {WO_STAGES.map(s => (
                  <SelectItem key={s.value} value={s.value} className="text-xs font-body">{s.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" className="text-zinc-400 font-body text-sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={isPending} className="bg-amber-500 text-black hover:bg-amber-400 font-body text-sm font-semibold" data-testid="button-submit-wo">
              {isPending ? "Creating..." : "Create Work Order"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
