import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Clock, Play, Square, Wrench, Calendar, Timer, User, MapPin, AlertTriangle, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import type { TimeEntry, WorkOrder, User as UserType } from "@shared/schema";

// ─── Geofence constants ───────────────────────────────────────────────────────
const OFFICE_LAT = 32.7767;
const OFFICE_LNG = -96.7970;
const GEOFENCE_RADIUS_MILES = 0.25;

// Haversine formula — returns distance in miles
function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 3958.8; // Earth radius in miles
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmtDur(hours: number) {
  const h = Math.floor(hours);
  const m = Math.round((hours - h) * 60);
  return `${h}h ${m}m`;
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

type GeofenceStatus = "inside" | "outside" | "unknown";

interface LocationDot {
  status: GeofenceStatus;
}

function LocationDot({ status }: LocationDot) {
  if (status === "inside") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-body text-emerald-400">
        <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
        In Range
      </span>
    );
  }
  if (status === "outside") {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-body text-red-400">
        <span className="w-2 h-2 rounded-full bg-red-400 inline-block" />
        Outside
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-body text-zinc-400">
      <span className="w-2 h-2 rounded-full bg-zinc-500 inline-block" />
      Unknown
    </span>
  );
}

// ─── Component ────────────────────────────────────────────────────────────────
export default function TimeClock() {
  const { user, hasRole } = useAuth();
  const { toast } = useToast();
  const [selectedWO, setSelectedWO] = useState<string>("");

  // Geofence UI state
  const [gettingLocation, setGettingLocation] = useState(false);
  const [outsideDialogOpen, setOutsideDialogOpen] = useState(false);
  const [pendingClockInPayload, setPendingClockInPayload] = useState<any>(null);

  const isAdmin = hasRole("admin", "warehouse");
  const effectiveUserId = user?.id;

  const { data: allEntries = [] } = useQuery<TimeEntry[]>({
    queryKey: ["/api/time-entries"],
    queryFn: () => apiRequest("GET", "/api/time-entries").then(r => r.json()),
  });

  const { data: activeEntry } = useQuery<TimeEntry | null>({
    queryKey: ["/api/time-entries/active", effectiveUserId],
    queryFn: () =>
      effectiveUserId
        ? apiRequest("GET", `/api/time-entries/active/${effectiveUserId}`).then(r => r.json())
        : Promise.resolve(null),
    enabled: !!effectiveUserId,
    refetchInterval: 10000,
  });

  const { data: workOrders = [] } = useQuery<WorkOrder[]>({
    queryKey: ["/api/work-orders"],
    queryFn: () => apiRequest("GET", "/api/work-orders").then(r => r.json()),
  });

  const { data: allUsers = [] } = useQuery<Omit<UserType, "password">[]>({
    queryKey: ["/api/users"],
    queryFn: () => apiRequest("GET", "/api/users").then(r => r.json()),
  });

  const clockInMutation = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/time-entries", data).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/time-entries"] });
      queryClient.invalidateQueries({ queryKey: ["/api/time-entries/active", effectiveUserId] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      toast({ title: "Clocked in" });
    },
  });

  const clockOutMutation = useMutation({
    mutationFn: ({ id, ...data }: { id: number; clockOutLat?: number; clockOutLng?: number }) =>
      apiRequest("POST", `/api/time-entries/${id}/clock-out`, Object.keys(data).length ? data : undefined).then(
        r => r.json()
      ),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/time-entries"] });
      queryClient.invalidateQueries({ queryKey: ["/api/time-entries/active", effectiveUserId] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      toast({ title: "Clocked out" });
    },
  });

  // ── Geolocation helpers ────────────────────────────────────────────────────
  function getPosition(): Promise<GeolocationPosition> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error("Geolocation not supported"));
        return;
      }
      navigator.geolocation.getCurrentPosition(resolve, reject, {
        timeout: 10000,
        maximumAge: 60000,
        enableHighAccuracy: true,
      });
    });
  }

  // ── Clock In flow ──────────────────────────────────────────────────────────
  async function handleClockIn() {
    if (!effectiveUserId) return;

    setGettingLocation(true);

    let clockInLat: number | undefined;
    let clockInLng: number | undefined;
    let geofenceStatus: GeofenceStatus = "unknown";

    try {
      const position = await getPosition();
      clockInLat = position.coords.latitude;
      clockInLng = position.coords.longitude;
      const dist = haversineDistance(clockInLat, clockInLng, OFFICE_LAT, OFFICE_LNG);
      geofenceStatus = dist < GEOFENCE_RADIUS_MILES ? "inside" : "outside";
    } catch {
      geofenceStatus = "unknown";
      toast({
        title: "Location unavailable",
        description: "Could not get your location. Clocking in as location unknown.",
        variant: "destructive",
      });
    } finally {
      setGettingLocation(false);
    }

    const payload = {
      userId: effectiveUserId,
      workOrderId: selectedWO && selectedWO !== "none" ? Number(selectedWO) : null,
      clockIn: new Date().toISOString(),
      clockInLat,
      clockInLng,
      geofenceStatus,
    };

    if (geofenceStatus === "outside") {
      setPendingClockInPayload(payload);
      setOutsideDialogOpen(true);
    } else {
      clockInMutation.mutate(payload);
    }
  }

  function handleClockInAnyway() {
    if (pendingClockInPayload) {
      clockInMutation.mutate(pendingClockInPayload);
    }
    setOutsideDialogOpen(false);
    setPendingClockInPayload(null);
  }

  function handleCancelOutsideDialog() {
    setOutsideDialogOpen(false);
    setPendingClockInPayload(null);
  }

  // ── Clock Out flow ─────────────────────────────────────────────────────────
  async function handleClockOut() {
    if (!activeEntry) return;

    let clockOutLat: number | undefined;
    let clockOutLng: number | undefined;

    try {
      const position = await getPosition();
      clockOutLat = position.coords.latitude;
      clockOutLng = position.coords.longitude;
    } catch {
      // silently proceed without coords
    }

    clockOutMutation.mutate({ id: activeEntry.id, clockOutLat, clockOutLng });
  }

  // ── Derived data ───────────────────────────────────────────────────────────
  const myEntries = isAdmin ? allEntries : allEntries.filter(e => e.userId === effectiveUserId);

  const now = new Date();
  const weekStart = new Date(now);
  weekStart.setDate(now.getDate() - now.getDay());
  weekStart.setHours(0, 0, 0, 0);

  const weeklyHours = myEntries
    .filter(e => new Date(e.clockIn) >= weekStart && e.clockOut)
    .reduce((s, e) => s + (e.hoursWorked || 0), 0);

  const todayHours = myEntries
    .filter(e => new Date(e.clockIn).toDateString() === now.toDateString() && e.clockOut)
    .reduce((s, e) => s + (e.hoursWorked || 0), 0);

  const activeWOs = workOrders.filter(w => !["delivered", "ready_for_pickup"].includes(w.stage));
  const isClockedIn = !!activeEntry;
  const activeWO = activeEntry?.workOrderId ? workOrders.find(w => w.id === activeEntry.workOrderId) : null;

  const getUserName = (userId: number) => {
    const u = allUsers.find(u => u.id === userId);
    return u?.displayName || `User #${userId}`;
  };

  const isClockInBusy = gettingLocation || clockInMutation.isPending;
  const clockInLabel = gettingLocation
    ? "Getting location..."
    : clockInMutation.isPending
    ? "Clocking in..."
    : "Clock In";

  return (
    <div className="p-6 space-y-6">
      {/* ── Outside-geofence confirmation dialog ───────────────────────────── */}
      <Dialog open={outsideDialogOpen} onOpenChange={setOutsideDialogOpen}>
        <DialogContent className="bg-[#161624] border border-white/10 text-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display text-white">
              <AlertTriangle size={18} className="text-amber-400" />
              Outside Office Location
            </DialogTitle>
            <DialogDescription className="font-body text-zinc-400">
              You appear to be outside the office geofence ({GEOFENCE_RADIUS_MILES} mile radius around Dallas, TX).
              Are you sure you want to clock in?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              className="border-white/10 text-zinc-300 hover:bg-white/5 font-body"
              onClick={handleCancelOutsideDialog}
              data-testid="button-geofence-cancel"
            >
              Cancel
            </Button>
            <Button
              className="bg-amber-500 hover:bg-amber-400 text-black font-body font-semibold"
              onClick={handleClockInAnyway}
              data-testid="button-clock-in-anyway"
            >
              Clock In Anyway
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <div>
        <h1 className="text-xl font-display font-bold text-white">Time Clock</h1>
        <p className="text-xs text-zinc-500 font-body mt-0.5">
          {isAdmin ? "All technician time entries" : `Clock in/out per work order · ${user?.displayName}`}
        </p>
      </div>

      {/* ── Admin: Geofence Settings panel ─────────────────────────────────── */}
      {isAdmin && (
        <div
          className="bg-[#161624] border border-amber-500/20 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center gap-4"
          data-testid="geofence-settings-panel"
        >
          <div className="flex items-center gap-2 shrink-0">
            <Shield size={15} className="text-amber-400" />
            <span className="text-sm font-semibold font-display text-amber-400">Geofence Settings</span>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs font-body text-zinc-400">
            <span>
              <span className="text-zinc-500">Office location: </span>
              <span className="text-white">Dallas, TX (default)</span>
            </span>
            <span>
              <span className="text-zinc-500">Radius: </span>
              <span className="text-white">{GEOFENCE_RADIUS_MILES} miles</span>
            </span>
            <span className="text-zinc-600 italic">
              Contact your system administrator to change the geofence location.
            </span>
          </div>
        </div>
      )}

      {/* ── Clock Panel ────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Clock In / Out card */}
        <div
          className={`bg-[#161624] border rounded-lg p-5 ${isClockedIn ? "border-emerald-500/30" : "border-white/5"}`}
        >
          <div className="flex items-center gap-2 mb-4">
            <Clock size={15} className={isClockedIn ? "text-emerald-400" : "text-amber-400"} />
            <span className="text-sm font-semibold font-display text-white">
              {isClockedIn ? "Currently Clocked In" : "Clock In"}
            </span>
          </div>

          {isClockedIn && activeEntry ? (
            <div className="space-y-3">
              <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-3">
                <div className="text-xs text-emerald-400 font-body">Active since</div>
                <div className="text-lg font-bold font-display text-white mt-0.5">
                  {fmtTime(activeEntry.clockIn)}
                </div>
                {activeWO && (
                  <div className="text-xs text-zinc-400 font-body mt-1">
                    {activeWO.woNumber} · {activeWO.vehicleInfo}
                  </div>
                )}
                {(activeEntry as any).geofenceStatus && (
                  <div className="mt-2">
                    <LocationDot status={(activeEntry as any).geofenceStatus as GeofenceStatus} />
                  </div>
                )}
              </div>
              <Button
                className="w-full bg-red-600 text-white hover:bg-red-500 font-body text-sm font-semibold"
                onClick={handleClockOut}
                disabled={clockOutMutation.isPending}
                data-testid="button-clock-out"
              >
                <Square size={14} className="mr-2" />
                {clockOutMutation.isPending ? "Clocking out..." : "Clock Out"}
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <div className="text-xs text-zinc-400 font-body mb-1.5">Work Order (optional)</div>
                <Select value={selectedWO} onValueChange={setSelectedWO} data-testid="select-work-order">
                  <SelectTrigger className="bg-white/5 border-white/10 text-sm font-body">
                    <SelectValue placeholder="Select work order..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" className="font-body text-sm">
                      General (no WO)
                    </SelectItem>
                    {activeWOs.map(wo => (
                      <SelectItem key={wo.id} value={String(wo.id)} className="font-body text-sm">
                        {wo.woNumber} — {wo.vehicleInfo || "No vehicle info"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <Button
                className="w-full bg-emerald-600 text-white hover:bg-emerald-500 font-body text-sm font-semibold"
                onClick={handleClockIn}
                disabled={isClockInBusy}
                data-testid="button-clock-in"
              >
                {gettingLocation ? (
                  <MapPin size={14} className="mr-2 animate-pulse" />
                ) : (
                  <Play size={14} className="mr-2" />
                )}
                {clockInLabel}
              </Button>
            </div>
          )}
        </div>

        {/* Today */}
        <div className="kpi-card">
          <div className="flex items-center gap-2 mb-2">
            <Timer size={14} className="text-amber-400" />
            <span className="text-xs text-zinc-500 font-body">Today</span>
          </div>
          <div className="text-2xl font-bold font-display text-white">{fmtDur(todayHours)}</div>
          <div className="text-xs text-zinc-600 font-body mt-1">
            {myEntries.filter(e => new Date(e.clockIn).toDateString() === now.toDateString()).length} entries
          </div>
        </div>

        {/* This Week */}
        <div className="kpi-card">
          <div className="flex items-center gap-2 mb-2">
            <Calendar size={14} className="text-violet-400" />
            <span className="text-xs text-zinc-500 font-body">This Week</span>
          </div>
          <div className="text-2xl font-bold font-display text-white">{fmtDur(weeklyHours)}</div>
          <div className="text-xs text-zinc-600 font-body mt-1">
            {myEntries.filter(e => new Date(e.clockIn) >= weekStart).length} entries
          </div>
        </div>
      </div>

      {/* ── Time Entries Table ─────────────────────────────────────────────── */}
      <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
        <div className="section-header">{isAdmin ? "All Time Entries" : "My Time Entries"}</div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5">
                {isAdmin && (
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Tech</th>
                )}
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Date</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Clock In</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Clock Out</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Work Order</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Location</th>
                <th className="text-right px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Hours</th>
              </tr>
            </thead>
            <tbody>
              {myEntries.slice(0, 30).map(entry => {
                const wo = entry.workOrderId ? workOrders.find(w => w.id === entry.workOrderId) : null;
                const geoStatus = ((entry as any).geofenceStatus as GeofenceStatus) || "unknown";
                return (
                  <tr
                    key={entry.id}
                    className="border-b border-white/5 hover:bg-white/3 transition-colors"
                    data-testid={`time-entry-${entry.id}`}
                  >
                    {isAdmin && (
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5 text-xs text-white font-body">
                          <User size={11} className="text-zinc-500" />
                          {getUserName(entry.userId)}
                        </div>
                      </td>
                    )}
                    <td className="px-4 py-2.5 text-xs text-zinc-400 font-body">{fmtDate(entry.clockIn)}</td>
                    <td className="px-4 py-2.5 text-xs text-white font-body">{fmtTime(entry.clockIn)}</td>
                    <td className="px-4 py-2.5 text-xs font-body">
                      {entry.clockOut ? (
                        <span className="text-white">{fmtTime(entry.clockOut)}</span>
                      ) : (
                        <span className="text-emerald-400 animate-pulse">Active</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      {wo ? (
                        <span className="text-xs text-amber-400 font-body">{wo.woNumber}</span>
                      ) : (
                        <span className="text-xs text-zinc-600 font-body">—</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5" data-testid={`geofence-status-${entry.id}`}>
                      <LocationDot status={geoStatus} />
                    </td>
                    <td className="px-4 py-2.5 text-right text-xs font-semibold font-body text-white">
                      {entry.hoursWorked ? fmtDur(entry.hoursWorked) : "—"}
                    </td>
                  </tr>
                );
              })}
              {myEntries.length === 0 && (
                <tr>
                  <td
                    colSpan={isAdmin ? 7 : 6}
                    className="px-4 py-8 text-center text-zinc-600 text-sm font-body"
                  >
                    No time entries yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
