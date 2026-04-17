import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { BarChart3, TrendingUp, DollarSign, Clock, Wrench, Package, Truck, ChevronDown, ChevronRight, Download } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, Legend } from "recharts";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";

function fmtCurrency(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

const STAGE_LABELS: Record<string, string> = {
  prospect: "Prospect",
  quote_sent: "Quote Sent",
  po_received: "PO Received",
  in_production: "In Production",
  delivered: "Delivered",
  lost: "Lost",
};

function VehicleUnitsTab() {
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());
  const [showAll, setShowAll] = useState(false);

  const { data = [], isLoading } = useQuery<any[]>({
    queryKey: ["/api/reporting/vehicle-units"],
    queryFn: () => apiRequest("GET", "/api/reporting/vehicle-units").then(r => r.json()),
  });

  const totalUnits = data.reduce((s: number, r: any) => s + r.totalUnits, 0);
  const totalValue = data.reduce((s: number, r: any) => s + r.totalValue, 0);
  const totalOwed = data.reduce((s: number, r: any) => s + r.amountOwed, 0);
  const needsPickup = data.reduce((s: number, r: any) => s + r.unitsNeedingPickup, 0);

  function toggleRow(id: number) {
    setExpandedRows(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function exportCsv() {
    const rows = [
      ["Customer", "Total Units", "Total Value", "Amount Paid", "Outstanding", "Needs Pickup"],
      ...data.map((r: any) => [
        r.customerName, r.totalUnits, r.totalValue, r.amountPaid, r.amountOwed, r.unitsNeedingPickup
      ])
    ];
    const csv = rows.map(r => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "vehicle-units.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4" data-testid="vehicle-units-section">
      {/* Summary KPIs */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: "Total Units in System", value: totalUnits, color: "text-violet-400", bg: "bg-violet-500/10" },
          { label: "Ready for Pickup", value: needsPickup, color: "text-amber-400", bg: "bg-amber-500/10" },
          { label: "Total AR Outstanding", value: fmtCurrency(totalOwed), color: "text-red-400", bg: "bg-red-500/10" },
          { label: "Total Fleet Value", value: fmtCurrency(totalValue), color: "text-emerald-400", bg: "bg-emerald-500/10" },
        ].map(k => (
          <div key={k.label} className="kpi-card">
            <div className={`w-7 h-7 rounded-md ${k.bg} flex items-center justify-center mb-2`}>
              <Truck size={13} className={k.color} />
            </div>
            <div className="text-lg font-bold font-display text-white">{k.value}</div>
            <div className="text-[10px] text-zinc-500 font-body mt-0.5">{k.label}</div>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/5">
          <span className="text-xs font-semibold font-display text-white">Customer Vehicle Units</span>
          <Button
            size="sm"
            variant="outline"
            className="border-white/10 text-zinc-400 hover:text-white h-7 text-xs font-body"
            onClick={exportCsv}
            data-testid="button-export-csv"
          >
            <Download size={12} className="mr-1" /> Export CSV
          </Button>
        </div>
        {isLoading ? (
          <div className="p-8 text-center text-zinc-600 text-sm font-body">Loading...</div>
        ) : data.length === 0 ? (
          <div className="p-8 text-center text-zinc-600 text-sm font-body">No vehicle data yet</div>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-white/5">
                <th className="text-left px-4 py-2.5 text-zinc-500 font-body font-semibold w-6"></th>
                <th className="text-left px-4 py-2.5 text-zinc-500 font-body font-semibold">Customer</th>
                <th className="text-left px-4 py-2.5 text-zinc-500 font-body font-semibold">Units</th>
                <th className="text-left px-4 py-2.5 text-zinc-500 font-body font-semibold">Total Value</th>
                <th className="text-left px-4 py-2.5 text-zinc-500 font-body font-semibold">Paid</th>
                <th className="text-left px-4 py-2.5 text-zinc-500 font-body font-semibold">Outstanding</th>
                <th className="text-left px-4 py-2.5 text-zinc-500 font-body font-semibold">Needs Pickup</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row: any) => (
                <>
                  <tr
                    key={row.customerId}
                    className="border-b border-white/5 hover:bg-white/3 cursor-pointer transition-colors"
                    onClick={() => toggleRow(row.customerId)}
                    data-testid={`vehicle-row-${row.customerId}`}
                  >
                    <td className="px-4 py-2.5">
                      {expandedRows.has(row.customerId)
                        ? <ChevronDown size={12} className="text-zinc-500" />
                        : <ChevronRight size={12} className="text-zinc-500" />}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-white font-body">{row.customerName}</td>
                    <td className="px-4 py-2.5 text-zinc-300 font-body">{row.totalUnits}</td>
                    <td className="px-4 py-2.5 text-zinc-300 font-body">{fmtCurrency(row.totalValue)}</td>
                    <td className="px-4 py-2.5 text-emerald-400 font-body">{fmtCurrency(row.amountPaid)}</td>
                    <td className="px-4 py-2.5">
                      <span className={row.amountOwed > 0 ? "text-red-400 font-body" : "text-zinc-500 font-body"}>
                        {fmtCurrency(row.amountOwed)}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      {row.unitsNeedingPickup > 0 ? (
                        <span className="bg-amber-500/15 text-amber-400 px-1.5 py-0.5 rounded text-[10px] font-semibold font-body">
                          {row.unitsNeedingPickup} unit{row.unitsNeedingPickup !== 1 ? "s" : ""}
                        </span>
                      ) : <span className="text-zinc-600 font-body">—</span>}
                    </td>
                  </tr>
                  {expandedRows.has(row.customerId) && row.deals.map((deal: any) => (
                    <tr key={deal.id} className="border-b border-white/3 bg-white/2" data-testid={`vehicle-deal-${deal.id}`}>
                      <td className="px-4 py-2"></td>
                      <td className="px-4 py-2 pl-8 text-zinc-400 font-body">{deal.vehicleInfo || "Vehicle"}</td>
                      <td className="px-4 py-2 text-zinc-500 font-body">—</td>
                      <td className="px-4 py-2 text-zinc-500 font-body">—</td>
                      <td className="px-4 py-2 text-zinc-500 font-body">—</td>
                      <td className="px-4 py-2 text-zinc-500 font-body">—</td>
                      <td className="px-4 py-2">
                        <span className="text-[10px] text-zinc-500 font-body capitalize">
                          {STAGE_LABELS[deal.stage] || deal.stage}
                          {deal.vin && <span className="ml-1 font-mono text-zinc-600">{deal.vin.slice(-6)}</span>}
                        </span>
                      </td>
                    </tr>
                  ))}
                </>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

function formatMonth(m: string) {
  const [y, mo] = m.split("-");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[Number(mo) - 1]} ${y.slice(2)}`;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[#1e1e30] border border-white/10 rounded-lg p-3 shadow-xl">
      <div className="text-xs font-semibold text-white font-body mb-1.5">{label}</div>
      {payload.map((p: any, i: number) => (
        <div key={i} className="flex items-center justify-between gap-4 text-xs font-body">
          <div className="flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
            <span className="text-zinc-400">{p.name}</span>
          </div>
          <span className="text-white font-semibold">
            {p.name === "Builds" ? p.value : fmt(p.value)}
          </span>
        </div>
      ))}
    </div>
  );
};

export default function Reporting() {
  const { canViewProfitability } = useAuth();
  const [activeTab, setActiveTab] = useState<"performance" | "vehicle-units">("performance");

  const { data, isLoading } = useQuery<{
    monthlyData: { month: string; completedBuilds: number; revenue: number; totalCost: number }[];
    avgBuildCost: number;
    avgBuildTime: number;
    avgBuildRetail: number;
    cogsPerBuild: number;
    totalRevenue: number;
    totalCost: number;
    totalBuilds: number;
  }>({
    queryKey: ["/api/reporting"],
    queryFn: () => apiRequest("GET", "/api/reporting").then(r => r.json()),
  });

  const chartData = (data?.monthlyData || []).map(d => ({
    ...d,
    month: formatMonth(d.month),
    profit: d.revenue - d.totalCost,
  }));

  const kpis = [
    { label: "Total Builds (12mo)", value: data?.totalBuilds ?? 0, icon: Wrench, color: "text-violet-400", bg: "bg-violet-500/10", format: (v: number) => String(v) },
    { label: "Total Revenue", value: data?.totalRevenue ?? 0, icon: DollarSign, color: "text-emerald-400", bg: "bg-emerald-500/10", format: fmt, showIfProfitable: false },
    ...(canViewProfitability ? [
      { label: "Total Profit", value: (data?.totalRevenue ?? 0) - (data?.totalCost ?? 0), icon: TrendingUp, color: "text-amber-400", bg: "bg-amber-500/10", format: fmt },
    ] : []),
    { label: "Avg Build Cost", value: data?.avgBuildCost ?? 0, icon: Package, color: "text-blue-400", bg: "bg-blue-500/10", format: fmt, profitOnly: true },
    { label: "Avg Build Time", value: data?.avgBuildTime ?? 0, icon: Clock, color: "text-orange-400", bg: "bg-orange-500/10", format: (v: number) => `${v.toFixed(1)}h` },
    { label: "Avg Build Retail", value: data?.avgBuildRetail ?? 0, icon: DollarSign, color: "text-emerald-400", bg: "bg-emerald-500/10", format: fmt },
    ...(canViewProfitability ? [
      { label: "COGS per Build", value: data?.cogsPerBuild ?? 0, icon: Package, color: "text-red-400", bg: "bg-red-500/10", format: fmt },
    ] : []),
  ].filter(k => !k.profitOnly || canViewProfitability);

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-display font-bold text-white">Reporting & Analytics</h1>
          <p className="text-xs text-zinc-500 font-body mt-0.5">Rolling 12-month performance · Month-over-month trends</p>
        </div>
        <div className="flex gap-1" data-testid="reporting-tabs">
          <button
            className={`px-3 py-1.5 rounded text-xs font-body font-medium transition-colors ${activeTab === "performance" ? "bg-amber-500 text-black" : "bg-[#161624] text-zinc-400 hover:text-white border border-white/5"}`}
            onClick={() => setActiveTab("performance")}
            data-testid="tab-performance"
          >
            Performance
          </button>
          <button
            className={`px-3 py-1.5 rounded text-xs font-body font-medium transition-colors ${activeTab === "vehicle-units" ? "bg-amber-500 text-black" : "bg-[#161624] text-zinc-400 hover:text-white border border-white/5"}`}
            onClick={() => setActiveTab("vehicle-units")}
            data-testid="tab-vehicle-units"
          >
            Vehicle Units
          </button>
        </div>
      </div>

      {activeTab === "vehicle-units" && <VehicleUnitsTab />}
      {activeTab === "performance" && <>

      {/* KPI Grid */}
      <div className={`grid gap-3 ${canViewProfitability ? "grid-cols-3 lg:grid-cols-7" : "grid-cols-2 lg:grid-cols-5"}`} data-testid="reporting-kpi-grid">
        {kpis.map(({ label, value, icon: Icon, color, bg, format }) => (
          <div key={label} className="kpi-card">
            <div className={`w-8 h-8 rounded-md ${bg} flex items-center justify-center mb-2`}>
              <Icon size={15} className={color} />
            </div>
            <div className={`text-lg font-bold font-display text-white ${isLoading ? "text-zinc-600" : ""}`}>
              {isLoading ? "—" : format(value)}
            </div>
            <div className="text-[10px] text-zinc-500 font-body leading-tight mt-0.5">{label}</div>
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* MoM Revenue & Builds */}
        <div className="bg-[#161624] border border-white/5 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-4">
            <BarChart3 size={14} className="text-amber-400" />
            <span className="text-sm font-semibold font-display text-white">MoM Completed Builds & Revenue</span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} barGap={2}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="month" tick={{ fill: "#71717a", fontSize: 10, fontFamily: "DM Sans" }} axisLine={false} tickLine={false} />
                <YAxis yAxisId="left" tick={{ fill: "#71717a", fontSize: 10, fontFamily: "DM Sans" }} axisLine={false} tickLine={false} tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} />
                <YAxis yAxisId="right" orientation="right" tick={{ fill: "#71717a", fontSize: 10, fontFamily: "DM Sans" }} axisLine={false} tickLine={false} />
                <Tooltip content={<CustomTooltip />} />
                <Legend iconSize={8} wrapperStyle={{ fontSize: "11px", fontFamily: "DM Sans" }} />
                <Bar yAxisId="left" dataKey="revenue" name="Revenue" fill="#F59E0B" radius={[3, 3, 0, 0]} />
                <Bar yAxisId="right" dataKey="completedBuilds" name="Builds" fill="#8B5CF6" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Profit Trend (admin/warehouse only) or Build Time Trend */}
        <div className="bg-[#161624] border border-white/5 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp size={14} className="text-emerald-400" />
            <span className="text-sm font-semibold font-display text-white">
              {canViewProfitability ? "Revenue vs Cost Trend" : "Monthly Build Volume"}
            </span>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              {canViewProfitability ? (
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="month" tick={{ fill: "#71717a", fontSize: 10, fontFamily: "DM Sans" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "#71717a", fontSize: 10, fontFamily: "DM Sans" }} axisLine={false} tickLine={false} tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} />
                  <Tooltip content={<CustomTooltip />} />
                  <Legend iconSize={8} wrapperStyle={{ fontSize: "11px", fontFamily: "DM Sans" }} />
                  <Line type="monotone" dataKey="revenue" name="Revenue" stroke="#10B981" strokeWidth={2} dot={{ r: 3, fill: "#10B981" }} />
                  <Line type="monotone" dataKey="totalCost" name="Cost" stroke="#EF4444" strokeWidth={2} dot={{ r: 3, fill: "#EF4444" }} />
                  <Line type="monotone" dataKey="profit" name="Profit" stroke="#F59E0B" strokeWidth={2} dot={{ r: 3, fill: "#F59E0B" }} />
                </LineChart>
              ) : (
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="month" tick={{ fill: "#71717a", fontSize: 10, fontFamily: "DM Sans" }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "#71717a", fontSize: 10, fontFamily: "DM Sans" }} axisLine={false} tickLine={false} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="completedBuilds" name="Builds" fill="#8B5CF6" radius={[3, 3, 0, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>
      </div>
      </>}
    </div>
  );
}
