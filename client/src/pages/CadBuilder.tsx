import { useState, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  img_tahoe, img_suburban, img_blazer, img_silverado,
  img_durango, img_f150, img_piu, img_f350,
} from "@/lib/vehicleImages";
import { printDocument, downloadDocument } from "@/lib/pdfExport";
import { PenTool, Trash2, Printer, Download, Save, X, ZoomIn, ZoomOut, RotateCcw, FileJson } from "lucide-react";
import type { Customer, Quote } from "@shared/schema";

// ── Types ──────────────────────────────────────────────────────────────────────
type VehicleKey = "tahoe" | "suburban" | "blazer" | "silverado" | "durango" | "f150" | "piu" | "f350";
type LightColor = "red" | "blue" | "white" | "amber";
type LightSize  = "sm" | "md" | "lg";
type LightOrient = "h" | "v"; // horizontal | vertical

// Equipment categories
type EquipCategory =
  | "lightbar" | "spotlight" | "grille_light" | "dash_light"
  | "speaker" | "antenna" | "push_bumper" | "running_board"
  | "rear_light" | "beacon" | "camera" | "strobe";

interface PlacedItem {
  id: string;
  category: EquipCategory;
  color: LightColor;
  size: LightSize;
  orient: LightOrient;
  x: number; // % of canvas
  y: number;
  vehicleKey: VehicleKey;
}

// ── Color Map ──────────────────────────────────────────────────────────────────
const COLOR_FILL: Record<LightColor, string> = {
  red:   "#EF4444",
  blue:  "#3B82F6",
  white: "#FFFFFF",
  amber: "#F59E0B",
};
const COLOR_STROKE: Record<LightColor, string> = {
  red:   "#7F1D1D",
  blue:  "#1E3A8A",
  white: "#000000",
  amber: "#78350F",
};

// ── Size Map ───────────────────────────────────────────────────────────────────
const SIZE_DIM: Record<LightSize, { w: number; h: number; r: number }> = {
  sm: { w: 14, h: 6,  r: 2 },
  md: { w: 22, h: 8,  r: 3 },
  lg: { w: 32, h: 11, r: 4 },
};

// ── Equipment Shape Renderer ───────────────────────────────────────────────────
function LightShape({
  category, color, size, orient,
}: {
  category: EquipCategory;
  color: LightColor;
  size: LightSize;
  orient: LightOrient;
}) {
  const fill   = COLOR_FILL[color];
  const stroke = COLOR_STROKE[color];
  const dim    = SIZE_DIM[size];

  // For vertical orientation swap w/h
  const W = orient === "h" ? dim.w : dim.h;
  const H = orient === "h" ? dim.h : dim.w;

  if (category === "spotlight" || category === "beacon") {
    const r = dim.h;
    return (
      <svg width={r * 2} height={r * 2} viewBox={`0 0 ${r * 2} ${r * 2}`}>
        <circle cx={r} cy={r} r={r - 1} fill={fill} stroke={stroke} strokeWidth="1.5" />
        {category === "beacon" && (
          <circle cx={r} cy={r} r={r * 0.4} fill={stroke} opacity="0.5" />
        )}
      </svg>
    );
  }

  if (category === "antenna") {
    return (
      <svg width={6} height={orient === "v" ? 4 : 20} viewBox={`0 0 6 ${orient === "v" ? 4 : 20}`}>
        {orient === "v"
          ? <line x1="0" y1="2" x2="6" y2="2" stroke={fill} strokeWidth="2.5" />
          : <line x1="3" y1="1" x2="3" y2="19" stroke={fill} strokeWidth="2.5" />
        }
        <circle cx={orient === "v" ? 0 : 3} cy={orient === "v" ? 2 : 1} r="1.5" fill={fill} />
      </svg>
    );
  }

  if (category === "speaker") {
    const r2 = dim.h + 1;
    return (
      <svg width={r2 * 2} height={r2 * 2} viewBox={`0 0 ${r2 * 2} ${r2 * 2}`}>
        <circle cx={r2} cy={r2} r={r2 - 1} fill={fill} stroke={stroke} strokeWidth="1.5" />
        <line x1={r2} y1="3" x2={r2} y2={r2 * 2 - 3} stroke={stroke} strokeWidth="1" />
        <line x1="3" y1={r2} x2={r2 * 2 - 3} y2={r2} stroke={stroke} strokeWidth="1" />
      </svg>
    );
  }

  // Default: rounded rect (lightbar, grille_light, dash_light, push_bumper, running_board, rear_light, camera, strobe)
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
      <rect x="1" y="1" width={W - 2} height={H - 2} rx={dim.r} fill={fill} stroke={stroke} strokeWidth="1.5" />
      {/* Strobe: add divider lines */}
      {category === "strobe" && (
        <>
          <line x1={Math.round(W / 3)} y1="1" x2={Math.round(W / 3)} y2={H - 1} stroke={stroke} strokeWidth="0.8" />
          <line x1={Math.round((W * 2) / 3)} y1="1" x2={Math.round((W * 2) / 3)} y2={H - 1} stroke={stroke} strokeWidth="0.8" />
        </>
      )}
      {/* Grille/dash lights: inner highlight */}
      {(category === "grille_light" || category === "dash_light") && (
        <rect x={3} y={2} width={W - 6} height={H - 4} rx={1} fill={stroke} opacity="0.2" />
      )}
    </svg>
  );
}

// ── Palette Config ─────────────────────────────────────────────────────────────
const PALETTE_CATEGORIES: {
  category: EquipCategory;
  label: string;
  defaultOrient: LightOrient;
  hasOrient: boolean;
  colors: LightColor[];
}[] = [
  { category: "lightbar",      label: "Lightbar",       defaultOrient: "h", hasOrient: true,  colors: ["red","blue","white","amber"] },
  { category: "strobe",        label: "Strobe",         defaultOrient: "h", hasOrient: true,  colors: ["red","blue","white","amber"] },
  { category: "grille_light",  label: "Grille Light",   defaultOrient: "h", hasOrient: true,  colors: ["red","blue","white","amber"] },
  { category: "dash_light",    label: "Dash Light",     defaultOrient: "h", hasOrient: true,  colors: ["red","blue","white","amber"] },
  { category: "rear_light",    label: "Rear Light",     defaultOrient: "h", hasOrient: true,  colors: ["red","blue","white","amber"] },
  { category: "spotlight",     label: "Spotlight",      defaultOrient: "h", hasOrient: false, colors: ["white","amber"] },
  { category: "beacon",        label: "Beacon",         defaultOrient: "h", hasOrient: false, colors: ["red","blue","amber"] },
  { category: "speaker",       label: "Speaker/Siren",  defaultOrient: "h", hasOrient: false, colors: ["white","amber"] },
  { category: "antenna",       label: "Antenna",        defaultOrient: "v", hasOrient: true,  colors: ["white","amber"] },
  { category: "push_bumper",   label: "Push Bumper",    defaultOrient: "h", hasOrient: false, colors: ["white","amber"] },
  { category: "running_board", label: "Running Board",  defaultOrient: "h", hasOrient: true,  colors: ["white","amber"] },
  { category: "camera",        label: "Camera",         defaultOrient: "h", hasOrient: true,  colors: ["white","amber"] },
];

const COLOR_LABELS: Record<LightColor, string> = {
  red: "R", blue: "B", white: "W", amber: "A",
};
const SIZE_LABELS: Record<LightSize, string> = {
  sm: "S", md: "M", lg: "L",
};

// ── Vehicle Config ─────────────────────────────────────────────────────────────
const VEHICLES: { key: VehicleKey; label: string; image: string }[] = [
  { key: "tahoe",     label: "Chevy Tahoe",         image: img_tahoe },
  { key: "suburban",  label: "Chevy Suburban",      image: img_suburban },
  { key: "blazer",    label: "Chevy Blazer",        image: img_blazer },
  { key: "silverado", label: "Chevy Silverado",     image: img_silverado },
  { key: "durango",   label: "Dodge Durango",       image: img_durango },
  { key: "f150",      label: "Ford F-150",          image: img_f150 },
  { key: "piu",       label: "Ford PIU (Explorer)", image: img_piu },
  { key: "f350",      label: "Ford F-350",          image: img_f350 },
];

// ── Placed Badge ───────────────────────────────────────────────────────────────
function PlacedBadge({
  item, selected, onMouseDown,
}: {
  item: PlacedItem;
  selected: boolean;
  onMouseDown: (e: React.MouseEvent) => void;
}) {
  return (
    <div
      className={`absolute cursor-grab active:cursor-grabbing select-none transition-all ${
        selected ? "ring-2 ring-amber-400 ring-offset-1 rounded-sm" : ""
      }`}
      style={{
        left: `${item.x}%`,
        top:  `${item.y}%`,
        transform: "translate(-50%, -50%)",
        zIndex: selected ? 20 : 10,
        filter: selected ? "drop-shadow(0 0 4px rgba(245,158,11,0.8))" : "drop-shadow(0 1px 2px rgba(0,0,0,0.5))",
      }}
      onMouseDown={onMouseDown}
      data-testid={`placed-${item.id}`}
    >
      <LightShape
        category={item.category}
        color={item.color}
        size={item.size}
        orient={item.orient}
      />
    </div>
  );
}

// ── Canvas ─────────────────────────────────────────────────────────────────────
function BlueprintCanvas({
  items, vehicleKey, imageUrl, zoom, onZoomChange, onMove, onSelect, selectedId,
}: {
  items: PlacedItem[];
  vehicleKey: VehicleKey;
  imageUrl: string;
  zoom: number;
  onZoomChange: (z: number) => void;
  onMove: (id: string, x: number, y: number) => void;
  onSelect: (id: string | null) => void;
  selectedId: string | null;
}) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragging  = useRef<{ id: string; sx: number; sy: number; ox: number; oy: number } | null>(null);
  const vehicleItems = items.filter(i => i.vehicleKey === vehicleKey);

  function startDrag(e: React.MouseEvent, id: string) {
    e.stopPropagation(); e.preventDefault();
    onSelect(id);
    const item = items.find(i => i.id === id)!;
    dragging.current = { id, sx: e.clientX, sy: e.clientY, ox: item.x, oy: item.y };
  }

  function onMouseMove(e: React.MouseEvent) {
    if (!dragging.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const nx = Math.max(1, Math.min(99, dragging.current.ox + ((e.clientX - dragging.current.sx) / rect.width) * 100));
    const ny = Math.max(1, Math.min(99, dragging.current.oy + ((e.clientY - dragging.current.sy) / rect.height) * 100));
    onMove(dragging.current.id, nx, ny);
  }

  return (
    <div className="flex flex-col gap-2">
      {/* Zoom bar */}
      <div className="flex items-center gap-1.5">
        <button onClick={() => onZoomChange(Math.max(0.4, zoom - 0.15))} className="p-1 rounded bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-colors" data-testid="btn-zoom-out"><ZoomOut size={13} /></button>
        <span className="text-[10px] text-zinc-500 font-body w-9 text-center">{Math.round(zoom * 100)}%</span>
        <button onClick={() => onZoomChange(Math.min(2.5, zoom + 0.15))} className="p-1 rounded bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-colors" data-testid="btn-zoom-in"><ZoomIn size={13} /></button>
        <button onClick={() => onZoomChange(1)} className="p-1 rounded bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white transition-colors" data-testid="btn-zoom-reset"><RotateCcw size={11} /></button>
        <span className="text-[10px] text-zinc-600 font-body ml-2 italic">Click palette to add · Drag to position · Click item to select</span>
      </div>

      {/* Canvas scroll wrapper */}
      <div className="overflow-auto rounded-xl border border-white/10" style={{ maxHeight: "calc(100vh - 270px)" }}>
        <div
          ref={canvasRef}
          className="relative select-none"
          style={{ width: `${Math.round(860 * zoom)}px`, height: `${Math.round(580 * zoom)}px`, background: "#fff", borderRadius: 8 }}
          onMouseMove={onMouseMove}
          onMouseUp={() => { dragging.current = null; }}
          onMouseLeave={() => { dragging.current = null; }}
          onClick={() => onSelect(null)}
          data-testid="canvas-blueprint"
        >
          <img
            src={imageUrl}
            alt="Vehicle blueprint"
            className="absolute inset-0 w-full h-full pointer-events-none"
            style={{ objectFit: "contain" }}
            draggable={false}
          />
          {vehicleItems.map(item => (
            <PlacedBadge
              key={item.id}
              item={item}
              selected={selectedId === item.id}
              onMouseDown={e => startDrag(e, item.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Upfit Export HTML builder ──────────────────────────────────────────────────
function buildUpfitBodyHtml(placedItems: PlacedItem[], selectedVehicleLabel: string, vehicleImageUrl: string): string {
  const tableRows = placedItems.map(item => `
    <tr>
      <td>${item.category.replace(/_/g, " ")}</td>
      <td style="text-transform:capitalize">${item.color}</td>
      <td>${item.size.toUpperCase()}</td>
      <td>${item.orient === "h" ? "Horizontal" : "Vertical"}</td>
      <td>${Math.round(item.x)}% × ${Math.round(item.y)}%</td>
    </tr>
  `).join("");

  return `
    <div style="text-align:center;margin-bottom:16pt;border:1pt solid #ddd;padding:8pt;border-radius:4pt;background:#fafafa;">
      <img src="${vehicleImageUrl}" alt="${selectedVehicleLabel}" style="max-width:100%;max-height:280pt;object-fit:contain;" />
      <div style="font-size:9pt;color:#888;margin-top:6pt;">${selectedVehicleLabel} — Blueprint Diagram</div>
    </div>
    <h2>Light Placement Summary</h2>
    <p><strong>Vehicle:</strong> ${selectedVehicleLabel} &nbsp;&nbsp; <strong>Total Items:</strong> ${placedItems.length}</p>
    <table>
      <thead><tr><th>Category</th><th>Color</th><th>Size</th><th>Orientation</th><th>Position</th></tr></thead>
      <tbody>${tableRows || "<tr><td colspan=\"5\" style=\"text-align:center;color:#999;\">No items placed</td></tr>"}</tbody>
    </table>
  `;
}

// ── Config Ref Generator ───────────────────────────────────────────────────────
function makeConfigRef(): string {
  const now = new Date();
  const datePart = now.toISOString().slice(0, 10).replace(/-/g, "");
  const msPart = String(now.getTime()).slice(-4);
  return `UP-${datePart}-${msPart}`;
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function CadBuilder() {
  const { toast } = useToast();

  // Active vehicle
  const [vehicleKey, setVehicleKey] = useState<VehicleKey>("tahoe");
  const currentVehicle = VEHICLES.find(v => v.key === vehicleKey)!;

  // Placed items
  const [items, setItems]       = useState<PlacedItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Palette selection state
  const [activeColor, setActiveColor]   = useState<LightColor>("blue");
  const [activeSize, setActiveSize]     = useState<LightSize>("md");
  const [activeOrient, setActiveOrient] = useState<LightOrient>("h");

  // Zoom
  const [zoom, setZoom] = useState(1);

  // Export dialog (legacy print)
  const [showExport, setShowExport]       = useState(false);
  const [customerName, setCustomerName]   = useState("");
  const [exportNotes, setExportNotes]     = useState("");
  const [selectedCustId, setSelectedCustId] = useState("");

  // Save Config dialog
  const [showSaveConfig, setShowSaveConfig] = useState(false);
  const [saveQuoteId, setSaveQuoteId]       = useState("");

  const { data: customers = [] } = useQuery<Customer[]>({
    queryKey: ["/api/customers"],
    queryFn: () => apiRequest("GET", "/api/customers").then(r => r.json()),
    enabled: showExport,
  });

  const { data: quotes = [] } = useQuery<Quote[]>({
    queryKey: ["/api/quotes"],
    queryFn: () => apiRequest("GET", "/api/quotes").then(r => r.json()),
    enabled: showSaveConfig,
  });

  const saveConfigMutation = useMutation({
    mutationFn: (quoteId: string) =>
      apiRequest("PATCH", `/api/quotes/${quoteId}`, {
        upfitConfig: JSON.stringify({ vehicle: vehicleKey, vehicleLabel: currentVehicle.label, items: vehicleItems }),
      }).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/quotes"] });
      setShowSaveConfig(false);
      setSaveQuoteId("");
      toast({ title: "Config saved", description: "Upfit configuration saved to quote." });
    },
    onError: () => {
      toast({ title: "Save failed", description: "Could not save configuration to quote.", variant: "destructive" });
    },
  });

  const vehicleItems = items.filter(i => i.vehicleKey === vehicleKey);

  function addItem(category: EquipCategory, forceOrient?: LightOrient) {
    const catCfg = PALETTE_CATEGORIES.find(c => c.category === category)!;
    const orient = catCfg.hasOrient ? (forceOrient ?? activeOrient) : catCfg.defaultOrient;
    const id = `${category}-${Date.now()}`;
    setItems(prev => [...prev, {
      id, category, color: activeColor, size: activeSize, orient,
      x: 20 + Math.random() * 60,
      y: 20 + Math.random() * 60,
      vehicleKey,
    }]);
    toast({ title: "Added", description: "Drag to position on the diagram" });
  }

  function moveItem(id: string, x: number, y: number) {
    setItems(prev => prev.map(i => i.id === id ? { ...i, x, y } : i));
  }

  function deleteSelected() {
    if (!selectedId) return;
    setItems(prev => prev.filter(i => i.id !== selectedId));
    setSelectedId(null);
  }

  function clearVehicle() {
    setItems(prev => prev.filter(i => i.vehicleKey !== vehicleKey));
    setSelectedId(null);
  }

  // ── Branded Print ──────────────────────────────────────────────────────────
  function handleBrandedPrint() {
    const configRef = makeConfigRef();
    const dateStr = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
    printDocument({
      title: "Upfit Configuration Report",
      subtitle: `Config Ref: ${configRef}`,
      meta: [
        { label: "Vehicle", value: currentVehicle.label },
        { label: "Date Generated", value: dateStr },
        { label: "Config Ref", value: configRef },
        { label: "Total Items", value: String(vehicleItems.length) },
      ],
      bodyHtml: buildUpfitBodyHtml(vehicleItems, currentVehicle.label, currentVehicle.image),
      footer: "Chiefs Pursuit Surplus ERP · Upfit Configuration Report",
      filename: `upfit-${vehicleKey}-${configRef}`,
    });
  }

  // ── Branded Download ───────────────────────────────────────────────────────
  function handleBrandedDownload() {
    const configRef = makeConfigRef();
    const dateStr = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
    downloadDocument({
      title: "Upfit Configuration Report",
      subtitle: `Config Ref: ${configRef}`,
      meta: [
        { label: "Vehicle", value: currentVehicle.label },
        { label: "Date Generated", value: dateStr },
        { label: "Config Ref", value: configRef },
        { label: "Total Items", value: String(vehicleItems.length) },
      ],
      bodyHtml: buildUpfitBodyHtml(vehicleItems, currentVehicle.label, currentVehicle.image),
      footer: "Chiefs Pursuit Surplus ERP · Upfit Configuration Report",
      filename: `upfit-${vehicleKey}-${configRef}`,
    });
  }

  // ── Legacy Print (from export dialog) ─────────────────────────────────────
  function handlePrint() {
    const el = document.getElementById("cad-print-root");
    if (!el) return;
    el.style.display = "block";
    window.print();
    el.style.display = "none";
  }

  // ── Export JSON (developer) ────────────────────────────────────────────────
  function handleExportJson() {
    const payload = {
      vehicle: vehicleKey,
      vehicleLabel: currentVehicle.label,
      items: vehicleItems,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `upfit-${vehicleKey}-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "JSON exported", description: "Configuration saved as JSON file." });
  }

  // Color swatch button
  function ColorBtn({ c }: { c: LightColor }) {
    const active = activeColor === c;
    return (
      <button
        className={`w-5 h-5 rounded-full border-2 transition-all ${active ? "scale-125 border-white" : "border-transparent hover:border-white/40"}`}
        style={{ background: COLOR_FILL[c], boxShadow: c === "white" ? "inset 0 0 0 1px #555" : undefined }}
        onClick={() => setActiveColor(c)}
        title={c}
        data-testid={`color-btn-${c}`}
      />
    );
  }

  return (
    <div className="p-5 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-xl font-display font-bold text-white flex items-center gap-2">
            <PenTool size={18} className="text-amber-400" /> Upfit Builder
          </h1>
          <p className="text-xs text-zinc-500 font-body mt-0.5">
            Select color, size &amp; orientation → click palette to place → drag to position
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {selectedId && (
            <Button size="sm" variant="ghost" className="text-red-400 hover:text-red-300 h-8 text-xs font-body" onClick={deleteSelected} data-testid="btn-delete">
              <Trash2 size={13} className="mr-1" /> Remove
            </Button>
          )}
          <Button size="sm" variant="outline" className="border-white/10 text-zinc-400 h-8 text-xs font-body" onClick={clearVehicle} data-testid="btn-clear">
            Clear Vehicle
          </Button>
          {/* Save Config to Quote */}
          <Button
            size="sm"
            variant="outline"
            className="border-amber-500/40 text-amber-400 hover:bg-amber-500/10 h-8 text-xs font-body"
            onClick={() => setShowSaveConfig(true)}
            data-testid="btn-save-config"
          >
            <Save size={13} className="mr-1.5" /> Save Config
          </Button>
          {/* Export JSON (developer) */}
          <Button
            size="sm"
            variant="outline"
            className="border-white/10 text-zinc-400 hover:text-white h-8 text-xs font-body"
            onClick={handleExportJson}
            data-testid="btn-export-json"
          >
            <FileJson size={13} className="mr-1.5" /> Export JSON
          </Button>
          {/* Print branded doc */}
          <Button
            size="sm"
            className="bg-[#161624] border border-white/10 text-zinc-300 hover:bg-white/10 h-8 text-xs font-body"
            onClick={handleBrandedPrint}
            data-testid="btn-print-doc"
          >
            <Printer size={13} className="mr-1.5" /> Print
          </Button>
          {/* Download branded doc */}
          <Button
            size="sm"
            className="bg-amber-500 text-black hover:bg-amber-400 h-8 text-xs font-body font-semibold"
            onClick={handleBrandedDownload}
            data-testid="btn-download-doc"
          >
            <Download size={13} className="mr-1.5" /> Download
          </Button>
        </div>
      </div>

      <div className="flex gap-4">
        {/* ── Left Sidebar ── */}
        <div className="w-[190px] flex-shrink-0 space-y-3">

          {/* Vehicle selector */}
          <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
            <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">Vehicle</label>
            <select
              className="w-full bg-white/5 border border-white/10 rounded text-xs text-white font-body py-1.5 px-2 cursor-pointer"
              value={vehicleKey}
              onChange={e => { setVehicleKey(e.target.value as VehicleKey); setSelectedId(null); }}
              data-testid="select-vehicle"
            >
              {VEHICLES.map(v => <option key={v.key} value={v.key}>{v.label}</option>)}
            </select>
            {/* Thumbnail */}
            <div className="mt-2 rounded overflow-hidden border border-white/10 bg-white" style={{ height: 56 }}>
              <img src={currentVehicle.image} alt={currentVehicle.label} className="w-full h-full object-contain" />
            </div>
          </div>

          {/* Controls: Color + Size + Orientation */}
          <div className="bg-[#161624] border border-white/5 rounded-lg p-3 space-y-3">
            {/* Color */}
            <div>
              <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-2">Color</label>
              <div className="flex items-center gap-2 flex-wrap">
                {(["red","blue","white","amber"] as LightColor[]).map(c => (
                  <ColorBtn key={c} c={c} />
                ))}
              </div>
              <div className="text-[9px] text-zinc-600 font-body mt-1 capitalize">{activeColor}</div>
            </div>

            {/* Size */}
            <div>
              <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">Size</label>
              <div className="flex gap-1">
                {(["sm","md","lg"] as LightSize[]).map(s => (
                  <button
                    key={s}
                    className={`flex-1 py-1 rounded text-[10px] font-body font-semibold transition-colors ${
                      activeSize === s ? "bg-amber-500 text-black" : "bg-white/5 text-zinc-400 hover:bg-white/10"
                    }`}
                    onClick={() => setActiveSize(s)}
                    data-testid={`size-btn-${s}`}
                  >
                    {SIZE_LABELS[s]}
                  </button>
                ))}
              </div>
            </div>

            {/* Orientation */}
            <div>
              <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">Orientation</label>
              <div className="flex gap-1">
                <button
                  className={`flex-1 py-1 rounded text-[10px] font-body font-semibold transition-colors ${activeOrient === "h" ? "bg-amber-500 text-black" : "bg-white/5 text-zinc-400 hover:bg-white/10"}`}
                  onClick={() => setActiveOrient("h")}
                  data-testid="orient-h"
                  title="Horizontal"
                >
                  ━ H
                </button>
                <button
                  className={`flex-1 py-1 rounded text-[10px] font-body font-semibold transition-colors ${activeOrient === "v" ? "bg-amber-500 text-black" : "bg-white/5 text-zinc-400 hover:bg-white/10"}`}
                  onClick={() => setActiveOrient("v")}
                  data-testid="orient-v"
                  title="Vertical"
                >
                  ┃ V
                </button>
              </div>
            </div>
          </div>

          {/* Equipment palette */}
          <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
            <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-2">Equipment</label>
            <div className="space-y-0.5" data-testid="palette">
              {PALETTE_CATEGORIES.map(cfg => (
                <button
                  key={cfg.category}
                  className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded hover:bg-white/8 transition-colors text-left group"
                  onClick={() => addItem(cfg.category)}
                  data-testid={`palette-${cfg.category}`}
                >
                  {/* Preview icon with current selections */}
                  <span className="flex-shrink-0 flex items-center justify-center w-8">
                    <LightShape
                      category={cfg.category}
                      color={activeColor}
                      size="sm"
                      orient={cfg.hasOrient ? activeOrient : cfg.defaultOrient}
                    />
                  </span>
                  <span className="text-[10px] text-zinc-400 group-hover:text-white font-body transition-colors flex-1 leading-tight">
                    {cfg.label}
                  </span>
                </button>
              ))}
            </div>

            {/* Stats */}
            <div className="mt-3 pt-2 border-t border-white/5">
              <div className="text-[10px] text-zinc-600 font-body">{vehicleItems.length} on this vehicle</div>
              <div className="text-[10px] text-zinc-600 font-body">{items.length} total placed</div>
            </div>
          </div>
        </div>

        {/* ── Canvas Area ── */}
        <div className="flex-1 min-w-0">
          <BlueprintCanvas
            items={items}
            vehicleKey={vehicleKey}
            imageUrl={currentVehicle.image}
            zoom={zoom}
            onZoomChange={setZoom}
            onMove={moveItem}
            onSelect={setSelectedId}
            selectedId={selectedId}
          />
        </div>
      </div>

      {/* ── Export Dialog (legacy / send to customer) ── */}
      {showExport && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" data-testid="export-dialog">
          <div className="bg-[#161624] border border-white/10 rounded-xl p-6 w-[460px] max-w-full">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-sm font-bold font-display text-white">Export / Send to Customer</h3>
                <p className="text-xs text-zinc-500 font-body mt-0.5">Generate printable upfitting diagram for agency approval</p>
              </div>
              <button onClick={() => setShowExport(false)} className="text-zinc-500 hover:text-white" data-testid="btn-close-export"><X size={16} /></button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-xs text-zinc-400 font-body font-semibold block mb-1.5">Customer</label>
                <select
                  className="w-full bg-white/5 border border-white/10 rounded text-sm text-white font-body py-2 px-3"
                  value={selectedCustId}
                  onChange={e => {
                    setSelectedCustId(e.target.value);
                    const c = customers.find(c => String(c.id) === e.target.value);
                    if (c) setCustomerName(c.name);
                  }}
                  data-testid="select-customer"
                >
                  <option value="">Select customer...</option>
                  {customers.map(c => <option key={c.id} value={String(c.id)}>{c.name}</option>)}
                </select>
                <input
                  className="mt-2 w-full bg-white/5 border border-white/10 rounded text-sm text-white font-body py-2 px-3"
                  placeholder="Or type customer name..."
                  value={customerName}
                  onChange={e => setCustomerName(e.target.value)}
                  data-testid="input-customer-name"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-400 font-body font-semibold block mb-1.5">Notes</label>
                <textarea
                  className="w-full bg-white/5 border border-white/10 rounded text-sm text-white font-body py-2 px-3 resize-none"
                  rows={3}
                  placeholder="Upfitting notes for this diagram..."
                  value={exportNotes}
                  onChange={e => setExportNotes(e.target.value)}
                  data-testid="textarea-notes"
                />
              </div>
              <div className="flex items-center justify-between text-xs text-zinc-500 font-body bg-white/3 rounded p-2">
                <span>Vehicle: {currentVehicle.label}</span>
                <span>{vehicleItems.length} equipment items</span>
              </div>
              <Button className="w-full bg-amber-500 text-black hover:bg-amber-400 font-body text-sm font-semibold" onClick={handlePrint} data-testid="btn-print">
                <Printer size={14} className="mr-2" /> Generate PDF (Print)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Save Config Dialog ── */}
      {showSaveConfig && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" data-testid="save-config-dialog">
          <div className="bg-[#161624] border border-white/10 rounded-xl p-6 w-[420px] max-w-full">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-sm font-bold font-display text-white">Save to Quote</h3>
                <p className="text-xs text-zinc-500 font-body mt-0.5">Attach this upfit configuration to an existing quote</p>
              </div>
              <button onClick={() => { setShowSaveConfig(false); setSaveQuoteId(""); }} className="text-zinc-500 hover:text-white" data-testid="btn-close-save-config">
                <X size={16} />
              </button>
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-zinc-500 font-body bg-white/3 rounded p-2">
                <span>Vehicle: {currentVehicle.label}</span>
                <span>{vehicleItems.length} item{vehicleItems.length !== 1 ? "s" : ""}</span>
              </div>
              <div>
                <label className="text-xs text-zinc-400 font-body font-semibold block mb-1.5">Select Quote</label>
                <select
                  className="w-full bg-white/5 border border-white/10 rounded text-sm text-white font-body py-2 px-3"
                  value={saveQuoteId}
                  onChange={e => setSaveQuoteId(e.target.value)}
                  data-testid="select-quote"
                >
                  <option value="">Select a quote...</option>
                  {quotes.map(q => (
                    <option key={q.id} value={String(q.id)}>
                      {q.quoteNumber} {q.salesRep ? `— ${q.salesRep}` : ""} ({q.status})
                    </option>
                  ))}
                </select>
              </div>
              <Button
                className="w-full bg-amber-500 text-black hover:bg-amber-400 font-body text-sm font-semibold disabled:opacity-50"
                disabled={!saveQuoteId || saveConfigMutation.isPending}
                onClick={() => saveConfigMutation.mutate(saveQuoteId)}
                data-testid="btn-confirm-save-config"
              >
                <Save size={14} className="mr-2" />
                {saveConfigMutation.isPending ? "Saving..." : "Save Configuration"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── Print View (hidden, used by legacy Export dialog) ── */}
      <div id="cad-print-root" style={{ display: "none" }} className="bg-white text-black p-8">
        <h1 className="text-2xl font-bold mb-1">Chiefs Pursuit Surplus — Upfit Diagram</h1>
        <div className="text-sm mb-4 flex gap-6">
          <span><strong>Customer:</strong> {customerName || "—"}</span>
          <span><strong>Vehicle:</strong> {currentVehicle.label}</span>
          <span><strong>Date:</strong> {new Date().toLocaleDateString()}</span>
        </div>
        {exportNotes && <div className="text-sm mb-4"><strong>Notes:</strong> {exportNotes}</div>}
        <div className="border rounded p-2 mb-6" style={{ background: "#fff" }}>
          <img src={currentVehicle.image} alt="Vehicle" style={{ width: "100%", maxHeight: 380, objectFit: "contain" }} />
        </div>
        {vehicleItems.length > 0 && (
          <table className="w-full text-sm border-collapse border">
            <thead><tr className="bg-gray-100"><th className="border p-2 text-left">#</th><th className="border p-2 text-left">Type</th><th className="border p-2 text-left">Color</th><th className="border p-2 text-left">Size</th><th className="border p-2 text-left">Orientation</th></tr></thead>
            <tbody>
              {vehicleItems.map((item, i) => {
                const cat = PALETTE_CATEGORIES.find(c => c.category === item.category);
                return (
                  <tr key={item.id}>
                    <td className="border p-2">{i + 1}</td>
                    <td className="border p-2">{cat?.label}</td>
                    <td className="border p-2 capitalize">{item.color}</td>
                    <td className="border p-2">{item.size === "sm" ? "Small" : item.size === "md" ? "Medium" : "Large"}</td>
                    <td className="border p-2">{item.orient === "h" ? "Horizontal" : "Vertical"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      <style>{`@media print { body > * { display:none!important; } #cad-print-root { display:block!important; } }`}</style>
    </div>
  );
}
