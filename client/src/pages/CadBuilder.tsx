import { useState, useRef, useCallback, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { PenTool, Trash2, Printer, ChevronDown, X, Plus } from "lucide-react";
import type { Customer } from "@shared/schema";

// ── Types ──────────────────────────────────────────────────────────────────────
type ViewKey = "front" | "driver" | "rear" | "passenger" | "top";
type VehicleType = "tahoe" | "piu" | "silverado" | "f150" | "durango" | "blazer" | "f350";
type EquipmentType =
  | "lightbar" | "spotlight" | "grille_lights" | "dash_lights" | "speaker"
  | "antenna" | "push_bumper" | "running_boards" | "rear_lights" | "beacon"
  | "camera" | "console";

interface PlacedItem {
  id: string;
  type: EquipmentType;
  x: number;
  y: number;
  view: ViewKey;
  vehicleType: VehicleType;
  label: string;
}

// ── Equipment Palette Config ───────────────────────────────────────────────────
const EQUIPMENT: { type: EquipmentType; label: string; color: string; shape: "rect" | "circle" | "line" | "thin_rect" }[] = [
  { type: "lightbar", label: "Lightbar", color: "#F59E0B", shape: "rect" },
  { type: "spotlight", label: "Spotlight", color: "#FBBF24", shape: "circle" },
  { type: "grille_lights", label: "Grille Lights", color: "#3B82F6", shape: "thin_rect" },
  { type: "dash_lights", label: "Dash Lights", color: "#60A5FA", shape: "thin_rect" },
  { type: "speaker", label: "Speaker/Siren", color: "#9CA3AF", shape: "circle" },
  { type: "antenna", label: "Antenna", color: "#E5E7EB", shape: "line" },
  { type: "push_bumper", label: "Push Bumper", color: "#6B7280", shape: "rect" },
  { type: "running_boards", label: "Running Boards", color: "#374151", shape: "rect" },
  { type: "rear_lights", label: "Rear Lights", color: "#EF4444", shape: "thin_rect" },
  { type: "beacon", label: "Beacon Light", color: "#F59E0B", shape: "circle" },
  { type: "camera", label: "Camera", color: "#1F2937", shape: "thin_rect" },
  { type: "console", label: "Console", color: "#374151", shape: "rect" },
];

const VIEWS: { key: ViewKey; label: string }[] = [
  { key: "front", label: "Front" },
  { key: "driver", label: "Driver Side" },
  { key: "rear", label: "Rear" },
  { key: "passenger", label: "Passenger Side" },
  { key: "top", label: "Top" },
];

const VEHICLES: { key: VehicleType; label: string }[] = [
  { key: "tahoe", label: "Tahoe (SUV)" },
  { key: "piu", label: "PIU (Police Interceptor)" },
  { key: "silverado", label: "Silverado (Pickup)" },
  { key: "f150", label: "F-150 (Pickup)" },
  { key: "durango", label: "Durango (SUV)" },
  { key: "blazer", label: "Chevy Blazer (SUV)" },
  { key: "f350", label: "F-350 (Large Pickup)" },
];

// ── SVG Silhouettes ────────────────────────────────────────────────────────────
function SuvSideSVG({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 300 120" width="300" height="120" aria-label={label}>
      {/* Body */}
      <rect x="20" y="50" width="260" height="55" rx="6" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      {/* Roof */}
      <path d="M60 50 L75 18 L220 18 L240 50" fill="none" stroke="#4B5563" strokeWidth="2.5" strokeLinejoin="round" />
      {/* Windshield */}
      <path d="M75 18 L85 50" fill="none" stroke="#374151" strokeWidth="1.5" />
      {/* Rear window */}
      <path d="M220 18 L210 50" fill="none" stroke="#374151" strokeWidth="1.5" />
      {/* Roof line */}
      <line x1="85" y1="20" x2="210" y2="20" stroke="#374151" strokeWidth="1" />
      {/* Front wheel */}
      <circle cx="80" cy="105" r="15" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      <circle cx="80" cy="105" r="6" fill="#374151" />
      {/* Rear wheel */}
      <circle cx="215" cy="105" r="15" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      <circle cx="215" cy="105" r="6" fill="#374151" />
      {/* Door lines */}
      <line x1="130" y1="50" x2="125" y2="105" stroke="#374151" strokeWidth="1" strokeDasharray="3,2" />
      <line x1="175" y1="50" x2="170" y2="105" stroke="#374151" strokeWidth="1" strokeDasharray="3,2" />
      {/* Door handles */}
      <rect x="105" y="72" width="12" height="3" rx="1.5" fill="#4B5563" />
      <rect x="150" y="72" width="12" height="3" rx="1.5" fill="#4B5563" />
    </svg>
  );
}

function PickupSideSVG({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 320 120" width="320" height="120" aria-label={label}>
      {/* Cab body */}
      <rect x="20" y="55" width="150" height="50" rx="5" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      {/* Bed */}
      <rect x="170" y="55" width="130" height="50" rx="3" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      {/* Cab roof */}
      <path d="M50 55 L60 22 L150 22 L165 55" fill="none" stroke="#4B5563" strokeWidth="2.5" strokeLinejoin="round" />
      {/* Windshield */}
      <path d="M60 22 L68 55" fill="none" stroke="#374151" strokeWidth="1.5" />
      {/* Rear cab window */}
      <path d="M148 22 L152 55" fill="none" stroke="#374151" strokeWidth="1.5" />
      {/* Bed rails */}
      <line x1="170" y1="55" x2="170" y2="62" stroke="#374151" strokeWidth="1.5" />
      <line x1="300" y1="55" x2="300" y2="62" stroke="#374151" strokeWidth="1.5" />
      <line x1="170" y1="59" x2="300" y2="59" stroke="#374151" strokeWidth="1" />
      {/* Front wheel */}
      <circle cx="85" cy="105" r="15" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      <circle cx="85" cy="105" r="6" fill="#374151" />
      {/* Rear wheel */}
      <circle cx="235" cy="105" r="15" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      <circle cx="235" cy="105" r="6" fill="#374151" />
      {/* Door line */}
      <line x1="120" y1="55" x2="118" y2="105" stroke="#374151" strokeWidth="1" strokeDasharray="3,2" />
    </svg>
  );
}

function F350SideSVG() {
  return (
    <svg viewBox="0 0 340 120" width="340" height="120" aria-label="F-350 side view">
      {/* Cab body */}
      <rect x="20" y="52" width="155" height="53" rx="5" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      {/* Bed (longer) */}
      <rect x="175" y="52" width="145" height="53" rx="3" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      {/* Cab roof */}
      <path d="M48 52 L58 18 L155 18 L170 52" fill="none" stroke="#4B5563" strokeWidth="2.5" strokeLinejoin="round" />
      {/* Windshield */}
      <path d="M58 18 L66 52" fill="none" stroke="#374151" strokeWidth="1.5" />
      {/* Rear cab window */}
      <path d="M153 18 L157 52" fill="none" stroke="#374151" strokeWidth="1.5" />
      {/* Bed rails */}
      <line x1="175" y1="52" x2="175" y2="59" stroke="#374151" strokeWidth="1.5" />
      <line x1="320" y1="52" x2="320" y2="59" stroke="#374151" strokeWidth="1.5" />
      <line x1="175" y1="56" x2="320" y2="56" stroke="#374151" strokeWidth="1" />
      {/* Front wheel */}
      <circle cx="88" cy="105" r="16" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      <circle cx="88" cy="105" r="6" fill="#374151" />
      {/* Dual rear wheels */}
      <circle cx="246" cy="105" r="16" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      <circle cx="246" cy="105" r="6" fill="#374151" />
      <circle cx="270" cy="105" r="14" fill="none" stroke="#4B5563" strokeWidth="2" />
      {/* Door line */}
      <line x1="120" y1="52" x2="118" y2="105" stroke="#374151" strokeWidth="1" strokeDasharray="3,2" />
    </svg>
  );
}

function SuvFrontSVG({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 200 150" width="200" height="150" aria-label={label}>
      {/* Main body */}
      <rect x="20" y="50" width="160" height="80" rx="8" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      {/* Hood */}
      <rect x="20" y="25" width="160" height="28" rx="6" fill="none" stroke="#4B5563" strokeWidth="2" />
      {/* Grille */}
      <rect x="50" y="30" width="100" height="20" rx="4" fill="none" stroke="#374151" strokeWidth="1.5" />
      <line x1="70" y1="30" x2="70" y2="50" stroke="#374151" strokeWidth="1" />
      <line x1="100" y1="30" x2="100" y2="50" stroke="#374151" strokeWidth="1" />
      <line x1="130" y1="30" x2="130" y2="50" stroke="#374151" strokeWidth="1" />
      {/* Headlights */}
      <rect x="22" y="30" width="25" height="14" rx="3" fill="none" stroke="#6B7280" strokeWidth="1.5" />
      <rect x="153" y="30" width="25" height="14" rx="3" fill="none" stroke="#6B7280" strokeWidth="1.5" />
      {/* Windshield */}
      <rect x="35" y="52" width="130" height="45" rx="4" fill="none" stroke="#374151" strokeWidth="1.5" />
      {/* Wheels */}
      <ellipse cx="50" cy="130" rx="28" ry="18" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      <ellipse cx="50" cy="130" rx="12" ry="8" fill="#374151" />
      <ellipse cx="150" cy="130" rx="28" ry="18" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      <ellipse cx="150" cy="130" rx="12" ry="8" fill="#374151" />
      {/* Bumper */}
      <rect x="10" y="100" width="180" height="12" rx="4" fill="none" stroke="#4B5563" strokeWidth="2" />
    </svg>
  );
}

function SuvRearSVG({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 200 150" width="200" height="150" aria-label={label}>
      {/* Main body */}
      <rect x="20" y="50" width="160" height="80" rx="8" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      {/* Liftgate window */}
      <rect x="40" y="55" width="120" height="50" rx="4" fill="none" stroke="#374151" strokeWidth="1.5" />
      {/* Tail lights */}
      <rect x="22" y="56" width="18" height="28" rx="3" fill="none" stroke="#EF4444" strokeWidth="1.5" />
      <rect x="160" y="56" width="18" height="28" rx="3" fill="none" stroke="#EF4444" strokeWidth="1.5" />
      {/* License plate area */}
      <rect x="80" y="112" width="40" height="14" rx="2" fill="none" stroke="#6B7280" strokeWidth="1.5" />
      {/* Rear bumper */}
      <rect x="10" y="120" width="180" height="12" rx="4" fill="none" stroke="#4B5563" strokeWidth="2" />
      {/* Wheels */}
      <ellipse cx="50" cy="132" rx="28" ry="16" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      <ellipse cx="50" cy="132" rx="12" ry="7" fill="#374151" />
      <ellipse cx="150" cy="132" rx="28" ry="16" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      <ellipse cx="150" cy="132" rx="12" ry="7" fill="#374151" />
    </svg>
  );
}

function TopViewSVG({ label, isPickup }: { label: string; isPickup?: boolean }) {
  return (
    <svg viewBox="0 0 150 320" width="150" height="320" aria-label={label}>
      {isPickup ? (
        <>
          {/* Cab */}
          <rect x="15" y="20" width="120" height="160" rx="10" fill="none" stroke="#4B5563" strokeWidth="2.5" />
          {/* Bed */}
          <rect x="15" y="180" width="120" height="130" rx="5" fill="none" stroke="#4B5563" strokeWidth="2.5" />
          {/* Bed divider */}
          <line x1="15" y1="185" x2="135" y2="185" stroke="#374151" strokeWidth="1" />
          {/* Windshield */}
          <rect x="30" y="30" width="90" height="25" rx="4" fill="none" stroke="#374151" strokeWidth="1.5" />
          {/* Rear window */}
          <rect x="30" y="150" width="90" height="20" rx="4" fill="none" stroke="#374151" strokeWidth="1.5" />
          {/* Wheel arcs — front */}
          <ellipse cx="15" cy="60" rx="14" ry="22" fill="none" stroke="#4B5563" strokeWidth="2" />
          <ellipse cx="135" cy="60" rx="14" ry="22" fill="none" stroke="#4B5563" strokeWidth="2" />
          {/* Wheel arcs — rear */}
          <ellipse cx="15" cy="240" rx="14" ry="22" fill="none" stroke="#4B5563" strokeWidth="2" />
          <ellipse cx="135" cy="240" rx="14" ry="22" fill="none" stroke="#4B5563" strokeWidth="2" />
          {/* Roof detail */}
          <rect x="45" y="90" width="60" height="60" rx="4" fill="none" stroke="#374151" strokeWidth="1" strokeDasharray="3,2" />
        </>
      ) : (
        <>
          {/* Body */}
          <rect x="15" y="20" width="120" height="280" rx="12" fill="none" stroke="#4B5563" strokeWidth="2.5" />
          {/* Windshield */}
          <rect x="30" y="30" width="90" height="28" rx="4" fill="none" stroke="#374151" strokeWidth="1.5" />
          {/* Rear window */}
          <rect x="30" y="260" width="90" height="28" rx="4" fill="none" stroke="#374151" strokeWidth="1.5" />
          {/* Wheel arcs — front */}
          <ellipse cx="15" cy="75" rx="14" ry="24" fill="none" stroke="#4B5563" strokeWidth="2" />
          <ellipse cx="135" cy="75" rx="14" ry="24" fill="none" stroke="#4B5563" strokeWidth="2" />
          {/* Wheel arcs — rear */}
          <ellipse cx="15" cy="245" rx="14" ry="24" fill="none" stroke="#4B5563" strokeWidth="2" />
          <ellipse cx="135" cy="245" rx="14" ry="24" fill="none" stroke="#4B5563" strokeWidth="2" />
          {/* Roof detail */}
          <rect x="35" y="100" width="80" height="120" rx="6" fill="none" stroke="#374151" strokeWidth="1" strokeDasharray="3,2" />
          {/* Door lines */}
          <line x1="15" y1="148" x2="135" y2="148" stroke="#374151" strokeWidth="1" strokeDasharray="3,2" />
          <line x1="15" y1="180" x2="135" y2="180" stroke="#374151" strokeWidth="1" strokeDasharray="3,2" />
        </>
      )}
    </svg>
  );
}

function PickupFrontSVG({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 200 150" width="200" height="150" aria-label={label}>
      {/* Main body + cab */}
      <rect x="25" y="45" width="150" height="85" rx="6" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      {/* Hood */}
      <rect x="25" y="22" width="150" height="26" rx="5" fill="none" stroke="#4B5563" strokeWidth="2" />
      {/* Grille */}
      <rect x="55" y="27" width="90" height="18" rx="3" fill="none" stroke="#374151" strokeWidth="1.5" />
      <line x1="75" y1="27" x2="75" y2="45" stroke="#374151" strokeWidth="1" />
      <line x1="100" y1="27" x2="100" y2="45" stroke="#374151" strokeWidth="1" />
      <line x1="125" y1="27" x2="125" y2="45" stroke="#374151" strokeWidth="1" />
      {/* Headlights */}
      <rect x="27" y="27" width="26" height="14" rx="3" fill="none" stroke="#6B7280" strokeWidth="1.5" />
      <rect x="147" y="27" width="26" height="14" rx="3" fill="none" stroke="#6B7280" strokeWidth="1.5" />
      {/* Windshield */}
      <rect x="38" y="47" width="124" height="42" rx="3" fill="none" stroke="#374151" strokeWidth="1.5" />
      {/* Wheels */}
      <ellipse cx="52" cy="130" rx="25" ry="17" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      <ellipse cx="52" cy="130" rx="10" ry="7" fill="#374151" />
      <ellipse cx="148" cy="130" rx="25" ry="17" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      <ellipse cx="148" cy="130" rx="10" ry="7" fill="#374151" />
      {/* Bumper */}
      <rect x="15" y="100" width="170" height="11" rx="3" fill="none" stroke="#4B5563" strokeWidth="2" />
    </svg>
  );
}

function PickupRearSVG({ label }: { label: string }) {
  return (
    <svg viewBox="0 0 200 150" width="200" height="150" aria-label={label}>
      {/* Tailgate */}
      <rect x="25" y="30" width="150" height="90" rx="5" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      {/* Bed walls */}
      <line x1="25" y1="55" x2="175" y2="55" stroke="#374151" strokeWidth="1" />
      {/* Tail lights */}
      <rect x="27" y="33" width="22" height="35" rx="3" fill="none" stroke="#EF4444" strokeWidth="1.5" />
      <rect x="151" y="33" width="22" height="35" rx="3" fill="none" stroke="#EF4444" strokeWidth="1.5" />
      {/* Tailgate handle */}
      <rect x="80" y="100" width="40" height="8" rx="3" fill="none" stroke="#6B7280" strokeWidth="1.5" />
      {/* License plate */}
      <rect x="78" y="115" width="44" height="14" rx="2" fill="none" stroke="#6B7280" strokeWidth="1.5" />
      {/* Rear bumper */}
      <rect x="15" y="118" width="170" height="12" rx="4" fill="none" stroke="#4B5563" strokeWidth="2" />
      {/* Wheels */}
      <ellipse cx="52" cy="130" rx="25" ry="17" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      <ellipse cx="52" cy="130" rx="10" ry="7" fill="#374151" />
      <ellipse cx="148" cy="130" rx="25" ry="17" fill="none" stroke="#4B5563" strokeWidth="2.5" />
      <ellipse cx="148" cy="130" rx="10" ry="7" fill="#374151" />
    </svg>
  );
}

// ── Silhouette Selector ────────────────────────────────────────────────────────
function VehicleSilhouette({ vehicleType, view }: { vehicleType: VehicleType; view: ViewKey }) {
  const isPickup = ["silverado", "f150", "f350"].includes(vehicleType);
  const label = `${vehicleType} ${view} view`;

  if (view === "driver" || view === "passenger") {
    if (vehicleType === "f350") return <F350SideSVG />;
    if (isPickup) return <PickupSideSVG label={label} />;
    return <SuvSideSVG label={label} />;
  }
  if (view === "front") {
    if (isPickup) return <PickupFrontSVG label={label} />;
    return <SuvFrontSVG label={label} />;
  }
  if (view === "rear") {
    if (isPickup) return <PickupRearSVG label={label} />;
    return <SuvRearSVG label={label} />;
  }
  if (view === "top") {
    return <TopViewSVG label={label} isPickup={isPickup} />;
  }
  return null;
}

// ── Equipment Icon Renderer ────────────────────────────────────────────────────
function EquipIcon({ type, size = 20 }: { type: EquipmentType; size?: number }) {
  const cfg = EQUIPMENT.find(e => e.type === type)!;
  const s = size;
  if (cfg.shape === "circle") {
    return (
      <svg width={s} height={s} viewBox="0 0 20 20">
        <circle cx="10" cy="10" r="8" fill={cfg.color} stroke="#111" strokeWidth="1.5" />
        {type === "speaker" && (
          <>
            <line x1="10" y1="4" x2="10" y2="16" stroke="#111" strokeWidth="1" />
            <line x1="4" y1="10" x2="16" y2="10" stroke="#111" strokeWidth="1" />
          </>
        )}
      </svg>
    );
  }
  if (cfg.shape === "line") {
    return (
      <svg width={s / 2} height={s} viewBox="0 0 10 20">
        <line x1="5" y1="2" x2="5" y2="18" stroke={cfg.color} strokeWidth="2" />
        <circle cx="5" cy="2" r="2" fill={cfg.color} />
      </svg>
    );
  }
  if (cfg.shape === "thin_rect") {
    return (
      <svg width={s + 10} height={s / 2} viewBox="0 0 30 10">
        <rect x="1" y="1" width="28" height="8" rx="2" fill={cfg.color} stroke="#111" strokeWidth="1" />
      </svg>
    );
  }
  // rect
  const w = type === "push_bumper" ? s + 8 : type === "running_boards" ? s + 18 : s + 4;
  const h = type === "running_boards" ? s / 3 : s / 2;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      <rect x="1" y="1" width={w - 2} height={h - 2} rx="3" fill={cfg.color} stroke="#111" strokeWidth="1.5" />
    </svg>
  );
}

// ── Canvas ─────────────────────────────────────────────────────────────────────
function CanvasArea({
  items, view, vehicleType, onMove, onSelect, selectedId
}: {
  items: PlacedItem[];
  view: ViewKey;
  vehicleType: VehicleType;
  onMove: (id: string, x: number, y: number) => void;
  onSelect: (id: string | null) => void;
  selectedId: string | null;
}) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragging = useRef<{ id: string; offsetX: number; offsetY: number } | null>(null);

  const viewItems = items.filter(i => i.view === view && i.vehicleType === vehicleType);

  function handleMouseDown(e: React.MouseEvent, id: string) {
    e.stopPropagation();
    e.preventDefault();
    onSelect(id);
    const rect = canvasRef.current!.getBoundingClientRect();
    const item = items.find(i => i.id === id)!;
    dragging.current = {
      id,
      offsetX: e.clientX - rect.left - item.x,
      offsetY: e.clientY - rect.top - item.y,
    };
  }

  function handleMouseMove(e: React.MouseEvent) {
    if (!dragging.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width - 20, e.clientX - rect.left - dragging.current.offsetX));
    const y = Math.max(0, Math.min(rect.height - 20, e.clientY - rect.top - dragging.current.offsetY));
    onMove(dragging.current.id, x, y);
  }

  function handleMouseUp() {
    dragging.current = null;
  }

  const isTopView = view === "top";

  return (
    <div
      ref={canvasRef}
      className="relative bg-[#0d0d1a] border border-white/10 rounded-lg overflow-hidden select-none"
      style={{ width: isTopView ? 280 : 480, height: isTopView ? 400 : 220 }}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseUp}
      onClick={() => onSelect(null)}
      data-testid={`canvas-${view}`}
    >
      {/* Silhouette centered */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
        <VehicleSilhouette vehicleType={vehicleType} view={view} />
      </div>

      {/* Placed items */}
      {viewItems.map(item => (
        <div
          key={item.id}
          className={`absolute cursor-grab active:cursor-grabbing ${selectedId === item.id ? "ring-1 ring-amber-400 rounded" : ""}`}
          style={{ left: item.x, top: item.y, transform: "translate(-50%, -50%)" }}
          onMouseDown={e => handleMouseDown(e, item.id)}
          data-testid={`placed-item-${item.id}`}
        >
          <EquipIcon type={item.type} size={22} />
          <div className="text-[7px] text-center text-zinc-400 font-body mt-0.5 max-w-[60px] truncate leading-none">
            {item.label}
          </div>
        </div>
      ))}

      {/* View label */}
      <div className="absolute top-2 left-2 text-[9px] text-zinc-600 font-body uppercase tracking-wider">
        {VIEWS.find(v => v.key === view)?.label}
      </div>
    </div>
  );
}

// ── Print View ─────────────────────────────────────────────────────────────────
function PrintView({ items, vehicleType, customerName, notes, date }: {
  items: PlacedItem[]; vehicleType: VehicleType; customerName: string; notes: string; date: string;
}) {
  const vehicleLabel = VEHICLES.find(v => v.key === vehicleType)?.label || vehicleType;
  return (
    <div id="cad-print-view" className="bg-white text-black p-8 font-sans" style={{ display: "none" }}>
      <div className="mb-6 border-b pb-4">
        <h1 className="text-2xl font-bold">Chiefs Pursuit Surplus — Upfitting Diagram</h1>
        <div className="text-sm mt-2 grid grid-cols-3 gap-4">
          <div><strong>Customer:</strong> {customerName || "—"}</div>
          <div><strong>Vehicle:</strong> {vehicleLabel}</div>
          <div><strong>Date:</strong> {date}</div>
        </div>
        {notes && <div className="mt-2 text-sm"><strong>Notes:</strong> {notes}</div>}
      </div>
      <div className="grid grid-cols-2 gap-8">
        {VIEWS.map(({ key, label }) => {
          const viewItems = items.filter(i => i.view === key && i.vehicleType === vehicleType);
          return (
            <div key={key} className="border p-4 rounded">
              <div className="font-bold text-sm mb-3 text-gray-600 uppercase tracking-wider">{label}</div>
              <div className="relative bg-gray-50 rounded" style={{ height: 180 }}>
                <VehicleSilhouette vehicleType={vehicleType} view={key} />
                {viewItems.map(item => (
                  <div key={item.id}
                    className="absolute text-[8px] text-center"
                    style={{ left: item.x * 0.5, top: item.y * 0.5 }}
                  >
                    {item.label}
                  </div>
                ))}
              </div>
              {viewItems.length > 0 && (
                <div className="mt-2 text-xs text-gray-600">
                  Equipment: {viewItems.map(i => i.label).join(", ")}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Main Component ─────────────────────────────────────────────────────────────
export default function CadBuilder() {
  const { toast } = useToast();
  const [vehicleType, setVehicleType] = useState<VehicleType>("tahoe");
  const [currentView, setCurrentView] = useState<ViewKey>("driver");
  const [items, setItems] = useState<PlacedItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showExport, setShowExport] = useState(false);
  const [customerName, setCustomerName] = useState("");
  const [exportNotes, setExportNotes] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>("");

  const { data: customers = [] } = useQuery<Customer[]>({
    queryKey: ["/api/customers"],
    queryFn: () => apiRequest("GET", "/api/customers").then(r => r.json()),
    enabled: showExport,
  });

  function addItem(type: EquipmentType) {
    const cfg = EQUIPMENT.find(e => e.type === type)!;
    const id = `${type}-${Date.now()}`;
    setItems(prev => [...prev, {
      id,
      type,
      x: 100 + Math.random() * 60,
      y: 80 + Math.random() * 40,
      view: currentView,
      vehicleType,
      label: cfg.label,
    }]);
    toast({ title: `${cfg.label} added`, description: "Drag to reposition" });
  }

  function moveItem(id: string, x: number, y: number) {
    setItems(prev => prev.map(i => i.id === id ? { ...i, x, y } : i));
  }

  function deleteSelected() {
    if (!selectedId) return;
    setItems(prev => prev.filter(i => i.id !== selectedId));
    setSelectedId(null);
  }

  function clearView() {
    setItems(prev => prev.filter(i => !(i.view === currentView && i.vehicleType === vehicleType)));
    setSelectedId(null);
  }

  function clearAll() {
    setItems([]);
    setSelectedId(null);
  }

  function handlePrint() {
    const printEl = document.getElementById("cad-print-view");
    if (!printEl) return;
    printEl.style.display = "block";
    window.print();
    printEl.style.display = "none";
  }

  function handleCustomerChange(cid: string) {
    setSelectedCustomerId(cid);
    const c = customers.find(c => String(c.id) === cid);
    if (c) setCustomerName(c.name);
  }

  const currentViewItems = items.filter(i => i.view === currentView && i.vehicleType === vehicleType);

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-display font-bold text-white flex items-center gap-2">
            <PenTool size={18} className="text-amber-400" /> CAD Builder
          </h1>
          <p className="text-xs text-zinc-500 font-body mt-0.5">Upfitting diagram tool — drag equipment onto vehicle silhouettes</p>
        </div>
        <div className="flex items-center gap-2">
          {selectedId && (
            <Button
              size="sm"
              variant="ghost"
              className="text-red-400 hover:text-red-300 hover:bg-red-500/10 h-8 text-xs font-body"
              onClick={deleteSelected}
              data-testid="button-delete-selected"
            >
              <Trash2 size={13} className="mr-1" /> Delete Selected
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            className="border-white/10 text-zinc-400 hover:text-white h-8 text-xs font-body"
            onClick={clearView}
            data-testid="button-clear-view"
          >
            Clear View
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="border-white/10 text-zinc-400 hover:text-white h-8 text-xs font-body"
            onClick={clearAll}
            data-testid="button-clear-all"
          >
            Clear All
          </Button>
          <Button
            size="sm"
            className="bg-amber-500 text-black hover:bg-amber-400 h-8 text-xs font-body font-semibold"
            onClick={() => setShowExport(true)}
            data-testid="button-export-diagram"
          >
            <Printer size={13} className="mr-1.5" /> Export / Send to Customer
          </Button>
        </div>
      </div>

      <div className="flex gap-4">
        {/* Left: Equipment Palette */}
        <div className="w-[180px] flex-shrink-0">
          <div className="bg-[#161624] border border-white/5 rounded-lg p-3">
            {/* Vehicle Selector */}
            <div className="mb-3">
              <label className="text-[10px] text-zinc-500 font-body uppercase tracking-wider block mb-1.5">Vehicle</label>
              <select
                className="w-full bg-white/5 border border-white/10 rounded text-xs text-white font-body py-1.5 px-2"
                value={vehicleType}
                onChange={e => setVehicleType(e.target.value as VehicleType)}
                data-testid="select-vehicle-type"
              >
                {VEHICLES.map(v => (
                  <option key={v.key} value={v.key}>{v.label}</option>
                ))}
              </select>
            </div>

            {/* Equipment Icons */}
            <div className="text-[10px] text-zinc-500 font-body uppercase tracking-wider mb-2">Equipment</div>
            <div className="space-y-1" data-testid="equipment-palette">
              {EQUIPMENT.map(eq => (
                <button
                  key={eq.type}
                  className="w-full flex items-center gap-2 px-2 py-1.5 rounded hover:bg-white/8 transition-colors text-left group"
                  onClick={() => addItem(eq.type)}
                  data-testid={`palette-item-${eq.type}`}
                >
                  <EquipIcon type={eq.type} size={18} />
                  <span className="text-[10px] text-zinc-400 group-hover:text-white font-body transition-colors truncate">
                    {eq.label}
                  </span>
                  <Plus size={10} className="text-zinc-700 group-hover:text-amber-400 ml-auto flex-shrink-0" />
                </button>
              ))}
            </div>

            {/* View stats */}
            <div className="mt-3 pt-3 border-t border-white/5">
              <div className="text-[10px] text-zinc-600 font-body">
                {currentViewItems.length} items in this view
              </div>
              <div className="text-[10px] text-zinc-600 font-body">
                {items.length} total items
              </div>
            </div>
          </div>
        </div>

        {/* Right: Canvas Area */}
        <div className="flex-1">
          {/* View Tabs */}
          <div className="flex gap-1 mb-3" data-testid="view-tabs">
            {VIEWS.map(({ key, label }) => {
              const cnt = items.filter(i => i.view === key && i.vehicleType === vehicleType).length;
              return (
                <button
                  key={key}
                  className={`px-3 py-1.5 rounded text-xs font-body font-medium transition-colors relative ${currentView === key ? "bg-amber-500 text-black" : "bg-[#161624] text-zinc-400 hover:text-white border border-white/5"}`}
                  onClick={() => setCurrentView(key)}
                  data-testid={`view-tab-${key}`}
                >
                  {label}
                  {cnt > 0 && (
                    <span className={`ml-1.5 inline-flex items-center justify-center w-4 h-4 rounded-full text-[9px] font-bold ${currentView === key ? "bg-black/30 text-black" : "bg-amber-500 text-black"}`}>
                      {cnt}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Canvas */}
          <CanvasArea
            items={items}
            view={currentView}
            vehicleType={vehicleType}
            onMove={moveItem}
            onSelect={setSelectedId}
            selectedId={selectedId}
          />

          {/* Instructions */}
          <div className="mt-2 text-[10px] text-zinc-600 font-body">
            Click equipment in the palette to add it to this view, then drag to position. Click an item to select it.
          </div>
        </div>
      </div>

      {/* Export Dialog */}
      {showExport && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" data-testid="export-dialog">
          <div className="bg-[#161624] border border-white/10 rounded-xl p-6 w-[480px] max-w-full">
            <div className="flex items-center justify-between mb-5">
              <div>
                <h3 className="text-sm font-bold font-display text-white">Export / Send to Customer</h3>
                <p className="text-xs text-zinc-500 font-body mt-0.5">Generate a printable diagram for your customer</p>
              </div>
              <button onClick={() => setShowExport(false)} className="text-zinc-500 hover:text-white" data-testid="button-close-export">
                <X size={16} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="text-xs text-zinc-400 font-body font-semibold block mb-1.5">Customer</label>
                <select
                  className="w-full bg-white/5 border border-white/10 rounded text-sm text-white font-body py-2 px-3"
                  value={selectedCustomerId}
                  onChange={e => handleCustomerChange(e.target.value)}
                  data-testid="select-export-customer"
                >
                  <option value="">Select customer...</option>
                  {customers.map(c => (
                    <option key={c.id} value={String(c.id)}>{c.name}</option>
                  ))}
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
                <label className="text-xs text-zinc-400 font-body font-semibold block mb-1.5">Notes / Description</label>
                <textarea
                  className="w-full bg-white/5 border border-white/10 rounded text-sm text-white font-body py-2 px-3 resize-none"
                  rows={3}
                  placeholder="Additional notes for this upfitting diagram..."
                  value={exportNotes}
                  onChange={e => setExportNotes(e.target.value)}
                  data-testid="textarea-export-notes"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-zinc-500 font-body bg-white/3 rounded p-2">
                <span>Vehicle: {VEHICLES.find(v => v.key === vehicleType)?.label}</span>
                <span>{items.filter(i => i.vehicleType === vehicleType).length} equipment items across all views</span>
              </div>

              <Button
                className="w-full bg-amber-500 text-black hover:bg-amber-400 font-body text-sm font-semibold"
                onClick={handlePrint}
                data-testid="button-generate-pdf"
              >
                <Printer size={14} className="mr-2" /> Generate PDF (Print)
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Hidden Print View */}
      <PrintView
        items={items}
        vehicleType={vehicleType}
        customerName={customerName}
        notes={exportNotes}
        date={new Date().toLocaleDateString()}
      />

      {/* Print styles */}
      <style>{`
        @media print {
          body > * { display: none !important; }
          #cad-print-view { display: block !important; }
        }
      `}</style>
    </div>
  );
}
