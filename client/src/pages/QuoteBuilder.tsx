import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import NotesPanel from "@/components/NotesPanel";
import { FileText, Plus, Check, X, Eye, ChevronDown, ChevronRight, Package, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { useToast } from "@/hooks/use-toast";
import type { Quote, Deal, Customer, Part, PreBuildTemplate } from "@shared/schema";

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
}

const statusMap: Record<string, { label: string; color: string }> = {
  draft: { label: "Draft", color: "bg-zinc-500/15 text-zinc-400" },
  pending_review: { label: "Pending Review", color: "bg-amber-500/15 text-amber-400" },
  approved: { label: "Approved", color: "bg-emerald-500/15 text-emerald-400" },
  sent: { label: "Sent", color: "bg-blue-500/15 text-blue-400" },
  po_received: { label: "PO Received", color: "bg-violet-500/15 text-violet-400" },
  rejected: { label: "Rejected", color: "bg-red-500/15 text-red-400" },
};

export default function QuoteBuilder() {
  const [selectedQuote, setSelectedQuote] = useState<Quote | null>(null);
  const [showNew, setShowNew] = useState(false);
  const { toast } = useToast();

  const { data: quotes = [], isLoading } = useQuery<Quote[]>({
    queryKey: ["/api/quotes"],
    queryFn: () => apiRequest("GET", "/api/quotes").then(r => r.json()),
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
  const { data: templates = [] } = useQuery<PreBuildTemplate[]>({
    queryKey: ["/api/templates"],
    queryFn: () => apiRequest("GET", "/api/templates").then(r => r.json()),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/quotes", data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/quotes"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setShowNew(false);
      toast({ title: "Quote created" });
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status, approvedBy }: { id: number; status: string; approvedBy?: string }) =>
      apiRequest("PATCH", `/api/quotes/${id}`, { status, approvedBy }).then(r => r.json()),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["/api/quotes"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setSelectedQuote(updated);
      toast({ title: "Quote status updated" });
    },
  });

  const getCustomerForQuote = (q: Quote) => {
    const deal = deals.find(d => d.id === q.dealId);
    if (!deal) return null;
    return customers.find(c => c.id === deal.customerId);
  };

  const getDealForQuote = (q: Quote) => deals.find(d => d.id === q.dealId);

  return (
    <div className="flex h-full overflow-hidden">
      {/* Sidebar: Quote List */}
      <div className="w-72 flex-shrink-0 border-r border-white/5 flex flex-col bg-[#0d0d1a]">
        <div className="flex items-center justify-between px-4 py-4 border-b border-white/5">
          <h1 className="text-base font-display font-bold text-white">Quote Builder</h1>
          <Button size="sm" className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs h-7 font-semibold" onClick={() => setShowNew(true)} data-testid="button-new-quote">
            <Plus size={13} className="mr-1" /> New
          </Button>
        </div>

        {/* Status filter tabs */}
        <div className="px-3 py-2 border-b border-white/5 flex flex-wrap gap-1">
          {["all", "pending_review", "approved", "sent"].map(s => (
            <button key={s} className="px-2 py-0.5 text-[10px] rounded bg-white/5 text-zinc-500 hover:text-white transition-colors font-body">
              {s === "all" ? "All" : statusMap[s]?.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/5">
          {isLoading ? (
            <div className="p-4 text-center text-zinc-600 text-sm font-body">Loading...</div>
          ) : quotes.length === 0 ? (
            <div className="p-4 text-center text-zinc-600 text-sm font-body">No quotes yet</div>
          ) : quotes.map(q => {
            const customer = getCustomerForQuote(q);
            const deal = getDealForQuote(q);
            const s = statusMap[q.status] || statusMap.draft;
            return (
              <div
                key={q.id}
                className={`px-4 py-3 cursor-pointer hover:bg-white/3 transition-colors ${selectedQuote?.id === q.id ? "bg-amber-500/8 border-r-2 border-r-amber-400" : ""}`}
                onClick={() => setSelectedQuote(q)}
                data-testid={`quote-item-${q.id}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-bold font-display text-amber-400">{q.quoteNumber}</div>
                  <span className={`badge-status ${s.color} flex-shrink-0`}>{s.label}</span>
                </div>
                <div className="text-xs text-white font-body mt-0.5">{customer?.name || `Deal #${q.dealId}`}</div>
                {deal && (
                  <div className="text-[10px] text-zinc-600 font-body mt-0.5">
                    {[deal.vehicleYear, deal.vehicleMake, deal.vehicleModel].filter(Boolean).join(" ")}
                  </div>
                )}
                <div className="text-sm font-bold text-white font-display mt-1.5">{fmt(q.grandTotal || 0)}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Detail Panel */}
      <div className="flex-1 overflow-y-auto">
        {!selectedQuote ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-zinc-600">
            <FileText size={40} className="mb-3 opacity-30" />
            <p className="text-sm font-body">Select a quote to view details</p>
            <p className="text-xs font-body mt-1">or create a new one</p>
          </div>
        ) : (
          <QuoteDetail
            quote={selectedQuote}
            customers={customers}
            deals={deals}
            parts={parts}
            onStatusChange={(status, approvedBy) => updateStatusMutation.mutate({ id: selectedQuote.id, status, approvedBy })}
            isPending={updateStatusMutation.isPending}
          />
        )}
      </div>

      {/* New Quote Dialog */}
      <NewQuoteDialog
        open={showNew}
        onClose={() => setShowNew(false)}
        onSubmit={data => createMutation.mutate(data)}
        isPending={createMutation.isPending}
        deals={deals}
        customers={customers}
        parts={parts}
        templates={templates}
      />
    </div>
  );
}

function QuoteDetail({ quote, customers, deals, parts, onStatusChange, isPending }: {
  quote: Quote;
  customers: Customer[];
  deals: Deal[];
  parts: Part[];
  onStatusChange: (status: string, approvedBy?: string) => void;
  isPending: boolean;
}) {
  const deal = deals.find(d => d.id === quote.dealId);
  const customer = deal ? customers.find(c => c.id === deal.customerId) : null;
  const lineItems = JSON.parse(quote.lineItems || "[]");
  const fees = JSON.parse(quote.fees || "[]");
  const s = statusMap[quote.status] || statusMap.draft;

  return (
    <div className="p-6 space-y-5 max-w-3xl">
      {/* Quote Header */}
      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold font-display text-amber-400">{quote.quoteNumber}</h2>
            <span className={`badge-status ${s.color}`}>{s.label}</span>
          </div>
          <div className="text-sm text-white font-body mt-0.5">{customer?.name || `Deal #${quote.dealId}`}</div>
          {deal && (
            <div className="text-xs text-zinc-500 font-body">
              {[deal.vehicleYear, deal.vehicleMake, deal.vehicleModel].filter(Boolean).join(" ")}
              {deal.vin && ` · VIN ${deal.vin}`}
            </div>
          )}
        </div>
        {/* Actions */}
        <div className="flex gap-2">
          {quote.status === "draft" && (
            <Button size="sm" className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold" disabled={isPending}
              onClick={() => onStatusChange("pending_review")} data-testid="button-submit-review">
              Submit for Review
            </Button>
          )}
          {quote.status === "pending_review" && (
            <>
              <Button size="sm" variant="outline" className="border-red-500/40 text-red-400 hover:bg-red-500/10 font-body text-xs" disabled={isPending}
                onClick={() => onStatusChange("rejected")} data-testid="button-reject-quote">
                <X size={13} className="mr-1" /> Reject
              </Button>
              <Button size="sm" className="bg-emerald-600 text-white hover:bg-emerald-500 font-body text-xs font-semibold" disabled={isPending}
                onClick={() => onStatusChange("approved", "Admin")} data-testid="button-approve-quote">
                <Check size={13} className="mr-1" /> Approve
              </Button>
            </>
          )}
          {quote.status === "approved" && (
            <Button size="sm" className="bg-blue-600 text-white hover:bg-blue-500 font-body text-xs font-semibold" disabled={isPending}
              onClick={() => onStatusChange("sent")} data-testid="button-send-quote">
              Send to Customer
            </Button>
          )}
          {quote.status === "sent" && (
            <Button size="sm" className="bg-violet-600 text-white hover:bg-violet-500 font-body text-xs font-semibold" disabled={isPending}
              onClick={() => onStatusChange("po_received")} data-testid="button-mark-po">
              Mark PO Received
            </Button>
          )}
        </div>
      </div>

      {/* Approval info */}
      {quote.approvedBy && (
        <div className="flex items-center gap-2 text-xs text-emerald-400 font-body bg-emerald-500/10 border border-emerald-500/20 rounded px-3 py-2">
          <Check size={13} />
          Approved by {quote.approvedBy}
        </div>
      )}

      {/* Two-step flow visualization */}
      <div className="flex items-center gap-2">
        {["draft", "pending_review", "approved", "sent", "po_received"].map((stage, i) => {
          const current = ["draft", "pending_review", "approved", "sent", "po_received"].indexOf(quote.status);
          const active = i <= current;
          return (
            <div key={stage} className="flex items-center gap-2">
              <div className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-[10px] font-semibold font-body ${active ? "bg-amber-500/20 text-amber-400" : "bg-white/5 text-zinc-600"}`}>
                {statusMap[stage]?.label || stage}
              </div>
              {i < 4 && <ChevronRight size={12} className="text-zinc-700" />}
            </div>
          );
        })}
      </div>

      {/* Quote Details */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
          <div className="text-xs text-zinc-500 font-body">Sales Rep</div>
          <div className="text-sm text-white font-body mt-0.5">{quote.salesRep || "—"}</div>
        </div>
        <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
          <div className="text-xs text-zinc-500 font-body">Created</div>
          <div className="text-sm text-white font-body mt-0.5">{quote.createdAt ? new Date(quote.createdAt).toLocaleDateString() : "—"}</div>
        </div>
        <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
          <div className="text-xs text-zinc-500 font-body flex items-center gap-1"><Clock size={11} />Build Estimate</div>
          <div className="text-sm font-bold text-amber-400 font-display mt-0.5">{quote.estimatedHours}h</div>
        </div>
      </div>

      {/* Line Items */}
      <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
        <div className="section-header">Line Items</div>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-white/5">
              <th className="text-left px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Part / Description</th>
              <th className="text-right px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Qty</th>
              <th className="text-right px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Unit Price</th>
              <th className="text-right px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Disc %</th>
              <th className="text-right px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Line Total</th>
              <th className="text-right px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Hrs</th>
            </tr>
          </thead>
          <tbody>
            {lineItems.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-4 text-center text-zinc-600 text-xs font-body">No line items</td></tr>
            ) : lineItems.map((item: any, i: number) => (
              <tr key={i} className="border-b border-white/5">
                <td className="px-4 py-2.5">
                  <div className="text-xs text-white font-body">{item.description}</div>
                </td>
                <td className="px-4 py-2.5 text-right text-xs text-zinc-400 font-body">{item.qty}</td>
                <td className="px-4 py-2.5 text-right text-xs text-zinc-400 font-body">{fmt(item.unitPrice || 0)}</td>
                <td className="px-4 py-2.5 text-right text-xs text-zinc-500 font-body">{item.discount ? `${item.discount}%` : "—"}</td>
                <td className="px-4 py-2.5 text-right text-sm font-semibold text-white font-body">{fmt(item.lineTotal || 0)}</td>
                <td className="px-4 py-2.5 text-right text-xs text-zinc-500 font-body">{item.installHrs}h</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Fees */}
      {fees.length > 0 && (
        <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
          <div className="section-header">Fees</div>
          <table className="w-full text-sm">
            <tbody>
              {fees.map((fee: any, i: number) => (
                <tr key={i} className="border-b border-white/5">
                  <td className="px-4 py-2 text-xs text-zinc-400 font-body">{fee.feeType}</td>
                  <td className="px-4 py-2 text-right text-xs font-semibold text-white font-body">{fmt(fee.amount || 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Grand Total */}
      <div className="bg-[#161624] border border-amber-500/20 rounded-lg p-4">
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-body">
            <span className="text-zinc-500">Parts Subtotal</span>
            <span className="text-zinc-300">{fmt(quote.subtotal || 0)}</span>
          </div>
          {(quote.totalDiscounts || 0) > 0 && (
            <div className="flex justify-between text-xs font-body">
              <span className="text-zinc-500">Total Discounts</span>
              <span className="text-emerald-400">−{fmt(quote.totalDiscounts || 0)}</span>
            </div>
          )}
          <div className="flex justify-between text-xs font-body">
            <span className="text-zinc-500">Total Fees</span>
            <span className="text-zinc-300">{fmt(quote.totalFees || 0)}</span>
          </div>
          <div className="border-t border-white/10 pt-2 flex justify-between">
            <span className="text-sm font-bold font-display text-white">Grand Total</span>
            <span className="text-lg font-bold font-display text-amber-400">{fmt(quote.grandTotal || 0)}</span>
          </div>
        </div>
      </div>

      {/* Internal Notes */}
      <div className="bg-[#161624] border border-white/5 rounded-lg p-4">
        <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider font-body mb-3">Internal Notes</div>
        <NotesPanel entityType="quote" entityId={quote.id} />
      </div>
    </div>
  );
}

function NewQuoteDialog({ open, onClose, onSubmit, isPending, deals, customers, parts, templates }: any) {
  const { register, handleSubmit, reset, setValue, watch } = useForm({ defaultValues: { fees: "3" } });
  const [lineItems, setLineItems] = useState<any[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");

  const applyTemplate = (templateId: string) => {
    const tmpl = templates.find((t: PreBuildTemplate) => t.id === Number(templateId));
    if (!tmpl) return;
    const items = JSON.parse(tmpl.lineItems || "[]");
    const enriched = items.map((item: any) => {
      const part = parts.find((p: Part) => p.id === item.partId);
      return {
        partId: part?.id,
        description: part?.description || "Part",
        qty: item.quantity || 1,
        unitPrice: part?.sellPriceGovt || 0,
        discount: 0,
        lineTotal: (part?.sellPriceGovt || 0) * (item.quantity || 1),
        installHrs: item.installHours || 1,
      };
    });
    setLineItems(enriched);
    setValue("estimatedHours", tmpl.estimatedHours || 0);
  };

  const addPart = (partId: string) => {
    const part = parts.find((p: Part) => p.id === Number(partId));
    if (!part) return;
    setLineItems(prev => [...prev, {
      partId: part.id, description: part.description,
      qty: 1, unitPrice: part.sellPriceGovt || 0, discount: 0,
      lineTotal: part.sellPriceGovt || 0, installHrs: 1,
    }]);
  };

  const removeItem = (i: number) => setLineItems(prev => prev.filter((_, idx) => idx !== i));

  const subtotal = lineItems.reduce((sum, i) => sum + (i.lineTotal || 0), 0);
  const buyBoardFee = subtotal * 0.03;
  const shopFee = subtotal * 0.04;
  const grandTotal = subtotal + buyBoardFee + shopFee;

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) { reset(); setLineItems([]); onClose(); } }}>
      <DialogContent className="bg-[#161624] border border-white/10 text-white max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">New Quote</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(d => {
          const fees = [
            { feeType: "Buy Board Fee", calculationType: "percent", value: 3, amount: buyBoardFee },
            { feeType: "Shop Supplies", calculationType: "percent", value: 4, amount: shopFee },
          ];
          onSubmit({
            dealId: Number(d.dealId),
            quoteNumber: d.quoteNumber,
            salesRep: d.salesRep,
            status: "draft",
            estimatedHours: Number(d.estimatedHours) || 0,
            subtotal,
            totalDiscounts: 0,
            totalFees: buyBoardFee + shopFee,
            grandTotal,
            lineItems: JSON.stringify(lineItems),
            fees: JSON.stringify(fees),
            notes: d.notes,
          });
        })} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Quote Number *</Label>
              <Input {...register("quoteNumber", { required: true })} placeholder="Q-2026-XXXX" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Sales Rep</Label>
              <Input {...register("salesRep")} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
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
                      {c?.name || "Unknown"} — {[d.vehicleYear, d.vehicleMake, d.vehicleModel].filter(Boolean).join(" ")}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          {/* Template */}
          <div>
            <Label className="text-xs text-zinc-400 font-body">Apply Package Template (optional)</Label>
            <Select onValueChange={v => { setSelectedTemplate(v); applyTemplate(v); }}>
              <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm">
                <SelectValue placeholder="Select template to auto-populate..." />
              </SelectTrigger>
              <SelectContent>
                {templates.map((t: PreBuildTemplate) => (
                  <SelectItem key={t.id} value={String(t.id)} className="font-body text-sm">
                    {t.name} — {t.vehicleType} ({t.estimatedHours}h)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Add Part */}
          <div>
            <Label className="text-xs text-zinc-400 font-body">Add Part to Quote</Label>
            <Select onValueChange={addPart}>
              <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm">
                <SelectValue placeholder="+ Add part from inventory..." />
              </SelectTrigger>
              <SelectContent>
                {parts.map((p: Part) => (
                  <SelectItem key={p.id} value={String(p.id)} className="font-body text-sm">
                    {p.partNumber} — {p.description}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Line Items Preview */}
          {lineItems.length > 0 && (
            <div className="bg-white/3 rounded-lg overflow-hidden border border-white/5">
              <div className="px-3 py-2 text-[10px] text-zinc-500 font-semibold uppercase tracking-wider font-body border-b border-white/5">Line Items</div>
              {lineItems.map((item, i) => (
                <div key={i} className="flex items-center justify-between px-3 py-2 border-b border-white/5 last:border-0">
                  <div>
                    <div className="text-xs text-white font-body">{item.description}</div>
                    <div className="text-[10px] text-zinc-600 font-body">Qty {item.qty} × {fmt(item.unitPrice)} · {item.installHrs}h install</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-white font-body">{fmt(item.lineTotal)}</span>
                    <button type="button" onClick={() => removeItem(i)} className="text-zinc-600 hover:text-red-400 transition-colors">
                      <X size={13} />
                    </button>
                  </div>
                </div>
              ))}
              <div className="px-3 py-2 bg-white/3 space-y-1">
                <div className="flex justify-between text-xs font-body text-zinc-400">
                  <span>Subtotal</span><span>{fmt(subtotal)}</span>
                </div>
                <div className="flex justify-between text-xs font-body text-zinc-400">
                  <span>Buy Board Fee (3%)</span><span>{fmt(buyBoardFee)}</span>
                </div>
                <div className="flex justify-between text-xs font-body text-zinc-400">
                  <span>Shop Supplies (4%)</span><span>{fmt(shopFee)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold font-display">
                  <span className="text-white">Grand Total</span>
                  <span className="text-amber-400">{fmt(grandTotal)}</span>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Estimated Hours</Label>
              <Input {...register("estimatedHours")} type="number" step="0.5" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="ghost" className="text-zinc-400 font-body text-sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={isPending} className="bg-amber-500 text-black hover:bg-amber-400 font-body text-sm font-semibold" data-testid="button-submit-quote">
              {isPending ? "Creating..." : "Create Quote (Draft)"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
