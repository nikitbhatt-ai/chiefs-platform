import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Link } from "wouter";
import {
  Wrench, FileText, Package, Bot, Users, TrendingUp, AlertTriangle,
  Clock, CheckCircle, ChevronRight, DollarSign, ShoppingCart, Timer, BarChart3
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import type { WorkOrder, AgentLog, Quote, PurchaseOrder } from "@shared/schema";

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

const stageColors: Record<string, string> = {
  po_received: "bg-amber-500/15 text-amber-400",
  parts_sourcing: "bg-orange-500/15 text-orange-400",
  vehicle_in: "bg-blue-500/15 text-blue-400",
  upfitting: "bg-violet-500/15 text-violet-400",
  qc_review: "bg-yellow-500/15 text-yellow-300",
  ready_for_pickup: "bg-emerald-500/15 text-emerald-400",
  delivered: "bg-zinc-500/15 text-zinc-400",
};

const stageLabel: Record<string, string> = {
  po_received: "PO Received", parts_sourcing: "Parts Sourcing", vehicle_in: "Vehicle In",
  upfitting: "Upfitting", qc_review: "QC Review", ready_for_pickup: "Ready for Pickup", delivered: "Delivered",
};

const agentColors: Record<string, string> = {
  "Quote Agent": "text-amber-400", "Inventory Agent": "text-emerald-400",
  "Workflow Agent": "text-violet-400", "Comms Agent": "text-blue-400", "Collections Agent": "text-red-400",
};

type DashboardView = "sales" | "owner" | "operations";

export default function Dashboard() {
  const { user, hasRole, canViewProfitability } = useAuth();
  const defaultView: DashboardView = hasRole("admin") ? "owner" : hasRole("sales") ? "sales" : "operations";
  const [view, setView] = useState<DashboardView>(defaultView);

  const { data: stats, isLoading: statsLoading } = useQuery({
    queryKey: ["/api/dashboard/stats"],
    queryFn: () => apiRequest("GET", "/api/dashboard/stats").then(r => r.json()),
  });

  const { data: workOrders = [] } = useQuery<WorkOrder[]>({
    queryKey: ["/api/work-orders"],
    queryFn: () => apiRequest("GET", "/api/work-orders").then(r => r.json()),
  });

  const { data: agentLogs = [] } = useQuery<AgentLog[]>({
    queryKey: ["/api/agent-logs"],
    queryFn: () => apiRequest("GET", "/api/agent-logs").then(r => r.json()),
  });

  const { data: quotes = [] } = useQuery<Quote[]>({
    queryKey: ["/api/quotes"],
    queryFn: () => apiRequest("GET", "/api/quotes").then(r => r.json()),
  });

  const { data: purchaseOrders = [] } = useQuery<PurchaseOrder[]>({
    queryKey: ["/api/purchase-orders"],
    queryFn: () => apiRequest("GET", "/api/purchase-orders").then(r => r.json()),
  });

  const { data: reporting } = useQuery<any>({
    queryKey: ["/api/reporting"],
    queryFn: () => apiRequest("GET", "/api/reporting").then(r => r.json()),
  });

  const activeWOs = workOrders.filter(w => w.stage !== "delivered").slice(0, 5);
  const pendingAgents = agentLogs.filter(l => l.status === "pending").slice(0, 4);
  const recentQuotes = quotes.slice(0, 4);

  // Views available based on role
  const availableViews: { value: DashboardView; label: string }[] = [];
  if (hasRole("admin", "sales")) availableViews.push({ value: "sales", label: "Sales" });
  if (hasRole("admin")) availableViews.push({ value: "owner", label: "Owner" });
  if (hasRole("admin", "warehouse", "tech")) availableViews.push({ value: "operations", label: "Operations" });

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-display font-bold text-white">
            {view === "sales" ? "Sales Dashboard" : view === "owner" ? "Owner Dashboard" : "Operations Dashboard"}
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5 font-body">
            Welcome back, {user?.displayName} · {user?.role.charAt(0).toUpperCase()}{user?.role.slice(1)}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {/* View switcher */}
          {availableViews.length > 1 && (
            <div className="flex gap-1 bg-white/5 rounded-lg p-1">
              {availableViews.map(v => (
                <button
                  key={v.value}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold font-body transition-colors ${view === v.value ? "bg-amber-500 text-black" : "text-zinc-400 hover:text-white"}`}
                  onClick={() => setView(v.value)}
                  data-testid={`view-${v.value}`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          )}
          <div className="text-xs text-zinc-600 font-body">
            {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
          </div>
        </div>
      </div>

      {/* ─── SALES VIEW ─────────────────────────────────────────────────── */}
      {view === "sales" && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: "Open Deals", value: stats?.openDeals ?? "—", icon: TrendingUp, color: "text-blue-400", bg: "bg-blue-500/10", link: "/crm" },
              { label: "Pending Quotes", value: stats?.pendingQuotes ?? "—", icon: FileText, color: "text-amber-400", bg: "bg-amber-500/10", link: "/quotes" },
              { label: "Total Customers", value: stats?.totalCustomers ?? "—", icon: Users, color: "text-emerald-400", bg: "bg-emerald-500/10", link: "/crm" },
              { label: "Active Work Orders", value: stats?.activeWorkOrders ?? "—", icon: Wrench, color: "text-violet-400", bg: "bg-violet-500/10", link: "/work-orders" },
            ].map(({ label, value, icon: Icon, color, bg, link }) => (
              <Link key={label} href={link}>
                <div className="kpi-card hover:border-amber-500/20 transition-all cursor-pointer">
                  <div className={`w-8 h-8 rounded-md ${bg} flex items-center justify-center mb-3`}>
                    <Icon size={16} className={color} />
                  </div>
                  <div className={`text-2xl font-bold font-display ${statsLoading ? "text-zinc-600" : "text-white"}`}>{value}</div>
                  <div className="text-xs text-zinc-500 mt-0.5 font-body">{label}</div>
                </div>
              </Link>
            ))}
          </div>

          {/* Recent Quotes */}
          <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
              <div className="flex items-center gap-2">
                <FileText size={14} className="text-amber-400" />
                <span className="text-sm font-semibold font-display text-white">Recent Quotes</span>
              </div>
              <Link href="/quotes">
                <span className="text-xs text-zinc-500 hover:text-amber-400 transition-colors flex items-center gap-1 cursor-pointer font-body">
                  All quotes <ChevronRight size={12} />
                </span>
              </Link>
            </div>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/5">
                  <th className="text-left px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Quote #</th>
                  <th className="text-left px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Sales Rep</th>
                  <th className="text-left px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Status</th>
                  <th className="text-right px-4 py-2 text-xs text-zinc-500 font-semibold font-body">Total</th>
                </tr>
              </thead>
              <tbody>
                {recentQuotes.map(q => (
                  <tr key={q.id} className="border-b border-white/5 hover:bg-white/3 transition-colors">
                    <td className="px-4 py-3 text-amber-400 font-semibold font-body text-sm">{q.quoteNumber}</td>
                    <td className="px-4 py-3 text-zinc-400 font-body text-xs">{q.salesRep || "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`badge-status ${stageColors[q.status] || "bg-zinc-500/15 text-zinc-400"}`}>
                        {q.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-white font-semibold font-body text-sm text-right">{fmt(q.grandTotal || 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* ─── OWNER VIEW ──────────────────────────────────────────────────── */}
      {view === "owner" && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-8 gap-3">
            {[
              { label: "Active WOs", value: stats?.activeWorkOrders ?? "—", icon: Wrench, color: "text-violet-400", bg: "bg-violet-500/10" },
              { label: "Pending Quotes", value: stats?.pendingQuotes ?? "—", icon: FileText, color: "text-amber-400", bg: "bg-amber-500/10" },
              { label: "Open Deals", value: stats?.openDeals ?? "—", icon: TrendingUp, color: "text-blue-400", bg: "bg-blue-500/10" },
              { label: "Customers", value: stats?.totalCustomers ?? "—", icon: Users, color: "text-emerald-400", bg: "bg-emerald-500/10" },
              { label: "Open POs", value: stats?.openPOs ?? "—", icon: ShoppingCart, color: "text-orange-400", bg: "bg-orange-500/10" },
              { label: "Low Stock", value: stats?.lowStockParts ?? "—", icon: Package, color: "text-red-400", bg: "bg-red-500/10", alert: (stats?.lowStockParts ?? 0) > 0 },
              { label: "Agent Queue", value: stats?.agentQueue ?? "—", icon: Bot, color: "text-amber-400", bg: "bg-amber-500/10", alert: (stats?.agentQueue ?? 0) > 0 },
              { label: "Active Techs", value: stats?.activeTechs ?? "—", icon: Timer, color: "text-emerald-400", bg: "bg-emerald-500/10" },
            ].map(({ label, value, icon: Icon, color, bg, alert }) => (
              <div key={label} className="kpi-card relative">
                {alert && <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-red-500 animate-pulse" />}
                <div className={`w-8 h-8 rounded-md ${bg} flex items-center justify-center mb-3`}>
                  <Icon size={16} className={color} />
                </div>
                <div className={`text-2xl font-bold font-display ${statsLoading ? "text-zinc-600" : "text-white"}`}>{value}</div>
                <div className="text-xs text-zinc-500 mt-0.5 font-body leading-tight">{label}</div>
              </div>
            ))}
          </div>

          {/* Owner-specific: Revenue + Profit KPIs */}
          {reporting && (
            <div className="grid grid-cols-4 gap-3">
              <div className="kpi-card">
                <div className="text-xs text-zinc-500 font-body">Total Revenue (12mo)</div>
                <div className="text-xl font-bold font-display text-emerald-400 mt-1">{fmt(reporting.totalRevenue || 0)}</div>
              </div>
              <div className="kpi-card">
                <div className="text-xs text-zinc-500 font-body">Total Profit (12mo)</div>
                <div className="text-xl font-bold font-display text-amber-400 mt-1">{fmt((reporting.totalRevenue || 0) - (reporting.totalCost || 0))}</div>
              </div>
              <div className="kpi-card">
                <div className="text-xs text-zinc-500 font-body">Avg Build Cost</div>
                <div className="text-xl font-bold font-display text-white mt-1">{fmt(reporting.avgBuildCost || 0)}</div>
              </div>
              <div className="kpi-card">
                <div className="text-xs text-zinc-500 font-body">COGS per Build</div>
                <div className="text-xl font-bold font-display text-red-400 mt-1">{fmt(reporting.cogsPerBuild || 0)}</div>
              </div>
            </div>
          )}

          {/* Active WOs + Agent Queue side by side */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="lg:col-span-2 bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
                <div className="flex items-center gap-2">
                  <Wrench size={14} className="text-amber-400" />
                  <span className="text-sm font-semibold font-display text-white">Active Work Orders</span>
                </div>
                <Link href="/work-orders">
                  <span className="text-xs text-zinc-500 hover:text-amber-400 transition-colors flex items-center gap-1 cursor-pointer font-body">View all <ChevronRight size={12} /></span>
                </Link>
              </div>
              <div className="divide-y divide-white/5">
                {activeWOs.map(wo => (
                  <div key={wo.id} className="px-4 py-3 hover:bg-white/3 transition-colors">
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="text-sm font-semibold text-white font-display">{wo.woNumber}</div>
                        <div className="text-xs text-zinc-500 mt-0.5 font-body">{wo.vehicleInfo}</div>
                      </div>
                      <div className="flex flex-col items-end gap-1.5">
                        <span className={`badge-status ${stageColors[wo.stage] || "bg-zinc-500/15 text-zinc-400"}`}>{stageLabel[wo.stage] || wo.stage}</span>
                        <div className="flex items-center gap-1 text-xs text-zinc-600 font-body"><Clock size={10} />{wo.actualHours}h / {wo.estimatedHours}h</div>
                      </div>
                    </div>
                    <div className="mt-2 h-1 bg-white/5 rounded-full overflow-hidden">
                      <div className="h-full bg-amber-500 rounded-full transition-all" style={{ width: `${Math.min(100, ((wo.actualHours || 0) / (wo.estimatedHours || 1)) * 100)}%` }} />
                    </div>
                  </div>
                ))}
                {activeWOs.length === 0 && <div className="px-4 py-8 text-center text-zinc-600 text-sm font-body">No active work orders</div>}
              </div>
            </div>

            {/* Agent Queue */}
            <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
                <div className="flex items-center gap-2">
                  <Bot size={14} className="text-amber-400" />
                  <span className="text-sm font-semibold font-display text-white">Agent Queue</span>
                </div>
                <Link href="/agents"><span className="text-xs text-zinc-500 hover:text-amber-400 transition-colors flex items-center gap-1 cursor-pointer font-body">Review <ChevronRight size={12} /></span></Link>
              </div>
              <div className="divide-y divide-white/5">
                {pendingAgents.length === 0 ? (
                  <div className="px-4 py-8 text-center text-zinc-600 text-sm font-body"><CheckCircle size={20} className="text-emerald-500 mx-auto mb-2" />Queue clear</div>
                ) : pendingAgents.map(log => (
                  <div key={log.id} className="px-4 py-3 hover:bg-white/3 transition-colors">
                    <div className="flex items-center gap-2 mb-1">
                      <Bot size={11} className={agentColors[log.agentName] || "text-zinc-400"} />
                      <span className={`text-xs font-semibold font-body ${agentColors[log.agentName] || "text-zinc-400"}`}>{log.agentName}</span>
                    </div>
                    <p className="text-xs text-zinc-400 font-body leading-snug line-clamp-2">{log.outputSummary}</p>
                    <span className="text-[10px] text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded font-body mt-2 inline-block">PENDING REVIEW</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* ─── OPERATIONS VIEW ─────────────────────────────────────────────── */}
      {view === "operations" && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
            {[
              { label: "Active WOs", value: stats?.activeWorkOrders ?? "—", icon: Wrench, color: "text-violet-400", bg: "bg-violet-500/10", link: "/work-orders" },
              { label: "Open POs", value: stats?.openPOs ?? "—", icon: ShoppingCart, color: "text-orange-400", bg: "bg-orange-500/10", link: "/purchase-orders" },
              { label: "Low Stock", value: stats?.lowStockParts ?? "—", icon: Package, color: "text-red-400", bg: "bg-red-500/10", link: "/inventory", alert: (stats?.lowStockParts ?? 0) > 0 },
              { label: "Active Techs", value: stats?.activeTechs ?? "—", icon: Timer, color: "text-emerald-400", bg: "bg-emerald-500/10", link: "/timeclock" },
              { label: "Agent Queue", value: stats?.agentQueue ?? "—", icon: Bot, color: "text-amber-400", bg: "bg-amber-500/10", link: "/agents", alert: (stats?.agentQueue ?? 0) > 0 },
              { label: "Pending Quotes", value: stats?.pendingQuotes ?? "—", icon: FileText, color: "text-amber-400", bg: "bg-amber-500/10", link: "/quotes" },
            ].map(({ label, value, icon: Icon, color, bg, link, alert }) => (
              <Link key={label} href={link}>
                <div className="kpi-card hover:border-amber-500/20 transition-all cursor-pointer relative">
                  {alert && <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-red-500 animate-pulse" />}
                  <div className={`w-8 h-8 rounded-md ${bg} flex items-center justify-center mb-3`}>
                    <Icon size={16} className={color} />
                  </div>
                  <div className={`text-2xl font-bold font-display ${statsLoading ? "text-zinc-600" : "text-white"}`}>{value}</div>
                  <div className="text-xs text-zinc-500 mt-0.5 font-body">{label}</div>
                </div>
              </Link>
            ))}
          </div>

          {/* Active Work Orders full width */}
          <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
              <div className="flex items-center gap-2">
                <Wrench size={14} className="text-amber-400" />
                <span className="text-sm font-semibold font-display text-white">Active Work Orders</span>
              </div>
              <Link href="/work-orders"><span className="text-xs text-zinc-500 hover:text-amber-400 transition-colors flex items-center gap-1 cursor-pointer font-body">View all <ChevronRight size={12} /></span></Link>
            </div>
            <div className="divide-y divide-white/5">
              {activeWOs.map(wo => (
                <div key={wo.id} className="px-4 py-3 hover:bg-white/3 transition-colors">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-sm font-semibold text-white font-display">{wo.woNumber}</div>
                      <div className="text-xs text-zinc-500 mt-0.5 font-body">{wo.vehicleInfo}</div>
                      {wo.assignedTech && <div className="text-xs text-zinc-600 mt-0.5 font-body">Tech: {wo.assignedTech}</div>}
                    </div>
                    <div className="flex flex-col items-end gap-1.5">
                      <span className={`badge-status ${stageColors[wo.stage] || "bg-zinc-500/15 text-zinc-400"}`}>{stageLabel[wo.stage] || wo.stage}</span>
                      <div className="flex items-center gap-1 text-xs text-zinc-600 font-body"><Clock size={10} />{wo.actualHours}h / {wo.estimatedHours}h</div>
                    </div>
                  </div>
                  <div className="mt-2 h-1 bg-white/5 rounded-full overflow-hidden">
                    <div className="h-full bg-amber-500 rounded-full transition-all" style={{ width: `${Math.min(100, ((wo.actualHours || 0) / (wo.estimatedHours || 1)) * 100)}%` }} />
                  </div>
                </div>
              ))}
              {activeWOs.length === 0 && <div className="px-4 py-8 text-center text-zinc-600 text-sm font-body">No active work orders</div>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
