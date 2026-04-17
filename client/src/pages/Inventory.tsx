import { useState, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Package, Plus, AlertTriangle, TrendingDown, Search, Edit2, Trash2, Layers, History, Upload, X, Archive, ArchiveRestore } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useForm } from "react-hook-form";
import { useToast } from "@/hooks/use-toast";
import type { Part, PartCostHistory } from "@shared/schema";

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

export default function Inventory() {
  const [search, setSearch] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [editPart, setEditPart] = useState<Part | null>(null);
  const [costHistoryPart, setCostHistoryPart] = useState<Part | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const { toast } = useToast();
  const { canViewProfitability } = useAuth();

  const { data: parts = [], isLoading } = useQuery<Part[]>({
    queryKey: ["/api/parts", showArchived],
    queryFn: () => apiRequest("GET", `/api/parts${showArchived ? "?includeArchived=true" : ""}`).then(r => r.json()),
  });

  const archiveMutation = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/parts/${id}/archive`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/parts"] });
      toast({ title: "Part archived" });
    },
  });

  const restoreMutation = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/parts/${id}/restore`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/parts"] });
      toast({ title: "Part restored" });
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/parts", data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/parts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setShowNew(false);
      toast({ title: "Part added to inventory" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiRequest("PATCH", `/api/parts/${id}`, data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/parts"] });
      setEditPart(null);
      toast({ title: "Part updated" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/parts/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/parts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      toast({ title: "Part removed" });
    },
  });

  const categories = ["all", ...Array.from(new Set(parts.map(p => p.category).filter(Boolean)))];

  const filtered = parts.filter(p => {
    const matchSearch = (
      p.partNumber.toLowerCase().includes(search.toLowerCase()) ||
      p.description.toLowerCase().includes(search.toLowerCase()) ||
      (p.manufacturer || "").toLowerCase().includes(search.toLowerCase())
    );
    const matchCat = categoryFilter === "all" || p.category === categoryFilter;
    return matchSearch && matchCat;
  });

  const lowStock = parts.filter(p => p.reorderPoint && p.currentStock !== null && p.currentStock <= p.reorderPoint);
  const totalValue = parts.reduce((sum, p) => sum + (p.costPrice || 0) * (p.currentStock || 0), 0);

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-display font-bold text-white">Inventory</h1>
          <p className="text-xs text-zinc-500 font-body mt-0.5">Parts database, stock levels, and pricing</p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setShowImport(true)}
            className="border-white/10 text-zinc-400 hover:text-white text-xs font-body" data-testid="button-import-csv">
            <Upload size={13} className="mr-1.5" /> Import CSV
          </Button>
          <Button size="sm" variant="outline"
            onClick={() => setShowArchived(v => !v)}
            className={`border-white/10 text-xs font-body ${showArchived ? "text-amber-400 border-amber-500/30" : "text-zinc-400 hover:text-white"}`}
            data-testid="button-toggle-archived">
            <Archive size={13} className="mr-1.5" /> {showArchived ? "Hide Archived" : "Show Archived"}
          </Button>
          <Button size="sm" className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold" onClick={() => setShowNew(true)} data-testid="button-add-part">
            <Plus size={14} className="mr-1.5" /> Add Part
          </Button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-4 gap-3">
        <div className="kpi-card">
          <div className="text-xs text-zinc-500 font-body">Total Parts</div>
          <div className="text-2xl font-bold font-display text-white mt-1">{parts.length}</div>
        </div>
        <div className="kpi-card">
          <div className="text-xs text-zinc-500 font-body">Inventory Value (Cost)</div>
          <div className="text-xl font-bold font-display text-white mt-1">{fmt(totalValue)}</div>
        </div>
        <div className={`kpi-card ${lowStock.length > 0 ? "border-red-500/20" : ""}`}>
          <div className="flex items-center gap-1.5 text-xs font-body" style={{ color: lowStock.length > 0 ? "#f87171" : "#71717a" }}>
            {lowStock.length > 0 && <AlertTriangle size={12} />}
            Low Stock Alerts
          </div>
          <div className={`text-2xl font-bold font-display mt-1 ${lowStock.length > 0 ? "text-red-400" : "text-white"}`}>{lowStock.length}</div>
        </div>
        <div className="kpi-card">
          <div className="text-xs text-zinc-500 font-body">Categories</div>
          <div className="text-2xl font-bold font-display text-white mt-1">{categories.length - 1}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            className="w-full pl-8 pr-3 py-2 bg-white/5 border border-white/10 rounded-lg text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50 font-body"
            placeholder="Search parts, manufacturers..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            data-testid="input-inventory-search"
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-40 bg-white/5 border-white/10 text-xs font-body h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {categories.map(c => (
              <SelectItem key={c} value={c} className="text-xs font-body capitalize">{c === "all" ? "All Categories" : c}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Low Stock Alerts */}
      {lowStock.length > 0 && (
        <div className="bg-red-500/5 border border-red-500/20 rounded-lg p-3 flex flex-wrap gap-2">
          <div className="flex items-center gap-2 text-xs text-red-400 font-semibold font-body w-full mb-1">
            <AlertTriangle size={13} />
            {lowStock.length} part{lowStock.length > 1 ? "s" : ""} at or below reorder point
          </div>
          {lowStock.map(p => (
            <span key={p.id} className="text-xs bg-red-500/15 text-red-300 px-2 py-0.5 rounded font-body">
              {p.partNumber} · {p.currentStock} {p.unitOfMeasure} (reorder @ {p.reorderPoint})
            </span>
          ))}
        </div>
      )}

      {/* Parts Table */}
      <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5">
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Part #</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Description</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Category</th>
                <th className="text-right px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Stock</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Costing</th>
                {canViewProfitability && <th className="text-right px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Cost</th>}
                <th className="text-right px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Govt Price</th>
                <th className="text-right px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Commercial</th>
                {canViewProfitability && <th className="text-right px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Margin</th>}
                <th className="px-4 py-2.5"></th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={10} className="px-4 py-8 text-center text-zinc-600 text-sm font-body">Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={10} className="px-4 py-8 text-center text-zinc-600 text-sm font-body">No parts found</td></tr>
              ) : filtered.map(part => {
                const isLow = part.reorderPoint !== null && (part.currentStock || 0) <= part.reorderPoint;
                const margin = part.sellPriceCommercial && part.costPrice && part.costPrice > 0
                  ? (((part.sellPriceCommercial - part.costPrice) / part.costPrice) * 100).toFixed(0)
                  : null;
                return (
                  <tr key={part.id} className={`border-b border-white/5 hover:bg-white/3 transition-colors ${isLow ? "bg-red-500/3" : ""} ${part.archivedAt ? "opacity-50" : ""}`} data-testid={`part-row-${part.id}`}>
                    <td className="px-4 py-3 text-amber-400 font-semibold text-xs font-body">
                      {part.archivedAt && <span className="text-[9px] bg-zinc-700/50 text-zinc-500 px-1 py-0.5 rounded mr-1 font-body">ARCHIVED</span>}
                      {part.partNumber}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-sm text-white font-body">{part.description}</div>
                      {part.manufacturer && <div className="text-xs text-zinc-600 font-body">{part.manufacturer}</div>}
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs bg-white/5 text-zinc-400 px-2 py-0.5 rounded font-body">{part.category || "—"}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className={`text-sm font-semibold font-body ${isLow ? "text-red-400" : "text-white"}`}>
                        {part.currentStock} {part.unitOfMeasure}
                      </div>
                      {isLow && <div className="text-[10px] text-red-500 font-body">LOW STOCK</div>}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-body font-semibold ${part.costingMethod === 'fifo' ? 'bg-violet-500/15 text-violet-400' : 'bg-blue-500/15 text-blue-400'}`}>
                        {(part.costingMethod || 'average').toUpperCase()}
                      </span>
                    </td>
                    {canViewProfitability && <td className="px-4 py-3 text-right text-sm text-zinc-400 font-body">{fmt(part.costPrice || 0)}</td>}
                    <td className="px-4 py-3 text-right text-sm text-white font-body">{fmt(part.sellPriceGovt || 0)}</td>
                    <td className="px-4 py-3 text-right text-sm text-white font-body">{fmt(part.sellPriceCommercial || 0)}</td>
                    {canViewProfitability && <td className="px-4 py-3 text-right">
                      {margin && (
                        <span className="text-xs text-emerald-400 font-body">+{margin}%</span>
                      )}
                    </td>}
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          className="p-1.5 text-zinc-600 hover:text-blue-400 transition-colors"
                          onClick={() => setCostHistoryPart(part)}
                          title="Cost History"
                          data-testid={`button-cost-history-${part.id}`}
                        >
                          <History size={13} />
                        </button>
                        <button
                          className="p-1.5 text-zinc-600 hover:text-amber-400 transition-colors"
                          onClick={() => setEditPart(part)}
                          data-testid={`button-edit-part-${part.id}`}
                        >
                          <Edit2 size={13} />
                        </button>
                        {part.archivedAt ? (
                          <button
                            className="p-1.5 text-zinc-600 hover:text-emerald-400 transition-colors"
                            onClick={() => restoreMutation.mutate(part.id)}
                            title="Restore"
                            data-testid={`button-restore-part-${part.id}`}
                          >
                            <ArchiveRestore size={13} />
                          </button>
                        ) : (
                          <>
                            <button
                              className="p-1.5 text-zinc-600 hover:text-orange-400 transition-colors"
                              onClick={() => archiveMutation.mutate(part.id)}
                              title="Archive"
                              data-testid={`button-archive-part-${part.id}`}
                            >
                              <Archive size={13} />
                            </button>
                            <button
                              className="p-1.5 text-zinc-600 hover:text-red-400 transition-colors"
                              onClick={() => deleteMutation.mutate(part.id)}
                              data-testid={`button-delete-part-${part.id}`}
                            >
                              <Trash2 size={13} />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* New/Edit Part Dialog */}
      <PartDialog
        open={showNew || !!editPart}
        part={editPart}
        onClose={() => { setShowNew(false); setEditPart(null); }}
        onSubmit={data => {
          if (editPart) {
            updateMutation.mutate({ id: editPart.id, data });
          } else {
            createMutation.mutate(data);
          }
        }}
        isPending={createMutation.isPending || updateMutation.isPending}
      />

      {/* Cost History Dialog */}
      {costHistoryPart && (
        <CostHistoryDialog part={costHistoryPart} onClose={() => setCostHistoryPart(null)} />
      )}

      {/* CSV Import Dialog */}
      {showImport && (
        <CsvImportDialog onClose={() => setShowImport(false)} />
      )}
    </div>
  );
}

function PartDialog({ open, part, onClose, onSubmit, isPending }: any) {
  const { register, handleSubmit, reset, setValue } = useForm({
    defaultValues: part || {},
  });

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) { reset(); onClose(); } }}>
      <DialogContent className="bg-[#161624] border border-white/10 text-white max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">{part ? "Edit Part" : "Add Part"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(d => onSubmit({
          ...d,
          currentStock: Number(d.currentStock) || 0,
          reorderPoint: Number(d.reorderPoint) || 0,
          reorderQty: Number(d.reorderQty) || 0,
          costPrice: Number(d.costPrice) || 0,
          sellPriceGovt: Number(d.sellPriceGovt) || 0,
          sellPriceCommercial: Number(d.sellPriceCommercial) || 0,
          sellPriceRetail: Number(d.sellPriceRetail) || 0,
        }))} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Part Number *</Label>
              <Input {...register("partNumber", { required: true })} defaultValue={part?.partNumber} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Category</Label>
              <Input {...register("category")} defaultValue={part?.category} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Description *</Label>
            <Input {...register("description", { required: true })} defaultValue={part?.description} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Manufacturer</Label>
              <Input {...register("manufacturer")} defaultValue={part?.manufacturer} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Supplier</Label>
              <Input {...register("supplier")} defaultValue={part?.supplier} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Current Stock</Label>
              <Input {...register("currentStock")} type="number" step="0.01" defaultValue={part?.currentStock ?? 0} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Reorder Point</Label>
              <Input {...register("reorderPoint")} type="number" step="0.01" defaultValue={part?.reorderPoint ?? 0} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Reorder Qty</Label>
              <Input {...register("reorderQty")} type="number" step="0.01" defaultValue={part?.reorderQty ?? 0} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Costing Method</Label>
            <Select onValueChange={v => setValue("costingMethod", v)} defaultValue={part?.costingMethod || "average"}>
              <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="average" className="text-xs font-body">Weighted Average Cost</SelectItem>
                <SelectItem value="fifo" className="text-xs font-body">FIFO (First In, First Out)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="text-xs text-zinc-500 font-semibold uppercase tracking-wider font-body pt-1">Pricing</div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Cost Price</Label>
              <Input {...register("costPrice")} type="number" step="0.01" defaultValue={part?.costPrice ?? 0} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Govt Price</Label>
              <Input {...register("sellPriceGovt")} type="number" step="0.01" defaultValue={part?.sellPriceGovt ?? 0} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Commercial Price</Label>
              <Input {...register("sellPriceCommercial")} type="number" step="0.01" defaultValue={part?.sellPriceCommercial ?? 0} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Retail Price</Label>
              <Input {...register("sellPriceRetail")} type="number" step="0.01" defaultValue={part?.sellPriceRetail ?? 0} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" className="text-zinc-400 font-body text-sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={isPending} className="bg-amber-500 text-black hover:bg-amber-400 font-body text-sm font-semibold" data-testid="button-submit-part">
              {isPending ? "Saving..." : part ? "Update Part" : "Add Part"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Cost History Dialog ───────────────────────────────────────────────────────
function CostHistoryDialog({ part, onClose }: { part: Part; onClose: () => void }) {
  const { toast } = useToast();
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ date: new Date().toISOString().split("T")[0], vendor: "", unitCost: "", quantity: "1", poNumber: "", notes: "" });

  const { data: history = [], isLoading } = useQuery<PartCostHistory[]>({
    queryKey: ["/api/parts", part.id, "cost-history"],
    queryFn: () => apiRequest("GET", `/api/parts/${part.id}/cost-history`).then(r => r.json()),
  });

  const addMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", `/api/parts/${part.id}/cost-history`, data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/parts", part.id, "cost-history"] });
      setShowAdd(false);
      setForm({ date: new Date().toISOString().split("T")[0], vendor: "", unitCost: "", quantity: "1", poNumber: "", notes: "" });
      toast({ title: "Cost entry added" });
    },
  });

  const avgCost = history.length > 0
    ? history.reduce((s, h) => s + (h.unitCost || 0), 0) / history.length
    : 0;
  const latestCost = history[0]?.unitCost ?? 0;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="bg-[#161624] border-white/10 text-white max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-base font-bold">
            Cost History — {part.partNumber}
          </DialogTitle>
        </DialogHeader>

        {/* Summary */}
        <div className="grid grid-cols-3 gap-3 mt-2">
          <div className="bg-white/3 border border-white/8 rounded-lg p-3">
            <div className="text-[10px] text-zinc-500 font-body uppercase tracking-wider">Current Cost</div>
            <div className="text-base font-bold font-display text-amber-400 mt-1">{fmt(part.costPrice || 0)}</div>
          </div>
          <div className="bg-white/3 border border-white/8 rounded-lg p-3">
            <div className="text-[10px] text-zinc-500 font-body uppercase tracking-wider">Avg (History)</div>
            <div className="text-base font-bold font-display text-white mt-1">{fmt(avgCost)}</div>
          </div>
          <div className="bg-white/3 border border-white/8 rounded-lg p-3">
            <div className="text-[10px] text-zinc-500 font-body uppercase tracking-wider">Latest Entry</div>
            <div className="text-base font-bold font-display text-white mt-1">{history.length > 0 ? fmt(latestCost) : "—"}</div>
          </div>
        </div>

        {/* History Table */}
        <div className="mt-3 bg-[#0d0d1a] border border-white/8 rounded-lg overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-white/8">
                <th className="text-left px-3 py-2 text-zinc-500 font-semibold font-body">Date</th>
                <th className="text-left px-3 py-2 text-zinc-500 font-semibold font-body">Vendor</th>
                <th className="text-right px-3 py-2 text-zinc-500 font-semibold font-body">Unit Cost</th>
                <th className="text-right px-3 py-2 text-zinc-500 font-semibold font-body">Qty</th>
                <th className="text-left px-3 py-2 text-zinc-500 font-semibold font-body">PO #</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={5} className="px-3 py-6 text-center text-zinc-600 font-body">Loading...</td></tr>
              ) : history.length === 0 ? (
                <tr><td colSpan={5} className="px-3 py-6 text-center text-zinc-600 font-body">No cost history recorded</td></tr>
              ) : history.map(h => (
                <tr key={h.id} className="border-b border-white/5 hover:bg-white/3">
                  <td className="px-3 py-2 text-zinc-300 font-body">{h.date}</td>
                  <td className="px-3 py-2 text-zinc-400 font-body">{h.vendor || "—"}</td>
                  <td className="px-3 py-2 text-right text-amber-400 font-body font-semibold">{fmt(h.unitCost)}</td>
                  <td className="px-3 py-2 text-right text-zinc-400 font-body">{h.quantity}</td>
                  <td className="px-3 py-2 text-zinc-500 font-body font-mono text-[10px]">{h.poNumber || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Add Entry */}
        {showAdd ? (
          <div className="mt-3 bg-white/3 border border-white/8 rounded-lg p-3 space-y-3">
            <div className="text-xs font-semibold text-zinc-400 font-body">New Cost Entry</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[10px] text-zinc-500 font-body">Date</Label>
                <Input type="date" value={form.date} onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body h-8" data-testid="input-cost-date" />
              </div>
              <div>
                <Label className="text-[10px] text-zinc-500 font-body">Vendor</Label>
                <Input value={form.vendor} onChange={e => setForm(f => ({ ...f, vendor: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body h-8" data-testid="input-cost-vendor" />
              </div>
              <div>
                <Label className="text-[10px] text-zinc-500 font-body">Unit Cost *</Label>
                <Input type="number" step="0.01" value={form.unitCost} onChange={e => setForm(f => ({ ...f, unitCost: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body h-8" data-testid="input-cost-unit" />
              </div>
              <div>
                <Label className="text-[10px] text-zinc-500 font-body">Quantity</Label>
                <Input type="number" step="0.01" value={form.quantity} onChange={e => setForm(f => ({ ...f, quantity: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body h-8" data-testid="input-cost-qty" />
              </div>
              <div>
                <Label className="text-[10px] text-zinc-500 font-body">PO Number</Label>
                <Input value={form.poNumber} onChange={e => setForm(f => ({ ...f, poNumber: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body h-8" data-testid="input-cost-po" />
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={() => setShowAdd(false)} className="border-white/10 text-zinc-400 text-xs font-body">Cancel</Button>
              <Button size="sm" onClick={() => addMutation.mutate({ ...form, unitCost: parseFloat(form.unitCost), quantity: parseFloat(form.quantity) })}
                disabled={!form.unitCost || addMutation.isPending}
                className="bg-amber-500 text-black hover:bg-amber-400 text-xs font-body font-semibold" data-testid="button-add-cost-entry">
                Add Entry
              </Button>
            </div>
          </div>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setShowAdd(true)} className="border-white/10 text-zinc-400 hover:text-white text-xs font-body mt-2" data-testid="button-show-add-cost">
            <Plus size={12} className="mr-1.5" /> Add Manual Entry
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ── CSV Import Dialog ─────────────────────────────────────────────────────────
function CsvImportDialog({ onClose }: { onClose: () => void }) {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<any[]>([]);
  const [fileName, setFileName] = useState("");
  const [result, setResult] = useState<{ created: number; errors: string[] } | null>(null);

  const importMutation = useMutation({
    mutationFn: (rows: any[]) => apiRequest("POST", "/api/parts/bulk-import", rows).then(r => r.json()),
    onSuccess: (data) => {
      setResult(data);
      queryClient.invalidateQueries({ queryKey: ["/api/parts"] });
      toast({ title: `Import complete: ${data.created} parts created` });
    },
    onError: () => toast({ title: "Import failed", variant: "destructive" }),
  });

  function parseCSV(text: string): any[] {
    const lines = text.split(/\r?\n/).filter(l => l.trim());
    if (lines.length < 2) return [];
    const headers = lines[0].split(",").map(h => h.trim().toLowerCase().replace(/\s+/g, "_").replace(/[^a-z0-9_]/g, ""));
    const COL_MAP: Record<string, string> = {
      "part_number": "partNumber", "part_#": "partNumber", "partno": "partNumber",
      "description": "description", "desc": "description",
      "category": "category", "cat": "category",
      "manufacturer": "manufacturer", "mfr": "manufacturer",
      "supplier": "supplier", "vendor": "supplier",
      "cost_price": "costPrice", "cost": "costPrice", "unit_cost": "costPrice",
      "sell_price_govt": "sellPriceGovt", "govt_price": "sellPriceGovt",
      "sell_price_commercial": "sellPriceCommercial", "commercial_price": "sellPriceCommercial",
      "sell_price_retail": "sellPriceRetail", "retail_price": "sellPriceRetail",
      "reorder_point": "reorderPoint", "reorder_qty": "reorderQty",
    };
    return lines.slice(1).map(line => {
      const vals = line.split(",").map(v => v.trim().replace(/^"|"$/g, ""));
      const obj: any = { costLayers: "[]" };
      headers.forEach((h, i) => {
        const key = COL_MAP[h] || h;
        obj[key] = vals[i] ?? "";
      });
      // coerce numbers
      for (const k of ["costPrice", "sellPriceGovt", "sellPriceCommercial", "sellPriceRetail", "reorderPoint", "reorderQty", "currentStock"]) {
        if (obj[k] !== undefined) obj[k] = parseFloat(obj[k]) || 0;
      }
      if (!obj.partNumber) obj.partNumber = `IMPORT-${Date.now()}`;
      if (!obj.description) obj.description = obj.partNumber;
      return obj;
    }).filter(r => r.partNumber && r.description);
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResult(null);
    const reader = new FileReader();
    reader.onload = ev => {
      const text = ev.target?.result as string;
      const rows = parseCSV(text);
      setPreview(rows.slice(0, 10));
    };
    reader.readAsText(file);
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="bg-[#161624] border-white/10 text-white max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-base font-bold">Import Parts from CSV</DialogTitle>
        </DialogHeader>

        <div className="text-xs text-zinc-500 font-body mb-3">
          Expected columns: Part Number, Description, Category, Manufacturer, Supplier, Cost Price, Sell Price Govt, Sell Price Commercial, Sell Price Retail, Reorder Point, Reorder Qty
        </div>

        <div
          className="border-2 border-dashed border-white/10 rounded-lg p-6 text-center cursor-pointer hover:border-amber-400/30 transition-colors"
          onClick={() => fileRef.current?.click()}
          data-testid="csv-drop-zone"
        >
          <Upload size={20} className="text-zinc-600 mx-auto mb-2" />
          <div className="text-sm font-body text-zinc-400">{fileName || "Click to select CSV file"}</div>
          <div className="text-[10px] text-zinc-600 font-body mt-1">Accepts .csv</div>
        </div>
        <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} data-testid="input-csv-file" />

        {preview.length > 0 && !result && (
          <div className="mt-3">
            <div className="text-xs font-semibold text-zinc-400 font-body mb-2">Preview ({preview.length} of {preview.length} rows shown)</div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/8">
                    <th className="text-left px-2 py-1.5 text-zinc-500 font-body">Part #</th>
                    <th className="text-left px-2 py-1.5 text-zinc-500 font-body">Description</th>
                    <th className="text-left px-2 py-1.5 text-zinc-500 font-body">Category</th>
                    <th className="text-right px-2 py-1.5 text-zinc-500 font-body">Cost</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((row, i) => (
                    <tr key={i} className="border-b border-white/5">
                      <td className="px-2 py-1.5 text-amber-400 font-body font-mono">{row.partNumber}</td>
                      <td className="px-2 py-1.5 text-zinc-300 font-body">{row.description}</td>
                      <td className="px-2 py-1.5 text-zinc-500 font-body">{row.category || "—"}</td>
                      <td className="px-2 py-1.5 text-right text-zinc-400 font-body">{row.costPrice ? fmt(row.costPrice) : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {result && (
          <div className={`mt-3 p-3 rounded-lg border ${result.errors.length === 0 ? "bg-emerald-500/10 border-emerald-500/20" : "bg-amber-500/10 border-amber-500/20"}`}>
            <div className="text-sm font-semibold font-body text-white">{result.created} parts created successfully</div>
            {result.errors.length > 0 && (
              <div className="mt-2 space-y-1">
                {result.errors.map((e, i) => <div key={i} className="text-xs text-red-400 font-body">{e}</div>)}
              </div>
            )}
          </div>
        )}

        <DialogFooter className="mt-4">
          <Button variant="outline" size="sm" onClick={onClose} className="border-white/10 text-zinc-400 text-xs font-body">Close</Button>
          {preview.length > 0 && !result && (
            <Button size="sm" onClick={() => importMutation.mutate(preview)}
              disabled={importMutation.isPending}
              className="bg-amber-500 text-black hover:bg-amber-400 text-xs font-body font-semibold" data-testid="button-confirm-import">
              {importMutation.isPending ? "Importing..." : `Import ${preview.length} Parts`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
