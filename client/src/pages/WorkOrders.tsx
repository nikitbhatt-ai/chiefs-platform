import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Wrench, Plus, Clock, User, LayoutGrid, List, Car, ClipboardCheck,
  X, ChevronRight, AlertTriangle, Package, CheckCircle2, FileText,
  TruckIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import type { WorkOrder, Deal, Customer, Part } from "@shared/schema";

const WO_STAGES = [
  { value: "po_received",     label: "PO Received",      color: "text-amber-400",   border: "border-l-amber-400",   bg: "bg-amber-500/8" },
  { value: "parts_sourcing",  label: "Parts Sourcing",   color: "text-orange-400",  border: "border-l-orange-400",  bg: "bg-orange-500/8" },
  { value: "vehicle_in",      label: "Vehicle In",       color: "text-blue-400",    border: "border-l-blue-400",    bg: "bg-blue-500/8" },
  { value: "upfitting",       label: "Upfitting",        color: "text-violet-400",  border: "border-l-violet-400",  bg: "bg-violet-500/8" },
  { value: "qc_review",       label: "QC Review",        color: "text-yellow-400",  border: "border-l-yellow-400",  bg: "bg-yellow-500/8" },
  { value: "ready_for_pickup",label: "Ready for Pickup", color: "text-emerald-400", border: "border-l-emerald-400", bg: "bg-emerald-500/8" },
  { value: "delivered",       label: "Delivered",        color: "text-zinc-400",    border: "border-l-zinc-500",    bg: "bg-zinc-500/5" },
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

// ── WO Detail Drawer ───────────────────────────────────────────────────────────
function WODetailDrawer({
  wo, deals, customers, parts, onClose,
}: {
  wo: WorkOrder;
  deals: Deal[];
  customers: Customer[];
  parts: Part[];
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [qcOpen, setQcOpen] = useState(false);

  const deal = deals.find(d => d.id === wo.dealId);
  const customer = deal ? customers.find(c => c.id === deal.customerId) : null;
  const stage = WO_STAGES.find(s => s.value === wo.stage);

  // Parts on-order map
  const { data: onOrderMap = {} } = useQuery<Record<number, { poNumber: string; status: string }[]>>({
    queryKey: ["/api/parts/on-order-status"],
    queryFn: () => apiRequest("GET", "/api/parts/on-order-status").then(r => r.json()),
  });

  const updateMutation = useMutation({
    mutationFn: (data: Partial<WorkOrder>) => apiRequest("PATCH", `/api/work-orders/${wo.id}`, data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/work-orders"] });
      toast({ title: "Work order updated" });
    },
  });

  // Parse parts manifest
  const partsManifest: { partId: number | null; partNumber: string; description: string; qty: number; notes: string }[] =
    JSON.parse((wo as any).partsManifest || "[]");

  // Parse upfit config
  let upfitConfig: any = null;
  try { if ((wo as any).upfitConfig) upfitConfig = JSON.parse((wo as any).upfitConfig); } catch {}

  const pct = Math.min(100, ((wo.actualHours || 0) / (wo.estimatedHours || 1)) * 100);

  // Enrich parts manifest with inventory + PO status
  const enrichedParts = partsManifest.map(item => {
    const invPart = item.partId ? parts.find(p => p.id === item.partId) : null;
    const currentStock = invPart?.currentStock ?? null;
    const isSufficient = currentStock !== null ? currentStock >= item.qty : null;
    const onOrder = item.partId ? (onOrderMap[item.partId] || []) : [];
    return { ...item, currentStock, isSufficient, onOrder, invPart };
  });

  const missingParts = enrichedParts.filter(p => p.isSufficient === false);
  const missingOnOrder = missingParts.filter(p => p.onOrder.length > 0);
  const missingNotOrdered = missingParts.filter(p => p.onOrder.length === 0);

  return (
    <Sheet open onOpenChange={v => { if (!v) onClose(); }}>
      <SheetContent
        side="right"
        className="bg-[#0e0e1a] border-l border-white/8 text-white w-full max-w-[680px] p-0 overflow-y-auto"
        data-testid="wo-drawer"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-[#0e0e1a] border-b border-white/8 px-6 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5 mb-0.5">
                <span className="text-amber-400 font-display font-bold text-base">{wo.woNumber}</span>
                {stage && <span className={`badge-status text-[10px] ${stage.color} bg-white/5`}>{stage.label}</span>}
                {missingNotOrdered.length > 0 && (
                  <span className="badge-status text-[10px] bg-red-500/15 text-red-400 flex items-center gap-1">
                    <AlertTriangle size={9} /> {missingNotOrdered.length} part{missingNotOrdered.length !== 1 ? "s" : ""} missing
                  </span>
                )}
                {missingNotOrdered.length === 0 && missingOnOrder.length > 0 && (
                  <span className="badge-status text-[10px] bg-amber-500/15 text-amber-400 flex items-center gap-1">
                    <TruckIcon size={9} /> {missingOnOrder.length} on order
                  </span>
                )}
              </div>
              <div className="text-xs text-zinc-500 font-body">
                {customer?.name || "—"}
                {wo.vehicleInfo ? ` · ${wo.vehicleInfo}` : ""}
              </div>
            </div>
            <button onClick={onClose} className="text-zinc-500 hover:text-white" data-testid="btn-close-wo-drawer"><X size={16} /></button>
          </div>
        </div>

        <div className="px-6 py-5 space-y-5">
          {/* Stage + Tech + Hours */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
              <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">Stage</label>
              <Select value={wo.stage} onValueChange={val => updateMutation.mutate({ stage: val })}>
                <SelectTrigger className="h-8 text-xs border-white/10 bg-white/5 font-body w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WO_STAGES.map(s => <SelectItem key={s.value} value={s.value} className="text-xs font-body">{s.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
              <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">Assigned Tech</label>
              <div className="text-sm text-white font-body">{wo.assignedTech || <span className="text-zinc-600">Unassigned</span>}</div>
            </div>
            <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
              <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">Hours</label>
              <div className="text-sm text-white font-body">{wo.actualHours}h / {wo.estimatedHours}h</div>
              <div className="mt-1.5 h-1 bg-white/5 rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-500" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
              </div>
            </div>
          </div>

          {/* Parts Missing Alert */}
          {missingNotOrdered.length > 0 && (
            <div className="bg-red-500/8 border border-red-500/20 rounded-lg p-3">
              <div className="flex items-center gap-2 mb-2">
                <AlertTriangle size={13} className="text-red-400" />
                <span className="text-xs font-semibold text-red-400 font-body">Parts Not In Stock — Not On Order</span>
              </div>
              <div className="space-y-1">
                {missingNotOrdered.map((p, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs font-body">
                    <span className="text-zinc-400">{p.description}</span>
                    <span className="text-red-400">· Need {p.qty}, have {p.currentStock ?? "?"}</span>
                    <span className="text-red-500 text-[10px]">No active PO found</span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {missingOnOrder.length > 0 && (
            <div className="bg-amber-500/8 border border-amber-500/20 rounded-lg p-3">
              <div className="flex items-center gap-2 mb-2">
                <TruckIcon size={13} className="text-amber-400" />
                <span className="text-xs font-semibold text-amber-400 font-body">Parts Not In Stock — On Order</span>
              </div>
              <div className="space-y-1">
                {missingOnOrder.map((p, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs font-body flex-wrap">
                    <span className="text-zinc-400">{p.description}</span>
                    <span className="text-amber-400">· Need {p.qty}, have {p.currentStock ?? "?"}</span>
                    {p.onOrder.map((po, j) => (
                      <span key={j} className="text-[10px] bg-amber-500/15 text-amber-400 px-1.5 py-0.5 rounded font-body">
                        {po.poNumber} ({po.status})
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Parts Manifest */}
          <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/5 flex items-center gap-2">
              <Package size={13} className="text-zinc-500" />
              <span className="text-xs font-semibold font-body text-zinc-300">Parts Manifest</span>
              <span className="text-[10px] text-zinc-600 font-body ml-auto">{partsManifest.length} items</span>
            </div>
            {partsManifest.length === 0 ? (
              <div className="px-4 py-4 text-xs text-zinc-600 font-body">No parts attached — convert from a quote to auto-populate</div>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/5">
                    <th className="text-left px-4 py-2 text-zinc-500 font-body font-semibold">Part #</th>
                    <th className="text-left px-4 py-2 text-zinc-500 font-body font-semibold">Description</th>
                    <th className="text-center px-4 py-2 text-zinc-500 font-body font-semibold">Qty</th>
                    <th className="text-center px-4 py-2 text-zinc-500 font-body font-semibold">Stock</th>
                    <th className="text-left px-4 py-2 text-zinc-500 font-body font-semibold">Status</th>
                    <th className="text-left px-4 py-2 text-zinc-500 font-body font-semibold">Tech Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {enrichedParts.map((item, i) => (
                    <tr key={i} className={`border-b border-white/5 ${item.isSufficient === false ? "bg-red-500/5" : ""}`} data-testid={`parts-row-${i}`}>
                      <td className="px-4 py-2.5 font-mono text-zinc-400">{item.partNumber || "—"}</td>
                      <td className="px-4 py-2.5 text-white font-body">{item.description}</td>
                      <td className="px-4 py-2.5 text-center text-zinc-300 font-body">{item.qty}</td>
                      <td className="px-4 py-2.5 text-center">
                        {item.currentStock !== null ? (
                          <span className={item.isSufficient ? "text-emerald-400" : "text-red-400"}>{item.currentStock}</span>
                        ) : <span className="text-zinc-600">—</span>}
                      </td>
                      <td className="px-4 py-2.5">
                        {item.isSufficient === null ? (
                          <span className="text-zinc-600 font-body">Unknown</span>
                        ) : item.isSufficient ? (
                          <span className="flex items-center gap-1 text-emerald-400 font-body"><CheckCircle2 size={11} /> In Stock</span>
                        ) : item.onOrder.length > 0 ? (
                          <span className="flex items-center gap-1 text-amber-400 font-body"><TruckIcon size={11} /> On Order</span>
                        ) : (
                          <span className="flex items-center gap-1 text-red-400 font-body"><AlertTriangle size={11} /> Need to Order</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-500 font-body">{item.notes || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Upfit Config */}
          {upfitConfig && upfitConfig.items && upfitConfig.items.length > 0 && (
            <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 border-b border-white/5 flex items-center gap-2">
                <FileText size={13} className="text-zinc-500" />
                <span className="text-xs font-semibold font-body text-zinc-300">Upfit Configuration</span>
                <span className="text-[10px] text-zinc-600 font-body ml-auto">{upfitConfig.vehicleLabel || upfitConfig.vehicle}</span>
              </div>
              <div className="px-4 py-3">
                <div className="flex flex-wrap gap-2">
                  {upfitConfig.items.map((item: any, i: number) => (
                    <div key={i} className="flex items-center gap-1.5 text-[10px] bg-white/5 border border-white/8 rounded px-2 py-1 font-body">
                      <span className="capitalize text-zinc-300">{item.category?.replace(/_/g, " ")}</span>
                      <span className="text-zinc-600">·</span>
                      <span className="capitalize text-zinc-400">{item.color}</span>
                      <span className="text-zinc-600">·</span>
                      <span className="text-zinc-500">{item.size?.toUpperCase()} {item.orient === "h" ? "Horiz" : "Vert"}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Notes */}
          {wo.notes && (
            <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
              <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">Notes</label>
              <div className="text-xs text-zinc-300 font-body leading-relaxed">{wo.notes}</div>
            </div>
          )}

          {/* QC Checklist Button */}
          {wo.stage === "qc_review" && (
            <Button
              className="w-full bg-yellow-500/10 border border-yellow-500/20 text-yellow-400 hover:bg-yellow-500/20 font-body text-sm font-semibold"
              onClick={() => setQcOpen(true)}
              data-testid="btn-open-qc"
            >
              <ClipboardCheck size={14} className="mr-2" /> Open QC Checklist
            </Button>
          )}
        </div>

        {/* QC Dialog */}
        {qcOpen && (
          <QcChecklistDialog
            workOrder={wo}
            onClose={() => setQcOpen(false)}
            onAdvance={() => {
              updateMutation.mutate({ stage: "ready_for_pickup" });
              setQcOpen(false);
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────
export default function WorkOrders() {
  const [view, setView] = useState<"kanban" | "list">("list");
  const [showNew, setShowNew] = useState(false);
  const [selectedWO, setSelectedWO] = useState<WorkOrder | null>(null);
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

  const { data: parts = [] } = useQuery<Part[]>({
    queryKey: ["/api/parts"],
    queryFn: () => apiRequest("GET", "/api/parts").then(r => r.json()),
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

  const getCustomer = (wo: WorkOrder) => {
    const deal = deals.find(d => d.id === wo.dealId);
    return deal ? customers.find(c => c.id === deal.customerId) : null;
  };

  // Keep selected WO in sync after updates
  const liveWO = selectedWO ? (workOrders.find(w => w.id === selectedWO.id) ?? selectedWO) : null;

  return (
    <div className="p-6 space-y-5 h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between flex-shrink-0">
        <div>
          <h1 className="text-xl font-display font-bold text-white">Work Orders</h1>
          <p className="text-xs text-zinc-500 font-body mt-0.5">Vehicle upfitting production board · Click any row to view details</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 bg-white/5 rounded-lg p-1">
            <button className={`p-1.5 rounded transition-colors ${view === "kanban" ? "bg-amber-500 text-black" : "text-zinc-500 hover:text-white"}`} onClick={() => setView("kanban")} data-testid="btn-kanban"><LayoutGrid size={14} /></button>
            <button className={`p-1.5 rounded transition-colors ${view === "list" ? "bg-amber-500 text-black" : "text-zinc-500 hover:text-white"}`} onClick={() => setView("list")} data-testid="btn-list"><List size={14} /></button>
          </div>
          <Button size="sm" className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold" onClick={() => setShowNew(true)} data-testid="btn-new-wo">
            <Plus size={14} className="mr-1.5" /> New Work Order
          </Button>
        </div>
      </div>

      {/* Stage Summary */}
      <div className="grid grid-cols-7 gap-2 flex-shrink-0">
        {WO_STAGES.map(s => (
          <div key={s.value} className="bg-[#161624] border border-white/5 rounded-lg p-2.5 text-center">
            <div className={`text-xl font-bold font-display ${s.color}`}>{workOrders.filter(w => w.stage === s.value).length}</div>
            <div className="text-[10px] text-zinc-600 font-body mt-0.5 leading-tight">{s.label}</div>
          </div>
        ))}
      </div>

      {/* Kanban */}
      {view === "kanban" && (
        <div className="flex gap-3 overflow-x-auto flex-1 pb-2">
          {WO_STAGES.map(stage => (
            <div key={stage.value} className="kanban-col flex-shrink-0 w-[240px]">
              <div className="px-3 py-2.5 border-b border-white/5 flex items-center justify-between">
                <span className={`text-xs font-semibold font-display ${stage.color}`}>{stage.label}</span>
                <span className={`text-xs font-bold ${stage.color}`}>{workOrders.filter(w => w.stage === stage.value).length}</span>
              </div>
              <div className="p-2 space-y-2 overflow-y-auto">
                {workOrders.filter(w => w.stage === stage.value).map(wo => {
                  const customer = getCustomer(wo);
                  const pct = Math.min(100, ((wo.actualHours || 0) / (wo.estimatedHours || 1)) * 100);
                  const manifest = JSON.parse((wo as any).partsManifest || "[]");
                  return (
                    <div
                      key={wo.id}
                      className={`kanban-card border-l-2 ${stage.border} cursor-pointer hover:bg-white/5 transition-colors`}
                      onClick={() => setSelectedWO(wo)}
                      data-testid={`kanban-card-${wo.id}`}
                    >
                      <div className="flex items-start justify-between gap-1 mb-1.5">
                        <div className="text-xs font-bold font-display text-amber-400">{wo.woNumber}</div>
                        {wo.assignedTech && <div className="flex items-center gap-1 text-[10px] text-zinc-600 font-body"><User size={9} />{wo.assignedTech.split(" ")[0]}</div>}
                      </div>
                      {customer && <div className="text-xs text-white font-body leading-tight mb-0.5">{customer.name}</div>}
                      {wo.vehicleInfo && <div className="text-[10px] text-zinc-600 font-body mb-1.5">{wo.vehicleInfo}</div>}
                      {manifest.length > 0 && <div className="text-[10px] text-zinc-600 font-body mb-1.5">{manifest.length} part{manifest.length !== 1 ? "s" : ""}</div>}
                      <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-500" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <div className="flex items-center gap-1 text-[10px] text-zinc-600 font-body"><Clock size={9} />{wo.actualHours}h / {wo.estimatedHours}h</div>
                        <ChevronRight size={11} className="text-zinc-700" />
                      </div>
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
      )}

      {/* List */}
      {view === "list" && (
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
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Parts</th>
                  <th className="text-right px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Hours</th>
                  <th className="px-4 py-2.5"></th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr><td colSpan={8} className="px-4 py-8 text-center text-zinc-600 font-body text-sm">Loading...</td></tr>
                ) : workOrders.length === 0 ? (
                  <tr><td colSpan={8} className="px-4 py-8 text-center text-zinc-600 font-body text-sm">No work orders yet</td></tr>
                ) : workOrders.map(wo => {
                  const customer = getCustomer(wo);
                  const stage = WO_STAGES.find(s => s.value === wo.stage);
                  const pct = Math.min(100, ((wo.actualHours || 0) / (wo.estimatedHours || 1)) * 100);
                  const manifest = JSON.parse((wo as any).partsManifest || "[]");
                  const hasIssue = manifest.some((p: any) => p.partId); // has parts to check
                  return (
                    <tr
                      key={wo.id}
                      className="border-b border-white/5 hover:bg-white/3 transition-colors cursor-pointer"
                      onClick={() => setSelectedWO(wo)}
                      data-testid={`wo-row-${wo.id}`}
                    >
                      <td className="px-4 py-3 text-amber-400 font-semibold font-body">{wo.woNumber}</td>
                      <td className="px-4 py-3 text-sm text-white font-body">{customer?.name || "—"}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 text-xs text-zinc-400 font-body"><Car size={12} className="text-zinc-600" />{wo.vehicleInfo || "—"}</div>
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-400 font-body">
                        <div className="flex items-center gap-1.5"><User size={12} className="text-zinc-600" />{wo.assignedTech || "Unassigned"}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`badge-status text-[10px] ${stage?.color || "text-zinc-400"} bg-white/5`}>{stage?.label}</span>
                      </td>
                      <td className="px-4 py-3">
                        {manifest.length > 0 ? (
                          <span className="text-xs text-zinc-400 font-body">{manifest.length} part{manifest.length !== 1 ? "s" : ""}</span>
                        ) : <span className="text-zinc-600 text-xs font-body">—</span>}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-zinc-400 font-body">{wo.actualHours}h / {wo.estimatedHours}h</td>
                      <td className="px-4 py-3"><ChevronRight size={14} className="text-zinc-600" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Detail Drawer */}
      {liveWO && (
        <WODetailDrawer
          wo={liveWO}
          deals={deals}
          customers={customers}
          parts={parts}
          onClose={() => setSelectedWO(null)}
        />
      )}

      {/* New WO Dialog */}
      <NewWODialog open={showNew} onClose={() => setShowNew(false)} onSubmit={d => createMutation.mutate(d)} isPending={createMutation.isPending} deals={deals} customers={customers} />
    </div>
  );
}

// ── QC Checklist Dialog ────────────────────────────────────────────────────────
function QcChecklistDialog({ workOrder, onClose, onAdvance }: { workOrder: WorkOrder; onClose: () => void; onAdvance: () => void }) {
  const { user } = useAuth();
  const { toast } = useToast();

  const { data: existing, isLoading } = useQuery<any>({
    queryKey: [`/api/qc-checklists/${workOrder.id}`],
    queryFn: () => apiRequest("GET", `/api/qc-checklists/${workOrder.id}`).then(r => r.json()),
  });

  const [items, setItems] = useState<{ label: string; checked: boolean; checkedBy: string }[]>([]);
  const [initialized, setInitialized] = useState(false);

  if (!isLoading && !initialized) {
    if (existing?.id && existing?.items) {
      const parsed = typeof existing.items === "string" ? JSON.parse(existing.items) : existing.items;
      setItems(parsed);
    } else {
      setItems(DEFAULT_QC_ITEMS.map(label => ({ label, checked: false, checkedBy: "" })));
    }
    setInitialized(true);
  }

  const saveMutation = useMutation({
    mutationFn: (data: any) => {
      if (existing?.id) return apiRequest("PATCH", `/api/qc-checklists/${existing.id}`, data).then(r => r.json());
      return apiRequest("POST", "/api/qc-checklists", { workOrderId: workOrder.id, ...data }).then(r => r.json());
    },
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: [`/api/qc-checklists/${workOrder.id}`] }); toast({ title: "QC checklist saved" }); },
  });

  const allChecked = items.length > 0 && items.every(i => i.checked);
  const checkedCount = items.filter(i => i.checked).length;
  const toggleItem = (idx: number) => setItems(prev => prev.map((item, i) => i !== idx ? item : { ...item, checked: !item.checked, checkedBy: !item.checked ? (user?.displayName || "Unknown") : "" }));

  return (
    <Dialog open onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="bg-[#161624] border border-white/10 text-white max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2">
            <ClipboardCheck size={16} className="text-yellow-400" /> QC Checklist — {workOrder.woNumber}
          </DialogTitle>
        </DialogHeader>
        <div className="mb-1">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs text-zinc-400 font-body">{checkedCount} / {items.length} complete</span>
            {allChecked && <span className="badge-status bg-emerald-500/10 border-emerald-500/20 text-emerald-400 text-[10px]">All Clear</span>}
          </div>
          <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
            <div className={`h-full rounded-full transition-all ${allChecked ? "bg-emerald-500" : "bg-yellow-500"}`} style={{ width: `${items.length ? (checkedCount / items.length) * 100 : 0}%` }} />
          </div>
        </div>
        {isLoading ? <div className="py-8 text-center text-zinc-600 font-body text-sm">Loading...</div> : (
          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
            {items.map((item, idx) => (
              <div key={idx} className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors ${item.checked ? "bg-emerald-500/8 border-emerald-500/20" : "bg-white/3 border-white/5 hover:bg-white/5"}`} onClick={() => toggleItem(idx)} data-testid={`qc-item-${idx}`}>
                <div className={`w-4 h-4 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors ${item.checked ? "bg-emerald-500 border-emerald-500" : "border-white/20"}`}>
                  {item.checked && <svg viewBox="0 0 10 8" width="10" height="8" fill="none"><path d="M1 4l3 3 5-6" stroke="black" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                </div>
                <div className="flex-1 min-w-0">
                  <div className={`text-xs font-body ${item.checked ? "text-zinc-400 line-through" : "text-white"}`}>{item.label}</div>
                  {item.checked && item.checkedBy && <div className="text-[10px] text-zinc-600 font-body mt-0.5">Checked by {item.checkedBy}</div>}
                </div>
              </div>
            ))}
          </div>
        )}
        <DialogFooter className="gap-2 pt-2">
          <Button variant="ghost" className="text-zinc-400 font-body text-sm" onClick={onClose}>Close</Button>
          <Button variant="outline" className="border-white/10 text-white font-body text-sm" onClick={() => saveMutation.mutate({ items: JSON.stringify(items) })} disabled={saveMutation.isPending} data-testid="btn-qc-save">{saveMutation.isPending ? "Saving..." : "Save"}</Button>
          <Button className={`font-body text-sm font-semibold ${allChecked ? "bg-emerald-500 hover:bg-emerald-400 text-black" : "bg-white/10 text-zinc-500 cursor-not-allowed"}`} onClick={() => { if (!allChecked) return; saveMutation.mutate({ items: JSON.stringify(items) }); onAdvance(); }} disabled={!allChecked} data-testid="btn-qc-advance">Advance to Ready for Pickup</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── New WO Dialog ──────────────────────────────────────────────────────────────
function NewWODialog({ open, onClose, onSubmit, isPending, deals, customers }: any) {
  const { register, handleSubmit, reset, setValue } = useForm();
  return (
    <Dialog open={open} onOpenChange={v => { if (!v) { reset(); onClose(); } }}>
      <DialogContent className="bg-[#161624] border border-white/10 text-white max-w-md">
        <DialogHeader><DialogTitle className="font-display">New Work Order</DialogTitle></DialogHeader>
        <form onSubmit={handleSubmit(d => onSubmit({ ...d, dealId: Number(d.dealId), estimatedHours: Number(d.estimatedHours) || 0, actualHours: 0 }))} className="space-y-3">
          <div><Label className="text-xs text-zinc-400 font-body">WO Number *</Label><Input {...register("woNumber", { required: true })} placeholder="WO-2026-XXXX" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" /></div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Deal *</Label>
            <Select onValueChange={v => setValue("dealId", v)}>
              <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm"><SelectValue placeholder="Select deal" /></SelectTrigger>
              <SelectContent>
                {deals.map((d: Deal) => { const c = customers.find((cu: Customer) => cu.id === d.customerId); return <SelectItem key={d.id} value={String(d.id)} className="font-body text-sm">{c?.name} — {[d.vehicleYear, d.vehicleMake, d.vehicleModel].filter(Boolean).join(" ") || `Deal #${d.id}`}</SelectItem>; })}
              </SelectContent>
            </Select>
          </div>
          <div><Label className="text-xs text-zinc-400 font-body">Vehicle Info</Label><Input {...register("vehicleInfo")} placeholder="Year Make Model · VIN" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs text-zinc-400 font-body">Assigned Tech</Label><Input {...register("assignedTech")} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" /></div>
            <div><Label className="text-xs text-zinc-400 font-body">Est. Hours</Label><Input {...register("estimatedHours")} type="number" step="0.5" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" /></div>
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Stage</Label>
            <Select onValueChange={v => setValue("stage", v)} defaultValue="po_received">
              <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>{WO_STAGES.map(s => <SelectItem key={s.value} value={s.value} className="text-xs font-body">{s.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" className="text-zinc-400 font-body text-sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={isPending} className="bg-amber-500 text-black hover:bg-amber-400 font-body text-sm font-semibold" data-testid="btn-submit-wo">{isPending ? "Creating..." : "Create Work Order"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
