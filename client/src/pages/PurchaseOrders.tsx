import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { ShoppingCart, Plus, Check, Package, Truck, X, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { useToast } from "@/hooks/use-toast";
import type { PurchaseOrder, Part } from "@shared/schema";

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

const statusMap: Record<string, { label: string; color: string }> = {
  draft: { label: "Draft", color: "bg-zinc-500/15 text-zinc-400" },
  sent: { label: "Sent", color: "bg-blue-500/15 text-blue-400" },
  partially_received: { label: "Partial", color: "bg-amber-500/15 text-amber-400" },
  received: { label: "Received", color: "bg-emerald-500/15 text-emerald-400" },
  cancelled: { label: "Cancelled", color: "bg-red-500/15 text-red-400" },
};

export default function PurchaseOrders() {
  const [selectedPO, setSelectedPO] = useState<PurchaseOrder | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [search, setSearch] = useState("");
  const { toast } = useToast();

  const { data: pos = [], isLoading } = useQuery<PurchaseOrder[]>({
    queryKey: ["/api/purchase-orders"],
    queryFn: () => apiRequest("GET", "/api/purchase-orders").then(r => r.json()),
  });

  const { data: parts = [] } = useQuery<Part[]>({
    queryKey: ["/api/parts"],
    queryFn: () => apiRequest("GET", "/api/parts").then(r => r.json()),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/purchase-orders", data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/purchase-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setShowNew(false);
      toast({ title: "Purchase order created" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiRequest("PATCH", `/api/purchase-orders/${id}`, data).then(r => r.json()),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["/api/purchase-orders"] });
      setSelectedPO(updated);
      toast({ title: "PO updated" });
    },
  });

  const receiveMutation = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/purchase-orders/${id}/receive`).then(r => r.json()),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["/api/purchase-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/parts"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setSelectedPO(updated);
      toast({ title: "PO received — inventory updated" });
    },
  });

  const filtered = pos.filter(po =>
    po.poNumber.toLowerCase().includes(search.toLowerCase()) ||
    po.supplier.toLowerCase().includes(search.toLowerCase())
  );

  const openPOs = pos.filter(p => !["received", "cancelled"].includes(p.status));
  const totalOpen = openPOs.reduce((s, p) => s + (p.grandTotal || 0), 0);

  return (
    <div className="flex h-full overflow-hidden">
      {/* Sidebar: PO List */}
      <div className="w-72 flex-shrink-0 border-r border-white/5 flex flex-col bg-[#0d0d1a]">
        <div className="flex items-center justify-between px-4 py-4 border-b border-white/5">
          <h1 className="text-base font-display font-bold text-white">Purchase Orders</h1>
          <Button size="sm" className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs h-7 font-semibold" onClick={() => setShowNew(true)} data-testid="button-new-po">
            <Plus size={13} className="mr-1" /> New
          </Button>
        </div>

        {/* Summary */}
        <div className="px-4 py-2.5 border-b border-white/5 flex justify-between items-center">
          <span className="text-xs text-zinc-500 font-body">{openPOs.length} open PO{openPOs.length !== 1 ? "s" : ""}</span>
          <span className="text-xs font-semibold text-amber-400 font-body">{fmt(totalOpen)}</span>
        </div>

        {/* Search */}
        <div className="px-3 py-2 border-b border-white/5">
          <div className="relative">
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-600" />
            <input
              className="w-full pl-8 pr-3 py-1.5 bg-white/5 border border-white/10 rounded text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50 font-body"
              placeholder="Search POs..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              data-testid="input-po-search"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/5">
          {isLoading ? (
            <div className="p-4 text-center text-zinc-600 text-sm font-body">Loading...</div>
          ) : filtered.length === 0 ? (
            <div className="p-4 text-center text-zinc-600 text-sm font-body">No purchase orders</div>
          ) : filtered.map(po => {
            const s = statusMap[po.status] || statusMap.draft;
            return (
              <div
                key={po.id}
                className={`px-4 py-3 cursor-pointer hover:bg-white/3 transition-colors ${selectedPO?.id === po.id ? "bg-amber-500/8 border-r-2 border-r-amber-400" : ""}`}
                onClick={() => setSelectedPO(po)}
                data-testid={`po-item-${po.id}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-bold font-display text-amber-400">{po.poNumber}</div>
                  <span className={`badge-status ${s.color} flex-shrink-0`}>{s.label}</span>
                </div>
                <div className="text-xs text-white font-body mt-0.5">{po.supplier}</div>
                <div className="text-sm font-bold text-white font-display mt-1.5">{fmt(po.grandTotal || 0)}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Detail Panel */}
      <div className="flex-1 overflow-y-auto">
        {!selectedPO ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-zinc-600">
            <ShoppingCart size={40} className="mb-3 opacity-30" />
            <p className="text-sm font-body">Select a PO to view details</p>
          </div>
        ) : (
          <PODetail
            po={selectedPO}
            parts={parts}
            onStatusChange={(status) => updateMutation.mutate({ id: selectedPO.id, data: { status } })}
            onReceive={() => receiveMutation.mutate(selectedPO.id)}
            isPending={updateMutation.isPending || receiveMutation.isPending}
          />
        )}
      </div>

      {/* New PO Dialog */}
      <NewPODialog
        open={showNew}
        onClose={() => setShowNew(false)}
        onSubmit={(data: any) => createMutation.mutate(data)}
        isPending={createMutation.isPending}
        parts={parts}
      />
    </div>
  );
}

function PODetail({ po, parts, onStatusChange, onReceive, isPending }: {
  po: PurchaseOrder; parts: Part[];
  onStatusChange: (status: string) => void;
  onReceive: () => void;
  isPending: boolean;
}) {
  const lineItems = JSON.parse(po.lineItems || "[]");
  const s = statusMap[po.status] || statusMap.draft;

  return (
    <div className="p-6 space-y-5 max-w-3xl">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold font-display text-amber-400">{po.poNumber}</h2>
            <span className={`badge-status ${s.color}`}>{s.label}</span>
          </div>
          <div className="text-sm text-white font-body mt-0.5">{po.supplier}</div>
          <div className="text-xs text-zinc-500 font-body">{po.createdAt ? new Date(po.createdAt).toLocaleDateString() : ""}</div>
        </div>
        <div className="flex gap-2">
          {po.status === "draft" && (
            <Button size="sm" className="bg-blue-600 text-white hover:bg-blue-500 font-body text-xs font-semibold" disabled={isPending}
              onClick={() => onStatusChange("sent")} data-testid="button-send-po">
              <Truck size={13} className="mr-1" /> Send to Vendor
            </Button>
          )}
          {(po.status === "sent" || po.status === "partially_received") && (
            <Button size="sm" className="bg-emerald-600 text-white hover:bg-emerald-500 font-body text-xs font-semibold" disabled={isPending}
              onClick={onReceive} data-testid="button-receive-po">
              <Check size={13} className="mr-1" /> Mark Received
            </Button>
          )}
          {po.status !== "received" && po.status !== "cancelled" && (
            <Button size="sm" variant="outline" className="border-red-500/40 text-red-400 hover:bg-red-500/10 font-body text-xs" disabled={isPending}
              onClick={() => onStatusChange("cancelled")} data-testid="button-cancel-po">
              <X size={13} className="mr-1" /> Cancel
            </Button>
          )}
        </div>
      </div>

      {po.status === "received" && po.receivedAt && (
        <div className="flex items-center gap-2 text-xs text-emerald-400 font-body bg-emerald-500/10 border border-emerald-500/20 rounded px-3 py-2">
          <Check size={13} />
          Received on {new Date(po.receivedAt).toLocaleDateString()} — inventory automatically updated
        </div>
      )}

      {/* Line Items */}
      <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
        <div className="section-header">Line Items</div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/5">
              <th className="text-left px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Part</th>
              <th className="text-right px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Qty</th>
              <th className="text-right px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Unit Cost</th>
              <th className="text-right px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Line Total</th>
            </tr>
          </thead>
          <tbody>
            {lineItems.map((item: any, i: number) => (
              <tr key={i} className="border-b border-white/5">
                <td className="px-4 py-2.5 text-xs text-white font-body">{item.description}</td>
                <td className="px-4 py-2.5 text-right text-xs text-zinc-400 font-body">{item.qty}</td>
                <td className="px-4 py-2.5 text-right text-xs text-zinc-400 font-body">{fmt(item.unitCost || 0)}</td>
                <td className="px-4 py-2.5 text-right text-sm font-semibold text-white font-body">{fmt(item.lineTotal || 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Totals */}
      <div className="bg-[#161624] border border-amber-500/20 rounded-lg p-4">
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-body">
            <span className="text-zinc-500">Subtotal</span>
            <span className="text-zinc-300">{fmt(po.subtotal || 0)}</span>
          </div>
          {(po.tax || 0) > 0 && (
            <div className="flex justify-between text-xs font-body">
              <span className="text-zinc-500">Tax</span>
              <span className="text-zinc-300">{fmt(po.tax || 0)}</span>
            </div>
          )}
          {(po.shipping || 0) > 0 && (
            <div className="flex justify-between text-xs font-body">
              <span className="text-zinc-500">Shipping</span>
              <span className="text-zinc-300">{fmt(po.shipping || 0)}</span>
            </div>
          )}
          <div className="border-t border-white/10 pt-2 flex justify-between">
            <span className="text-sm font-bold font-display text-white">Grand Total</span>
            <span className="text-lg font-bold font-display text-amber-400">{fmt(po.grandTotal || 0)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function NewPODialog({ open, onClose, onSubmit, isPending, parts }: any) {
  const { register, handleSubmit, reset, setValue } = useForm();
  const [lineItems, setLineItems] = useState<any[]>([]);

  const addPart = (partId: string) => {
    const part = parts.find((p: Part) => p.id === Number(partId));
    if (!part) return;
    setLineItems(prev => [...prev, {
      partId: part.id, description: part.description,
      qty: part.reorderQty || 1, unitCost: part.costPrice || 0,
      lineTotal: (part.costPrice || 0) * (part.reorderQty || 1),
    }]);
  };

  const removeItem = (i: number) => setLineItems(prev => prev.filter((_, idx) => idx !== i));

  const subtotal = lineItems.reduce((sum, i) => sum + (i.lineTotal || 0), 0);

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) { reset(); setLineItems([]); onClose(); } }}>
      <DialogContent className="bg-[#161624] border border-white/10 text-white max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">New Purchase Order</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(d => {
          onSubmit({
            poNumber: d.poNumber,
            supplier: d.supplier,
            status: "draft",
            subtotal,
            tax: Number(d.tax) || 0,
            shipping: Number(d.shipping) || 0,
            grandTotal: subtotal + (Number(d.tax) || 0) + (Number(d.shipping) || 0),
            lineItems: JSON.stringify(lineItems),
            createdBy: "Admin",
            notes: d.notes,
          });
        })} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">PO Number *</Label>
              <Input {...register("poNumber", { required: true })} placeholder="PO-2026-XXXX" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Supplier *</Label>
              <Input {...register("supplier", { required: true })} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
          </div>

          {/* Add Part */}
          <div>
            <Label className="text-xs text-zinc-400 font-body">Add Part to PO</Label>
            <Select onValueChange={addPart}>
              <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm">
                <SelectValue placeholder="+ Add part from inventory..." />
              </SelectTrigger>
              <SelectContent>
                {parts.map((p: Part) => (
                  <SelectItem key={p.id} value={String(p.id)} className="font-body text-sm">
                    {p.partNumber} — {p.description} (Stock: {p.currentStock})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {lineItems.length > 0 && (
            <div className="bg-white/3 rounded-lg overflow-hidden border border-white/5">
              <div className="px-3 py-2 text-[10px] text-zinc-500 font-semibold uppercase tracking-wider font-body border-b border-white/5">Line Items</div>
              {lineItems.map((item, i) => (
                <div key={i} className="flex items-center justify-between px-3 py-2 border-b border-white/5 last:border-0">
                  <div>
                    <div className="text-xs text-white font-body">{item.description}</div>
                    <div className="text-[10px] text-zinc-600 font-body">Qty {item.qty} x {fmt(item.unitCost)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-white font-body">{fmt(item.lineTotal)}</span>
                    <button type="button" onClick={() => removeItem(i)} className="text-zinc-600 hover:text-red-400 transition-colors">
                      <X size={13} />
                    </button>
                  </div>
                </div>
              ))}
              <div className="px-3 py-2 bg-white/3 flex justify-between text-sm font-bold font-display">
                <span className="text-white">Subtotal</span>
                <span className="text-amber-400">{fmt(subtotal)}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Tax</Label>
              <Input {...register("tax")} type="number" step="0.01" defaultValue={0} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Shipping</Label>
              <Input {...register("shipping")} type="number" step="0.01" defaultValue={0} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" className="text-zinc-400 font-body text-sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={isPending} className="bg-amber-500 text-black hover:bg-amber-400 font-body text-sm font-semibold" data-testid="button-submit-po">
              {isPending ? "Creating..." : "Create PO (Draft)"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
