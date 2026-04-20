import { useState, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import {
  Truck, Plus, Search, Edit2, Trash2, ClipboardList, MessageSquare,
  Camera, Printer, X, Check, ChevronDown
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import NotesPanel from "@/components/NotesPanel";
import type { Vehicle, Customer } from "@shared/schema";

const ZONES = [
  { value: "dealership", label: "Dealership Zone", color: "bg-blue-500/20 text-blue-300 border-blue-500/30" },
  { value: "upfitting", label: "Upfitting Zone", color: "bg-amber-500/20 text-amber-300 border-amber-500/30" },
  { value: "govdeals", label: "GovDeals Zone", color: "bg-violet-500/20 text-violet-300 border-violet-500/30" },
  { value: "sames", label: "Sames", color: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" },
];

const STATUSES = [
  { value: "intake", label: "Intake", color: "text-zinc-400 bg-zinc-500/10 border-zinc-500/20" },
  { value: "available", label: "Available", color: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20" },
  { value: "in_upfitting", label: "In Upfitting", color: "text-amber-400 bg-amber-500/10 border-amber-500/20" },
  { value: "ready_pickup", label: "Ready Pickup", color: "text-blue-400 bg-blue-500/10 border-blue-500/20" },
  { value: "delivered", label: "Delivered", color: "text-violet-400 bg-violet-500/10 border-violet-500/20" },
  { value: "sold", label: "Sold", color: "text-red-400 bg-red-500/10 border-red-500/20" },
];

const DEFAULT_INTAKE_ITEMS = [
  { label: "Exterior inspection complete", checked: false, notes: "", checkedBy: "", checkedAt: "" },
  { label: "Interior inspection complete", checked: false, notes: "", checkedBy: "", checkedAt: "" },
  { label: "Tires checked", checked: false, notes: "", checkedBy: "", checkedAt: "" },
  { label: "Fluid levels checked", checked: false, notes: "", checkedBy: "", checkedAt: "" },
  { label: "Battery tested", checked: false, notes: "", checkedBy: "", checkedAt: "" },
  { label: "Lights functional", checked: false, notes: "", checkedBy: "", checkedAt: "" },
  { label: "VIN verified", checked: false, notes: "", checkedBy: "", checkedAt: "" },
  { label: "Title received", checked: false, notes: "", checkedBy: "", checkedAt: "" },
  { label: "Keys received", checked: false, notes: "", checkedBy: "", checkedAt: "" },
  { label: "Mileage recorded", checked: false, notes: "", checkedBy: "", checkedAt: "" },
];

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

function ZoneBadge({ zone }: { zone: string }) {
  const z = ZONES.find(zz => zz.value === zone) || ZONES[0];
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border font-body ${z.color}`}>
      {z.label}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const s = STATUSES.find(ss => ss.value === status) || STATUSES[0];
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border font-body ${s.color}`}>
      {s.label}
    </span>
  );
}

// ── Intake Checklist Dialog ───────────────────────────────────────────────────
function IntakeChecklistDialog({ vehicle, onClose }: { vehicle: Vehicle; onClose: () => void }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const rawItems = JSON.parse(vehicle.intakeChecklist || "[]");
  const initItems = rawItems.length > 0 ? rawItems : DEFAULT_INTAKE_ITEMS.map(i => ({ ...i }));
  const [items, setItems] = useState<any[]>(initItems);
  const [photos, setPhotos] = useState<string[]>(JSON.parse(vehicle.intakePhotos || "[]"));

  const saveMutation = useMutation({
    mutationFn: (data: any) => apiRequest("PATCH", `/api/vehicles/${vehicle.id}`, data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/vehicles"] });
      toast({ title: "Intake checklist saved" });
      onClose();
    },
  });

  function toggleItem(idx: number) {
    setItems(prev => prev.map((item, i) =>
      i === idx ? {
        ...item,
        checked: !item.checked,
        checkedBy: !item.checked ? (user?.displayName || "Unknown") : "",
        checkedAt: !item.checked ? new Date().toISOString() : "",
      } : item
    ));
  }

  function handlePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = ev => {
        setPhotos(prev => [...prev, ev.target?.result as string]);
      };
      reader.readAsDataURL(file);
    });
  }

  function handlePrint() {
    const win = window.open("", "_blank", "width=800,height=600");
    if (!win) return;
    win.document.write(`
      <html><head><title>Intake Checklist — ${vehicle.year} ${vehicle.make} ${vehicle.model}</title>
      <style>body{font-family:sans-serif;padding:24px;color:#111}h1{font-size:20px;margin-bottom:4px}p{margin:2px 0;color:#555}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{text-align:left;padding:8px 12px;border-bottom:1px solid #ddd}th{background:#f5f5f5;font-weight:600}tr.checked td{color:#333}.check{color:green;font-weight:bold}.uncheck{color:#aaa}</style>
      </head><body>
      <h1>Vehicle Intake Checklist</h1>
      <p><strong>${vehicle.year || ""} ${vehicle.make || ""} ${vehicle.model || ""} ${vehicle.trim || ""}</strong></p>
      <p>VIN: ${vehicle.vin} &nbsp;|&nbsp; Stock: ${vehicle.stockNumber || "—"} &nbsp;|&nbsp; Zone: ${vehicle.zone}</p>
      <p>Generated: ${new Date().toLocaleString()}</p>
      <table><thead><tr><th>#</th><th>Item</th><th>Status</th><th>Checked By</th><th>Date</th></tr></thead><tbody>
      ${items.map((item, i) => `<tr class="${item.checked ? "checked" : ""}"><td>${i + 1}</td><td>${item.label}</td><td class="${item.checked ? "check" : "uncheck"}">${item.checked ? "✓ Complete" : "Pending"}</td><td>${item.checkedBy || "—"}</td><td>${item.checkedAt ? new Date(item.checkedAt).toLocaleDateString() : "—"}</td></tr>`).join("")}
      </tbody></table>
      ${photos.length > 0 ? `<h2 style="margin-top:24px">Photos (${photos.length})</h2><div style="display:flex;flex-wrap:wrap;gap:8px">${photos.map(p => `<img src="${p}" style="width:200px;height:150px;object-fit:cover;border:1px solid #ddd" />`).join("")}</div>` : ""}
      </body></html>
    `);
    win.document.close();
    win.print();
  }

  const allChecked = items.every(i => i.checked);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="bg-[#161624] border-white/10 text-white max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-base font-bold">
            Intake Checklist — {vehicle.year} {vehicle.make} {vehicle.model}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-1 mt-2">
          {items.map((item, idx) => (
            <div key={idx} className={`flex items-start gap-3 p-2.5 rounded-lg border ${item.checked ? "bg-emerald-500/5 border-emerald-500/20" : "bg-white/3 border-white/5"}`}>
              <button
                data-testid={`intake-check-${idx}`}
                onClick={() => toggleItem(idx)}
                className={`w-5 h-5 mt-0.5 rounded flex-shrink-0 flex items-center justify-center border-2 transition-all ${item.checked ? "bg-emerald-500 border-emerald-500" : "border-zinc-600 hover:border-amber-400"}`}
              >
                {item.checked && <Check size={10} className="text-black" strokeWidth={3} />}
              </button>
              <div className="flex-1 min-w-0">
                <div className={`text-xs font-body ${item.checked ? "text-emerald-300 line-through" : "text-white"}`}>{item.label}</div>
                {item.checked && item.checkedBy && (
                  <div className="text-[10px] text-zinc-500 font-body mt-0.5">{item.checkedBy} · {item.checkedAt ? new Date(item.checkedAt).toLocaleDateString() : ""}</div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Photo Upload */}
        <div className="mt-4">
          <div className="flex items-center justify-between mb-2">
            <label className="text-xs font-semibold text-zinc-400 font-body uppercase tracking-wider">Photos ({photos.length})</label>
            <button
              data-testid="button-upload-photo"
              onClick={() => fileRef.current?.click()}
              className="flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300 font-body"
            >
              <Camera size={12} /> Add Photos
            </button>
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={handlePhoto} />
          {photos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {photos.map((p, i) => (
                <div key={i} className="relative w-20 h-16 rounded overflow-hidden border border-white/10">
                  <img src={p} alt={`Photo ${i + 1}`} className="w-full h-full object-cover" />
                  <button
                    onClick={() => setPhotos(prev => prev.filter((_, idx) => idx !== i))}
                    className="absolute top-0.5 right-0.5 w-4 h-4 bg-black/70 rounded-full flex items-center justify-center text-white hover:bg-red-600"
                  >
                    <X size={8} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {allChecked && (
          <div className="mt-3 p-2.5 bg-emerald-500/10 border border-emerald-500/20 rounded-lg text-xs text-emerald-400 font-body font-semibold text-center">
            All checklist items complete
          </div>
        )}

        <DialogFooter className="mt-4 flex gap-2">
          <Button variant="outline" size="sm" onClick={handlePrint} className="border-white/10 text-zinc-400 hover:text-white text-xs font-body" data-testid="button-print-checklist">
            <Printer size={12} className="mr-1.5" /> Print Report
          </Button>
          <Button size="sm" onClick={() => saveMutation.mutate({ intakeChecklist: JSON.stringify(items), intakePhotos: JSON.stringify(photos) })}
            disabled={saveMutation.isPending}
            className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold" data-testid="button-save-checklist">
            {saveMutation.isPending ? "Saving..." : "Save Checklist"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Add/Edit Vehicle Dialog ───────────────────────────────────────────────────
function VehicleDialog({ vehicle, customers, onClose }: { vehicle?: Vehicle | null; customers: Customer[]; onClose: () => void }) {
  const { toast } = useToast();
  const isEdit = !!vehicle;

  const [form, setForm] = useState({
    vin: vehicle?.vin || "",
    year: vehicle?.year || "",
    make: vehicle?.make || "",
    model: vehicle?.model || "",
    trim: vehicle?.trim || "",
    color: vehicle?.color || "",
    mileage: vehicle?.mileage?.toString() || "0",
    stockNumber: vehicle?.stockNumber || "",
    zone: vehicle?.zone || "dealership",
    status: vehicle?.status || "intake",
    condition: vehicle?.condition || "",
    purchasePrice: vehicle?.purchasePrice?.toString() || "0",
    listPrice: vehicle?.listPrice?.toString() || "0",
    customerId: vehicle?.customerId?.toString() || "",
    notes: vehicle?.notes || "",
  });

  const [decoding, setDecoding] = useState(false);

  const createMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/vehicles", data).then(r => r.json()),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/vehicles"] }); toast({ title: "Vehicle added" }); onClose(); },
  });
  const updateMutation = useMutation({
    mutationFn: (data: any) => apiRequest("PATCH", `/api/vehicles/${vehicle!.id}`, data).then(r => r.json()),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/vehicles"] }); toast({ title: "Vehicle updated" }); onClose(); },
  });

  async function decodeVin() {
    const cleaned = form.vin.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (cleaned.length !== 17) { toast({ title: "Invalid VIN", description: "Must be 17 characters", variant: "destructive" }); return; }
    setDecoding(true);
    try {
      const res = await apiRequest("GET", `/api/vin/decode/${cleaned}`);
      const data = await res.json();
      if (data.make) setForm(f => ({ ...f, vin: cleaned, year: data.year || f.year, make: data.make || f.make, model: data.model || f.model, trim: data.trim || f.trim }));
      toast({ title: "VIN decoded", description: `${data.year} ${data.make} ${data.model}` });
    } catch { toast({ title: "Decode failed", variant: "destructive" }); }
    setDecoding(false);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const payload = {
      ...form,
      mileage: parseFloat(form.mileage) || 0,
      purchasePrice: parseFloat(form.purchasePrice) || 0,
      listPrice: parseFloat(form.listPrice) || 0,
      customerId: form.customerId ? parseInt(form.customerId) : null,
    };
    if (isEdit) updateMutation.mutate(payload);
    else createMutation.mutate(payload);
  }

  const pending = createMutation.isPending || updateMutation.isPending;

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="bg-[#161624] border-white/10 text-white max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-base font-bold">{isEdit ? "Edit Vehicle" : "Add Vehicle"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4 mt-2">
          {/* VIN */}
          <div className="flex gap-2">
            <div className="flex-1">
              <Label className="text-xs text-zinc-400 font-body">VIN *</Label>
              <Input value={form.vin} onChange={e => setForm(f => ({ ...f, vin: e.target.value.toUpperCase() }))}
                className="bg-white/5 border-white/10 text-white font-mono text-xs mt-1 font-body" placeholder="17-character VIN" data-testid="input-vin" />
            </div>
            <div className="flex items-end">
              <Button type="button" variant="outline" size="sm" onClick={decodeVin} disabled={decoding}
                className="border-amber-500/30 text-amber-400 hover:bg-amber-500/10 text-xs font-body" data-testid="button-decode-vin">
                {decoding ? "..." : "Decode"}
              </Button>
            </div>
          </div>

          {/* Year / Make / Model / Trim */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Year</Label>
              <Input value={form.year} onChange={e => setForm(f => ({ ...f, year: e.target.value }))} className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body" data-testid="input-year" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Make</Label>
              <Input value={form.make} onChange={e => setForm(f => ({ ...f, make: e.target.value }))} className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body" data-testid="input-make" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Model</Label>
              <Input value={form.model} onChange={e => setForm(f => ({ ...f, model: e.target.value }))} className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body" data-testid="input-model" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Trim</Label>
              <Input value={form.trim} onChange={e => setForm(f => ({ ...f, trim: e.target.value }))} className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body" data-testid="input-trim" />
            </div>
          </div>

          {/* Color / Mileage / Stock # */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Color</Label>
              <Input value={form.color} onChange={e => setForm(f => ({ ...f, color: e.target.value }))} className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body" data-testid="input-color" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Mileage</Label>
              <Input type="number" value={form.mileage} onChange={e => setForm(f => ({ ...f, mileage: e.target.value }))} className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body" data-testid="input-mileage" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Stock #</Label>
              <Input value={form.stockNumber} onChange={e => setForm(f => ({ ...f, stockNumber: e.target.value }))} className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body" data-testid="input-stock-number" />
            </div>
          </div>

          {/* Zone / Status */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Zone</Label>
              <Select value={form.zone} onValueChange={v => setForm(f => ({ ...f, zone: v }))}>
                <SelectTrigger className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body h-9" data-testid="select-zone">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#161624] border-white/10">
                  {ZONES.map(z => <SelectItem key={z.value} value={z.value} className="text-white text-xs font-body">{z.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">Status</Label>
              <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                <SelectTrigger className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body h-9" data-testid="select-status">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#161624] border-white/10">
                  {STATUSES.map(s => <SelectItem key={s.value} value={s.value} className="text-white text-xs font-body">{s.label}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Purchase Price / List Price */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-zinc-400 font-body">Purchase Price</Label>
              <Input type="number" value={form.purchasePrice} onChange={e => setForm(f => ({ ...f, purchasePrice: e.target.value }))} className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body" data-testid="input-purchase-price" />
            </div>
            <div>
              <Label className="text-xs text-zinc-400 font-body">List Price</Label>
              <Input type="number" value={form.listPrice} onChange={e => setForm(f => ({ ...f, listPrice: e.target.value }))} className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body" data-testid="input-list-price" />
            </div>
          </div>

          {/* Customer (for Sames) */}
          <div>
            <Label className="text-xs text-zinc-400 font-body">Customer (optional — for Sames/fleet)</Label>
            <Select value={form.customerId || "none"} onValueChange={v => setForm(f => ({ ...f, customerId: v === "none" ? "" : v }))}>
              <SelectTrigger className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body h-9" data-testid="select-customer">
                <SelectValue placeholder="No customer" />
              </SelectTrigger>
              <SelectContent className="bg-[#161624] border-white/10">
                <SelectItem value="none" className="text-zinc-400 text-xs font-body">No customer</SelectItem>
                {customers.map(c => <SelectItem key={c.id} value={c.id.toString()} className="text-white text-xs font-body">{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          {/* Notes */}
          <div>
            <Label className="text-xs text-zinc-400 font-body">Notes</Label>
            <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} className="bg-white/5 border-white/10 text-white text-xs mt-1 font-body resize-none" data-testid="textarea-vehicle-notes" />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" size="sm" onClick={onClose} className="border-white/10 text-zinc-400 text-xs font-body">Cancel</Button>
            <Button type="submit" size="sm" disabled={pending} className="bg-amber-500 text-black hover:bg-amber-400 text-xs font-body font-semibold" data-testid="button-save-vehicle">
              {pending ? "Saving..." : isEdit ? "Update Vehicle" : "Add Vehicle"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ── Vehicle Card ──────────────────────────────────────────────────────────────
function VehicleCard({ vehicle, customers, onEdit, onDelete, onChecklist, onNotes }: {
  vehicle: Vehicle; customers: Customer[];
  onEdit: () => void; onDelete: () => void; onChecklist: () => void; onNotes: () => void;
}) {
  const customer = customers.find(c => c.id === vehicle.customerId);
  return (
    <div className="bg-[#161624] border border-white/8 rounded-xl p-4 hover:border-white/15 transition-all" data-testid={`vehicle-card-${vehicle.id}`}>
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0">
          <div className="text-sm font-bold font-display text-white truncate">
            {vehicle.year} {vehicle.make} {vehicle.model} {vehicle.trim}
          </div>
          <div className="text-[10px] text-zinc-500 font-mono mt-0.5">
            {vehicle.vin} {vehicle.stockNumber && <span className="ml-1 text-zinc-400">#{vehicle.stockNumber}</span>}
          </div>
        </div>
        <div className="flex gap-1 flex-shrink-0">
          <button onClick={onEdit} className="p-1 text-zinc-500 hover:text-amber-400 transition-colors" data-testid={`button-edit-vehicle-${vehicle.id}`}><Edit2 size={12} /></button>
          <button onClick={onDelete} className="p-1 text-zinc-500 hover:text-red-400 transition-colors" data-testid={`button-delete-vehicle-${vehicle.id}`}><Trash2 size={12} /></button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 mb-3">
        <ZoneBadge zone={vehicle.zone} />
        <StatusBadge status={vehicle.status} />
      </div>

      <div className="grid grid-cols-2 gap-x-3 gap-y-1 mb-3">
        {vehicle.color && (
          <div className="text-[10px] font-body text-zinc-500">Color: <span className="text-zinc-300">{vehicle.color}</span></div>
        )}
        {vehicle.mileage != null && vehicle.mileage > 0 && (
          <div className="text-[10px] font-body text-zinc-500">Miles: <span className="text-zinc-300">{vehicle.mileage.toLocaleString()}</span></div>
        )}
        {vehicle.purchasePrice != null && vehicle.purchasePrice > 0 && (
          <div className="text-[10px] font-body text-zinc-500">Cost: <span className="text-amber-400">{fmt(vehicle.purchasePrice)}</span></div>
        )}
        {vehicle.listPrice != null && vehicle.listPrice > 0 && (
          <div className="text-[10px] font-body text-zinc-500">List: <span className="text-emerald-400">{fmt(vehicle.listPrice)}</span></div>
        )}
        {customer && (
          <div className="text-[10px] font-body text-zinc-500 col-span-2">Customer: <span className="text-zinc-300">{customer.name}</span></div>
        )}
      </div>

      <div className="flex gap-2 border-t border-white/5 pt-3">
        <button onClick={onChecklist} className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-white/4 hover:bg-white/8 text-[10px] font-body text-zinc-400 hover:text-white transition-all" data-testid={`button-checklist-${vehicle.id}`}>
          <ClipboardList size={11} /> Intake Checklist
        </button>
        <button onClick={onNotes} className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-white/4 hover:bg-white/8 text-[10px] font-body text-zinc-400 hover:text-white transition-all" data-testid={`button-notes-${vehicle.id}`}>
          <MessageSquare size={11} /> Notes
        </button>
      </div>
    </div>
  );
}

// ── Notes Dialog ──────────────────────────────────────────────────────────────
function VehicleNotesDialog({ vehicle, onClose }: { vehicle: Vehicle; onClose: () => void }) {
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="bg-[#161624] border-white/10 text-white max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-base font-bold">
            Notes — {vehicle.year} {vehicle.make} {vehicle.model}
          </DialogTitle>
        </DialogHeader>
        <NotesPanel entityType="vehicle" entityId={vehicle.id} />
      </DialogContent>
    </Dialog>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────
export default function Vehicles() {
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [zoneFilter, setZoneFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showAdd, setShowAdd] = useState(false);
  const [editVehicle, setEditVehicle] = useState<Vehicle | null>(null);
  const [checklistVehicle, setChecklistVehicle] = useState<Vehicle | null>(null);
  const [notesVehicle, setNotesVehicle] = useState<Vehicle | null>(null);

  const { data: vehicleList = [], isLoading } = useQuery<Vehicle[]>({
    queryKey: ["/api/vehicles"],
    queryFn: () => apiRequest("GET", "/api/vehicles").then(r => r.json()),
  });
  const { data: customers = [] } = useQuery<Customer[]>({
    queryKey: ["/api/customers"],
    queryFn: () => apiRequest("GET", "/api/customers").then(r => r.json()),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/vehicles/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["/api/vehicles"] }); toast({ title: "Vehicle removed" }); },
  });

  const filtered = vehicleList.filter(v => {
    const matchZone = zoneFilter === "all" || v.zone === zoneFilter;
    const matchStatus = statusFilter === "all" || v.status === statusFilter;
    const q = search.toLowerCase();
    const matchSearch = !search || [v.vin, v.make, v.model, v.year, v.stockNumber || "", v.color || ""]
      .some(s => (s || "").toLowerCase().includes(q));
    return matchZone && matchStatus && matchSearch;
  });

  const zoneCounts = ZONES.reduce((acc, z) => {
    acc[z.value] = vehicleList.filter(v => v.zone === z.value).length;
    return acc;
  }, {} as Record<string, number>);

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-display font-bold text-white">Vehicle Lot</h1>
          <p className="text-xs text-zinc-500 font-body mt-0.5">Track all vehicles by zone, status, and condition</p>
        </div>
        <Button size="sm" onClick={() => setShowAdd(true)}
          className="bg-amber-500 text-black hover:bg-amber-400 font-body text-xs font-semibold" data-testid="button-add-vehicle">
          <Plus size={14} className="mr-1.5" /> Add Vehicle
        </Button>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-5 gap-3">
        <div className="kpi-card">
          <div className="text-xs text-zinc-500 font-body">Total Vehicles</div>
          <div className="text-2xl font-bold font-display text-white mt-1">{vehicleList.length}</div>
        </div>
        {ZONES.map(z => (
          <div key={z.value} className="kpi-card">
            <div className="text-xs text-zinc-500 font-body">{z.label}</div>
            <div className="text-xl font-bold font-display text-white mt-1">{zoneCounts[z.value] || 0}</div>
          </div>
        ))}
      </div>

      {/* Zone tabs */}
      <div className="flex gap-1 border-b border-white/8">
        <button
          data-testid="tab-zone-all"
          onClick={() => setZoneFilter("all")}
          className={`px-3 py-2 text-xs font-body font-semibold transition-colors border-b-2 -mb-px ${zoneFilter === "all" ? "border-amber-400 text-amber-400" : "border-transparent text-zinc-500 hover:text-zinc-300"}`}>
          All ({vehicleList.length})
        </button>
        {ZONES.map(z => (
          <button key={z.value} data-testid={`tab-zone-${z.value}`}
            onClick={() => setZoneFilter(z.value)}
            className={`px-3 py-2 text-xs font-body font-semibold transition-colors border-b-2 -mb-px ${zoneFilter === z.value ? "border-amber-400 text-amber-400" : "border-transparent text-zinc-500 hover:text-zinc-300"}`}>
            {z.label} ({zoneCounts[z.value] || 0})
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-3">
        <div className="relative flex-1 max-w-xs">
          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search VIN, make, model..."
            className="pl-8 bg-white/5 border-white/10 text-white text-xs font-body h-9" data-testid="input-search-vehicles" />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40 bg-white/5 border-white/10 text-white text-xs font-body h-9" data-testid="select-status-filter">
            <SelectValue placeholder="All statuses" />
          </SelectTrigger>
          <SelectContent className="bg-[#161624] border-white/10">
            <SelectItem value="all" className="text-zinc-400 text-xs font-body">All Statuses</SelectItem>
            {STATUSES.map(s => <SelectItem key={s.value} value={s.value} className="text-white text-xs font-body">{s.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Vehicle Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {[...Array(6)].map((_, i) => <div key={i} className="h-48 rounded-xl bg-white/3 animate-pulse" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <Truck size={32} className="text-zinc-700 mb-3" />
          <div className="text-sm font-body text-zinc-500">
            {vehicleList.length === 0 ? "No vehicles yet. Add the first one." : "No vehicles match your filters."}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map(v => (
            <VehicleCard
              key={v.id}
              vehicle={v}
              customers={customers}
              onEdit={() => setEditVehicle(v)}
              onDelete={() => { if (confirm("Delete this vehicle?")) deleteMutation.mutate(v.id); }}
              onChecklist={() => setChecklistVehicle(v)}
              onNotes={() => setNotesVehicle(v)}
            />
          ))}
        </div>
      )}

      {/* Dialogs */}
      {showAdd && <VehicleDialog customers={customers} onClose={() => setShowAdd(false)} />}
      {editVehicle && <VehicleDialog vehicle={editVehicle} customers={customers} onClose={() => setEditVehicle(null)} />}
      {checklistVehicle && <IntakeChecklistDialog vehicle={checklistVehicle} onClose={() => setChecklistVehicle(null)} />}
      {notesVehicle && <VehicleNotesDialog vehicle={notesVehicle} onClose={() => setNotesVehicle(null)} />}
    </div>
  );
}
