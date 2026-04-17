import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Clock, Play, Square, Wrench, Calendar, Timer, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/lib/auth";
import type { TimeEntry, WorkOrder, User as UserType } from "@shared/schema";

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

export default function TimeClock() {
  const { user, hasRole } = useAuth();
  const { toast } = useToast();
  const [selectedWO, setSelectedWO] = useState<string>("");

  const isAdmin = hasRole("admin", "warehouse");
  const effectiveUserId = user?.id;

  const { data: allEntries = [] } = useQuery<TimeEntry[]>({
    queryKey: ["/api/time-entries"],
    queryFn: () => apiRequest("GET", "/api/time-entries").then(r => r.json()),
  });

  const { data: activeEntry } = useQuery<TimeEntry | null>({
    queryKey: ["/api/time-entries/active", effectiveUserId],
    queryFn: () => effectiveUserId ? apiRequest("GET", `/api/time-entries/active/${effectiveUserId}`).then(r => r.json()) : Promise.resolve(null),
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
    mutationFn: (id: number) => apiRequest("POST", `/api/time-entries/${id}/clock-out`).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/time-entries"] });
      queryClient.invalidateQueries({ queryKey: ["/api/time-entries/active", effectiveUserId] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      toast({ title: "Clocked out" });
    },
  });

  const handleClockIn = () => {
    if (!effectiveUserId) return;
    clockInMutation.mutate({
      userId: effectiveUserId,
      workOrderId: selectedWO ? Number(selectedWO) : null,
      clockIn: new Date().toISOString(),
    });
  };

  const handleClockOut = () => {
    if (activeEntry) {
      clockOutMutation.mutate(activeEntry.id);
    }
  };

  // My entries (or all for admin)
  const myEntries = isAdmin ? allEntries : allEntries.filter(e => e.userId === effectiveUserId);

  // Group by date
  const entriesByDate = new Map<string, TimeEntry[]>();
  for (const e of myEntries) {
    const date = new Date(e.clockIn).toLocaleDateString();
    if (!entriesByDate.has(date)) entriesByDate.set(date, []);
    entriesByDate.get(date)!.push(e);
  }

  // Weekly total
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

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-display font-bold text-white">Time Clock</h1>
        <p className="text-xs text-zinc-500 font-body mt-0.5">
          {isAdmin ? "All technician time entries" : `Clock in/out per work order · ${user?.displayName}`}
        </p>
      </div>

      {/* Clock Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Clock In / Out Card */}
        <div className={`bg-[#161624] border rounded-lg p-5 ${isClockedIn ? "border-emerald-500/30" : "border-white/5"}`}>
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
                <div className="text-lg font-bold font-display text-white mt-0.5">{fmtTime(activeEntry.clockIn)}</div>
                {activeWO && (
                  <div className="text-xs text-zinc-400 font-body mt-1">{activeWO.woNumber} · {activeWO.vehicleInfo}</div>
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
                <Select value={selectedWO} onValueChange={setSelectedWO}>
                  <SelectTrigger className="bg-white/5 border-white/10 text-sm font-body">
                    <SelectValue placeholder="Select work order..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none" className="font-body text-sm">General (no WO)</SelectItem>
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
                disabled={clockInMutation.isPending}
                data-testid="button-clock-in"
              >
                <Play size={14} className="mr-2" />
                {clockInMutation.isPending ? "Clocking in..." : "Clock In"}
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

      {/* Time Entries Table */}
      <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
        <div className="section-header">
          {isAdmin ? "All Time Entries" : "My Time Entries"}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5">
                {isAdmin && <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Tech</th>}
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Date</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Clock In</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Clock Out</th>
                <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Work Order</th>
                <th className="text-right px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Hours</th>
              </tr>
            </thead>
            <tbody>
              {myEntries.slice(0, 30).map(entry => {
                const wo = entry.workOrderId ? workOrders.find(w => w.id === entry.workOrderId) : null;
                return (
                  <tr key={entry.id} className="border-b border-white/5 hover:bg-white/3 transition-colors" data-testid={`time-entry-${entry.id}`}>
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
                    <td className="px-4 py-2.5 text-right text-xs font-semibold font-body text-white">
                      {entry.hoursWorked ? fmtDur(entry.hoursWorked) : "—"}
                    </td>
                  </tr>
                );
              })}
              {myEntries.length === 0 && (
                <tr><td colSpan={isAdmin ? 6 : 5} className="px-4 py-8 text-center text-zinc-600 text-sm font-body">No time entries yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
