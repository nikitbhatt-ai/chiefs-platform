import { useState, useCallback, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import NotesPanel from "@/components/NotesPanel";
import {
  printDocument,
  downloadDocument,
  buildLineItemsTable,
  buildTotalsBlock,
  fmtCurrency,
} from "@/lib/pdfExport";
import {
  FileText, Plus, Check, X, Eye, ChevronDown, ChevronRight, Package, Clock,
  Wrench, Layout, AlertTriangle, ArrowRight, Printer, Mail, Lock, DollarSign,
  Percent, Calculator, CreditCard, ChevronUp,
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
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n || 0);
}

const statusMap: Record<string, { label: string; color: string }> = {
  draft: { label: "Draft", color: "bg-zinc-500/15 text-zinc-400" },
  pending_review: { label: "Pending Review", color: "bg-amber-500/15 text-amber-400" },
  approved: { label: "Approved", color: "bg-emerald-500/15 text-emerald-400" },
  sent: { label: "Sent", color: "bg-blue-500/15 text-blue-400" },
  po_received: { label: "PO Received", color: "bg-violet-500/15 text-violet-400" },
  rejected: { label: "Rejected", color: "bg-red-500/15 text-red-400" },
};

// ── LineItem type ────────────────────────────────────────────────────────────
interface LineItem {
  partId?: number;
  partNumber?: string;
  description: string;
  qty: number;
  unitPrice: number;
  discount: number;
  discountType: "pct" | "dollar";
  lineTotal: number;
  installHrs: number;
  techNotes?: string;
}

// ── Fee type ────────────────────────────────────────────────────────────────
interface Fee {
  id: string;
  feeType: string;
  feeKind: "fixed" | "percent";
  calculationType?: string;
  value: number;
  amount: number;
  isFixed?: boolean;
  canRemove?: boolean;
}

// ── Payment type ────────────────────────────────────────────────────────────
interface Payment {
  id: string;
  amount: number;
  date: string;
  method: "cash" | "check" | "wire" | "card";
  note?: string;
}

function calcLineTotal(qty: number, unitPrice: number, discount: number, discountType: "pct" | "dollar"): number {
  if (discountType === "pct") {
    return qty * unitPrice * (1 - discount / 100);
  }
  return Math.max(0, qty * unitPrice - discount);
}

function calcFeesOnSubtotal(fees: Fee[], subtotal: number): Fee[] {
  return fees.map(fee =>
    fee.feeKind === "percent"
      ? { ...fee, amount: subtotal * (fee.value / 100) }
      : fee
  );
}

// ── Main Component ──────────────────────────────────────────────────────────
export default function QuoteBuilder() {
  const [selectedQuote, setSelectedQuote] = useState<Quote | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [statusFilter, setStatusFilter] = useState("all");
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

  const convertToWOMutation = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/quotes/${id}/convert-to-wo`, {}).then(r => r.json()),
    onSuccess: (wo) => {
      queryClient.invalidateQueries({ queryKey: ["/api/work-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/quotes"] });
      toast({ title: `Work Order ${wo.woNumber} created`, description: "Parts manifest and upfit config copied from quote." });
    },
    onError: () => toast({ title: "Failed to convert", description: "Check that the quote is approved and has line items.", variant: "destructive" }),
  });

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

  const liveQuote = selectedQuote ? (quotes.find(q => q.id === selectedQuote.id) ?? selectedQuote) : null;

  const filteredQuotes = statusFilter === "all" ? quotes : quotes.filter(q => q.status === statusFilter);

  return (
    <div className="flex h-full overflow-hidden">
      {/* Sidebar: Quote List */}
      <div className="w-72 flex-shrink-0 border-r border-white/5 flex flex-col bg-[#0d0d1a]">
        <div className="flex items-center justify-between px-4 py-4 border-b border-white/5">
          <h1 className="text-base font-display font-bold text-white">Quote Builder</h1>
          <Button
            size="sm"
            className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs h-7 font-semibold"
            onClick={() => setShowNew(true)}
            data-testid="button-new-quote"
          >
            <Plus size={13} className="mr-1" /> New
          </Button>
        </div>

        {/* Status filter tabs */}
        <div className="px-3 py-2 border-b border-white/5 flex flex-wrap gap-1">
          {(["all", "pending_review", "approved", "sent", "draft", "rejected"] as const).map(s => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-2 py-0.5 text-[10px] rounded transition-colors font-body ${
                statusFilter === s
                  ? "bg-amber-500/20 text-amber-400"
                  : "bg-white/5 text-zinc-500 hover:text-white"
              }`}
              data-testid={`filter-${s}`}
            >
              {s === "all" ? "All" : statusMap[s]?.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-white/5">
          {isLoading ? (
            <div className="p-4 text-center text-zinc-600 text-sm font-body">Loading...</div>
          ) : filteredQuotes.length === 0 ? (
            <div className="p-4 text-center text-zinc-600 text-sm font-body">No quotes</div>
          ) : filteredQuotes.map(q => {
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
                    {hasUpfit && <span className="badge-status bg-violet-500/15 text-violet-400 text-[9px]">Upfit</span>}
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
            allQuotes={quotes}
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
        onSubmit={(data: any) => createMutation.mutate(data)}
        isPending={createMutation.isPending}
        deals={deals}
        customers={customers}
        parts={parts}
        templates={templates}
      />
    </div>
  );
}

// ── Quote Detail Panel ──────────────────────────────────────────────────────
function QuoteDetail({
  quote, customers, deals, parts, allQuotes, onStatusChange, onConvertToWO, onAttachUpfit, isPending, isConverting, isAttaching,
}: {
  quote: Quote;
  customers: Customer[];
  deals: Deal[];
  parts: Part[];
  allQuotes: Quote[];
  onStatusChange: (status: string, approvedBy?: string) => void;
  onConvertToWO: () => void;
  onAttachUpfit: (upfitConfig: string) => void;
  isPending: boolean;
  isConverting: boolean;
  isAttaching: boolean;
}) {
  const { toast } = useToast();
  const [showUpfitPicker, setShowUpfitPicker] = useState(false);
  const [showSendDialog, setShowSendDialog] = useState(false);

  function computeSubtotal(items: LineItem[]): number {
    return items.reduce((s, i) => s + (i.lineTotal || 0), 0);
  }

  const DEFAULT_FEES: Fee[] = [
    { id: "buyboard", feeType: "Buy Board Fee", feeKind: "percent", calculationType: "percent", value: 3, amount: 0, isFixed: true, canRemove: true },
    { id: "shopsupplies", feeType: "Shop Supplies", feeKind: "percent", calculationType: "percent", value: 4, amount: 0, isFixed: true, canRemove: true },
  ];

  // Local editable line items state
  const [lineItems, setLineItems] = useState<LineItem[]>(() => {
    try { return JSON.parse(quote.lineItems || "[]"); } catch { return []; }
  });

  const [fees, setFees] = useState<Fee[]>(() => {
    try {
      const parsed: Fee[] = JSON.parse(quote.fees || "[]");
      if (parsed.length === 0) return DEFAULT_FEES;
      return parsed;
    } catch { return DEFAULT_FEES; }
  });

  // Payments
  const [payments, setPayments] = useState<Payment[]>(() => {
    try { return JSON.parse(quote.payments || "[]"); } catch { return []; }
  });
  const [downPayment, setDownPayment] = useState(quote.downPayment || 0);
  const [downPaymentDate, setDownPaymentDate] = useState(quote.downPaymentDate || "");
  const [downPaymentNote, setDownPaymentNote] = useState(quote.downPaymentNote || "");

  // New part form state
  const [newPartId, setNewPartId] = useState("");
  const [newPartQty, setNewPartQty] = useState(1);
  const [newPartPrice, setNewPartPrice] = useState(0);
  const [newPartNotes, setNewPartNotes] = useState("");

  // New fee form state
  const [showAddFee, setShowAddFee] = useState(false);
  const [newFeeName, setNewFeeName] = useState("");
  const [newFeeKind, setNewFeeKind] = useState<"fixed" | "percent">("fixed");
  const [newFeeValue, setNewFeeValue] = useState(0);

  // New payment form state
  const [showAddPayment, setShowAddPayment] = useState(false);
  const [newPayAmt, setNewPayAmt] = useState(0);
  const [newPayDate, setNewPayDate] = useState(new Date().toISOString().split("T")[0]);
  const [newPayMethod, setNewPayMethod] = useState<"cash" | "check" | "wire" | "card">("check");
  const [newPayNote, setNewPayNote] = useState("");

  // Reset local state when a different quote is selected
  const prevQuoteIdRef = useRef(quote.id);
  useEffect(() => {
    if (prevQuoteIdRef.current !== quote.id) {
      prevQuoteIdRef.current = quote.id;
      try { setLineItems(JSON.parse(quote.lineItems || "[]")); } catch { setLineItems([]); }
      try {
        const parsedFees: Fee[] = JSON.parse(quote.fees || "[]");
        const sub = (JSON.parse(quote.lineItems || "[]") as LineItem[]).reduce((s, i) => s + (i.lineTotal || 0), 0);
        setFees(parsedFees.length > 0 ? calcFeesOnSubtotal(parsedFees, sub) : DEFAULT_FEES);
      } catch { setFees(DEFAULT_FEES); }
      try { setPayments(JSON.parse(quote.payments || "[]")); } catch { setPayments([]); }
      setDownPayment(quote.downPayment || 0);
      setDownPaymentDate(quote.downPaymentDate || "");
      setDownPaymentNote(quote.downPaymentNote || "");
    }
  });

  const deal = deals.find(d => d.id === quote.dealId);
  const customer = deal ? customers.find(c => c.id === deal.customerId) : null;
  const s = statusMap[quote.status] || statusMap.draft;

  let upfitConfig: any = null;
  try { if ((quote as any).upfitConfig) upfitConfig = JSON.parse((quote as any).upfitConfig); } catch {}

  // Derived totals
  const subtotal = computeSubtotal(lineItems);
  const totalDiscounts = lineItems.reduce((sum, item) => {
    if (item.discountType === "pct") return sum + (item.qty * item.unitPrice * (item.discount / 100));
    return sum + Math.min(item.discount, item.qty * item.unitPrice);
  }, 0);
  const computedFees = calcFeesOnSubtotal(fees, subtotal);
  const totalFees = computedFees.reduce((s, f) => s + (f.amount || 0), 0);
  const grandTotal = subtotal + totalFees;
  const paymentsSum = payments.reduce((s, p) => s + (p.amount || 0), 0);
  const balanceDue = grandTotal - (downPayment || 0) - paymentsSum;

  // Patch quote mutation
  const patchMutation = useMutation({
    mutationFn: (data: any) => apiRequest("PATCH", `/api/quotes/${quote.id}`, data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/quotes"] });
      toast({ title: "Quote saved" });
    },
    onError: () => toast({ title: "Save failed", variant: "destructive" }),
  });

  function saveLineItems(items: LineItem[]) {
    const sub = computeSubtotal(items);
    const disc = items.reduce((sum, item) => {
      if (item.discountType === "pct") return sum + (item.qty * item.unitPrice * (item.discount / 100));
      return sum + Math.min(item.discount, item.qty * item.unitPrice);
    }, 0);
    const recomputedFees = calcFeesOnSubtotal(fees, sub);
    const tf = recomputedFees.reduce((s, f) => s + (f.amount || 0), 0);
    const gt = sub + tf;
    patchMutation.mutate({
      lineItems: JSON.stringify(items),
      subtotal: sub,
      totalDiscounts: disc,
      totalFees: tf,
      grandTotal: gt,
      balanceDue: gt - (downPayment || 0) - paymentsSum,
    });
  }

  function saveFees(newFees: Fee[]) {
    const recomputed = calcFeesOnSubtotal(newFees, subtotal);
    const tf = recomputed.reduce((s, f) => s + (f.amount || 0), 0);
    const gt = subtotal + tf;
    patchMutation.mutate({
      fees: JSON.stringify(recomputed),
      totalFees: tf,
      grandTotal: gt,
      balanceDue: gt - (downPayment || 0) - paymentsSum,
    });
    setFees(recomputed);
  }

  function savePayments(newPayments: Payment[], dp?: number, dpDate?: string, dpNote?: string) {
    const ps = newPayments.reduce((s, p) => s + (p.amount || 0), 0);
    const bd = grandTotal - (dp ?? downPayment) - ps;
    patchMutation.mutate({
      payments: JSON.stringify(newPayments),
      downPayment: dp ?? downPayment,
      downPaymentDate: dpDate ?? downPaymentDate,
      downPaymentNote: dpNote ?? downPaymentNote,
      balanceDue: bd,
    });
  }

  // Update line item discount
  function updateDiscount(idx: number, discount: number, discountType: "pct" | "dollar") {
    const updated = lineItems.map((item, i) => {
      if (i !== idx) return item;
      const lt = calcLineTotal(item.qty, item.unitPrice, discount, discountType);
      return { ...item, discount, discountType, lineTotal: lt };
    });
    setLineItems(updated);
  }

  function commitDiscount(idx: number) {
    saveLineItems(lineItems);
  }

  // Remove line item
  function removeLineItem(idx: number) {
    const updated = lineItems.filter((_, i) => i !== idx);
    setLineItems(updated);
    saveLineItems(updated);
  }

  // Add part from detail view
  function addPartToQuote() {
    if (!newPartId) return;
    const part = parts.find(p => p.id === Number(newPartId));
    if (!part) return;
    const price = newPartPrice || part.sellPriceGovt || 0;
    const item: LineItem = {
      partId: part.id,
      partNumber: part.partNumber || "",
      description: part.description,
      qty: newPartQty,
      unitPrice: price,
      discount: 0,
      discountType: "pct",
      lineTotal: newPartQty * price,
      installHrs: 1,
      techNotes: newPartNotes,
    };
    const updated = [...lineItems, item];
    setLineItems(updated);
    saveLineItems(updated);
    setNewPartId("");
    setNewPartQty(1);
    setNewPartPrice(0);
    setNewPartNotes("");
  }

  // Add fee
  function addFee() {
    if (!newFeeName.trim()) return;
    const id = `custom_${Date.now()}`;
    const amount = newFeeKind === "fixed" ? newFeeValue : subtotal * (newFeeValue / 100);
    const newFee: Fee = {
      id,
      feeType: newFeeName,
      feeKind: newFeeKind,
      calculationType: newFeeKind,
      value: newFeeValue,
      amount,
      isFixed: false,
      canRemove: true,
    };
    const updated = [...fees, newFee];
    saveFees(updated);
    setShowAddFee(false);
    setNewFeeName("");
    setNewFeeKind("fixed");
    setNewFeeValue(0);
  }

  function removeFee(id: string) {
    const updated = fees.filter(f => f.id !== id);
    saveFees(updated);
  }

  // Add payment
  function addPayment() {
    if (!newPayAmt) return;
    const payment: Payment = {
      id: `pay_${Date.now()}`,
      amount: newPayAmt,
      date: newPayDate,
      method: newPayMethod,
      note: newPayNote,
    };
    const updated = [...payments, payment];
    setPayments(updated);
    savePayments(updated);
    setShowAddPayment(false);
    setNewPayAmt(0);
    setNewPayNote("");
  }

  function removePayment(id: string) {
    const updated = payments.filter(p => p.id !== id);
    setPayments(updated);
    savePayments(updated);
  }

  // Print document
  function handlePrint() {
    const li = JSON.parse(quote.lineItems || "[]");
    const tableHtml = buildLineItemsTable(li, false, false);
    const totalsHtml = buildTotalsBlock([
      { label: "Parts Subtotal", value: subtotal },
      ...(totalDiscounts > 0 ? [{ label: "Total Discounts", value: -totalDiscounts }] : []),
      { label: "Total Fees", value: totalFees },
      { label: "Grand Total", value: grandTotal, isGrandTotal: true },
      ...(downPayment ? [{ label: "Down Payment", value: -downPayment }] : []),
      ...(paymentsSum > 0 ? [{ label: "Payments Received", value: -paymentsSum }] : []),
      { label: "Balance Due", value: balanceDue },
    ]);

    let feesHtml = "";
    if (computedFees.length > 0) {
      feesHtml = `<h2>Fees</h2><table><thead><tr><th>Fee</th><th class="right">Amount</th></tr></thead><tbody>
        ${computedFees.map(f => `<tr><td>${f.feeType}${f.feeKind === "percent" ? ` (${f.value}%)` : ""}</td><td class="right">${fmtCurrency(f.amount)}</td></tr>`).join("")}
      </tbody></table>`;
    }

    let upfitHtml = "";
    if (upfitConfig?.items?.length) {
      upfitHtml = `<h2>Upfit Configuration — ${upfitConfig.vehicleLabel || upfitConfig.vehicle}</h2>
        <div class="upfit-grid">${upfitConfig.items.map((item: any) =>
          `<div class="upfit-item">${item.category?.replace(/_/g, " ")} · ${item.color} · ${item.size?.toUpperCase()} ${item.orient === "h" ? "H" : "V"}</div>`
        ).join("")}</div>`;
    }

    printDocument({
      title: `Quote ${quote.quoteNumber}`,
      subtitle: `${s.label} · ${quote.salesRep ? `Sales Rep: ${quote.salesRep}` : ""}`,
      meta: [
        { label: "Customer", value: customer?.name || `Deal #${quote.dealId}` },
        { label: "Vehicle", value: deal ? [deal.vehicleYear, deal.vehicleMake, deal.vehicleModel].filter(Boolean).join(" ") : "—" },
        { label: "VIN", value: deal?.vin || "—" },
        { label: "Date", value: quote.createdAt ? new Date(quote.createdAt).toLocaleDateString() : "—" },
        { label: "Est. Hours", value: `${quote.estimatedHours || 0}h` },
        { label: "Status", value: s.label },
      ],
      bodyHtml: `<h2>Line Items</h2>${tableHtml}${feesHtml}${totalsHtml}${upfitHtml}`,
      print: true,
    });
  }

  // Inline savings calc
  function savingsString(item: LineItem): string {
    const savings = item.discountType === "pct"
      ? item.qty * item.unitPrice * (item.discount / 100)
      : item.discount;
    return savings > 0 ? `saves ${fmt(savings)}` : "";
  }

  // Upfit picker from other quotes
  function handleUpfitFromQuote(quoteId: string) {
    const source = allQuotes.find(q => q.id === Number(quoteId));
    if (source?.upfitConfig) {
      onAttachUpfit(source.upfitConfig);
    }
  }

  return (
    <div className="p-6 space-y-5 max-w-4xl">
      {/* Quote Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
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

        {/* Action buttons */}
        <div className="flex flex-wrap gap-2 justify-end">
          {/* Print */}
          <Button
            size="sm"
            variant="outline"
            className="border-white/10 text-zinc-400 hover:text-white font-body text-xs"
            onClick={handlePrint}
            data-testid="button-print-quote"
          >
            <Printer size={12} className="mr-1" /> Print
          </Button>

          {/* Send to Customer */}
          <Button
            size="sm"
            variant="outline"
            className="border-blue-500/30 text-blue-400 hover:bg-blue-500/10 font-body text-xs"
            onClick={() => setShowSendDialog(true)}
            data-testid="button-send-to-customer"
          >
            <Mail size={12} className="mr-1" /> Send to Customer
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

          {/* Convert to WO */}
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
              Mark as Sent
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

      {/* Upfit warning */}
      {!upfitConfig && (
        <div className="flex items-center gap-2 text-xs text-amber-400 font-body bg-amber-500/8 border border-amber-500/20 rounded px-3 py-2">
          <AlertTriangle size={13} />
          <span>Every quote should have an upfit configuration attached before being sent to the customer.</span>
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
          const stageOrder = ["draft", "pending_review", "approved", "sent", "po_received"];
          const current = stageOrder.indexOf(quote.status);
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

      {/* Quote Info Grid */}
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

      {/* ── Line Items Table ──────────────────────────────────────────────────── */}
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
                <th className="text-right px-3 py-2 text-xs text-zinc-500 font-semibold font-body">Qty</th>
                <th className="text-right px-3 py-2 text-xs text-zinc-500 font-semibold font-body">Unit Price</th>
                <th className="text-center px-3 py-2 text-xs text-zinc-500 font-semibold font-body">Disc</th>
                <th className="text-right px-3 py-2 text-xs text-zinc-500 font-semibold font-body">Total</th>
                <th className="text-right px-3 py-2 text-xs text-zinc-500 font-semibold font-body">Hrs</th>
                <th className="text-left px-3 py-2 text-xs text-zinc-500 font-semibold font-body">Tech Notes</th>
                <th className="px-2 py-2" />
              </tr>
            </thead>
            <tbody>
              {lineItems.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-6 text-center text-zinc-600 text-xs font-body">No line items — add a part below</td></tr>
              ) : lineItems.map((item, i) => (
                <LineItemRow
                  key={i}
                  item={item}
                  index={i}
                  onDiscountChange={(discount, discountType) => updateDiscount(i, discount, discountType)}
                  onDiscountBlur={() => commitDiscount(i)}
                  onRemove={() => removeLineItem(i)}
                  savingsStr={savingsString(item)}
                />
              ))}
            </tbody>
          </table>
        </div>

        {/* Add Part Row */}
        <div className="border-t border-white/5 px-4 py-3 bg-white/2">
          <div className="text-[10px] text-zinc-500 uppercase tracking-wider font-body font-semibold mb-2 flex items-center gap-1.5">
            <Plus size={10} /> Add Part
          </div>
          <div className="flex items-end gap-2 flex-wrap">
            <div className="flex-1 min-w-[180px]">
              <Label className="text-[10px] text-zinc-600 font-body">Part</Label>
              <Select
                value={newPartId}
                onValueChange={v => {
                  setNewPartId(v);
                  const p = parts.find(p => p.id === Number(v));
                  if (p) setNewPartPrice(p.sellPriceGovt || 0);
                }}
              >
                <SelectTrigger className="mt-0.5 bg-white/5 border-white/10 font-body text-xs h-8" data-testid="select-add-part">
                  <SelectValue placeholder="Select part..." />
                </SelectTrigger>
                <SelectContent>
                  {parts.map(p => (
                    <SelectItem key={p.id} value={String(p.id)} className="font-body text-xs">
                      {p.partNumber} — {p.description}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="w-16">
              <Label className="text-[10px] text-zinc-600 font-body">Qty</Label>
              <Input
                type="number" min={1}
                value={newPartQty}
                onChange={e => setNewPartQty(Number(e.target.value))}
                className="mt-0.5 bg-white/5 border-white/10 text-white font-body text-xs h-8"
                data-testid="input-add-part-qty"
              />
            </div>
            <div className="w-24">
              <Label className="text-[10px] text-zinc-600 font-body">Unit Price</Label>
              <Input
                type="number" min={0} step="0.01"
                value={newPartPrice}
                onChange={e => setNewPartPrice(Number(e.target.value))}
                className="mt-0.5 bg-white/5 border-white/10 text-white font-body text-xs h-8"
                data-testid="input-add-part-price"
              />
            </div>
            <div className="flex-1 min-w-[140px]">
              <Label className="text-[10px] text-zinc-600 font-body">Tech Notes</Label>
              <Input
                value={newPartNotes}
                onChange={e => setNewPartNotes(e.target.value)}
                placeholder="Installation notes..."
                className="mt-0.5 bg-white/5 border-white/10 text-white font-body text-xs h-8 placeholder:text-zinc-700"
                data-testid="input-add-part-notes"
              />
            </div>
            <Button
              size="sm"
              onClick={addPartToQuote}
              disabled={!newPartId || patchMutation.isPending}
              className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs h-8 font-semibold"
              data-testid="button-add-part"
            >
              <Plus size={12} className="mr-1" /> Add
            </Button>
          </div>
        </div>
      </div>

      {/* ── Fees Section ─────────────────────────────────────────────────────── */}
      <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 border-b border-white/5 flex items-center gap-2">
          <span className="text-xs font-semibold font-body text-zinc-300">Fees</span>
          <span className="text-[10px] text-zinc-600 font-body ml-auto">{computedFees.length} fees</span>
          <button
            onClick={() => setShowAddFee(!showAddFee)}
            className="text-[10px] text-amber-400 hover:text-amber-300 font-body font-semibold flex items-center gap-0.5"
            data-testid="button-toggle-add-fee"
          >
            <Plus size={10} /> Add Fee
          </button>
        </div>

        {/* Fee rows */}
        <table className="w-full text-sm">
          <tbody>
            {computedFees.length === 0 && (
              <tr><td colSpan={3} className="px-4 py-3 text-xs text-zinc-600 font-body text-center">No fees</td></tr>
            )}
            {computedFees.map(fee => (
              <tr key={fee.id} className="border-b border-white/5 last:border-0">
                <td className="px-4 py-2 text-xs text-zinc-400 font-body">
                  <div className="flex items-center gap-1.5">
                    {fee.isFixed && <Lock size={10} className="text-zinc-600 flex-shrink-0" aria-label="System fee" />}
                    <span>{fee.feeType}</span>
                    {fee.feeKind === "percent" && (
                      <span className="text-zinc-600 text-[10px]">({fee.value}% of subtotal)</span>
                    )}
                    {fee.feeKind === "fixed" && (
                      <span className="text-zinc-600 text-[10px]">(flat)</span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-2 text-right text-xs font-semibold text-white font-body">{fmt(fee.amount || 0)}</td>
                <td className="px-2 py-2 w-8">
                  <button
                    onClick={() => removeFee(fee.id)}
                    className="text-zinc-700 hover:text-red-400 transition-colors"
                    data-testid={`button-remove-fee-${fee.id}`}
                    title="Remove fee"
                  >
                    <X size={12} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Add fee form */}
        {showAddFee && (
          <div className="border-t border-white/5 px-4 py-3 bg-white/2">
            <div className="flex items-end gap-2 flex-wrap">
              <div className="flex-1 min-w-[150px]">
                <Label className="text-[10px] text-zinc-600 font-body">Fee Name</Label>
                <Input
                  value={newFeeName}
                  onChange={e => setNewFeeName(e.target.value)}
                  placeholder="e.g. Delivery Fee"
                  className="mt-0.5 bg-white/5 border-white/10 text-white font-body text-xs h-8 placeholder:text-zinc-700"
                  data-testid="input-fee-name"
                />
              </div>
              <div className="w-28">
                <Label className="text-[10px] text-zinc-600 font-body">Kind</Label>
                <Select value={newFeeKind} onValueChange={v => setNewFeeKind(v as "fixed" | "percent")}>
                  <SelectTrigger className="mt-0.5 bg-white/5 border-white/10 font-body text-xs h-8" data-testid="select-fee-kind">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fixed" className="font-body text-xs"><DollarSign size={10} className="inline mr-1" />Fixed $</SelectItem>
                    <SelectItem value="percent" className="font-body text-xs"><Percent size={10} className="inline mr-1" />Percent %</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="w-24">
                <Label className="text-[10px] text-zinc-600 font-body">{newFeeKind === "fixed" ? "Amount ($)" : "Rate (%)"}</Label>
                <Input
                  type="number" min={0} step={newFeeKind === "fixed" ? "0.01" : "0.1"}
                  value={newFeeValue}
                  onChange={e => setNewFeeValue(Number(e.target.value))}
                  className="mt-0.5 bg-white/5 border-white/10 text-white font-body text-xs h-8"
                  data-testid="input-fee-value"
                />
              </div>
              <Button
                size="sm"
                onClick={addFee}
                disabled={!newFeeName.trim() || patchMutation.isPending}
                className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs h-8 font-semibold"
                data-testid="button-confirm-add-fee"
              >
                Add
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setShowAddFee(false)} className="text-zinc-500 font-body text-xs h-8">
                Cancel
              </Button>
            </div>
            {newFeeKind === "percent" && newFeeValue > 0 && subtotal > 0 && (
              <p className="text-[10px] text-zinc-500 font-body mt-1.5">
                = {fmt(subtotal * (newFeeValue / 100))} on current subtotal of {fmt(subtotal)}
              </p>
            )}
          </div>
        )}
      </div>

      {/* ── Totals Block ──────────────────────────────────────────────────────── */}
      <div className="bg-[#161624] border border-amber-500/20 rounded-lg p-4">
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-body">
            <span className="text-zinc-500">Parts Subtotal</span>
            <span className="text-zinc-300">{fmt(subtotal)}</span>
          </div>
          {totalDiscounts > 0 && (
            <div className="flex justify-between text-xs font-body">
              <span className="text-zinc-500">Total Discounts</span>
              <span className="text-emerald-400">−{fmt(totalDiscounts)}</span>
            </div>
          )}
          <div className="flex justify-between text-xs font-body">
            <span className="text-zinc-500">Total Fees</span>
            <span className="text-zinc-300">{fmt(totalFees)}</span>
          </div>
          <div className="border-t border-white/10 pt-2 flex justify-between">
            <span className="text-sm font-bold font-display text-white">Grand Total</span>
            <span className="text-lg font-bold font-display text-amber-400">{fmt(grandTotal)}</span>
          </div>
          {downPayment > 0 && (
            <div className="flex justify-between text-xs font-body">
              <span className="text-zinc-500">Down Payment</span>
              <span className="text-zinc-400">−{fmt(downPayment)}</span>
            </div>
          )}
          {paymentsSum > 0 && (
            <div className="flex justify-between text-xs font-body">
              <span className="text-zinc-500">Payments Received</span>
              <span className="text-zinc-400">−{fmt(paymentsSum)}</span>
            </div>
          )}
          {(downPayment > 0 || paymentsSum > 0) && (
            <div className="border-t border-white/10 pt-2 flex justify-between">
              <span className="text-sm font-bold font-display text-white">Balance Due</span>
              <span className={`text-base font-bold font-display ${balanceDue <= 0 ? "text-emerald-400" : "text-red-400"}`}>{fmt(Math.max(0, balanceDue))}</span>
            </div>
          )}
        </div>
      </div>

      {/* ── Payments Section ──────────────────────────────────────────────────── */}
      <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
        <div className="px-4 py-2.5 border-b border-white/5 flex items-center gap-2">
          <CreditCard size={13} className="text-zinc-500" />
          <span className="text-xs font-semibold font-body text-zinc-300">Payments</span>
          <span className="text-[10px] text-zinc-600 font-body ml-auto">Balance: {fmt(Math.max(0, balanceDue))}</span>
        </div>

        {/* Down payment */}
        <div className="px-4 py-3 border-b border-white/5">
          <div className="text-[10px] text-zinc-500 uppercase tracking-wider font-body font-semibold mb-2">Down Payment</div>
          <div className="flex items-end gap-2 flex-wrap">
            <div className="w-28">
              <Label className="text-[10px] text-zinc-600 font-body">Amount</Label>
              <Input
                type="number" min={0} step="0.01"
                value={downPayment || ""}
                onChange={e => setDownPayment(Number(e.target.value))}
                onBlur={() => savePayments(payments, downPayment, downPaymentDate, downPaymentNote)}
                className="mt-0.5 bg-white/5 border-white/10 text-white font-body text-xs h-8"
                data-testid="input-down-payment"
              />
            </div>
            <div className="w-36">
              <Label className="text-[10px] text-zinc-600 font-body">Date</Label>
              <Input
                type="date"
                value={downPaymentDate}
                onChange={e => setDownPaymentDate(e.target.value)}
                onBlur={() => savePayments(payments, downPayment, downPaymentDate, downPaymentNote)}
                className="mt-0.5 bg-white/5 border-white/10 text-white font-body text-xs h-8"
                data-testid="input-down-payment-date"
              />
            </div>
            <div className="flex-1 min-w-[140px]">
              <Label className="text-[10px] text-zinc-600 font-body">Note</Label>
              <Input
                value={downPaymentNote}
                onChange={e => setDownPaymentNote(e.target.value)}
                onBlur={() => savePayments(payments, downPayment, downPaymentDate, downPaymentNote)}
                placeholder="Check #, reference..."
                className="mt-0.5 bg-white/5 border-white/10 text-white font-body text-xs h-8 placeholder:text-zinc-700"
                data-testid="input-down-payment-note"
              />
            </div>
          </div>
        </div>

        {/* Payment history */}
        {payments.length > 0 && (
          <div className="border-b border-white/5">
            {payments.map(pay => (
              <div key={pay.id} className="flex items-center justify-between px-4 py-2 border-b border-white/5 last:border-0">
                <div className="flex items-center gap-3">
                  <span className="text-xs text-zinc-400 font-body">{pay.date}</span>
                  <span className="text-[10px] bg-white/5 text-zinc-400 rounded px-1.5 py-0.5 uppercase font-body">{pay.method}</span>
                  {pay.note && <span className="text-[10px] text-zinc-600 font-body">{pay.note}</span>}
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-white font-body">{fmt(pay.amount)}</span>
                  <button onClick={() => removePayment(pay.id)} className="text-zinc-700 hover:text-red-400 transition-colors" data-testid={`button-remove-payment-${pay.id}`}>
                    <X size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Add payment form */}
        <div className="px-4 py-3">
          {showAddPayment ? (
            <div className="flex items-end gap-2 flex-wrap">
              <div className="w-28">
                <Label className="text-[10px] text-zinc-600 font-body">Amount</Label>
                <Input type="number" min={0} step="0.01" value={newPayAmt || ""} onChange={e => setNewPayAmt(Number(e.target.value))}
                  className="mt-0.5 bg-white/5 border-white/10 text-white font-body text-xs h-8" data-testid="input-payment-amount" />
              </div>
              <div className="w-36">
                <Label className="text-[10px] text-zinc-600 font-body">Date</Label>
                <Input type="date" value={newPayDate} onChange={e => setNewPayDate(e.target.value)}
                  className="mt-0.5 bg-white/5 border-white/10 text-white font-body text-xs h-8" data-testid="input-payment-date" />
              </div>
              <div className="w-28">
                <Label className="text-[10px] text-zinc-600 font-body">Method</Label>
                <Select value={newPayMethod} onValueChange={v => setNewPayMethod(v as any)}>
                  <SelectTrigger className="mt-0.5 bg-white/5 border-white/10 font-body text-xs h-8" data-testid="select-payment-method">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(["cash", "check", "wire", "card"] as const).map(m => (
                      <SelectItem key={m} value={m} className="font-body text-xs capitalize">{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1 min-w-[140px]">
                <Label className="text-[10px] text-zinc-600 font-body">Note</Label>
                <Input value={newPayNote} onChange={e => setNewPayNote(e.target.value)} placeholder="Check #, memo..."
                  className="mt-0.5 bg-white/5 border-white/10 text-white font-body text-xs h-8 placeholder:text-zinc-700" data-testid="input-payment-note" />
              </div>
              <Button size="sm" onClick={addPayment} disabled={!newPayAmt || patchMutation.isPending}
                className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs h-8 font-semibold" data-testid="button-confirm-add-payment">
                Add
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setShowAddPayment(false)} className="text-zinc-500 font-body text-xs h-8">
                Cancel
              </Button>
            </div>
          ) : (
            <button
              onClick={() => setShowAddPayment(true)}
              className="text-[10px] text-amber-400 hover:text-amber-300 font-body font-semibold flex items-center gap-1"
              data-testid="button-add-payment"
            >
              <Plus size={10} /> Add Payment
            </button>
          )}
        </div>
      </div>

      {/* ── Internal Notes ───────────────────────────────────────────────────── */}
      <div className="bg-[#161624] border border-white/5 rounded-lg p-4">
        <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wider font-body mb-3">Internal Notes</div>
        <NotesPanel entityType="quote" entityId={quote.id} />
      </div>

      {/* Upfit Config Picker Dialog */}
      {showUpfitPicker && (
        <UpfitConfigPickerDialog
          currentConfig={(quote as any).upfitConfig || ""}
          allQuotes={allQuotes}
          onSave={(config) => { onAttachUpfit(config); setShowUpfitPicker(false); }}
          onClose={() => setShowUpfitPicker(false)}
          onPickFromQuote={handleUpfitFromQuote}
        />
      )}

      {/* Send to Customer Dialog */}
      {showSendDialog && (
        <SendToCustomerDialog
          quote={quote}
          customer={customer}
          deal={deal}
          lineItems={lineItems}
          fees={computedFees}
          subtotal={subtotal}
          totalDiscounts={totalDiscounts}
          totalFees={totalFees}
          grandTotal={grandTotal}
          balanceDue={balanceDue}
          upfitConfig={upfitConfig}
          onClose={() => setShowSendDialog(false)}
        />
      )}
    </div>
  );
}

// ── Line Item Row (with discount toggle) ────────────────────────────────────
function LineItemRow({
  item, index, onDiscountChange, onDiscountBlur, onRemove, savingsStr,
}: {
  item: LineItem;
  index: number;
  onDiscountChange: (discount: number, type: "pct" | "dollar") => void;
  onDiscountBlur: () => void;
  onRemove: () => void;
  savingsStr: string;
}) {
  const [discType, setDiscType] = useState<"pct" | "dollar">(item.discountType || "pct");
  const [discVal, setDiscVal] = useState(item.discount || 0);

  function toggleType() {
    const next = discType === "pct" ? "dollar" : "pct";
    setDiscType(next);
    onDiscountChange(discVal, next);
  }

  function handleDiscChange(v: number) {
    setDiscVal(v);
    onDiscountChange(v, discType);
  }

  return (
    <tr className="border-b border-white/5 group">
      <td className="px-4 py-2.5">
        <div className="text-xs text-white font-body">{item.description}</div>
        {item.partNumber && <div className="text-[10px] text-zinc-600 font-mono">{item.partNumber}</div>}
      </td>
      <td className="px-3 py-2.5 text-right text-xs text-zinc-400 font-body">{item.qty}</td>
      <td className="px-3 py-2.5 text-right text-xs text-zinc-400 font-body">{fmt(item.unitPrice || 0)}</td>
      <td className="px-3 py-2.5">
        <div className="flex items-center gap-1">
          <button
            onClick={toggleType}
            className={`text-[9px] px-1 py-0.5 rounded font-body font-semibold transition-colors ${discType === "pct" ? "bg-amber-500/20 text-amber-400" : "bg-white/10 text-zinc-400"}`}
            title="Toggle % / $"
            data-testid={`discount-toggle-${index}`}
          >
            {discType === "pct" ? <Percent size={9} /> : <DollarSign size={9} />}
          </button>
          <Input
            type="number"
            min={0}
            max={discType === "pct" ? 100 : undefined}
            step={discType === "pct" ? "1" : "0.01"}
            value={discVal || ""}
            onChange={e => handleDiscChange(Number(e.target.value))}
            onBlur={onDiscountBlur}
            className="w-16 h-6 bg-white/5 border-white/10 text-white font-body text-[10px] px-1.5"
            data-testid={`discount-input-${index}`}
          />
        </div>
        {savingsStr && <div className="text-[9px] text-emerald-400 font-body mt-0.5">{savingsStr}</div>}
      </td>
      <td className="px-3 py-2.5 text-right text-sm font-semibold text-white font-body">{fmt(item.lineTotal || 0)}</td>
      <td className="px-3 py-2.5 text-right text-xs text-zinc-500 font-body">{item.installHrs || 0}h</td>
      <td className="px-3 py-2.5 text-xs text-zinc-400 font-body max-w-[180px]">
        {item.techNotes ? (
          <span className="text-amber-300/80">{item.techNotes}</span>
        ) : (
          <span className="text-zinc-700">—</span>
        )}
      </td>
      <td className="px-2 py-2.5">
        <button
          onClick={onRemove}
          className="opacity-0 group-hover:opacity-100 transition-opacity text-zinc-600 hover:text-red-400"
          title="Remove line item"
          data-testid={`button-remove-item-${index}`}
        >
          <X size={13} />
        </button>
      </td>
    </tr>
  );
}

// ── Send to Customer Dialog ──────────────────────────────────────────────────
function SendToCustomerDialog({
  quote, customer, deal, lineItems, fees, subtotal, totalDiscounts, totalFees, grandTotal, balanceDue, upfitConfig, onClose,
}: {
  quote: Quote;
  customer: Customer | null | undefined;
  deal: Deal | null | undefined;
  lineItems: LineItem[];
  fees: Fee[];
  subtotal: number;
  totalDiscounts: number;
  totalFees: number;
  grandTotal: number;
  balanceDue: number;
  upfitConfig: any;
  onClose: () => void;
}) {
  const [email, setEmail] = useState(customer?.email || "");
  const [message, setMessage] = useState(
    `Dear ${customer?.name || "valued customer"},\n\nPlease find attached your quote ${quote.quoteNumber} for ${deal ? [deal.vehicleYear, deal.vehicleMake, deal.vehicleModel].filter(Boolean).join(" ") : "your vehicle"}.\n\nTotal: ${fmtCurrency(grandTotal)}\n\nPlease let us know if you have any questions.\n\nBest regards,\nChiefs Pursuit Surplus`
  );

  function handleDownload() {
    const tableHtml = buildLineItemsTable(lineItems, false, false);
    const totalsHtml = buildTotalsBlock([
      { label: "Parts Subtotal", value: subtotal },
      ...(totalDiscounts > 0 ? [{ label: "Total Discounts", value: -totalDiscounts }] : []),
      { label: "Total Fees", value: totalFees },
      { label: "Grand Total", value: grandTotal, isGrandTotal: true },
      ...(balanceDue < grandTotal ? [{ label: "Balance Due", value: Math.max(0, balanceDue) }] : []),
    ]);
    let feesHtml = fees.length > 0 ? `<h2>Fees</h2><table><thead><tr><th>Fee</th><th class="right">Amount</th></tr></thead><tbody>
      ${fees.map(f => `<tr><td>${f.feeType}${f.feeKind === "percent" ? ` (${f.value}%)` : ""}</td><td class="right">${fmtCurrency(f.amount)}</td></tr>`).join("")}
    </tbody></table>` : "";
    let upfitHtml = upfitConfig?.items?.length
      ? `<h2>Upfit Configuration</h2><div class="upfit-grid">${upfitConfig.items.map((item: any) =>
        `<div class="upfit-item">${item.category?.replace(/_/g, " ")} · ${item.color} · ${item.size?.toUpperCase()}</div>`
      ).join("")}</div>`
      : "";
    downloadDocument({
      title: `Quote ${quote.quoteNumber}`,
      subtitle: `${customer?.name || ""} · ${deal ? [deal.vehicleYear, deal.vehicleMake, deal.vehicleModel].filter(Boolean).join(" ") : ""}`,
      meta: [
        { label: "Customer", value: customer?.name || "—" },
        { label: "Vehicle", value: deal ? [deal.vehicleYear, deal.vehicleMake, deal.vehicleModel].filter(Boolean).join(" ") : "—" },
        { label: "Date", value: quote.createdAt ? new Date(quote.createdAt).toLocaleDateString() : "—" },
      ],
      bodyHtml: `<h2>Line Items</h2>${tableHtml}${feesHtml}${totalsHtml}${upfitHtml}`,
      filename: quote.quoteNumber,
    });
  }

  function handleMailto() {
    const subject = encodeURIComponent(`Quote ${quote.quoteNumber} from Chiefs Pursuit Surplus`);
    const body = encodeURIComponent(message);
    window.open(`mailto:${email}?subject=${subject}&body=${body}`, "_blank");
  }

  return (
    <Dialog open onOpenChange={v => { if (!v) onClose(); }}>
      <DialogContent className="bg-[#161624] border border-white/10 text-white max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2">
            <Mail size={15} className="text-blue-400" /> Send Quote to Customer
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div>
            <Label className="text-xs text-zinc-400 font-body">Customer Email</Label>
            <Input
              value={email}
              onChange={e => setEmail(e.target.value)}
              type="email"
              placeholder="customer@example.com"
              className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
              data-testid="input-send-email"
            />
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Message</Label>
            <Textarea
              value={message}
              onChange={e => setMessage(e.target.value)}
              rows={6}
              className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm resize-none"
              data-testid="input-send-message"
            />
          </div>
          <p className="text-[10px] text-zinc-600 font-body">
            Download the quote document, then attach it to your email — or open a mailto link directly.
          </p>
        </div>
        <DialogFooter className="gap-2">
          <Button variant="ghost" className="text-zinc-400 font-body text-sm" onClick={onClose}>Cancel</Button>
          <Button
            variant="outline"
            className="border-white/10 text-zinc-300 hover:text-white font-body text-sm"
            onClick={handleDownload}
            data-testid="button-download-for-send"
          >
            <FileText size={13} className="mr-1" /> Download PDF
          </Button>
          <Button
            className="bg-blue-600 text-white hover:bg-blue-500 font-body text-sm font-semibold"
            onClick={handleMailto}
            disabled={!email}
            data-testid="button-open-mailto"
          >
            <Mail size={13} className="mr-1" /> Open Email
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Upfit Config Picker Dialog ───────────────────────────────────────────────
function UpfitConfigPickerDialog({
  currentConfig, allQuotes, onSave, onClose, onPickFromQuote,
}: {
  currentConfig: string;
  allQuotes: Quote[];
  onSave: (config: string) => void;
  onClose: () => void;
  onPickFromQuote: (quoteId: string) => void;
}) {
  const [json, setJson] = useState(currentConfig || "");
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"paste" | "copy">("paste");

  let preview: any = null;
  try { if (json) preview = JSON.parse(json); } catch {}

  const quotesWithUpfit = allQuotes.filter(q => !!(q as any).upfitConfig && q.upfitConfig !== currentConfig);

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

        {/* Tabs */}
        <div className="flex gap-1 border-b border-white/10 mb-3">
          <button
            onClick={() => setActiveTab("paste")}
            className={`px-3 py-1.5 text-xs font-body font-semibold border-b-2 transition-colors ${activeTab === "paste" ? "border-violet-500 text-violet-400" : "border-transparent text-zinc-500 hover:text-white"}`}
            data-testid="tab-paste-upfit"
          >
            Paste JSON
          </button>
          <button
            onClick={() => setActiveTab("copy")}
            className={`px-3 py-1.5 text-xs font-body font-semibold border-b-2 transition-colors ${activeTab === "copy" ? "border-violet-500 text-violet-400" : "border-transparent text-zinc-500 hover:text-white"}`}
            data-testid="tab-copy-upfit"
          >
            Copy from Quote ({quotesWithUpfit.length})
          </button>
        </div>

        {activeTab === "paste" && (
          <div className="space-y-3">
            <p className="text-xs text-zinc-400 font-body">
              Go to the <strong className="text-white">Upfit Builder</strong> page, configure the vehicle, then copy the configuration JSON and paste it below.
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
                <div className="text-[10px] text-zinc-500 font-body uppercase tracking-wider mb-2">
                  Preview — {preview.vehicleLabel || preview.vehicle} · {preview.items.length} items
                </div>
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
        )}

        {activeTab === "copy" && (
          <div className="space-y-2">
            {quotesWithUpfit.length === 0 ? (
              <p className="text-xs text-zinc-600 font-body py-4 text-center">No other quotes with upfit configs found.</p>
            ) : quotesWithUpfit.map(q => {
              let cfg: any = null;
              try { cfg = JSON.parse((q as any).upfitConfig); } catch {}
              return (
                <button
                  key={q.id}
                  onClick={() => {
                    onPickFromQuote(String(q.id));
                    onClose();
                  }}
                  className="w-full text-left px-3 py-2.5 bg-white/3 border border-white/8 rounded-lg hover:border-violet-500/40 hover:bg-violet-500/5 transition-colors"
                  data-testid={`upfit-source-quote-${q.id}`}
                >
                  <div className="text-xs text-amber-400 font-display font-bold">{q.quoteNumber}</div>
                  {cfg && (
                    <div className="text-[10px] text-zinc-500 font-body mt-0.5">
                      {cfg.vehicleLabel || cfg.vehicle} · {cfg.items?.length || 0} items
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <DialogFooter className="gap-2">
          {currentConfig && (
            <Button variant="ghost" className="text-red-400 hover:text-red-300 font-body text-xs mr-auto" onClick={() => { setJson(""); onSave(""); onClose(); }}>
              Remove Config
            </Button>
          )}
          <Button variant="ghost" className="text-zinc-400 font-body text-sm" onClick={onClose}>Cancel</Button>
          {activeTab === "paste" && (
            <Button className="bg-violet-600 text-white hover:bg-violet-500 font-body text-sm font-semibold" onClick={handleSave} data-testid="button-save-upfit">
              Attach Config
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── New Quote Dialog ─────────────────────────────────────────────────────────
type NewQuoteFormValues = {
  quoteNumber: string;
  salesRep: string;
  dealId: string;
  estimatedHours: number;
  notes: string;
};

function NewQuoteDialog({ open, onClose, onSubmit, isPending, deals, customers, parts, templates }: any) {
  const { register, handleSubmit, reset, setValue } = useForm<NewQuoteFormValues>({
    defaultValues: { quoteNumber: "", salesRep: "", dealId: "", estimatedHours: 0, notes: "" },
  });
  const [lineItems, setLineItems] = useState<LineItem[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<string>("");

  const applyTemplate = (templateId: string) => {
    const tmpl = templates.find((t: PreBuildTemplate) => t.id === Number(templateId));
    if (!tmpl) return;
    const items = JSON.parse(tmpl.lineItems || "[]");
    const enriched: LineItem[] = items.map((item: any) => {
      const part = parts.find((p: Part) => p.id === item.partId);
      const qty = item.quantity || 1;
      const unitPrice = part?.sellPriceGovt || 0;
      return {
        partId: part?.id,
        partNumber: part?.partNumber || "",
        description: part?.description || "Part",
        qty,
        unitPrice,
        discount: 0,
        discountType: "pct" as const,
        lineTotal: unitPrice * qty,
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
    const unitPrice = part.sellPriceGovt || 0;
    setLineItems(prev => [...prev, {
      partId: part.id,
      partNumber: part.partNumber || "",
      description: part.description,
      qty: 1,
      unitPrice,
      discount: 0,
      discountType: "pct",
      lineTotal: unitPrice,
      installHrs: 1,
      techNotes: "",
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
            { id: "buyboard", feeType: "Buy Board Fee", feeKind: "percent", calculationType: "percent", value: 3, amount: buyBoardFee, isFixed: true, canRemove: true },
            { id: "shopsupplies", feeType: "Shop Supplies", feeKind: "percent", calculationType: "percent", value: 4, amount: shopFee, isFixed: true, canRemove: true },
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
            payments: "[]",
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

          {/* Line Items */}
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
