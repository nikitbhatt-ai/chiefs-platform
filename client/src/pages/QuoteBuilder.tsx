import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import NotesPanel from "@/components/NotesPanel";
import {
  FileText, Plus, Check, X, Eye, ChevronDown, ChevronRight, Package, Clock,
  Wrench, Layout, AlertTriangle, ArrowRight, Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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

  // Convert quote to WO
  const convertToWOMutation = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/quotes/${id}/convert-to-wo`, {}).then(r => r.json()),
    onSuccess: (wo) => {
      queryClient.invalidateQueries({ queryKey: ["/api/work-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/quotes"] });
      toast({ title: `Work Order ${wo.woNumber} created`, description: "Parts manifest and upfit config copied from quote." });
    },
    onError: () => toast({ title: "Failed to convert", description: "Check that the quote is approved and has line items.", variant: "destructive" }),
  });

  // Attach upfit config to quote
  const attachUpfitMutation = useMutation({
    mutationFn: ({ id, upfitConfig }: { id: number; upfitConfig: string }) =>
      apiRequest("PATCH", `/api/quotes/${id}`, { upfitConfig }).then(r => r.json()),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ["/api/quotes"] });
      setSelectedQuote(updated);
      toast({ title: "Upfit configuration attached to quote" });
    },
  });

  const getCustomerForQuote = (q: Quote) => {
    const deal = deals.find(d => d.id === q.dealId);
    if (!deal) return null;
    return customers.find(c => c.id === deal.customerId);
  };

  const getDealForQuote = (q: Quote) => deals.find(d => d.id === q.dealId);

  // Keep selected quote live after mutations
  const liveQuote = selectedQuote ? (quotes.find(q => q.id === selectedQuote.id) ?? selectedQuote) : null;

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
            const hasUpfit = !!(q as any).upfitConfig;
            return (
              <div
                key={q.id}
                className={`px-4 py-3 cursor-pointer hover:bg-white/3 transition-colors ${liveQuote?.id === q.id ? "bg-amber-500/8 border-r-2 border-r-amber-400" : ""}`}
                onClick={() => setSelectedQuote(q)}
                data-testid={`quote-item-${q.id}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-bold font-display text-amber-400">{q.quoteNumber}</div>
                  <div className="flex items-center gap-1">
                    {hasUpfit && (
                      <span className="badge-status bg-violet-500/15 text-violet-400 text-[9px]">Upfit</span>
                    )}
                    <span className={`badge-status ${s.color} flex-shrink-0`}>{s.label}</span>
                  </div>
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
        {!liveQuote ? (
          <div className="flex flex-col items-center justify-center h-full text-center text-zinc-600">
            <FileText size={40} className="mb-3 opacity-30" />
            <p className="text-sm font-body">Select a quote to view details</p>
            <p className="text-xs font-body mt-1">or create a new one</p>
          </div>
        ) : (
          <QuoteDetail
            quote={liveQuote}
            customers={customers}
            deals={deals}
            parts={parts}
            onStatusChange={(status, approvedBy) => updateStatusMutation.mutate({ id: liveQuote.id, status, approvedBy })}
            onConvertToWO={() => convertToWOMutation.mutate(liveQuote.id)}
            onAttachUpfit={(upfitConfig) => attachUpfitMutation.mutate({ id: liveQuote.id, upfitConfig })}
            isPending={updateStatusMutation.isPending}
            isConverting={convertToWOMutation.isPending}
            isAttaching={attachUpfitMutation.isPending}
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

// ── Quote Detail Panel ──────────────────────────────────────────────────────────
function QuoteDetail({
  quote, customers, deals, parts, onStatusChange, onConvertToWO, onAttachUpfit, isPending, isConverting, isAttaching,
}: {
  quote: Quote;
  customers: Customer[];
  deals: Deal[];
  parts: Part[];
  onStatusChange: (status: string, approvedBy?: string) => void;
  onConvertToWO: () => void;
  onAttachUpfit: (upfitConfig: string) => void;
  isPending: boolean;
  isConverting: boolean;
  isAttaching: boolean;
}) {
  const { toast } = useToast();
  const [showUpfitPicker, setShowUpfitPicker] = useState(false);

  const deal = deals.find(d => d.id === quote.dealId);
  const customer = deal ? customers.find(c => c.id === deal.customerId) : null;
  const lineItems = JSON.parse(quote.lineItems || "[]");
  const fees = JSON.parse(quote.fees || "[]");
  const s = statusMap[quote.status] || statusMap.draft;

  // Parse upfit config
  let upfitConfig: any = null;
  try { if ((quote as any).upfitConfig) upfitConfig = JSON.parse((quote as any).upfitConfig); } catch {}

  // Export quote as PDF-ready text (Blob download)
  function exportQuote() {
    const lines = [
      `QUOTE: ${quote.quoteNumber}`,
      `Customer: ${customer?.name || "Unknown"}`,
      `Vehicle: ${deal ? [deal.vehicleYear, deal.vehicleMake, deal.vehicleModel].filter(Boolean).join(" ") : "—"}`,
      `Sales Rep: ${quote.salesRep || "—"}`,
      `Status: ${s.label}`,
      ``,
      `LINE ITEMS`,
      `----------`,
      ...lineItems.map((item: any) =>
        `${item.description}  |  Qty: ${item.qty}  |  Unit: ${fmt(item.unitPrice || 0)}  |  Total: ${fmt(item.lineTotal || 0)}  |  Tech Notes: ${item.techNotes || "—"}`
      ),
      ``,
      `FEES`,
      `----`,
      ...fees.map((fee: any) => `${fee.feeType}: ${fmt(fee.amount || 0)}`),
      ``,
      `Subtotal: ${fmt(quote.subtotal || 0)}`,
      `Total Fees: ${fmt(quote.totalFees || 0)}`,
      `GRAND TOTAL: ${fmt(quote.grandTotal || 0)}`,
      ``,
      ...(upfitConfig?.items?.length ? [
        `UPFIT CONFIGURATION (${upfitConfig.vehicleLabel || upfitConfig.vehicle})`,
        `------------------------------------------`,
        ...upfitConfig.items.map((item: any) =>
          `${item.category?.replace(/_/g, " ")} — ${item.color} — ${item.size?.toUpperCase()} ${item.orient === "h" ? "Horizontal" : "Vertical"}`
        ),
      ] : []),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `${quote.quoteNumber}.txt`; a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Quote exported" });
  }

  return (
    <div className="p-6 space-y-5 max-w-3xl">
      {/* Quote Header */}
      <div className="flex items-start justify-between gap-3">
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
        <div className="flex flex-wrap gap-2 justify-end">
          {/* Export */}
          <Button size="sm" variant="outline" className="border-white/10 text-zinc-400 hover:text-white font-body text-xs" onClick={exportQuote} data-testid="button-export-quote">
            <Download size={12} className="mr-1" /> Export
          </Button>

          {/* Attach Upfit Config */}
          <Button
            size="sm"
            variant="outline"
            className={`font-body text-xs ${upfitConfig ? "border-violet-500/40 text-violet-400 hover:bg-violet-500/10" : "border-white/10 text-zinc-400 hover:text-white"}`}
            onClick={() => setShowUpfitPicker(true)}
            disabled={isAttaching}
            data-testid="button-attach-upfit"
          >
            <Layout size={12} className="mr-1" />
            {upfitConfig ? "Upfit Attached ✓" : "Attach Upfit Config"}
          </Button>

          {/* Convert to WO — only if approved */}
          {(quote.status === "approved" || quote.status === "po_received") && (
            <Button
              size="sm"
              className="bg-emerald-600 text-white hover:bg-emerald-500 font-body text-xs font-semibold"
              onClick={onConvertToWO}
              disabled={isConverting}
              data-testid="button-convert-to-wo"
            >
              <Wrench size={12} className="mr-1" />
              {isConverting ? "Converting..." : "Convert to Work Order"}
            </Button>
          )}

          {/* Status transitions */}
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

      {/* Upfit requirement warning */}
      {!upfitConfig && (
        <div className="flex items-center gap-2 text-xs text-amber-400 font-body bg-amber-500/8 border border-amber-500/20 rounded px-3 py-2">
          <AlertTriangle size={13} />
          <span>Every quote must have an upfit configuration attached before being sent to the customer.</span>
          <button onClick={() => setShowUpfitPicker(true)} className="underline hover:text-amber-300 ml-1">Attach now →</button>
        </div>
      )}

      {/* Upfit Config Preview */}
      {upfitConfig && upfitConfig.items && upfitConfig.items.length > 0 && (
        <div className="bg-[#161624] border border-violet-500/20 rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-white/5 flex items-center gap-2">
            <Layout size={13} className="text-violet-400" />
            <span className="text-xs font-semibold font-body text-violet-300">Upfit Configuration</span>
            <span className="text-[10px] text-zinc-600 font-body ml-1">{upfitConfig.vehicleLabel || upfitConfig.vehicle}</span>
            <span className="text-[10px] text-zinc-600 font-body ml-auto">{upfitConfig.items.length} items</span>
            <button onClick={() => setShowUpfitPicker(true)} className="text-[10px] text-zinc-500 hover:text-white font-body underline ml-1">Edit</button>
          </div>
          <div className="px-4 py-3">
            <div className="flex flex-wrap gap-1.5">
              {upfitConfig.items.map((item: any, i: number) => (
                <div key={i} className="flex items-center gap-1 text-[10px] bg-white/5 border border-white/8 rounded px-2 py-1 font-body">
                  <span className="capitalize text-zinc-300">{item.category?.replace(/_/g, " ")}</span>
                  <span className="text-zinc-600">·</span>
                  <span className="capitalize text-zinc-400">{item.color}</span>
                  <span className="text-zinc-600">·</span>
                  <span className="text-zinc-500">{item.size?.toUpperCase()} {item.orient === "h" ? "H" : "V"}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Stage flow */}
      <div className="flex items-center gap-2 flex-wrap">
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

      {/* Line Items — with techNotes column */}
      <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 border-b border-white/5 flex items-center gap-2">
          <Package size={13} className="text-zinc-500" />
          <span className="text-xs font-semibold font-body text-zinc-300">Line Items</span>
          <span className="text-[10px] text-zinc-600 font-body ml-auto">{lineItems.length} items</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5">
                <th className="text-left px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Part / Description</th>
                <th className="text-right px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Qty</th>
                <th className="text-right px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Unit Price</th>
                <th className="text-right px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Disc %</th>
                <th className="text-right px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Line Total</th>
                <th className="text-right px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Hrs</th>
                <th className="text-left px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Tech Notes</th>
              </tr>
            </thead>
            <tbody>
              {lineItems.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-4 text-center text-zinc-600 text-xs font-body">No line items</td></tr>
              ) : lineItems.map((item: any, i: number) => (
                <tr key={i} className="border-b border-white/5">
                  <td className="px-4 py-2.5">
                    <div className="text-xs text-white font-body">{item.description}</div>
                    {item.partNumber && <div className="text-[10px] text-zinc-600 font-mono">{item.partNumber}</div>}
                  </td>
                  <td className="px-4 py-2.5 text-right text-xs text-zinc-400 font-body">{item.qty}</td>
                  <td className="px-4 py-2.5 text-right text-xs text-zinc-400 font-body">{fmt(item.unitPrice || 0)}</td>
                  <td className="px-4 py-2.5 text-right text-xs text-zinc-500 font-body">{item.discount ? `${item.discount}%` : "—"}</td>
                  <td className="px-4 py-2.5 text-right text-sm font-semibold text-white font-body">{fmt(item.lineTotal || 0)}</td>
                  <td className="px-4 py-2.5 text-right text-xs text-zinc-500 font-body">{item.installHrs}h</td>
                  <td className="px-4 py-2.5 text-xs text-zinc-400 font-body max-w-[200px]">
                    {item.techNotes ? (
                      <span className="text-amber-300/80">{item.techNotes}</span>
                    ) : (
                      <span className="text-zinc-700">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fees */}
      {fees.length > 0 && (
        <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-white/5">
            <span className="text-xs font-semibold font-body text-zinc-300">Fees</span>
          </div>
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

      {/* Upfit Config Picker Dialog */}
      {showUpfitPicker && (
        <UpfitConfigPickerDialog
          currentConfig={(quote as any).upfitConfig || ""}
          onSave={(config) => { onAttachUpfit(config); setShowUpfitPicker(false); }}
          onClose={() => setShowUpfitPicker(false)}
        />
      )}
    </div>
  );
}

// ── Upfit Config Picker ─────────────────────────────────────────────────────────
// Lets user paste/import upfit JSON from the Upfit Builder, or view/clear current config
function UpfitConfigPickerDialog({
  currentConfig, onSave, onClose,
}: {
  currentConfig: string;
  onSave: (config: string) => void;
  onClose: () => void;
}) {
  const [json, setJson] = useState(currentConfig || "");
  const [error, setError] = useState("");

  let preview: any = null;
  try { if (json) preview = JSON.parse(json); } catch {}

  function handleSave() {
    if (!json.trim()) { onSave(""); return; }
    try {
      JSON.parse(json);
      onSave(json);
    } catch {
      setError("Invalid JSON — please paste a valid upfit config from the Upfit Builder.");
    }
  }

  return (
    <Dialog open onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="bg-[#161624] border border-white/10 text-white max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2">
            <Layout size={15} className="text-violet-400" /> Attach Upfit Configuration
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-xs text-zinc-400 font-body">
            Go to the <strong className="text-white">Upfit Builder</strong> page, configure the vehicle, then copy the configuration JSON and paste it below. The upfit diagram will be attached to this quote and passed to the work order.
          </p>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Upfit Config JSON</Label>
            <Textarea
              value={json}
              onChange={e => { setJson(e.target.value); setError(""); }}
              placeholder={`{\n  "vehicle": "tahoe",\n  "vehicleLabel": "Chevy Tahoe",\n  "items": [...]\n}`}
              className="mt-1 bg-white/5 border-white/10 text-white font-mono text-xs h-40 resize-none"
              data-testid="input-upfit-json"
            />
            {error && <p className="text-xs text-red-400 font-body mt-1">{error}</p>}
          </div>
          {preview && preview.items && (
            <div className="bg-white/3 border border-white/8 rounded-lg p-3">
              <div className="text-[10px] text-zinc-500 font-body uppercase tracking-wider mb-2">Preview — {preview.vehicleLabel || preview.vehicle} · {preview.items.length} items</div>
              <div className="flex flex-wrap gap-1">
                {preview.items.slice(0, 12).map((item: any, i: number) => (
                  <span key={i} className="text-[10px] bg-violet-500/10 text-violet-300 border border-violet-500/20 rounded px-1.5 py-0.5 font-body capitalize">
                    {item.category?.replace(/_/g, " ")} · {item.color}
                  </span>
                ))}
                {preview.items.length > 12 && <span className="text-[10px] text-zinc-600 font-body">+{preview.items.length - 12} more</span>}
              </div>
            </div>
          )}
        </div>
        <DialogFooter className="gap-2">
          {currentConfig && (
            <Button variant="ghost" className="text-red-400 hover:text-red-300 font-body text-xs mr-auto" onClick={() => { setJson(""); onSave(""); onClose(); }}>
              Remove Config
            </Button>
          )}
          <Button variant="ghost" className="text-zinc-400 font-body text-sm" onClick={onClose}>Cancel</Button>
          <Button className="bg-violet-600 text-white hover:bg-violet-500 font-body text-sm font-semibold" onClick={handleSave} data-testid="button-save-upfit">
            Attach Config
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── New Quote Dialog ────────────────────────────────────────────────────────────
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
        partNumber: part?.partNumber || "",
        description: part?.description || "Part",
        qty: item.quantity || 1,
        unitPrice: part?.sellPriceGovt || 0,
        discount: 0,
        lineTotal: (part?.sellPriceGovt || 0) * (item.quantity || 1),
        installHrs: item.installHours || 1,
        techNotes: "",
      };
    });
    setLineItems(enriched);
    setValue("estimatedHours", tmpl.estimatedHours || 0);
  };

  const addPart = (partId: string) => {
    const part = parts.find((p: Part) => p.id === Number(partId));
    if (!part) return;
    setLineItems(prev => [...prev, {
      partId: part.id,
      partNumber: part.partNumber || "",
      description: part.description,
      qty: 1, unitPrice: part.sellPriceGovt || 0, discount: 0,
      lineTotal: part.sellPriceGovt || 0, installHrs: 1, techNotes: "",
    }]);
  };

  const removeItem = (i: number) => setLineItems(prev => prev.filter((_, idx) => idx !== i));

  const updateTechNote = (i: number, techNotes: string) =>
    setLineItems(prev => prev.map((item, idx) => idx === i ? { ...item, techNotes } : item));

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

          {/* Line Items with techNotes */}
          {lineItems.length > 0 && (
            <div className="bg-white/3 rounded-lg overflow-hidden border border-white/5">
              <div className="px-3 py-2 text-[10px] text-zinc-500 font-semibold uppercase tracking-wider font-body border-b border-white/5">
                Line Items · {lineItems.length} added
              </div>
              {lineItems.map((item, i) => (
                <div key={i} className="border-b border-white/5 last:border-0 p-3">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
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
                  {/* Tech Notes field per line item */}
                  <Input
                    value={item.techNotes || ""}
                    onChange={e => updateTechNote(i, e.target.value)}
                    placeholder="Tech notes for this part (installation instructions, torque specs, etc.)"
                    className="bg-black/30 border-white/5 text-white text-[11px] font-body h-7 placeholder:text-zinc-700"
                    data-testid={`input-tech-notes-${i}`}
                  />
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
