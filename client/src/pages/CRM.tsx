import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { printDocument, downloadDocument } from "@/lib/pdfExport";
import {
  Users, Building2, TrendingUp, Plus, Phone, Mail, Car, Search,
  Loader2, Zap, MessageSquare, X, ChevronRight, FileText, Clock, Trash2,
  ChevronDown, ChevronUp, CalendarClock, Pencil, Check, Download, Printer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import NotesPanel from "@/components/NotesPanel";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useForm } from "react-hook-form";
import { useToast } from "@/hooks/use-toast";
import type { Customer, Deal, Quote } from "@shared/schema";

// ── Types ──────────────────────────────────────────────────────────────────────
interface DealComm {
  id: number;
  dealId: number;
  agentName: string;
  type: string;
  lastContactDate: string;
  message: string;
  createdAt: string;
}

// ── Constants ──────────────────────────────────────────────────────────────────
const dealStages = [
  { value: "prospect",      label: "Prospect",      color: "bg-zinc-500/15 text-zinc-400",   borderColor: "border-zinc-500/30" },
  { value: "quote_sent",    label: "Quote Sent",    color: "bg-blue-500/15 text-blue-400",   borderColor: "border-blue-500/30" },
  { value: "po_received",   label: "PO Received",   color: "bg-amber-500/15 text-amber-400", borderColor: "border-amber-500/30" },
  { value: "in_production", label: "In Production", color: "bg-violet-500/15 text-violet-400", borderColor: "border-violet-500/30" },
  { value: "delivered",     label: "Delivered",     color: "bg-emerald-500/15 text-emerald-400", borderColor: "border-emerald-500/30" },
  { value: "lost",          label: "Lost",          color: "bg-red-500/15 text-red-400",     borderColor: "border-red-500/30" },
];

const commTypes = [
  { value: "call",      label: "Phone Call",    icon: "📞" },
  { value: "email",     label: "Email",         icon: "📧" },
  { value: "in_person", label: "In Person",     icon: "🤝" },
  { value: "note",      label: "Internal Note", icon: "📝" },
];

const typeColors: Record<string, string> = {
  government: "bg-blue-500/15 text-blue-400",
  commercial:  "bg-amber-500/15 text-amber-400",
  retail:      "bg-zinc-500/15 text-zinc-400",
};

function commTypeIcon(type: string) {
  return commTypes.find(t => t.value === type)?.icon ?? "📝";
}
function commTypeLabel(type: string) {
  return commTypes.find(t => t.value === type)?.label ?? type;
}
function formatDate(iso: string) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }); } catch { return iso; }
}
function formatDateTime(iso: string) {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }); } catch { return iso; }
}

// ── Stage Badge Select (inline in table) ──────────────────────────────────────
function StageBadgeSelect({
  value,
  dealId,
  onChanged,
}: {
  value: string;
  dealId: number;
  onChanged: (id: number, stage: string) => void;
}) {
  const stage = dealStages.find(s => s.value === value) ?? dealStages[0];
  return (
    <div onClick={e => e.stopPropagation()}>
      <Select value={value} onValueChange={val => onChanged(dealId, val)}>
        <SelectTrigger
          className={`h-6 text-[11px] font-semibold font-body border rounded-full px-2.5 py-0 gap-1 min-w-[110px] ${stage.color} ${stage.borderColor} bg-transparent hover:brightness-125 transition-all`}
          data-testid={`select-stage-${dealId}`}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {dealStages.map(s => (
            <SelectItem key={s.value} value={s.value} className="text-xs font-body">
              <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold mr-1 ${s.color}`}>{s.label}</span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// ── Sales Rep Select (inline in table) ───────────────────────────────────────
function SalesRepSelect({
  value,
  dealId,
  users,
  onChanged,
}: {
  value: string;
  dealId: number;
  users: { displayName: string; username: string }[];
  onChanged: (id: number, rep: string) => void;
}) {
  return (
    <div onClick={e => e.stopPropagation()}>
      <Select value={value || "__none__"} onValueChange={val => onChanged(dealId, val === "__none__" ? "" : val)}>
        <SelectTrigger
          className="h-6 text-[11px] font-body border border-white/10 bg-white/5 rounded px-2 py-0 min-w-[110px] text-zinc-300 hover:border-white/20 transition-colors"
          data-testid={`select-rep-${dealId}`}
        >
          <SelectValue placeholder="Unassigned" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__none__" className="text-xs font-body text-zinc-500">Unassigned</SelectItem>
          {users.map(u => (
            <SelectItem key={u.username} value={u.displayName} className="text-xs font-body">{u.displayName}</SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

// ── Deal Drawer ────────────────────────────────────────────────────────────────
function DealDrawer({
  deal,
  customer,
  onClose,
  users,
}: {
  deal: Deal;
  customer: Customer | undefined;
  onClose: () => void;
  users: { displayName: string; username: string; role: string }[];
}) {
  const { toast } = useToast();
  const [commOpen, setCommOpen]     = useState(true);
  const [editMode, setEditMode]     = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  // Edit form state
  const [editFields, setEditFields] = useState({
    vehicleYear:  deal.vehicleYear  ?? "",
    vehicleMake:  deal.vehicleMake  ?? "",
    vehicleModel: deal.vehicleModel ?? "",
    vin:          deal.vin          ?? "",
    notes:        (deal as any).notes ?? "",
    salesRep:     deal.salesRep     ?? "",
    stage:        deal.stage        ?? "prospect",
    assignedTo:   (deal as any).assignedTo ?? "",
  });

  const stage = dealStages.find(s => s.value === deal.stage);

  // Quotes linked to this deal's customer
  const { data: quotes = [] } = useQuery<Quote[]>({
    queryKey: ["/api/quotes"],
    queryFn: () => apiRequest("GET", "/api/quotes").then(r => r.json()),
  });
  const dealQuotes = quotes.filter(q => q.customerId === deal.customerId);

  // Communications
  const { data: comms = [], isLoading: commsLoading } = useQuery<DealComm[]>({
    queryKey: ["/api/deals", deal.id, "comms"],
    queryFn: () => apiRequest("GET", `/api/deals/${deal.id}/comms`).then(r => r.json()),
  });

  const addCommMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", `/api/deals/${deal.id}/comms`, data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/deals", deal.id, "comms"] });
      resetComm();
      toast({ title: "Communication logged" });
    },
  });

  const deleteCommMutation = useMutation({
    mutationFn: (commId: number) => apiRequest("DELETE", `/api/deals/comms/${commId}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/deals", deal.id, "comms"] }),
  });

  const updateDealMutation = useMutation({
    mutationFn: (data: Partial<Deal>) => apiRequest("PATCH", `/api/deals/${deal.id}`, data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/deals"] });
      toast({ title: "Deal updated" });
      setEditMode(false);
    },
  });

  const { register: regComm, handleSubmit: handleComm, reset: resetComm, setValue: setCommVal, watch: watchComm } = useForm({
    defaultValues: { agentName: "", type: "call", lastContactDate: new Date().toISOString().split("T")[0], message: "" },
  });

  function submitComm(data: any) {
    if (!data.agentName || !data.message) {
      toast({ title: "Fill in agent name and message", variant: "destructive" });
      return;
    }
    addCommMutation.mutate(data);
  }

  function saveEdit() {
    updateDealMutation.mutate(editFields as any);
  }

  function cancelEdit() {
    setEditFields({
      vehicleYear:  deal.vehicleYear  ?? "",
      vehicleMake:  deal.vehicleMake  ?? "",
      vehicleModel: deal.vehicleModel ?? "",
      vin:          deal.vin          ?? "",
      notes:        (deal as any).notes ?? "",
      salesRep:     deal.salesRep     ?? "",
      stage:        deal.stage        ?? "prospect",
      assignedTo:   (deal as any).assignedTo ?? "",
    });
    setEditMode(false);
  }

  function handleExport(mode: "print" | "download") {
    setExportOpen(false);
    const vehicleLabel = [deal.vehicleYear, deal.vehicleMake, deal.vehicleModel].filter(Boolean).join(" ") || "—";
    const stageLabel   = dealStages.find(s => s.value === deal.stage)?.label ?? deal.stage;

    const quotesHtml = dealQuotes.length === 0
      ? `<p style="color:#888;">No quotes linked.</p>`
      : `<table>
          <thead><tr><th>Quote #</th><th>Status</th><th class="right">Grand Total</th><th>Date</th></tr></thead>
          <tbody>${dealQuotes.map(q => `
            <tr>
              <td>#${q.id}</td>
              <td>${q.status ?? "—"}</td>
              <td class="right">$${((q.grandTotal as number) || 0).toLocaleString()}</td>
              <td>${formatDate(q.createdAt)}</td>
            </tr>`).join("")}
          </tbody>
        </table>`;

    const commsHtml = comms.length === 0
      ? `<p style="color:#888;">No communications logged.</p>`
      : `<table>
          <thead><tr><th>Date</th><th>Agent</th><th>Type</th><th>Message</th></tr></thead>
          <tbody>${comms.map(c => `
            <tr>
              <td>${formatDate(c.lastContactDate)}</td>
              <td>${c.agentName}</td>
              <td>${commTypeLabel(c.type)}</td>
              <td>${c.message}</td>
            </tr>`).join("")}
          </tbody>
        </table>`;

    const bodyHtml = `
      <div class="section-header">Customer Information</div>
      <div class="meta-grid">
        <div class="meta-item"><span class="meta-label">Customer:</span><span class="meta-value">${customer?.name || "—"}</span></div>
        <div class="meta-item"><span class="meta-label">Email:</span><span class="meta-value">${customer?.email || "—"}</span></div>
        <div class="meta-item"><span class="meta-label">Phone:</span><span class="meta-value">${customer?.phone || "—"}</span></div>
        <div class="meta-item"><span class="meta-label">Address:</span><span class="meta-value">${customer?.address || "—"}</span></div>
      </div>

      <div class="section-header">Deal Information</div>
      <div class="meta-grid">
        <div class="meta-item"><span class="meta-label">Stage:</span><span class="meta-value">${stageLabel}</span></div>
        <div class="meta-item"><span class="meta-label">Vehicle:</span><span class="meta-value">${vehicleLabel}</span></div>
        <div class="meta-item"><span class="meta-label">VIN:</span><span class="meta-value" style="font-family:monospace;">${deal.vin || "—"}</span></div>
        <div class="meta-item"><span class="meta-label">Sales Rep:</span><span class="meta-value">${deal.salesRep || "—"}</span></div>
        <div class="meta-item"><span class="meta-label">Assigned To:</span><span class="meta-value">${(deal as any).assignedTo || "—"}</span></div>
        <div class="meta-item"><span class="meta-label">Created:</span><span class="meta-value">${formatDate(deal.createdAt)}</span></div>
      </div>

      <div class="section-header">Linked Quotes</div>
      ${quotesHtml}

      <div class="section-header">Communications Log</div>
      ${commsHtml}
    `;

    const opts = {
      title: "Deal Sheet",
      subtitle: `Deal #${deal.id} · ${customer?.name || "Unknown"}`,
      bodyHtml,
      filename: `deal-${deal.id}-${(customer?.name || "deal").replace(/\s+/g, "-").toLowerCase()}`,
    };

    if (mode === "print") {
      printDocument(opts);
    } else {
      downloadDocument(opts);
    }
  }

  const latestComm = comms[0];

  return (
    <Sheet open onOpenChange={v => { if (!v) onClose(); }}>
      <SheetContent
        side="right"
        className="bg-[#0e0e1a] border-l border-white/8 text-white w-full max-w-[640px] p-0 overflow-y-auto"
        data-testid="deal-drawer"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 bg-[#0e0e1a] border-b border-white/8 px-6 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-amber-400 font-display font-bold text-base">Deal #{deal.id}</span>
                {stage && !editMode && (
                  <span className={`badge-status text-[10px] ${stage.color}`}>{stage.label}</span>
                )}
              </div>
              <div className="text-xs text-zinc-500 font-body">
                {customer?.name || "Unknown Customer"}
                {deal.vehicleYear || deal.vehicleMake
                  ? ` · ${[deal.vehicleYear, deal.vehicleMake, deal.vehicleModel].filter(Boolean).join(" ")}`
                  : ""}
              </div>
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-2 flex-shrink-0">
              {/* Export dropdown */}
              <div className="relative">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs border-white/10 text-zinc-400 hover:text-white hover:bg-white/10 font-body gap-1.5 px-2.5"
                  onClick={() => setExportOpen(v => !v)}
                  data-testid="btn-export-dropdown"
                >
                  <Download size={12} />
                  Export
                  <ChevronDown size={10} />
                </Button>
                {exportOpen && (
                  <div className="absolute right-0 top-8 z-50 bg-[#1c1c2e] border border-white/10 rounded-lg shadow-xl min-w-[160px] overflow-hidden">
                    <button
                      className="w-full px-3 py-2.5 text-xs text-zinc-300 hover:bg-white/5 font-body flex items-center gap-2 transition-colors"
                      onClick={() => handleExport("print")}
                      data-testid="btn-export-print"
                    >
                      <Printer size={12} className="text-zinc-500" />
                      Print Deal Sheet
                    </button>
                    <button
                      className="w-full px-3 py-2.5 text-xs text-zinc-300 hover:bg-white/5 font-body flex items-center gap-2 transition-colors"
                      onClick={() => handleExport("download")}
                      data-testid="btn-export-download"
                    >
                      <Download size={12} className="text-zinc-500" />
                      Download PDF
                    </button>
                  </div>
                )}
              </div>

              {/* Edit / Save / Cancel */}
              {editMode ? (
                <>
                  <Button
                    size="sm"
                    className="h-7 text-xs bg-amber-500 text-black hover:bg-amber-400 font-body gap-1.5 px-2.5"
                    onClick={saveEdit}
                    disabled={updateDealMutation.isPending}
                    data-testid="btn-save-edit"
                  >
                    {updateDealMutation.isPending ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
                    Save
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs border-white/10 text-zinc-400 hover:text-white font-body px-2.5"
                    onClick={cancelEdit}
                    data-testid="btn-cancel-edit"
                  >
                    Cancel
                  </Button>
                </>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs border-white/10 text-zinc-400 hover:text-white hover:bg-white/10 font-body gap-1.5 px-2.5"
                  onClick={() => setEditMode(true)}
                  data-testid="btn-edit-deal"
                >
                  <Pencil size={11} />
                  Edit
                </Button>
              )}

              <button onClick={onClose} className="text-zinc-500 hover:text-white mt-0.5 ml-1" data-testid="btn-close-drawer">
                <X size={16} />
              </button>
            </div>
          </div>
        </div>

        {/* Click outside to close export dropdown */}
        {exportOpen && (
          <div className="fixed inset-0 z-40" onClick={() => setExportOpen(false)} />
        )}

        <div className="px-6 py-5 space-y-5">
          {/* Deal Info Grid */}
          {editMode ? (
            /* ── Edit Mode ── */
            <div className="bg-[#161624] border border-amber-500/20 rounded-lg p-4 space-y-3">
              <div className="text-[10px] text-amber-400 font-body font-semibold uppercase tracking-wider mb-2">Editing Deal</div>

              {/* Stage */}
              <div>
                <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1">Stage</label>
                <Select value={editFields.stage} onValueChange={v => setEditFields(f => ({ ...f, stage: v }))}>
                  <SelectTrigger className="h-8 text-xs border-white/10 bg-white/5 font-body w-full" data-testid="edit-stage">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {dealStages.map(s => <SelectItem key={s.value} value={s.value} className="text-xs font-body">{s.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              {/* Assigned To */}
              <div>
                <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1">Assigned To</label>
                <Select value={editFields.assignedTo || "__none__"} onValueChange={v => setEditFields(f => ({ ...f, assignedTo: v === "__none__" ? "" : v }))}>
                  <SelectTrigger className="h-8 text-xs border-white/10 bg-white/5 font-body w-full" data-testid="edit-assignedTo">
                    <SelectValue placeholder="Unassigned" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__" className="text-xs font-body">Unassigned</SelectItem>
                    {users.map(u => <SelectItem key={u.username} value={u.displayName} className="text-xs font-body">{u.displayName}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              {/* Sales Rep */}
              <div>
                <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1">Sales Rep</label>
                <input
                  value={editFields.salesRep}
                  onChange={e => setEditFields(f => ({ ...f, salesRep: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded text-xs text-white font-body py-1.5 px-2.5 focus:outline-none focus:border-amber-500/50"
                  data-testid="edit-salesRep"
                />
              </div>

              {/* Vehicle fields */}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1">Year</label>
                  <input
                    value={editFields.vehicleYear}
                    onChange={e => setEditFields(f => ({ ...f, vehicleYear: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 rounded text-xs text-white font-body py-1.5 px-2.5 focus:outline-none focus:border-amber-500/50"
                    data-testid="edit-vehicleYear"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1">Make</label>
                  <input
                    value={editFields.vehicleMake}
                    onChange={e => setEditFields(f => ({ ...f, vehicleMake: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 rounded text-xs text-white font-body py-1.5 px-2.5 focus:outline-none focus:border-amber-500/50"
                    data-testid="edit-vehicleMake"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1">Model</label>
                  <input
                    value={editFields.vehicleModel}
                    onChange={e => setEditFields(f => ({ ...f, vehicleModel: e.target.value }))}
                    className="w-full bg-white/5 border border-white/10 rounded text-xs text-white font-body py-1.5 px-2.5 focus:outline-none focus:border-amber-500/50"
                    data-testid="edit-vehicleModel"
                  />
                </div>
              </div>

              {/* VIN */}
              <div>
                <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1">VIN</label>
                <input
                  value={editFields.vin}
                  onChange={e => setEditFields(f => ({ ...f, vin: e.target.value }))}
                  className="w-full bg-white/5 border border-white/10 rounded text-xs text-white font-mono py-1.5 px-2.5 focus:outline-none focus:border-amber-500/50 tracking-wider"
                  data-testid="edit-vin"
                />
              </div>

              {/* Notes */}
              <div>
                <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1">Notes</label>
                <textarea
                  value={editFields.notes}
                  onChange={e => setEditFields(f => ({ ...f, notes: e.target.value }))}
                  rows={3}
                  className="w-full bg-white/5 border border-white/10 rounded text-xs text-white font-body py-1.5 px-2.5 focus:outline-none focus:border-amber-500/50 resize-none"
                  data-testid="edit-notes"
                />
              </div>
            </div>
          ) : (
            /* ── View Mode ── */
            <div className="grid grid-cols-2 gap-3">
              {/* Stage */}
              <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
                <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">Stage</label>
                <Select
                  value={deal.stage}
                  onValueChange={val => {
                    apiRequest("PATCH", `/api/deals/${deal.id}`, { stage: val }).then(() => {
                      queryClient.invalidateQueries({ queryKey: ["/api/deals"] });
                      toast({ title: "Stage updated" });
                    });
                  }}
                >
                  <SelectTrigger className="h-8 text-xs border-white/10 bg-white/5 font-body w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {dealStages.map(s => <SelectItem key={s.value} value={s.value} className="text-xs font-body">{s.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              {/* Assigned To */}
              <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
                <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">Assigned To</label>
                <Select
                  value={(deal as any).assignedTo || "__none__"}
                  onValueChange={val => {
                    const realVal = val === "__none__" ? "" : val;
                    apiRequest("PATCH", `/api/deals/${deal.id}`, { assignedTo: realVal }).then(() => {
                      queryClient.invalidateQueries({ queryKey: ["/api/deals"] });
                      toast({ title: "Assignment updated" });
                    });
                  }}
                >
                  <SelectTrigger className="h-8 text-xs border-white/10 bg-white/5 font-body w-full">
                    <SelectValue placeholder="Unassigned" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__" className="text-xs font-body">Unassigned</SelectItem>
                    {users.map(u => <SelectItem key={u.username} value={u.displayName} className="text-xs font-body">{u.displayName}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              {/* Sales Rep */}
              <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
                <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">Sales Rep</label>
                <div className="text-sm text-white font-body">{deal.salesRep || <span className="text-zinc-600">—</span>}</div>
              </div>

              {/* VIN */}
              <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
                <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">VIN</label>
                <div className="text-xs text-zinc-300 font-mono">{deal.vin || <span className="text-zinc-600 font-body">—</span>}</div>
              </div>
            </div>
          )}

          {/* Latest Communication Banner */}
          {latestComm && (
            <div className="bg-[#1a1a2e] border border-amber-500/20 rounded-lg p-3">
              <div className="flex items-center gap-2 mb-1.5">
                <CalendarClock size={12} className="text-amber-400" />
                <span className="text-[10px] text-amber-400 font-body font-semibold uppercase tracking-wider">Latest Update</span>
                <span className="text-[10px] text-zinc-600 font-body ml-auto">{formatDate(latestComm.lastContactDate)}</span>
              </div>
              <div className="text-xs text-zinc-300 font-body leading-relaxed">{latestComm.message}</div>
              <div className="flex items-center gap-2 mt-1.5">
                <span className="text-[10px] text-zinc-500 font-body">{commTypeIcon(latestComm.type)} {commTypeLabel(latestComm.type)}</span>
                <span className="text-zinc-700">·</span>
                <span className="text-[10px] text-zinc-500 font-body">{latestComm.agentName}</span>
              </div>
            </div>
          )}

          {/* Quotes / Estimates */}
          <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 border-b border-white/5 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText size={13} className="text-zinc-500" />
                <span className="text-xs font-semibold font-body text-zinc-300">Estimates / Quotes</span>
              </div>
              <span className="text-[10px] text-zinc-600 font-body">{dealQuotes.length} linked</span>
            </div>
            {dealQuotes.length === 0 ? (
              <div className="px-4 py-4 text-xs text-zinc-600 font-body">No quotes linked to this customer yet</div>
            ) : (
              <div className="divide-y divide-white/5">
                {dealQuotes.map(q => (
                  <div key={q.id} className="px-4 py-2.5 flex items-center justify-between hover:bg-white/3 transition-colors" data-testid={`quote-row-${q.id}`}>
                    <div>
                      <div className="text-xs font-semibold text-white font-body">Quote #{q.id}</div>
                      <div className="text-[10px] text-zinc-600 font-body">{formatDate(q.createdAt)}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="text-xs font-semibold text-amber-400 font-body">
                          ${((q.grandTotal as number) || 0).toLocaleString()}
                        </div>
                        <div className="text-[10px] text-zinc-600 font-body capitalize">{q.status}</div>
                      </div>
                      <span className={`badge-status text-[10px] ${
                        q.status === "approved" ? "bg-emerald-500/15 text-emerald-400" :
                        q.status === "sent" ? "bg-blue-500/15 text-blue-400" :
                        "bg-zinc-500/15 text-zinc-400"
                      }`}>{q.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Communications Log */}
          <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
            <button
              className="w-full px-4 py-2.5 border-b border-white/5 flex items-center justify-between hover:bg-white/3 transition-colors"
              onClick={() => setCommOpen(v => !v)}
              data-testid="btn-toggle-comms"
            >
              <div className="flex items-center gap-2">
                <MessageSquare size={13} className="text-zinc-500" />
                <span className="text-xs font-semibold font-body text-zinc-300">Customer Communications</span>
                <span className="text-[10px] bg-amber-500/20 text-amber-400 rounded-full px-1.5 py-0.5 font-body font-semibold">{comms.length}</span>
              </div>
              {commOpen ? <ChevronUp size={13} className="text-zinc-500" /> : <ChevronDown size={13} className="text-zinc-500" />}
            </button>

            {commOpen && (
              <>
                {/* Add new communication form */}
                <form onSubmit={handleComm(submitComm)} className="px-4 py-3 border-b border-white/5 bg-white/2 space-y-2.5">
                  <div className="text-[10px] text-zinc-500 font-body uppercase tracking-wider mb-1">Log Communication</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] text-zinc-500 font-body block mb-1">Agent Name *</label>
                      <input
                        {...regComm("agentName")}
                        placeholder="Your name"
                        className="w-full bg-white/5 border border-white/10 rounded text-xs text-white font-body py-1.5 px-2.5 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50"
                        data-testid="input-comm-agent"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-zinc-500 font-body block mb-1">Contact Date *</label>
                      <input
                        type="date"
                        {...regComm("lastContactDate")}
                        className="w-full bg-white/5 border border-white/10 rounded text-xs text-white font-body py-1.5 px-2.5 focus:outline-none focus:border-amber-500/50"
                        data-testid="input-comm-date"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] text-zinc-500 font-body block mb-1">Type</label>
                    <div className="flex gap-1.5 flex-wrap">
                      {commTypes.map(ct => (
                        <button
                          key={ct.value}
                          type="button"
                          className={`px-2 py-1 rounded text-[10px] font-body font-semibold transition-colors ${
                            watchComm("type") === ct.value
                              ? "bg-amber-500 text-black"
                              : "bg-white/5 text-zinc-400 hover:bg-white/10"
                          }`}
                          onClick={() => setCommVal("type", ct.value)}
                          data-testid={`comm-type-${ct.value}`}
                        >
                          {ct.icon} {ct.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="text-[10px] text-zinc-500 font-body block mb-1">Message / Update *</label>
                    <textarea
                      {...regComm("message")}
                      placeholder="What was discussed? Any hold ups, next steps, status updates..."
                      rows={3}
                      className="w-full bg-white/5 border border-white/10 rounded text-xs text-white font-body py-1.5 px-2.5 placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50 resize-none"
                      data-testid="textarea-comm-message"
                    />
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    className="w-full bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold h-8"
                    disabled={addCommMutation.isPending}
                    data-testid="btn-submit-comm"
                  >
                    {addCommMutation.isPending ? <Loader2 size={13} className="animate-spin" /> : "Log Communication"}
                  </Button>
                </form>

                {/* Log entries */}
                {commsLoading ? (
                  <div className="px-4 py-4 text-xs text-zinc-600 font-body flex items-center gap-2"><Loader2 size={12} className="animate-spin" />Loading...</div>
                ) : comms.length === 0 ? (
                  <div className="px-4 py-4 text-xs text-zinc-600 font-body">No communications logged yet</div>
                ) : (
                  <div className="divide-y divide-white/5 max-h-80 overflow-y-auto">
                    {comms.map(c => (
                      <div key={c.id} className="px-4 py-3 hover:bg-white/2 transition-colors group" data-testid={`comm-entry-${c.id}`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm">{commTypeIcon(c.type)}</span>
                            <span className="text-xs font-semibold text-white font-body">{c.agentName}</span>
                            <span className={`badge-status text-[10px] ${
                              c.type === "call" ? "bg-blue-500/15 text-blue-400" :
                              c.type === "email" ? "bg-violet-500/15 text-violet-400" :
                              c.type === "in_person" ? "bg-emerald-500/15 text-emerald-400" :
                              "bg-zinc-500/15 text-zinc-400"
                            }`}>{commTypeLabel(c.type)}</span>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <div className="flex items-center gap-1 text-[10px] text-zinc-600 font-body">
                              <Clock size={9} />
                              {formatDate(c.lastContactDate)}
                            </div>
                            <button
                              className="opacity-0 group-hover:opacity-100 text-zinc-600 hover:text-red-400 transition-all"
                              onClick={() => deleteCommMutation.mutate(c.id)}
                              data-testid={`btn-delete-comm-${c.id}`}
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        </div>
                        <p className="text-xs text-zinc-400 font-body mt-1.5 leading-relaxed">{c.message}</p>
                        <div className="text-[10px] text-zinc-700 font-body mt-1">Logged {formatDateTime(c.createdAt)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Deal Notes */}
          <div className="bg-[#161624] border border-white/5 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-3">
              <MessageSquare size={13} className="text-zinc-500" />
              <span className="text-xs font-semibold font-body text-zinc-300">Internal Notes</span>
            </div>
            <NotesPanel entityType="deal" entityId={deal.id} />
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}

// ── Main CRM Page ──────────────────────────────────────────────────────────────
export default function CRM() {
  const [tab, setTab]                     = useState<"customers" | "deals">("customers");
  const [search, setSearch]               = useState("");
  const [filterStage, setFilterStage]     = useState("all");
  const [filterRep, setFilterRep]         = useState("all");
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [showNewDeal, setShowNewDeal]         = useState(false);
  const [notesCustomer, setNotesCustomer]     = useState<Customer | null>(null);
  const [selectedDeal, setSelectedDeal]       = useState<Deal | null>(null);
  const { toast } = useToast();

  const { data: customers = [], isLoading: custLoading } = useQuery<Customer[]>({
    queryKey: ["/api/customers"],
    queryFn: () => apiRequest("GET", "/api/customers").then(r => r.json()),
  });

  const { data: deals = [], isLoading: dealLoading } = useQuery<Deal[]>({
    queryKey: ["/api/deals"],
    queryFn: () => apiRequest("GET", "/api/deals").then(r => r.json()),
  });

  const { data: users = [] } = useQuery<{ id: number; displayName: string; username: string; role: string }[]>({
    queryKey: ["/api/users"],
    queryFn: () => apiRequest("GET", "/api/users").then(r => r.json()),
  });

  const salesUsers = users.filter(u => u.role === "sales" || u.role === "admin");

  const createCustomerMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/customers", data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/customers"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setShowNewCustomer(false);
      toast({ title: "Customer created" });
    },
  });

  const createDealMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/deals", data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/deals"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      setShowNewDeal(false);
      toast({ title: "Deal created" });
    },
  });

  const updateDealMutation = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) =>
      apiRequest("PATCH", `/api/deals/${id}`, data).then(r => r.json()),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["/api/deals"] }),
  });

  const filteredCustomers = customers.filter(c =>
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    (c.email || "").toLowerCase().includes(search.toLowerCase())
  );

  const filteredDeals = deals.filter(d => {
    const c = customers.find(cu => cu.id === d.customerId);
    const matchesSearch =
      (d.vehicleMake || "").toLowerCase().includes(search.toLowerCase()) ||
      (d.vehicleModel || "").toLowerCase().includes(search.toLowerCase()) ||
      (c?.name || "").toLowerCase().includes(search.toLowerCase()) ||
      (d.vin || "").toLowerCase().includes(search.toLowerCase()) ||
      (d.salesRep || "").toLowerCase().includes(search.toLowerCase()) ||
      ((d as any).assignedTo || "").toLowerCase().includes(search.toLowerCase());
    const matchesStage = filterStage === "all" || d.stage === filterStage;
    const matchesRep   = filterRep === "all" || (d as any).assignedTo === filterRep;
    return matchesSearch && matchesStage && matchesRep;
  });

  const pipelineByStage = dealStages.map(s => ({
    ...s,
    count: deals.filter(d => d.stage === s.value).length,
  }));

  // Keep selected deal in sync with latest data after updates
  const liveSelectedDeal = selectedDeal
    ? (deals.find(d => d.id === selectedDeal.id) ?? selectedDeal)
    : null;

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-display font-bold text-white">CRM</h1>
          <p className="text-xs text-zinc-500 font-body mt-0.5">Customers, Contacts & Deal Pipeline</p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            className="border-white/10 text-zinc-300 hover:text-white hover:bg-white/10 font-body text-xs"
            onClick={() => setShowNewDeal(true)}
            data-testid="button-new-deal"
          >
            <Plus size={14} className="mr-1.5" /> New Deal
          </Button>
          <Button
            size="sm"
            className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold"
            onClick={() => setShowNewCustomer(true)}
            data-testid="button-new-customer"
          >
            <Plus size={14} className="mr-1.5" /> New Customer
          </Button>
        </div>
      </div>

      {/* Pipeline Overview */}
      <div className="grid grid-cols-6 gap-2">
        {pipelineByStage.map(s => (
          <div
            key={s.value}
            className="bg-[#161624] border border-white/5 rounded-lg p-3 text-center cursor-pointer hover:border-white/10 transition-colors"
            onClick={() => { setTab("deals"); setFilterStage(s.value); }}
            data-testid={`pipeline-card-${s.value}`}
          >
            <div className="text-2xl font-bold font-display text-white">{s.count}</div>
            <div className="text-xs font-body mt-0.5">
              <span className={`badge-status ${s.color}`}>{s.label}</span>
            </div>
          </div>
        ))}
      </div>

      {/* Tabs + Search */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex gap-1 bg-white/5 rounded-lg p-1">
          <button
            className={`px-4 py-1.5 rounded-md text-xs font-semibold font-body transition-colors ${tab === "customers" ? "bg-amber-500 text-black" : "text-zinc-400 hover:text-white"}`}
            onClick={() => setTab("customers")}
            data-testid="tab-customers"
          >
            <Users size={12} className="inline mr-1.5" />
            Customers ({customers.length})
          </button>
          <button
            className={`px-4 py-1.5 rounded-md text-xs font-semibold font-body transition-colors ${tab === "deals" ? "bg-amber-500 text-black" : "text-zinc-400 hover:text-white"}`}
            onClick={() => setTab("deals")}
            data-testid="tab-deals"
          >
            <TrendingUp size={12} className="inline mr-1.5" />
            Deals ({deals.length})
          </button>
        </div>
        <div className="relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            className="pl-8 pr-3 py-2 bg-white/5 border border-white/10 rounded-lg text-xs text-white placeholder:text-zinc-600 focus:outline-none focus:border-amber-500/50 font-body w-56"
            placeholder={tab === "customers" ? "Search customers..." : "Search deals..."}
            value={search}
            onChange={e => setSearch(e.target.value)}
            data-testid="input-search"
          />
        </div>
      </div>

      {/* Deals Filter Bar */}
      {tab === "deals" && (
        <div className="flex items-center gap-3 bg-[#161624] border border-white/5 rounded-lg px-4 py-3">
          <span className="text-[10px] text-zinc-500 font-body uppercase tracking-wider font-semibold">Filter:</span>

          {/* Stage filter */}
          <Select value={filterStage} onValueChange={setFilterStage}>
            <SelectTrigger
              className="h-7 text-xs border-white/10 bg-white/5 font-body w-40"
              data-testid="filter-stage"
            >
              <SelectValue placeholder="All Stages" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs font-body">All Stages</SelectItem>
              {dealStages.map(s => (
                <SelectItem key={s.value} value={s.value} className="text-xs font-body">
                  <span className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold mr-1 ${s.color}`}>{s.label}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Sales rep filter */}
          <Select value={filterRep} onValueChange={setFilterRep}>
            <SelectTrigger
              className="h-7 text-xs border-white/10 bg-white/5 font-body w-40"
              data-testid="filter-rep"
            >
              <SelectValue placeholder="All Reps" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs font-body">All Reps</SelectItem>
              {salesUsers.map(u => (
                <SelectItem key={u.username} value={u.displayName} className="text-xs font-body">{u.displayName}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Clear filters */}
          {(filterStage !== "all" || filterRep !== "all" || search !== "") && (
            <button
              className="text-[11px] text-zinc-500 hover:text-amber-400 font-body transition-colors ml-auto"
              onClick={() => { setFilterStage("all"); setFilterRep("all"); setSearch(""); }}
              data-testid="btn-clear-filters"
            >
              Clear filters
            </button>
          )}

          <span className="text-[10px] text-zinc-600 font-body ml-auto">
            {filteredDeals.length} of {deals.length} deal{deals.length !== 1 ? "s" : ""}
          </span>
        </div>
      )}

      {/* Customers Table */}
      {tab === "customers" && (
        <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5">
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Customer</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Type</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Contact</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Deals</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Tax Exempt</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body"></th>
              </tr>
            </thead>
            <tbody>
              {custLoading ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-zinc-600 text-sm font-body">Loading...</td></tr>
              ) : filteredCustomers.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-zinc-600 text-sm font-body">No customers found</td></tr>
              ) : filteredCustomers.map(c => (
                <tr key={c.id} className="border-b border-white/5 hover:bg-white/3 transition-colors" data-testid={`customer-row-${c.id}`}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-md bg-white/5 flex items-center justify-center flex-shrink-0">
                        <Building2 size={14} className="text-zinc-500" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-white font-display">{c.name}</div>
                        {c.address && <div className="text-xs text-zinc-600 font-body">{c.address}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`badge-status ${typeColors[c.type] || "bg-zinc-500/15 text-zinc-400"}`}>{c.type}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="space-y-0.5">
                      {c.email && <div className="flex items-center gap-1.5 text-xs text-zinc-500 font-body"><Mail size={11} />{c.email}</div>}
                      {c.phone && <div className="flex items-center gap-1.5 text-xs text-zinc-500 font-body"><Phone size={11} />{c.phone}</div>}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-zinc-400 text-sm font-body">
                    {deals.filter(d => d.customerId === c.id).length}
                  </td>
                  <td className="px-4 py-3">
                    {c.taxExempt ? (
                      <span className="badge-status bg-emerald-500/15 text-emerald-400">Yes</span>
                    ) : (
                      <span className="text-zinc-600 text-xs font-body">No</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      onClick={() => setNotesCustomer(c)}
                      className="flex items-center gap-1 text-xs text-zinc-500 hover:text-amber-400 transition-colors font-body"
                      data-testid={`button-notes-customer-${c.id}`}
                    >
                      <MessageSquare size={12} /> Notes
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Deals Table */}
      {tab === "deals" && (
        <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5">
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Customer</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Vehicle</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Stage</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Sales Rep</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Created</th>
                <th className="px-4 py-2.5 w-6"></th>
              </tr>
            </thead>
            <tbody>
              {dealLoading ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-zinc-600 text-sm font-body">Loading...</td></tr>
              ) : filteredDeals.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-zinc-600 text-sm font-body">No deals found</td></tr>
              ) : filteredDeals.map(deal => {
                const customer = customers.find(c => c.id === deal.customerId);
                return (
                  <tr
                    key={deal.id}
                    className="border-b border-white/5 hover:bg-white/3 transition-colors cursor-pointer"
                    data-testid={`deal-row-${deal.id}`}
                  >
                    {/* Customer name — clicking opens drawer */}
                    <td className="px-4 py-3" onClick={() => setSelectedDeal(deal)}>
                      <div className="text-sm font-semibold text-white font-display">{customer?.name || "—"}</div>
                      <div className="text-xs text-amber-500/70 font-body font-mono">Deal #{deal.id}</div>
                    </td>

                    {/* Vehicle — clicking opens drawer */}
                    <td className="px-4 py-3" onClick={() => setSelectedDeal(deal)}>
                      <div className="flex items-center gap-1.5 text-sm text-zinc-300 font-body">
                        <Car size={13} className="text-zinc-500 flex-shrink-0" />
                        <span>{[deal.vehicleYear, deal.vehicleMake, deal.vehicleModel].filter(Boolean).join(" ") || "—"}</span>
                      </div>
                      {deal.vin && <div className="text-[10px] text-zinc-600 font-mono mt-0.5">{deal.vin}</div>}
                    </td>

                    {/* Stage — inline select, stops propagation */}
                    <td className="px-4 py-3">
                      <StageBadgeSelect
                        value={deal.stage}
                        dealId={deal.id}
                        onChanged={(id, stage) => updateDealMutation.mutate({ id, data: { stage } })}
                      />
                    </td>

                    {/* Sales Rep — inline select, stops propagation */}
                    <td className="px-4 py-3">
                      <SalesRepSelect
                        value={(deal as any).assignedTo || ""}
                        dealId={deal.id}
                        users={salesUsers}
                        onChanged={(id, rep) => updateDealMutation.mutate({ id, data: { assignedTo: rep } })}
                      />
                    </td>

                    {/* Created date — clicking opens drawer */}
                    <td className="px-4 py-3 text-xs text-zinc-500 font-body" onClick={() => setSelectedDeal(deal)}>
                      {formatDate(deal.createdAt)}
                    </td>

                    {/* Chevron */}
                    <td className="px-4 py-3" onClick={() => setSelectedDeal(deal)}>
                      <ChevronRight size={14} className="text-zinc-600" />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Deal Detail Drawer */}
      {liveSelectedDeal && (
        <DealDrawer
          deal={liveSelectedDeal}
          customer={customers.find(c => c.id === liveSelectedDeal.customerId)}
          onClose={() => setSelectedDeal(null)}
          users={salesUsers}
        />
      )}

      {/* Customer Notes Dialog */}
      {notesCustomer && (
        <Dialog open onOpenChange={() => setNotesCustomer(null)}>
          <DialogContent className="bg-[#161624] border-white/10 text-white max-w-lg">
            <DialogHeader>
              <DialogTitle className="font-display text-base font-bold">Notes — {notesCustomer.name}</DialogTitle>
            </DialogHeader>
            <NotesPanel entityType="customer" entityId={notesCustomer.id} />
          </DialogContent>
        </Dialog>
      )}

      {/* New Customer Dialog */}
      <NewCustomerDialog
        open={showNewCustomer}
        onClose={() => setShowNewCustomer(false)}
        onSubmit={(data: any) => createCustomerMutation.mutate(data)}
        isPending={createCustomerMutation.isPending}
      />

      {/* New Deal Dialog */}
      <NewDealDialog
        open={showNewDeal}
        onClose={() => setShowNewDeal(false)}
        onSubmit={(data: any) => createDealMutation.mutate(data)}
        isPending={createDealMutation.isPending}
        customers={customers}
        salesUsers={salesUsers}
      />
    </div>
  );
}

// ── New Customer Dialog ────────────────────────────────────────────────────────
function NewCustomerDialog({ open, onClose, onSubmit, isPending }: any) {
  const { register, handleSubmit, reset, setValue } = useForm();
  return (
    <Dialog open={open} onOpenChange={v => { if (!v) { reset(); onClose(); } }}>
      <DialogContent className="bg-[#161624] border border-white/10 text-white max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">New Customer</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(d => onSubmit(d))} className="space-y-3">
          <div>
            <Label className="text-xs text-zinc-400 font-body">Company Name *</Label>
            <Input {...register("name", { required: true })} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" data-testid="input-customer-name" />
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Type</Label>
            <Select onValueChange={v => setValue("type", v)} defaultValue="commercial">
              <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="government">Government</SelectItem>
                <SelectItem value="commercial">Commercial</SelectItem>
                <SelectItem value="retail">Retail</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Email</Label>
              <Input {...register("email")} type="email" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Phone</Label>
              <Input {...register("phone")} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">Address</Label>
            <Input {...register("address")} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" className="text-zinc-400 font-body text-sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={isPending} className="bg-amber-500 text-black hover:bg-amber-400 font-body text-sm font-semibold" data-testid="button-submit-customer">
              {isPending ? "Creating..." : "Create Customer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── New Deal Dialog ────────────────────────────────────────────────────────────
function NewDealDialog({ open, onClose, onSubmit, isPending, customers, salesUsers }: any) {
  const { register, handleSubmit, reset, setValue, watch } = useForm();
  const { toast } = useToast();
  const vinValue = watch("vin", "");

  const vinDecodeMutation = useMutation({
    mutationFn: (v: string) => apiRequest("GET", `/api/vin/decode/${v}`).then(r => r.json()),
    onSuccess: (data: any) => {
      if (data.year)  setValue("vehicleYear",  data.year);
      if (data.make)  setValue("vehicleMake",  data.make);
      if (data.model) setValue("vehicleModel", data.model);
      toast({ title: "VIN Decoded", description: `${data.year} ${data.make} ${data.model}` });
    },
    onError: () => toast({ title: "Decode failed", variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={v => { if (!v) { reset(); onClose(); } }}>
      <DialogContent className="bg-[#161624] border border-white/10 text-white max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">New Deal</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit(d => onSubmit({ ...d, customerId: Number(d.customerId) }))} className="space-y-3">
          <div>
            <Label className="text-xs text-zinc-400 font-body">Customer *</Label>
            <Select onValueChange={v => setValue("customerId", v)}>
              <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm"><SelectValue placeholder="Select customer" /></SelectTrigger>
              <SelectContent>
                {customers.map((c: Customer) => <SelectItem key={c.id} value={String(c.id)} className="font-body text-sm">{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-xs text-zinc-400 font-body">VIN</Label>
            <div className="flex gap-2 mt-1">
              <Input
                {...register("vin")}
                placeholder="Enter 17-char VIN"
                className="bg-white/5 border-white/10 text-white font-mono text-sm tracking-wider flex-1"
                data-testid="input-deal-vin"
              />
              <Button
                type="button" size="sm"
                onClick={() => {
                  const cleaned = vinValue.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
                  if (cleaned.length !== 17) { toast({ title: "Invalid VIN", variant: "destructive" }); return; }
                  vinDecodeMutation.mutate(cleaned);
                }}
                disabled={vinDecodeMutation.isPending || vinValue.replace(/[^A-Za-z0-9]/g, "").length !== 17}
                className="bg-violet-500/20 text-violet-300 border border-violet-500/30 hover:bg-violet-500/30 font-body text-xs h-9 px-3"
              >
                {vinDecodeMutation.isPending ? <Loader2 size={13} className="animate-spin" /> : <><Zap size={12} className="mr-1" /> Decode</>}
              </Button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div><Label className="text-xs text-zinc-400 font-body">Year</Label><Input {...register("vehicleYear")} placeholder="2025" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" /></div>
            <div><Label className="text-xs text-zinc-400 font-body">Make</Label><Input {...register("vehicleMake")} placeholder="Ford" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" /></div>
            <div><Label className="text-xs text-zinc-400 font-body">Model</Label><Input {...register("vehicleModel")} placeholder="F-150" className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" /></div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Sales Rep</Label>
              <Input {...register("salesRep")} className="mt-1 bg-white/5 border-white/10 text-white font-body text-sm" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Assigned To</Label>
              <Select onValueChange={v => setValue("assignedTo", v)}>
                <SelectTrigger className="mt-1 bg-white/5 border-white/10 font-body text-sm"><SelectValue placeholder="Unassigned" /></SelectTrigger>
                <SelectContent>
                  {salesUsers.map((u: any) => <SelectItem key={u.username} value={u.displayName} className="font-body text-sm">{u.displayName}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" className="text-zinc-400 font-body text-sm" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={isPending} className="bg-amber-500 text-black hover:bg-amber-400 font-body text-sm font-semibold" data-testid="button-submit-deal">
              {isPending ? "Creating..." : "Create Deal"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
