import { useState, useRef, useEffect, useCallback } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Package, Plus, AlertTriangle, Search, Edit2, Trash2,
  History, Upload, Archive, ArchiveRestore, Download, Printer,
  ChevronUp, ChevronDown, ChevronsUpDown, X,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { useForm, Controller } from "react-hook-form";
import { useToast } from "@/hooks/use-toast";
import type { Part, PartCostHistory, Vendor } from "@shared/schema";
import NotesPanel from "@/components/NotesPanel";
import { printDocument, fmtCurrency } from "@/lib/pdfExport";

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

// ── Vendor Select with "Add new" option ──────────────────────────────────────
function VendorSelect({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState("");
  const { toast } = useToast();

  const { data: vendors = [] } = useQuery<Vendor[]>({
    queryKey: ["/api/vendors"],
    queryFn: () => apiRequest("GET", "/api/vendors").then((r) => r.json()),
  });

  const createVendorMutation = useMutation({
    mutationFn: (name: string) =>
      apiRequest("POST", "/api/vendors", { name }).then((r) => r.json()),
    onSuccess: (newVendor: Vendor) => {
      queryClient.invalidateQueries({ queryKey: ["/api/vendors"] });
      onChange(newVendor.name);
      setShowNew(false);
      setNewName("");
      toast({ title: `Vendor "${newVendor.name}" created` });
    },
    onError: () => toast({ title: "Failed to create vendor", variant: "destructive" }),
  });

  return (
    <>
      <Select
        value={value || ""}
        onValueChange={(v) => {
          if (v === "__add_new__") {
            setShowNew(true);
          } else {
            onChange(v);
          }
        }}
      >
        <SelectTrigger className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm h-9">
          <SelectValue placeholder={placeholder || "Select vendor…"} />
        </SelectTrigger>
        <SelectContent>
          {vendors.map((v) => (
            <SelectItem key={v.id} value={v.name} className="text-xs font-body">
              {v.name}
            </SelectItem>
          ))}
          <SelectItem value="__add_new__" className="text-xs font-body text-amber-400 border-t border-white/10 mt-1 pt-1">
            + Add new vendor…
          </SelectItem>
        </SelectContent>
      </Select>

      {/* Add vendor mini-dialog */}
      <Dialog open={showNew} onOpenChange={(v) => { if (!v) { setShowNew(false); setNewName(""); } }}>
        <DialogContent className="bg-[#161624] border border-white/10 text-white max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-sm">New Vendor</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Vendor Name *</Label>
              <Input
                className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newName.trim()) {
                    createVendorMutation.mutate(newName.trim());
                  }
                }}
                autoFocus
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              size="sm"
              className="text-zinc-400 font-body text-xs"
              onClick={() => { setShowNew(false); setNewName(""); }}
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!newName.trim() || createVendorMutation.isPending}
              className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold"
              onClick={() => createVendorMutation.mutate(newName.trim())}
            >
              {createVendorMutation.isPending ? "Creating…" : "Create"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

// ── Part Dialog (create / edit) ───────────────────────────────────────────────
type PartFormValues = {
  partNumber: string;
  description: string;
  category: string;
  manufacturer: string;
  supplier: string;
  unitOfMeasure: string;
  currentStock: number;
  reorderPoint: number;
  reorderQty: number;
  costingMethod: string;
  costPrice: number;
  sellPriceGovt: number;
  marginPct: number;
  markupPct: number;
  notes: string;
};

function PartDialog({
  open,
  part,
  onClose,
  onSubmit,
  isPending,
  canViewCost,
}: {
  open: boolean;
  part: Part | null;
  onClose: () => void;
  onSubmit: (data: any) => void;
  isPending: boolean;
  canViewCost: boolean;
}) {
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    control,
  } = useForm<PartFormValues>({
    defaultValues: part
      ? {
          partNumber: part.partNumber,
          description: part.description,
          category: part.category || "",
          manufacturer: part.manufacturer || "",
          supplier: part.supplier || "",
          unitOfMeasure: part.unitOfMeasure || "",
          currentStock: part.currentStock ?? 0,
          reorderPoint: part.reorderPoint ?? 0,
          reorderQty: part.reorderQty ?? 0,
          costingMethod: part.costingMethod || "average",
          costPrice: part.costPrice ?? 0,
          sellPriceGovt: part.sellPriceGovt ?? 0,
          marginPct: part.marginPct ?? 0,
          markupPct: part.markupPct ?? 0,
          notes: "",
        }
      : {
          partNumber: "",
          description: "",
          category: "",
          manufacturer: "",
          supplier: "",
          unitOfMeasure: "ea",
          currentStock: 0,
          reorderPoint: 0,
          reorderQty: 0,
          costingMethod: "average",
          costPrice: 0,
          sellPriceGovt: 0,
          marginPct: 0,
          markupPct: 0,
          notes: "",
        },
  });

  // Fix edit bug: reset form when editPart changes
  useEffect(() => {
    if (part) {
      reset({
        partNumber: part.partNumber,
        description: part.description,
        category: part.category || "",
        manufacturer: part.manufacturer || "",
        supplier: part.supplier || "",
        unitOfMeasure: part.unitOfMeasure || "",
        currentStock: part.currentStock ?? 0,
        reorderPoint: part.reorderPoint ?? 0,
        reorderQty: part.reorderQty ?? 0,
        costingMethod: part.costingMethod || "average",
        costPrice: part.costPrice ?? 0,
        sellPriceGovt: part.sellPriceGovt ?? 0,
        marginPct: part.marginPct ?? 0,
        markupPct: part.markupPct ?? 0,
        notes: "",
      });
    } else {
      reset({
        partNumber: "",
        description: "",
        category: "",
        manufacturer: "",
        supplier: "",
        unitOfMeasure: "ea",
        currentStock: 0,
        reorderPoint: 0,
        reorderQty: 0,
        costingMethod: "average",
        costPrice: 0,
        sellPriceGovt: 0,
        marginPct: 0,
        markupPct: 0,
        notes: "",
      });
    }
  }, [part, reset]);

  const costPrice = watch("costPrice");
  const sellPrice = watch("sellPriceGovt");
  const marginPct = watch("marginPct");
  const markupPct = watch("markupPct");

  // When margin changes → recalc price
  const handleMarginChange = useCallback(
    (rawVal: string) => {
      const m = parseFloat(rawVal);
      if (!isNaN(m) && m < 100) {
        const cost = parseFloat(String(costPrice)) || 0;
        if (cost > 0) {
          const price = cost / (1 - m / 100);
          setValue("sellPriceGovt", Math.round(price * 100) / 100);
          const mk = ((price - cost) / cost) * 100;
          setValue("markupPct", Math.round(mk * 100) / 100);
        }
      }
    },
    [costPrice, setValue]
  );

  // When markup changes → recalc price
  const handleMarkupChange = useCallback(
    (rawVal: string) => {
      const mk = parseFloat(rawVal);
      if (!isNaN(mk)) {
        const cost = parseFloat(String(costPrice)) || 0;
        if (cost > 0) {
          const price = cost * (1 + mk / 100);
          setValue("sellPriceGovt", Math.round(price * 100) / 100);
          const mg = ((price - cost) / price) * 100;
          setValue("marginPct", Math.round(mg * 100) / 100);
        }
      }
    },
    [costPrice, setValue]
  );

  // When price changes manually → recalc margin/markup
  const handlePriceChange = useCallback(
    (rawVal: string) => {
      const price = parseFloat(rawVal);
      const cost = parseFloat(String(costPrice)) || 0;
      if (!isNaN(price) && cost > 0 && price > 0) {
        const mg = ((price - cost) / price) * 100;
        const mk = ((price - cost) / cost) * 100;
        setValue("marginPct", Math.round(mg * 100) / 100);
        setValue("markupPct", Math.round(mk * 100) / 100);
      }
    },
    [costPrice, setValue]
  );

  // When costPrice changes → recalculate price from current margin
  const handleCostChange = useCallback(
    (rawVal: string) => {
      const cost = parseFloat(rawVal);
      const mg = parseFloat(String(marginPct)) || 0;
      if (!isNaN(cost) && cost > 0 && mg > 0 && mg < 100) {
        const price = cost / (1 - mg / 100);
        setValue("sellPriceGovt", Math.round(price * 100) / 100);
        const mk = ((price - cost) / cost) * 100;
        setValue("markupPct", Math.round(mk * 100) / 100);
      }
    },
    [marginPct, setValue]
  );

  function doSubmit(d: PartFormValues) {
    onSubmit({
      partNumber: d.partNumber,
      description: d.description,
      category: d.category,
      manufacturer: d.manufacturer,
      supplier: d.supplier,
      unitOfMeasure: d.unitOfMeasure,
      currentStock: Number(d.currentStock) || 0,
      reorderPoint: Number(d.reorderPoint) || 0,
      reorderQty: Number(d.reorderQty) || 0,
      costingMethod: d.costingMethod,
      costPrice: Number(d.costPrice) || 0,
      sellPriceGovt: Number(d.sellPriceGovt) || 0,
      sellPriceCommercial: Number(d.sellPriceGovt) || 0, // keep in sync
      marginPct: Number(d.marginPct) || 0,
      markupPct: Number(d.markupPct) || 0,
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) {
          reset();
          onClose();
        }
      }}
    >
      <DialogContent className="bg-[#161624] border border-white/10 text-white max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">{part ? "Edit Part" : "Add Part"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(doSubmit)} className="space-y-3">
          {/* Part Number + Category */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Part Number *</Label>
              <Input
                {...register("partNumber", { required: true })}
                className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
              />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Category</Label>
              <Input
                {...register("category")}
                className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <Label className="text-xs text-zinc-400 font-body">Description *</Label>
            <Input
              {...register("description", { required: true })}
              className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
            />
          </div>

          {/* Manufacturer + Supplier (vendor dropdowns) */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Manufacturer</Label>
              <Controller
                control={control}
                name="manufacturer"
                render={({ field }) => (
                  <VendorSelect
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Select manufacturer…"
                  />
                )}
              />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Supplier</Label>
              <Controller
                control={control}
                name="supplier"
                render={({ field }) => (
                  <VendorSelect
                    value={field.value}
                    onChange={field.onChange}
                    placeholder="Select supplier…"
                  />
                )}
              />
            </div>
          </div>

          {/* Stock fields */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Current Stock</Label>
              <Input
                {...register("currentStock")}
                type="number"
                step="0.01"
                className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
              />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Reorder Point</Label>
              <Input
                {...register("reorderPoint")}
                type="number"
                step="0.01"
                className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
              />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Reorder Qty</Label>
              <Input
                {...register("reorderQty")}
                type="number"
                step="0.01"
                className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
              />
            </div>
          </div>

          {/* UOM + Costing Method */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Unit of Measure</Label>
              <Input
                {...register("unitOfMeasure")}
                placeholder="ea"
                className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
              />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Costing Method</Label>
              <Controller
                control={control}
                name="costingMethod"
                render={({ field }) => (
                  <Select onValueChange={field.onChange} value={field.value}>
                    <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="average" className="text-xs font-body">
                        Weighted Average Cost
                      </SelectItem>
                      <SelectItem value="fifo" className="text-xs font-body">
                        FIFO (First In, First Out)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
          </div>

          {/* Pricing Section */}
          <div className="pt-1">
            <div className="text-xs text-zinc-500 font-semibold uppercase tracking-wider font-body mb-3 flex items-center gap-2">
              Pricing
              {!canViewCost && (
                <span className="text-[10px] text-zinc-600 normal-case tracking-normal">
                  (cost fields hidden for your role)
                </span>
              )}
            </div>

            {canViewCost && (
              <>
                {/* Internal Cost */}
                <div className="mb-3">
                  <Label className="text-xs text-zinc-400 font-body">Internal Cost</Label>
                  <Input
                    {...register("costPrice")}
                    type="number"
                    step="0.01"
                    className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
                    onChange={(e) => {
                      register("costPrice").onChange(e);
                      handleCostChange(e.target.value);
                    }}
                  />
                </div>

                {/* Margin / Markup / Price row */}
                <div className="bg-white/3 border border-white/8 rounded-lg p-3 space-y-3">
                  <div className="text-[10px] text-zinc-500 font-body uppercase tracking-wider">
                    Margin / Markup Calculator
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <Label className="text-xs text-zinc-400 font-body">Margin %</Label>
                      <Input
                        {...register("marginPct")}
                        type="number"
                        step="0.01"
                        className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
                        onChange={(e) => {
                          register("marginPct").onChange(e);
                          handleMarginChange(e.target.value);
                        }}
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-zinc-400 font-body">Markup %</Label>
                      <Input
                        {...register("markupPct")}
                        type="number"
                        step="0.01"
                        className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
                        onChange={(e) => {
                          register("markupPct").onChange(e);
                          handleMarkupChange(e.target.value);
                        }}
                      />
                    </div>
                    <div>
                      <Label className="text-xs text-zinc-400 font-body">Price</Label>
                      <Input
                        {...register("sellPriceGovt")}
                        type="number"
                        step="0.01"
                        className="mt-1 bg-amber-500/10 border-amber-500/30 text-amber-300 font-body text-sm font-semibold"
                        onChange={(e) => {
                          register("sellPriceGovt").onChange(e);
                          handlePriceChange(e.target.value);
                        }}
                      />
                    </div>
                  </div>
                  <div className="text-[10px] text-zinc-600 font-body">
                    Change any field — the others update automatically.
                  </div>
                </div>
              </>
            )}

            {/* Price only (non-cost roles) */}
            {!canViewCost && (
              <div>
                <Label className="text-xs text-zinc-400 font-body">Price</Label>
                <Input
                  {...register("sellPriceGovt")}
                  type="number"
                  step="0.01"
                  className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
                />
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              className="text-zinc-400 font-body text-sm"
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="bg-amber-500 text-black hover:bg-amber-400 font-body text-sm font-semibold"
              data-testid="button-submit-part"
            >
              {isPending ? "Saving…" : part ? "Update Part" : "Add Part"}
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
  const [form, setForm] = useState({
    date: new Date().toISOString().split("T")[0],
    vendor: "",
    unitCost: "",
    quantity: "1",
    poNumber: "",
    notes: "",
  });

  const { data: history = [], isLoading } = useQuery<PartCostHistory[]>({
    queryKey: ["/api/parts", part.id, "cost-history"],
    queryFn: () =>
      apiRequest("GET", `/api/parts/${part.id}/cost-history`).then((r) => r.json()),
  });

  const addMutation = useMutation({
    mutationFn: (data: any) =>
      apiRequest("POST", `/api/parts/${part.id}/cost-history`, data).then((r) => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/parts", part.id, "cost-history"] });
      setShowAdd(false);
      setForm({
        date: new Date().toISOString().split("T")[0],
        vendor: "",
        unitCost: "",
        quantity: "1",
        poNumber: "",
        notes: "",
      });
      toast({ title: "Cost entry added" });
    },
  });

  const avgCost =
    history.length > 0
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

        <div className="grid grid-cols-3 gap-3 mt-2">
          <div className="bg-white/3 border border-white/8 rounded-lg p-3">
            <div className="text-[10px] text-zinc-500 font-body uppercase tracking-wider">
              Current Cost
            </div>
            <div className="text-base font-bold font-display text-amber-400 mt-1">
              {fmt(part.costPrice || 0)}
            </div>
          </div>
          <div className="bg-white/3 border border-white/8 rounded-lg p-3">
            <div className="text-[10px] text-zinc-500 font-body uppercase tracking-wider">
              Avg (History)
            </div>
            <div className="text-base font-bold font-display text-white mt-1">{fmt(avgCost)}</div>
          </div>
          <div className="bg-white/3 border border-white/8 rounded-lg p-3">
            <div className="text-[10px] text-zinc-500 font-body uppercase tracking-wider">
              Latest Entry
            </div>
            <div className="text-base font-bold font-display text-white mt-1">
              {history.length > 0 ? fmt(latestCost) : "—"}
            </div>
          </div>
        </div>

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
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-zinc-600 font-body">
                    Loading…
                  </td>
                </tr>
              ) : history.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-6 text-center text-zinc-600 font-body">
                    No cost history recorded
                  </td>
                </tr>
              ) : (
                history.map((h) => (
                  <tr key={h.id} className="border-b border-white/5 hover:bg-white/3">
                    <td className="px-3 py-2 text-zinc-300 font-body">{h.date}</td>
                    <td className="px-3 py-2 text-zinc-400 font-body">{h.vendor || "—"}</td>
                    <td className="px-3 py-2 text-right text-amber-400 font-body font-semibold">
                      {fmt(h.unitCost)}
                    </td>
                    <td className="px-3 py-2 text-right text-zinc-400 font-body">{h.quantity}</td>
                    <td className="px-3 py-2 text-zinc-500 font-body font-mono text-[10px]">
                      {h.poNumber || "—"}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {showAdd ? (
          <div className="mt-3 bg-white/3 border border-white/8 rounded-lg p-3 space-y-3">
            <div className="text-xs font-semibold text-zinc-400 font-body">New Cost Entry</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-[10px] text-zinc-500 font-body">Date</Label>
                <Input
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body h-8"
                  data-testid="input-cost-date"
                />
              </div>
              <div>
                <Label className="text-[10px] text-zinc-500 font-body">Vendor</Label>
                <Input
                  value={form.vendor}
                  onChange={(e) => setForm((f) => ({ ...f, vendor: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body h-8"
                  data-testid="input-cost-vendor"
                />
              </div>
              <div>
                <Label className="text-[10px] text-zinc-500 font-body">Unit Cost *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.unitCost}
                  onChange={(e) => setForm((f) => ({ ...f, unitCost: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body h-8"
                  data-testid="input-cost-unit"
                />
              </div>
              <div>
                <Label className="text-[10px] text-zinc-500 font-body">Quantity</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={form.quantity}
                  onChange={(e) => setForm((f) => ({ ...f, quantity: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body h-8"
                  data-testid="input-cost-qty"
                />
              </div>
              <div>
                <Label className="text-[10px] text-zinc-500 font-body">PO Number</Label>
                <Input
                  value={form.poNumber}
                  onChange={(e) => setForm((f) => ({ ...f, poNumber: e.target.value }))}
                  className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body h-8"
                  data-testid="input-cost-po"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowAdd(false)}
                className="border-white/10 text-zinc-400 text-xs font-body"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  addMutation.mutate({
                    ...form,
                    unitCost: parseFloat(form.unitCost),
                    quantity: parseFloat(form.quantity),
                  })
                }
                disabled={!form.unitCost || addMutation.isPending}
                className="bg-amber-500 text-black hover:bg-amber-400 text-xs font-body font-semibold"
                data-testid="button-add-cost-entry"
              >
                Add Entry
              </Button>
            </div>
          </div>
        ) : (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowAdd(true)}
            className="border-white/10 text-zinc-400 hover:text-white text-xs font-body mt-2"
            data-testid="button-show-add-cost"
          >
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
    mutationFn: (rows: any[]) =>
      apiRequest("POST", "/api/parts/bulk-import", rows).then((r) => r.json()),
    onSuccess: (data) => {
      setResult(data);
      queryClient.invalidateQueries({ queryKey: ["/api/parts"] });
      toast({ title: `Import complete: ${data.created} parts created` });
    },
    onError: () => toast({ title: "Import failed", variant: "destructive" }),
  });

  function parseCSV(text: string): any[] {
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    if (lines.length < 2) return [];
    const headers = lines[0]
      .split(",")
      .map((h) =>
        h
          .trim()
          .toLowerCase()
          .replace(/\s+/g, "_")
          .replace(/[^a-z0-9_]/g, "")
      );
    const COL_MAP: Record<string, string> = {
      part_number: "partNumber",
      "part_#": "partNumber",
      partno: "partNumber",
      description: "description",
      desc: "description",
      category: "category",
      cat: "category",
      manufacturer: "manufacturer",
      mfr: "manufacturer",
      supplier: "supplier",
      vendor: "supplier",
      cost_price: "costPrice",
      internal_cost: "costPrice",
      cost: "costPrice",
      unit_cost: "costPrice",
      sell_price_govt: "sellPriceGovt",
      govt_price: "sellPriceGovt",
      price: "sellPriceGovt",
      reorder_point: "reorderPoint",
      reorder_qty: "reorderQty",
    };
    return lines
      .slice(1)
      .map((line) => {
        const vals = line.split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
        const obj: any = { costLayers: "[]" };
        headers.forEach((h, i) => {
          const key = COL_MAP[h] || h;
          obj[key] = vals[i] ?? "";
        });
        for (const k of [
          "costPrice",
          "sellPriceGovt",
          "reorderPoint",
          "reorderQty",
          "currentStock",
        ]) {
          if (obj[k] !== undefined) obj[k] = parseFloat(obj[k]) || 0;
        }
        if (!obj.partNumber) obj.partNumber = `IMPORT-${Date.now()}`;
        if (!obj.description) obj.description = obj.partNumber;
        return obj;
      })
      .filter((r) => r.partNumber && r.description);
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setResult(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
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
          Expected columns: Part Number, Description, Category, Manufacturer, Supplier, Cost Price
          (Internal Cost), Price, Reorder Point, Reorder Qty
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
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={handleFile}
          data-testid="input-csv-file"
        />

        {preview.length > 0 && !result && (
          <div className="mt-3">
            <div className="text-xs font-semibold text-zinc-400 font-body mb-2">
              Preview ({preview.length} rows)
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/8">
                    <th className="text-left px-2 py-1.5 text-zinc-500 font-body">Part #</th>
                    <th className="text-left px-2 py-1.5 text-zinc-500 font-body">Description</th>
                    <th className="text-left px-2 py-1.5 text-zinc-500 font-body">Category</th>
                    <th className="text-right px-2 py-1.5 text-zinc-500 font-body">Price</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.map((row, i) => (
                    <tr key={i} className="border-b border-white/5">
                      <td className="px-2 py-1.5 text-amber-400 font-body font-mono">
                        {row.partNumber}
                      </td>
                      <td className="px-2 py-1.5 text-zinc-300 font-body">{row.description}</td>
                      <td className="px-2 py-1.5 text-zinc-500 font-body">{row.category || "—"}</td>
                      <td className="px-2 py-1.5 text-right text-zinc-400 font-body">
                        {row.sellPriceGovt ? fmt(row.sellPriceGovt) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {result && (
          <div
            className={`mt-3 p-3 rounded-lg border ${
              result.errors.length === 0
                ? "bg-emerald-500/10 border-emerald-500/20"
                : "bg-amber-500/10 border-amber-500/20"
            }`}
          >
            <div className="text-sm font-semibold font-body text-white">
              {result.created} parts created successfully
            </div>
            {result.errors.length > 0 && (
              <div className="mt-2 space-y-1">
                {result.errors.map((e, i) => (
                  <div key={i} className="text-xs text-red-400 font-body">
                    {e}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <DialogFooter className="mt-4">
          <Button
            variant="outline"
            size="sm"
            onClick={onClose}
            className="border-white/10 text-zinc-400 text-xs font-body"
          >
            Close
          </Button>
          {preview.length > 0 && !result && (
            <Button
              size="sm"
              onClick={() => importMutation.mutate(preview)}
              disabled={importMutation.isPending}
              className="bg-amber-500 text-black hover:bg-amber-400 text-xs font-body font-semibold"
              data-testid="button-confirm-import"
            >
              {importMutation.isPending ? "Importing…" : `Import ${preview.length} Parts`}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Sort helper ───────────────────────────────────────────────────────────────
type SortKey = "partNumber" | "description" | "category" | "currentStock" | "sellPriceGovt" | "createdAt";
type SortDir = "asc" | "desc";

function SortIcon({ col, sortKey, sortDir }: { col: SortKey; sortKey: SortKey; sortDir: SortDir }) {
  if (col !== sortKey) return <ChevronsUpDown size={11} className="ml-1 text-zinc-600 inline" />;
  return sortDir === "asc"
    ? <ChevronUp size={11} className="ml-1 text-amber-400 inline" />
    : <ChevronDown size={11} className="ml-1 text-amber-400 inline" />;
}

// ── Export CSV ────────────────────────────────────────────────────────────────
function exportCSV(parts: Part[], canViewCost: boolean) {
  const headers = [
    "Part Number", "Description", "Category", "Manufacturer", "Supplier",
    "Stock", "Unit", "Costing Method",
    ...(canViewCost ? ["Internal Cost"] : []),
    "Price",
    ...(canViewCost ? ["Margin %", "Markup %"] : []),
    "Reorder Point", "Reorder Qty",
  ];
  const rows = parts.map((p) => [
    p.partNumber,
    p.description,
    p.category || "",
    p.manufacturer || "",
    p.supplier || "",
    p.currentStock ?? 0,
    p.unitOfMeasure || "ea",
    p.costingMethod || "average",
    ...(canViewCost ? [p.costPrice ?? 0] : []),
    p.sellPriceGovt ?? 0,
    ...(canViewCost ? [p.marginPct ?? 0, p.markupPct ?? 0] : []),
    p.reorderPoint ?? 0,
    p.reorderQty ?? 0,
  ]);
  const csv = [headers, ...rows]
    .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
    .join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `inventory-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function Inventory() {
  const [search, setSearch] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [editPart, setEditPart] = useState<Part | null>(null);
  const [costHistoryPart, setCostHistoryPart] = useState<Part | null>(null);
  const [showImport, setShowImport] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [supplierFilter, setSupplierFilter] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("createdAt");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const { toast } = useToast();
  const { hasRole } = useAuth();
  const canViewCost = hasRole("admin", "warehouse");

  const { data: parts = [], isLoading } = useQuery<Part[]>({
    queryKey: ["/api/parts", showArchived],
    queryFn: () =>
      apiRequest("GET", `/api/parts${showArchived ? "?includeArchived=true" : ""}`).then((r) =>
        r.json()
      ),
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
    mutationFn: (data: any) => apiRequest("POST", "/api/parts", data).then((r) => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/parts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setShowNew(false);
      toast({ title: "Part added to inventory" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) =>
      apiRequest("PATCH", `/api/parts/${id}`, data).then((r) => r.json()),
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

  // Derived data
  const categories = ["all", ...Array.from(new Set(parts.map((p) => p.category).filter((c): c is string => !!c)))] as string[];
  const suppliers = Array.from(
    new Set(
      parts
        .flatMap((p) => [p.manufacturer, p.supplier])
        .filter(Boolean)
    )
  ) as string[];

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  const filtered = parts
    .filter((p) => {
      const q = search.toLowerCase();
      const matchSearch =
        !q ||
        p.partNumber.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        (p.manufacturer || "").toLowerCase().includes(q) ||
        (p.supplier || "").toLowerCase().includes(q);
      const matchCat = categoryFilter === "all" || p.category === categoryFilter;
      const matchSupplier =
        !supplierFilter ||
        (p.manufacturer || "").toLowerCase().includes(supplierFilter.toLowerCase()) ||
        (p.supplier || "").toLowerCase().includes(supplierFilter.toLowerCase());
      return matchSearch && matchCat && matchSupplier;
    })
    .sort((a, b) => {
      let av: any;
      let bv: any;
      if (sortKey === "createdAt") {
        av = a.id; // use ID as proxy for creation order
        bv = b.id;
      } else {
        av = (a as any)[sortKey] ?? "";
        bv = (b as any)[sortKey] ?? "";
      }
      if (typeof av === "string") av = av.toLowerCase();
      if (typeof bv === "string") bv = bv.toLowerCase();
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });

  const lowStock = parts.filter(
    (p) => p.reorderPoint !== null && (p.currentStock || 0) <= (p.reorderPoint ?? 0)
  );
  const totalValue = parts.reduce(
    (sum, p) => sum + (p.costPrice || 0) * (p.currentStock || 0),
    0
  );
  const totalRetailValue = parts.reduce(
    (sum, p) => sum + (p.sellPriceGovt || 0) * (p.currentStock || 0),
    0
  );

  function handlePrint() {
    const rows = filtered.map((p) => {
      const cols = [
        `<td>${p.partNumber}</td>`,
        `<td>${p.description}</td>`,
        `<td>${p.category || "—"}</td>`,
        `<td style="text-align:right">${p.currentStock ?? 0} ${p.unitOfMeasure || "ea"}</td>`,
        ...(canViewCost
          ? [`<td style="text-align:right">${fmt(p.costPrice || 0)}</td>`]
          : []),
        `<td style="text-align:right">${fmt(p.sellPriceGovt || 0)}</td>`,
        ...(canViewCost
          ? [
              `<td style="text-align:right">${
                p.marginPct ? p.marginPct.toFixed(1) + "%" : "—"
              }</td>`,
            ]
          : []),
      ];
      return `<tr>${cols.join("")}</tr>`;
    });

    const headerCols = [
      "<th>Part #</th>",
      "<th>Description</th>",
      "<th>Category</th>",
      '<th style="text-align:right">Stock</th>',
      ...(canViewCost ? ['<th style="text-align:right">Internal Cost</th>'] : []),
      '<th style="text-align:right">Price</th>',
      ...(canViewCost ? ['<th style="text-align:right">Margin %</th>'] : []),
    ].join("");

    const bodyHtml = `
      <table>
        <thead><tr>${headerCols}</tr></thead>
        <tbody>${rows.join("")}</tbody>
      </table>
      ${
        canViewCost
          ? `<p style="margin-top:12pt"><strong>Inventory Value (Cost):</strong> ${fmt(totalValue)}&nbsp;&nbsp;
             <strong>Retail Value:</strong> ${fmt(totalRetailValue)}</p>`
          : `<p style="margin-top:12pt"><strong>Total SKUs:</strong> ${filtered.length}</p>`
      }
    `;

    printDocument({
      title: "Inventory List",
      subtitle: `Generated ${new Date().toLocaleDateString()}`,
      meta: [
        { label: "Total Parts", value: String(parts.length) },
        { label: "Showing", value: String(filtered.length) },
        { label: "Low Stock", value: String(lowStock.length) },
        { label: "Date", value: new Date().toLocaleDateString() },
      ],
      bodyHtml,
      footer: "Chiefs Pursuit Surplus ERP — Confidential",
      print: true,
    });
  }

  const thCls =
    "px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body cursor-pointer select-none hover:text-zinc-300 transition-colors";

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-display font-bold text-white">Inventory</h1>
          <p className="text-xs text-zinc-500 font-body mt-0.5">
            Parts database, stock levels, and pricing
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowImport(true)}
            className="border-white/10 text-zinc-400 hover:text-white text-xs font-body"
            data-testid="button-import-csv"
          >
            <Upload size={13} className="mr-1.5" /> Import CSV
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => exportCSV(filtered, canViewCost)}
            className="border-white/10 text-zinc-400 hover:text-white text-xs font-body"
            data-testid="button-export-csv"
          >
            <Download size={13} className="mr-1.5" /> Export CSV
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={handlePrint}
            className="border-white/10 text-zinc-400 hover:text-white text-xs font-body"
            data-testid="button-print"
          >
            <Printer size={13} className="mr-1.5" /> Print
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setShowArchived((v) => !v)}
            className={`border-white/10 text-xs font-body ${
              showArchived ? "text-amber-400 border-amber-500/30" : "text-zinc-400 hover:text-white"
            }`}
            data-testid="button-toggle-archived"
          >
            <Archive size={13} className="mr-1.5" />
            {showArchived ? "Hide Archived" : "Show Archived"}
          </Button>
          <Button
            size="sm"
            className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold"
            onClick={() => setShowNew(true)}
            data-testid="button-add-part"
          >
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
        {canViewCost && (
          <div className="kpi-card">
            <div className="text-xs text-zinc-500 font-body">Inventory Value (Cost)</div>
            <div className="text-xl font-bold font-display text-white mt-1">{fmt(totalValue)}</div>
          </div>
        )}
        <div className="kpi-card">
          <div className="text-xs text-zinc-500 font-body">Retail Value</div>
          <div className="text-xl font-bold font-display text-white mt-1">{fmt(totalRetailValue)}</div>
        </div>
        <div
          className={`kpi-card ${lowStock.length > 0 ? "border-red-500/20" : ""}`}
        >
          <div
            className="flex items-center gap-1.5 text-xs font-body"
            style={{ color: lowStock.length > 0 ? "#f87171" : "#71717a" }}
          >
            {lowStock.length > 0 && <AlertTriangle size={12} />}
            Low Stock Alerts
          </div>
          <div
            className={`text-2xl font-bold font-display mt-1 ${
              lowStock.length > 0 ? "text-red-400" : "text-white"
            }`}
          >
            {lowStock.length}
          </div>
        </div>
        <div className="kpi-card">
          <div className="text-xs text-zinc-500 font-body">Categories</div>
          <div className="text-2xl font-bold font-display text-white mt-1">
            {categories.length - 1}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 flex-wrap">
        {/* Global search */}
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            className="w-full pl-8 pr-3 py-2 bg-white/5 border border-white/10 rounded-lg text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50 font-body"
            placeholder="Search part # or description…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            data-testid="input-inventory-search"
          />
        </div>

        {/* Supplier/manufacturer text filter */}
        <div className="relative min-w-[160px]">
          <input
            className="w-full pl-3 pr-3 py-2 bg-white/5 border border-white/10 rounded-lg text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50 font-body"
            placeholder="Filter by vendor…"
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            data-testid="input-supplier-filter"
          />
          {supplierFilter && (
            <button
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white"
              onClick={() => setSupplierFilter("")}
            >
              <X size={12} />
            </button>
          )}
        </div>

        {/* Category dropdown */}
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-40 bg-white/5 border-white/10 text-xs font-body h-8">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {categories.map((c) => (
              <SelectItem key={c} value={c} className="text-xs font-body capitalize">
                {c === "all" ? "All Categories" : c}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Sort newest toggle */}
        <button
          className={`flex items-center gap-1.5 text-xs font-body px-2.5 py-1.5 rounded-lg border transition-colors ${
            sortKey === "createdAt"
              ? "border-amber-500/30 text-amber-400 bg-amber-500/10"
              : "border-white/10 text-zinc-500 hover:text-white"
          }`}
          onClick={() => {
            if (sortKey === "createdAt") {
              setSortDir((d) => (d === "desc" ? "asc" : "desc"));
            } else {
              setSortKey("createdAt");
              setSortDir("desc");
            }
          }}
          title="Sort by newest"
        >
          {sortKey === "createdAt" && sortDir === "desc" ? (
            <ChevronDown size={12} />
          ) : (
            <ChevronUp size={12} />
          )}
          Most Recent
        </button>

        {/* Results count */}
        <span className="text-xs text-zinc-600 font-body ml-auto">
          {filtered.length} / {parts.length} parts
        </span>
      </div>

      {/* Low Stock Alerts */}
      {lowStock.length > 0 && (
        <div className="bg-red-500/5 border border-red-500/20 rounded-lg p-3 flex flex-wrap gap-2">
          <div className="flex items-center gap-2 text-xs text-red-400 font-semibold font-body w-full mb-1">
            <AlertTriangle size={13} />
            {lowStock.length} part{lowStock.length > 1 ? "s" : ""} at or below reorder point
          </div>
          {lowStock.map((p) => (
            <span
              key={p.id}
              className="text-xs bg-red-500/15 text-red-300 px-2 py-0.5 rounded font-body"
            >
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
                <th
                  className={`text-left ${thCls}`}
                  onClick={() => toggleSort("partNumber")}
                >
                  Part # <SortIcon col="partNumber" sortKey={sortKey} sortDir={sortDir} />
                </th>
                <th
                  className={`text-left ${thCls}`}
                  onClick={() => toggleSort("description")}
                >
                  Description <SortIcon col="description" sortKey={sortKey} sortDir={sortDir} />
                </th>
                <th
                  className={`text-left ${thCls}`}
                  onClick={() => toggleSort("category")}
                >
                  Category <SortIcon col="category" sortKey={sortKey} sortDir={sortDir} />
                </th>
                <th
                  className={`text-right ${thCls}`}
                  onClick={() => toggleSort("currentStock")}
                >
                  Stock <SortIcon col="currentStock" sortKey={sortKey} sortDir={sortDir} />
                </th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">
                  Costing
                </th>
                {canViewCost && (
                  <th className="text-right px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">
                    Internal Cost
                  </th>
                )}
                <th
                  className={`text-right ${thCls}`}
                  onClick={() => toggleSort("sellPriceGovt")}
                >
                  Price <SortIcon col="sellPriceGovt" sortKey={sortKey} sortDir={sortDir} />
                </th>
                {canViewCost && (
                  <th className="text-right px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">
                    Margin
                  </th>
                )}
                <th className="px-4 py-2.5"></th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td
                    colSpan={canViewCost ? 9 : 7}
                    className="px-4 py-8 text-center text-zinc-600 text-sm font-body"
                  >
                    Loading…
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={canViewCost ? 9 : 7}
                    className="px-4 py-8 text-center text-zinc-600 text-sm font-body"
                  >
                    No parts found
                  </td>
                </tr>
              ) : (
                filtered.map((part) => {
                  const isLow =
                    part.reorderPoint !== null &&
                    (part.currentStock || 0) <= (part.reorderPoint ?? 0);
                  const margin =
                    part.marginPct && part.marginPct > 0
                      ? part.marginPct.toFixed(1)
                      : part.sellPriceGovt && part.costPrice && part.sellPriceGovt > 0
                      ? (
                          ((part.sellPriceGovt - part.costPrice) / part.sellPriceGovt) *
                          100
                        ).toFixed(1)
                      : null;

                  return (
                    <tr
                      key={part.id}
                      className={`border-b border-white/5 hover:bg-white/3 transition-colors ${
                        isLow ? "bg-red-500/3" : ""
                      } ${part.archivedAt ? "opacity-50" : ""}`}
                      data-testid={`part-row-${part.id}`}
                    >
                      <td className="px-4 py-3 text-amber-400 font-semibold text-xs font-body">
                        {part.archivedAt && (
                          <span className="text-[9px] bg-zinc-700/50 text-zinc-500 px-1 py-0.5 rounded mr-1 font-body">
                            ARCHIVED
                          </span>
                        )}
                        {part.partNumber}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-sm text-white font-body">{part.description}</div>
                        {(part.manufacturer || part.supplier) && (
                          <div className="text-xs text-zinc-600 font-body">
                            {[part.manufacturer, part.supplier].filter(Boolean).join(" · ")}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-xs bg-white/5 text-zinc-400 px-2 py-0.5 rounded font-body">
                          {part.category || "—"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div
                          className={`text-sm font-semibold font-body ${
                            isLow ? "text-red-400" : "text-white"
                          }`}
                        >
                          {part.currentStock} {part.unitOfMeasure}
                        </div>
                        {isLow && (
                          <div className="text-[10px] text-red-500 font-body">LOW STOCK</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-body font-semibold ${
                            part.costingMethod === "fifo"
                              ? "bg-violet-500/15 text-violet-400"
                              : "bg-blue-500/15 text-blue-400"
                          }`}
                        >
                          {(part.costingMethod || "average").toUpperCase()}
                        </span>
                      </td>
                      {canViewCost && (
                        <td className="px-4 py-3 text-right text-sm text-zinc-400 font-body">
                          {fmt(part.costPrice || 0)}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right text-sm text-white font-body font-semibold">
                        {fmt(part.sellPriceGovt || 0)}
                      </td>
                      {canViewCost && (
                        <td className="px-4 py-3 text-right">
                          {margin && (
                            <span className="text-xs text-emerald-400 font-body">{margin}%</span>
                          )}
                        </td>
                      )}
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
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Part Dialog (create / edit) */}
      <PartDialog
        key={editPart ? editPart.id : "new"}
        open={showNew || !!editPart}
        part={editPart}
        onClose={() => {
          setShowNew(false);
          setEditPart(null);
        }}
        onSubmit={(data) => {
          if (editPart) {
            updateMutation.mutate({ id: editPart.id, data });
          } else {
            createMutation.mutate(data);
          }
        }}
        isPending={createMutation.isPending || updateMutation.isPending}
        canViewCost={canViewCost}
      />

      {/* Cost History Dialog */}
      {costHistoryPart && (
        <CostHistoryDialog part={costHistoryPart} onClose={() => setCostHistoryPart(null)} />
      )}

      {/* CSV Import Dialog */}
      {showImport && <CsvImportDialog onClose={() => setShowImport(false)} />}
    </div>
  );
}
