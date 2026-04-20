import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { printDocument, downloadDocument } from "@/lib/pdfExport";
import {
  Wrench, Plus, Clock, User, LayoutGrid, List, Car, ClipboardCheck,
  X, ChevronRight, AlertTriangle, Package, CheckCircle2, FileText,
  TruckIcon, Printer, Download, StickyNote, ChevronDown, ChevronUp,
  Filter, ArrowUpDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { useToast } from "@/hooks/use-toast";
import type { WorkOrder, Deal, Customer, Part, Quote, Note } from "@shared/schema";

// ── Constants ──────────────────────────────────────────────────────────────────

const WO_STAGES = [
  { value: "po_received",      label: "PO Received",       color: "text-amber-400",   border: "border-l-amber-400",   bg: "bg-amber-500/8" },
  { value: "parts_sourcing",   label: "Parts Sourcing",    color: "text-orange-400",  border: "border-l-orange-400",  bg: "bg-orange-500/8" },
  { value: "vehicle_in",       label: "Vehicle In",        color: "text-blue-400",    border: "border-l-blue-400",    bg: "bg-blue-500/8" },
  { value: "upfitting",        label: "Upfitting",         color: "text-violet-400",  border: "border-l-violet-400",  bg: "bg-violet-500/8" },
  { value: "qc_review",        label: "QC Review",         color: "text-yellow-400",  border: "border-l-yellow-400",  bg: "bg-yellow-500/8" },
  { value: "ready_for_pickup", label: "Ready for Pickup",  color: "text-emerald-400", border: "border-l-emerald-400", bg: "bg-emerald-500/8" },
  { value: "delivered",        label: "Delivered",         color: "text-zinc-400",    border: "border-l-zinc-500",    bg: "bg-zinc-500/5" },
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

type PartManifestItem = {
  partId: number | null;
  partNumber: string;
  description: string;
  qty: number;
  notes: string;
};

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
  const { user } = useAuth();
  const { toast } = useToast();
  const [qcOpen, setQcOpen] = useState(false);

  // ── Add-Part inline form state ──────────────────────────────────────────────
  const [addPartOpen, setAddPartOpen] = useState(false);
  const [newPartId, setNewPartId] = useState<string>("");
  const [newPartQty, setNewPartQty] = useState<string>("1");
  const [newPartNotes, setNewPartNotes] = useState<string>("");

  // ── Notes state ────────────────────────────────────────────────────────────
  const [noteContent, setNoteContent] = useState<string>("");

  // ── Attach Quote state ─────────────────────────────────────────────────────
  const [selectedQuoteId, setSelectedQuoteId] = useState<string>("");

  // ── Data ───────────────────────────────────────────────────────────────────

  const deal = deals.find(d => d.id === wo.dealId);
  const customer = deal ? customers.find(c => c.id === deal.customerId) : null;
  const stage = WO_STAGES.find(s => s.value === wo.stage);

  const { data: onOrderMap = {} } = useQuery<Record<number, { poNumber: string; status: string }[]>>({
    queryKey: ["/api/parts/on-order-status"],
    queryFn: () => apiRequest("GET", "/api/parts/on-order-status").then(r => r.json()),
  });

  const { data: quotes = [] } = useQuery<Quote[]>({
    queryKey: ["/api/quotes"],
    queryFn: () => apiRequest("GET", "/api/quotes").then(r => r.json()),
  });

  const { data: woNotes = [], refetch: refetchNotes } = useQuery<Note[]>({
    queryKey: [`/api/notes/work_order/${wo.id}`],
    queryFn: () => apiRequest("GET", `/api/notes/work_order/${wo.id}`).then(r => r.json()),
  });

  // ── Mutations ─────────────────────────────────────────────────────────────

  const updateMutation = useMutation({
    mutationFn: (data: Partial<WorkOrder>) =>
      apiRequest("PATCH", `/api/work-orders/${wo.id}`, data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/work-orders"] });
      toast({ title: "Work order updated" });
    },
  });

  const addNoteMutation = useMutation({
    mutationFn: (content: string) =>
      apiRequest("POST", "/api/notes", {
        entityType: "work_order",
        entityId: wo.id,
        content,
        createdBy: user?.displayName || "Unknown",
      }).then(r => r.json()),
    onSuccess: () => {
      refetchNotes();
      setNoteContent("");
      toast({ title: "Note added" });
    },
  });

  // ── Derived data ──────────────────────────────────────────────────────────

  const partsManifest: PartManifestItem[] = JSON.parse((wo as any).partsManifest || "[]");

  let upfitConfig: any = null;
  try { if ((wo as any).upfitConfig) upfitConfig = JSON.parse((wo as any).upfitConfig); } catch {}

  const pct = Math.min(100, ((wo.actualHours || 0) / (wo.estimatedHours || 1)) * 100);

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

  // ── Handlers ──────────────────────────────────────────────────────────────

  function handleAddPart() {
    if (!newPartId && !newPartNotes && !newPartQty) return;
    const invPart = newPartId ? parts.find(p => p.id === Number(newPartId)) : null;
    const newItem: PartManifestItem = {
      partId: invPart ? invPart.id : null,
      partNumber: invPart ? (invPart.partNumber || "") : "",
      description: invPart ? invPart.description : "",
      qty: Number(newPartQty) || 1,
      notes: newPartNotes,
    };
    const updated = [...partsManifest, newItem];
    updateMutation.mutate({ partsManifest: JSON.stringify(updated) } as any);
    setNewPartId("");
    setNewPartQty("1");
    setNewPartNotes("");
    setAddPartOpen(false);
  }

  function handleRemovePart(index: number) {
    const updated = partsManifest.filter((_, i) => i !== index);
    updateMutation.mutate({ partsManifest: JSON.stringify(updated) } as any);
  }

  function handleAttachQuote() {
    if (!selectedQuoteId) return;
    const quote = quotes.find(q => q.id === Number(selectedQuoteId));
    if (!quote) return;
    updateMutation.mutate({
      attachedQuoteId: quote.id,
      upfitConfig: (quote as any).upfitConfig || "",
    } as any);
    toast({ title: `Quote ${quote.quoteNumber} attached` });
  }

  // ── PDF Export ────────────────────────────────────────────────────────────

  function buildWoPdfOptions() {
    const partsTableRows = partsManifest.map(item =>
      `<tr>
        <td style="font-family:monospace;font-size:10pt;">${item.partNumber || "—"}</td>
        <td>${item.description}</td>
        <td class="right">${item.qty}</td>
        <td style="color:#555;font-style:italic;">${item.notes || "—"}</td>
      </tr>`
    ).join("");

    const partsTable = partsManifest.length > 0
      ? `<h2>Parts Manifest</h2>
         <table>
           <thead><tr><th>Part #</th><th>Description</th><th class="right">Qty</th><th>Tech Notes</th></tr></thead>
           <tbody>${partsTableRows}</tbody>
         </table>`
      : `<h2>Parts Manifest</h2><p style="color:#888;font-style:italic;">No parts attached.</p>`;

    const upfitSection = upfitConfig && upfitConfig.items && upfitConfig.items.length > 0
      ? `<h2>Upfit Configuration</h2>
         <div class="upfit-grid">
           ${upfitConfig.items.map((item: any) =>
             `<div class="upfit-item">
               <strong>${(item.category || "").replace(/_/g, " ")}</strong>
               · ${item.color || ""} · ${(item.size || "").toUpperCase()} ${item.orient === "h" ? "Horiz" : "Vert"}
             </div>`
           ).join("")}
         </div>`
      : "";

    const notesSection = woNotes.length > 0
      ? `<h2>Internal Notes</h2>
         ${woNotes.map(n => `<div class="notes-box"><strong>${n.createdBy || "Unknown"}:</strong> ${n.content}</div>`).join("")}`
      : "";

    const bodyHtml = `${partsTable}${upfitSection}${notesSection}`;

    return {
      title: "Work Order",
      subtitle: wo.woNumber,
      meta: [
        { label: "Customer", value: customer?.name || "—" },
        { label: "Vehicle", value: wo.vehicleInfo || "—" },
        { label: "Assigned Tech", value: wo.assignedTech || "Unassigned" },
        { label: "Stage", value: stage?.label || wo.stage },
        { label: "Hours", value: `${wo.actualHours}h actual / ${wo.estimatedHours}h estimated` },
        { label: "Date", value: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) },
      ],
      bodyHtml,
      filename: `WO_${wo.woNumber.replace(/[^a-zA-Z0-9]/g, "_")}`,
    };
  }

  // ── Quotes for attachment ─────────────────────────────────────────────────

  const selectedQuote = quotes.find(q => q.id === Number(selectedQuoteId));
  const attachedQuote = (wo as any).attachedQuoteId
    ? quotes.find(q => q.id === (wo as any).attachedQuoteId)
    : null;

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <Sheet open onOpenChange={v => { if (!v) onClose(); }}>
      <SheetContent
        side="right"
        className="bg-[#0e0e1a] border-l border-white/8 text-white w-full max-w-[700px] p-0 overflow-y-auto"
        data-testid="wo-drawer"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-[#0e0e1a] border-b border-white/8 px-6 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5 mb-0.5 flex-wrap">
                <span className="text-amber-400 font-display font-bold text-base">{wo.woNumber}</span>
                {stage && (
                  <span className={`badge-status text-[10px] ${stage.color} bg-white/5`}>{stage.label}</span>
                )}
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
            {/* PDF export buttons + close */}
            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                className="flex items-center gap-1.5 text-[11px] text-zinc-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/8 rounded px-2.5 py-1.5 transition-colors"
                onClick={() => printDocument(buildWoPdfOptions())}
                data-testid="btn-wo-print"
                title="Print Work Order"
              >
                <Printer size={13} />
              </button>
              <button
                className="flex items-center gap-1.5 text-[11px] text-zinc-400 hover:text-white bg-white/5 hover:bg-white/10 border border-white/8 rounded px-2.5 py-1.5 transition-colors"
                onClick={() => downloadDocument(buildWoPdfOptions())}
                data-testid="btn-wo-download"
                title="Download Work Order"
              >
                <Download size={13} />
              </button>
              <button
                onClick={onClose}
                className="text-zinc-500 hover:text-white ml-1"
                data-testid="btn-close-wo-drawer"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        </div>

        <div className="px-6 py-5 space-y-5">

          {/* Stage + Tech + Hours */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
              <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">Stage</label>
              <Select
                value={wo.stage}
                onValueChange={val => updateMutation.mutate({ stage: val })}
                data-testid="select-wo-stage"
              >
                <SelectTrigger className="h-8 text-xs border-white/10 bg-white/5 font-body w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WO_STAGES.map(s => (
                    <SelectItem key={s.value} value={s.value} className="text-xs font-body">{s.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
              <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">Assigned Tech</label>
              <div className="text-sm text-white font-body">
                {wo.assignedTech || <span className="text-zinc-600">Unassigned</span>}
              </div>
            </div>
            <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
              <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">Hours</label>
              <div className="text-sm text-white font-body">{wo.actualHours}h / {wo.estimatedHours}h</div>
              <div className="mt-1.5 h-1 bg-white/5 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-500" : "bg-amber-500"}`}
                  style={{ width: `${pct}%` }}
                />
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
              <button
                className="flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 rounded px-2 py-0.5 ml-1 transition-colors font-body"
                onClick={() => setAddPartOpen(v => !v)}
                data-testid="btn-add-part"
              >
                <Plus size={11} /> Add Part
              </button>
            </div>

            {/* Inline Add Part Row */}
            {addPartOpen && (
              <div className="px-4 py-3 border-b border-white/5 bg-amber-500/5" data-testid="add-part-row">
                <div className="flex items-end gap-2 flex-wrap">
                  <div className="flex-1 min-w-[160px]">
                    <label className="text-[10px] text-zinc-500 font-body block mb-1">Part from Inventory</label>
                    <Select value={newPartId} onValueChange={setNewPartId} data-testid="select-new-part">
                      <SelectTrigger className="h-8 text-xs border-white/10 bg-white/5 font-body">
                        <SelectValue placeholder="Select part…" />
                      </SelectTrigger>
                      <SelectContent>
                        {parts.map(p => (
                          <SelectItem key={p.id} value={String(p.id)} className="text-xs font-body">
                            {p.partNumber ? `${p.partNumber} — ` : ""}{p.description}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="w-20">
                    <label className="text-[10px] text-zinc-500 font-body block mb-1">Qty</label>
                    <Input
                      type="number"
                      min="1"
                      value={newPartQty}
                      onChange={e => setNewPartQty(e.target.value)}
                      className="h-8 text-xs border-white/10 bg-white/5 text-white font-body"
                      data-testid="input-new-part-qty"
                    />
                  </div>
                  <div className="flex-1 min-w-[140px]">
                    <label className="text-[10px] text-zinc-500 font-body block mb-1">Notes</label>
                    <Input
                      value={newPartNotes}
                      onChange={e => setNewPartNotes(e.target.value)}
                      placeholder="Tech notes…"
                      className="h-8 text-xs border-white/10 bg-white/5 text-white font-body"
                      data-testid="input-new-part-notes"
                    />
                  </div>
                  <Button
                    size="sm"
                    className="h-8 bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold"
                    onClick={handleAddPart}
                    disabled={updateMutation.isPending}
                    data-testid="btn-confirm-add-part"
                  >
                    Add
                  </Button>
                  <button
                    className="text-zinc-500 hover:text-white h-8 px-1"
                    onClick={() => setAddPartOpen(false)}
                    data-testid="btn-cancel-add-part"
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            )}

            {partsManifest.length === 0 && !addPartOpen ? (
              <div className="px-4 py-4 text-xs text-zinc-600 font-body">
                No parts attached — add parts above or attach a quote
              </div>
            ) : (
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-white/5">
                    <th className="text-left px-4 py-2 text-zinc-500 font-body font-semibold">Part #</th>
                    <th className="text-left px-4 py-2 text-zinc-500 font-body font-semibold">Description</th>
                    <th className="text-center px-4 py-2 text-zinc-500 font-body font-semibold">Qty</th>
                    <th className="text-center px-4 py-2 text-zinc-500 font-body font-semibold">Stock</th>
                    <th className="text-left px-4 py-2 text-zinc-500 font-body font-semibold">Status</th>
                    <th className="text-left px-4 py-2 text-zinc-500 font-body font-semibold">Notes</th>
                    <th className="w-8 px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {enrichedParts.map((item, i) => (
                    <tr
                      key={i}
                      className={`border-b border-white/5 ${item.isSufficient === false ? "bg-red-500/5" : ""}`}
                      data-testid={`parts-row-${i}`}
                    >
                      <td className="px-4 py-2.5 font-mono text-zinc-400">{item.partNumber || "—"}</td>
                      <td className="px-4 py-2.5 text-white font-body">{item.description}</td>
                      <td className="px-4 py-2.5 text-center text-zinc-300 font-body">{item.qty}</td>
                      <td className="px-4 py-2.5 text-center">
                        {item.currentStock !== null ? (
                          <span className={item.isSufficient ? "text-emerald-400" : "text-red-400"}>
                            {item.currentStock}
                          </span>
                        ) : <span className="text-zinc-600">—</span>}
                      </td>
                      <td className="px-4 py-2.5">
                        {item.isSufficient === null ? (
                          <span className="text-zinc-600 font-body">Unknown</span>
                        ) : item.isSufficient ? (
                          <span className="flex items-center gap-1 text-emerald-400 font-body">
                            <CheckCircle2 size={11} /> In Stock
                          </span>
                        ) : item.onOrder.length > 0 ? (
                          <span className="flex items-center gap-1 text-amber-400 font-body">
                            <TruckIcon size={11} /> On Order
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-red-400 font-body">
                            <AlertTriangle size={11} /> Need to Order
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-zinc-500 font-body">{item.notes || "—"}</td>
                      <td className="px-2 py-2.5">
                        <button
                          className="text-zinc-600 hover:text-red-400 transition-colors"
                          onClick={() => handleRemovePart(i)}
                          data-testid={`btn-remove-part-${i}`}
                          title="Remove part"
                        >
                          <X size={13} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          {/* Attach Quote / Upfit Config */}
          <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/5 flex items-center gap-2">
              <FileText size={13} className="text-zinc-500" />
              <span className="text-xs font-semibold font-body text-zinc-300">Quote / Upfit Config</span>
              {attachedQuote && (
                <span className="text-[10px] text-zinc-500 font-body ml-auto">{attachedQuote.quoteNumber}</span>
              )}
            </div>
            <div className="px-4 py-3 space-y-3">
              {/* Currently attached */}
              {attachedQuote && (
                <div className="flex items-center gap-2 text-xs font-body">
                  <CheckCircle2 size={12} className="text-emerald-400" />
                  <span className="text-emerald-400">Quote attached:</span>
                  <span className="text-white">{attachedQuote.quoteNumber}</span>
                </div>
              )}

              {/* Quote selector */}
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <label className="text-[10px] text-zinc-500 font-body block mb-1">
                    {attachedQuote ? "Change Quote" : "Attach Quote from DB"}
                  </label>
                  <Select value={selectedQuoteId} onValueChange={setSelectedQuoteId} data-testid="select-attach-quote">
                    <SelectTrigger className="h-8 text-xs border-white/10 bg-white/5 font-body">
                      <SelectValue placeholder="Select quote…" />
                    </SelectTrigger>
                    <SelectContent>
                      {quotes.map(q => (
                        <SelectItem key={q.id} value={String(q.id)} className="text-xs font-body">
                          {q.quoteNumber}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  size="sm"
                  className="h-8 bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold"
                  onClick={handleAttachQuote}
                  disabled={!selectedQuoteId || updateMutation.isPending}
                  data-testid="btn-attach-quote"
                >
                  Attach
                </Button>
              </div>

              {/* Preview of selected quote */}
              {selectedQuote && (
                <div className="text-[11px] text-zinc-400 font-body px-2 py-1.5 bg-white/3 border border-white/5 rounded">
                  Quote <span className="text-white">{selectedQuote.quoteNumber}</span>
                  {(selectedQuote as any).upfitConfig ? (
                    <span className="text-amber-400 ml-2">· Upfit config included</span>
                  ) : (
                    <span className="text-zinc-600 ml-2">· No upfit config</span>
                  )}
                </div>
              )}
            </div>

            {/* Upfit config display (from attached quote or WO) */}
            {upfitConfig && upfitConfig.items && upfitConfig.items.length > 0 && (
              <div className="px-4 pb-3">
                <div className="text-[10px] text-zinc-500 font-body uppercase tracking-wider mb-2">
                  Upfit Items
                  {upfitConfig.vehicleLabel && (
                    <span className="ml-2 normal-case text-zinc-600">{upfitConfig.vehicleLabel}</span>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {upfitConfig.items.map((item: any, i: number) => (
                    <div
                      key={i}
                      className="flex items-center gap-1.5 text-[10px] bg-white/5 border border-white/8 rounded px-2 py-1 font-body"
                    >
                      <span className="capitalize text-zinc-300">{item.category?.replace(/_/g, " ")}</span>
                      <span className="text-zinc-600">·</span>
                      <span className="capitalize text-zinc-400">{item.color}</span>
                      <span className="text-zinc-600">·</span>
                      <span className="text-zinc-500">{item.size?.toUpperCase()} {item.orient === "h" ? "Horiz" : "Vert"}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Notes Section */}
          <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/5 flex items-center gap-2">
              <StickyNote size={13} className="text-zinc-500" />
              <span className="text-xs font-semibold font-body text-zinc-300">Internal Notes</span>
              <span className="text-[10px] text-zinc-600 font-body ml-auto">{woNotes.length} note{woNotes.length !== 1 ? "s" : ""}</span>
            </div>

            {/* Existing notes */}
            {woNotes.length > 0 && (
              <div className="px-4 pt-3 space-y-2">
                {woNotes.map((note, i) => (
                  <div key={note.id} className="text-xs font-body bg-white/3 border border-white/5 rounded-lg p-2.5" data-testid={`note-item-${i}`}>
                    <div className="flex items-center gap-1.5 mb-1">
                      <User size={10} className="text-zinc-600" />
                      <span className="text-zinc-500">{note.createdBy || "Unknown"}</span>
                      {note.createdAt && (
                        <span className="text-zinc-700 text-[10px] ml-auto">
                          {new Date(note.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                        </span>
                      )}
                    </div>
                    <div className="text-zinc-300 leading-relaxed">{note.content}</div>
                  </div>
                ))}
              </div>
            )}

            {/* Add note */}
            <div className="px-4 py-3 space-y-2">
              <Textarea
                value={noteContent}
                onChange={e => setNoteContent(e.target.value)}
                placeholder="Add an internal note…"
                className="bg-white/5 border-white/10 text-white font-body text-xs resize-none min-h-[72px] placeholder:text-zinc-600"
                data-testid="input-note-content"
              />
              <Button
                size="sm"
                className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold"
                onClick={() => { if (noteContent.trim()) addNoteMutation.mutate(noteContent.trim()); }}
                disabled={!noteContent.trim() || addNoteMutation.isPending}
                data-testid="btn-add-note"
              >
                <Plus size={12} className="mr-1" />
                {addNoteMutation.isPending ? "Adding…" : "Add Note"}
              </Button>
            </div>
          </div>

          {/* Static notes field from WO record */}
          {(wo as any).notes && (
            <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
              <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">WO Notes</label>
              <div className="text-xs text-zinc-300 font-body leading-relaxed">{(wo as any).notes}</div>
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

  // ── Filters ────────────────────────────────────────────────────────────────
  const [filterCustomer, setFilterCustomer] = useState("");
  const [filterStage, setFilterStage] = useState("all");
  const [sortDateDir, setSortDateDir] = useState<"asc" | "desc" | null>(null);

  // ── Data ───────────────────────────────────────────────────────────────────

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

  // ── Mutations ─────────────────────────────────────────────────────────────

  const createMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/work-orders", data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/work-orders"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setShowNew(false);
      toast({ title: "Work order created" });
    },
  });

  // ── Helpers ────────────────────────────────────────────────────────────────

  const getCustomer = (wo: WorkOrder) => {
    const deal = deals.find(d => d.id === wo.dealId);
    return deal ? customers.find(c => c.id === deal.customerId) : null;
  };

  // Keep selected WO in sync after mutations
  const liveWO = selectedWO ? (workOrders.find(w => w.id === selectedWO.id) ?? selectedWO) : null;

  // ── Client-side filtering ─────────────────────────────────────────────────

  const filteredWOs = useMemo(() => {
    let result = [...workOrders];

    if (filterCustomer.trim()) {
      const q = filterCustomer.trim().toLowerCase();
      result = result.filter(wo => {
        const c = getCustomer(wo);
        return c?.name?.toLowerCase().includes(q) || wo.vehicleInfo?.toLowerCase().includes(q);
      });
    }

    if (filterStage && filterStage !== "all") {
      result = result.filter(wo => wo.stage === filterStage);
    }

    if (sortDateDir) {
      result = result.sort((a, b) => {
        const ta = (a as any).createdAt ? new Date((a as any).createdAt).getTime() : 0;
        const tb = (b as any).createdAt ? new Date((b as any).createdAt).getTime() : 0;
        return sortDateDir === "asc" ? ta - tb : tb - ta;
      });
    }

    return result;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workOrders, filterCustomer, filterStage, sortDateDir, deals, customers]);

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="p-6 space-y-5 h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between flex-shrink-0">
        <div>
          <h1 className="text-xl font-display font-bold text-white">Work Orders</h1>
          <p className="text-xs text-zinc-500 font-body mt-0.5">
            Vehicle upfitting production board · Click any row to view details
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-1 bg-white/5 rounded-lg p-1">
            <button
              className={`p-1.5 rounded transition-colors ${view === "kanban" ? "bg-amber-500 text-black" : "text-zinc-500 hover:text-white"}`}
              onClick={() => setView("kanban")}
              data-testid="btn-kanban"
            >
              <LayoutGrid size={14} />
            </button>
            <button
              className={`p-1.5 rounded transition-colors ${view === "list" ? "bg-amber-500 text-black" : "text-zinc-500 hover:text-white"}`}
              onClick={() => setView("list")}
              data-testid="btn-list"
            >
              <List size={14} />
            </button>
          </div>
          <Button
            size="sm"
            className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold"
            onClick={() => setShowNew(true)}
            data-testid="btn-new-wo"
          >
            <Plus size={14} className="mr-1.5" /> New Work Order
          </Button>
        </div>
      </div>

      {/* Stage Summary */}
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

      {/* Filters */}
      <div className="flex items-center gap-3 flex-shrink-0" data-testid="filter-bar">
        <div className="flex items-center gap-1.5 text-zinc-500">
          <Filter size={12} />
          <span className="text-[11px] font-body uppercase tracking-wider">Filter</span>
        </div>
        <Input
          value={filterCustomer}
          onChange={e => setFilterCustomer(e.target.value)}
          placeholder="Customer or vehicle…"
          className="h-8 text-xs bg-white/5 border-white/10 text-white font-body w-48 placeholder:text-zinc-600"
          data-testid="filter-customer"
        />
        <Select value={filterStage} onValueChange={setFilterStage} data-testid="filter-stage">
          <SelectTrigger className="h-8 text-xs border-white/10 bg-white/5 font-body w-44">
            <SelectValue placeholder="All stages" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all" className="text-xs font-body">All Stages</SelectItem>
            {WO_STAGES.map(s => (
              <SelectItem key={s.value} value={s.value} className="text-xs font-body">{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <button
          className={`flex items-center gap-1.5 h-8 px-3 text-xs border rounded font-body transition-colors ${
            sortDateDir ? "bg-amber-500/10 border-amber-500/30 text-amber-400" : "bg-white/5 border-white/10 text-zinc-400 hover:text-white"
          }`}
          onClick={() => setSortDateDir(d => d === null ? "desc" : d === "desc" ? "asc" : null)}
          data-testid="btn-sort-date"
          title="Sort by date"
        >
          <ArrowUpDown size={12} />
          {sortDateDir === "desc" ? "Newest" : sortDateDir === "asc" ? "Oldest" : "Date"}
        </button>
        {(filterCustomer || filterStage !== "all" || sortDateDir) && (
          <button
            className="text-[11px] text-zinc-500 hover:text-white font-body transition-colors"
            onClick={() => { setFilterCustomer(""); setFilterStage("all"); setSortDateDir(null); }}
            data-testid="btn-clear-filters"
          >
            Clear
          </button>
        )}
        {filteredWOs.length !== workOrders.length && (
          <span className="text-[11px] text-zinc-600 font-body ml-auto">
            {filteredWOs.length} of {workOrders.length}
          </span>
        )}
      </div>

      {/* Kanban */}
      {view === "kanban" && (
        <div className="flex gap-3 overflow-x-auto flex-1 pb-2">
          {WO_STAGES.map(stage => (
            <div key={stage.value} className="kanban-col flex-shrink-0 w-[240px]">
              <div className="px-3 py-2.5 border-b border-white/5 flex items-center justify-between">
                <span className={`text-xs font-semibold font-display ${stage.color}`}>{stage.label}</span>
                <span className={`text-xs font-bold ${stage.color}`}>
                  {filteredWOs.filter(w => w.stage === stage.value).length}
                </span>
              </div>
              <div className="p-2 space-y-2 overflow-y-auto">
                {filteredWOs.filter(w => w.stage === stage.value).map(wo => {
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
                        {wo.assignedTech && (
                          <div className="flex items-center gap-1 text-[10px] text-zinc-600 font-body">
                            <User size={9} />{wo.assignedTech.split(" ")[0]}
                          </div>
                        )}
                      </div>
                      {customer && <div className="text-xs text-white font-body leading-tight mb-0.5">{customer.name}</div>}
                      {wo.vehicleInfo && <div className="text-[10px] text-zinc-600 font-body mb-1.5">{wo.vehicleInfo}</div>}
                      {manifest.length > 0 && (
                        <div className="text-[10px] text-zinc-600 font-body mb-1.5">
                          {manifest.length} part{manifest.length !== 1 ? "s" : ""}
                        </div>
                      )}
                      <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-500" : "bg-amber-500"}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between mt-1">
                        <div className="flex items-center gap-1 text-[10px] text-zinc-600 font-body">
                          <Clock size={9} />{wo.actualHours}h / {wo.estimatedHours}h
                        </div>
                        <ChevronRight size={11} className="text-zinc-700" />
                      </div>
                    </div>
                  );
                })}
                {filteredWOs.filter(w => w.stage === stage.value).length === 0 && (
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
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-zinc-600 font-body text-sm">Loading…</td>
                  </tr>
                ) : filteredWOs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-zinc-600 font-body text-sm">
                      {workOrders.length === 0 ? "No work orders yet" : "No results match your filters"}
                    </td>
                  </tr>
                ) : filteredWOs.map(wo => {
                  const customer = getCustomer(wo);
                  const stage = WO_STAGES.find(s => s.value === wo.stage);
                  const pct = Math.min(100, ((wo.actualHours || 0) / (wo.estimatedHours || 1)) * 100);
                  const manifest = JSON.parse((wo as any).partsManifest || "[]");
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
                        <div className="flex items-center gap-1.5 text-xs text-zinc-400 font-body">
                          <Car size={12} className="text-zinc-600" />{wo.vehicleInfo || "—"}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs text-zinc-400 font-body">
                        <div className="flex items-center gap-1.5">
                          <User size={12} className="text-zinc-600" />{wo.assignedTech || "Unassigned"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`badge-status text-[10px] ${stage?.color || "text-zinc-400"} bg-white/5`}>
                          {stage?.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {manifest.length > 0 ? (
                          <span className="text-xs text-zinc-400 font-body">
                            {manifest.length} part{manifest.length !== 1 ? "s" : ""}
                          </span>
                        ) : <span className="text-zinc-600 text-xs font-body">—</span>}
                      </td>
                      <td className="px-4 py-3 text-right text-xs text-zinc-400 font-body">
                        {wo.actualHours}h / {wo.estimatedHours}h
                      </td>
                      <td className="px-4 py-3">
                        <ChevronRight size={14} className="text-zinc-600" />
                      </td>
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
      <NewWODialog
        open={showNew}
        onClose={() => setShowNew(false)}
        onSubmit={(d: any) => createMutation.mutate(d)}
        isPending={createMutation.isPending}
        deals={deals}
        customers={customers}
      />
    </div>
  );
}

// ── QC Checklist Dialog ────────────────────────────────────────────────────────

function QcChecklistDialog({
  workOrder, onClose, onAdvance,
}: {
  workOrder: WorkOrder;
  onClose: () => void;
  onAdvance: () => void;
}) {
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
      if (existing?.id) {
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

  const toggleItem = (idx: number) =>
    setItems(prev => prev.map((item, i) =>
      i !== idx ? item : {
        ...item,
        checked: !item.checked,
        checkedBy: !item.checked ? (user?.displayName || "Unknown") : "",
      }
    ));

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
            {allChecked && (
              <span className="badge-status bg-emerald-500/10 border-emerald-500/20 text-emerald-400 text-[10px]">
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
          <div className="py-8 text-center text-zinc-600 font-body text-sm">Loading…</div>
        ) : (
          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
            {items.map((item, idx) => (
              <div
                key={idx}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors ${
                  item.checked ? "bg-emerald-500/8 border-emerald-500/20" : "bg-white/3 border-white/5 hover:bg-white/5"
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
                    <div className="text-[10px] text-zinc-600 font-body mt-0.5">Checked by {item.checkedBy}</div>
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
            className="border-white/10 text-white font-body text-sm"
            onClick={() => saveMutation.mutate({ items: JSON.stringify(items) })}
            disabled={saveMutation.isPending}
            data-testid="btn-qc-save"
          >
            {saveMutation.isPending ? "Saving…" : "Save"}
          </Button>
          <Button
            className={`font-body text-sm font-semibold ${
              allChecked ? "bg-emerald-500 hover:bg-emerald-400 text-black" : "bg-white/10 text-zinc-500 cursor-not-allowed"
            }`}
            onClick={() => {
              if (!allChecked) return;
              saveMutation.mutate({ items: JSON.stringify(items) });
              onAdvance();
            }}
            disabled={!allChecked}
            data-testid="btn-qc-advance"
          >
            Advance to Ready for Pickup
          </Button>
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
        <DialogHeader>
          <DialogTitle className="font-display">New Work Order</DialogTitle>
        </DialogHeader>
        <form
          onSubmit={handleSubmit(d =>
            onSubmit({
              ...d,
              dealId: Number(d.dealId),
              estimatedHours: Number(d.estimatedHours) || 0,
              actualHours: 0,
            })
          )}
          className="space-y-3"
        >
          <div>
            <Label className="text-xs text-zinc-400 font-body">WO Number *</Label>
            <Input
              {...register("woNumber", { required: true })}
              placeholder="WO-2026-XXXX"
              className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
              data-testid="input-wo-number"
            />
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Deal *</Label>
            <Select onValueChange={v => setValue("dealId", v)}>
              <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm" data-testid="select-wo-deal">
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
            <Input
              {...register("vehicleInfo")}
              placeholder="Year Make Model · VIN"
              className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
              data-testid="input-wo-vehicle"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Assigned Tech</Label>
              <Input
                {...register("assignedTech")}
                className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
                data-testid="input-wo-tech"
              />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Est. Hours</Label>
              <Input
                {...register("estimatedHours")}
                type="number"
                step="0.5"
                className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm"
                data-testid="input-wo-hours"
              />
            </div>
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Stage</Label>
            <Select onValueChange={v => setValue("stage", v)} defaultValue="po_received">
              <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm" data-testid="select-wo-stage-new">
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
            <Button type="button" variant="ghost" className="text-zinc-400 font-body text-sm" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="bg-amber-500 text-black hover:bg-amber-400 font-body text-sm font-semibold"
              data-testid="btn-submit-wo"
            >
              {isPending ? "Creating…" : "Create Work Order"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
