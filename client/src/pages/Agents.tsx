import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Bot, Check, X, Clock, FileText, Package, MessageSquare, DollarSign, Workflow, TrendingUp, Receipt, CreditCard, BarChart2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import type { AgentLog } from "@shared/schema";

function fmt(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

const agentDefs = [
  {
    name: "Quote Agent",
    trigger: "New quote initiated by sales rep",
    desc: "Reads template + live inventory pricing. Drafts full quote with fees, discounts, and estimated build time. Routes to admin for approval.",
    icon: FileText,
    color: "text-amber-400",
    bg: "bg-amber-500/10",
    border: "border-amber-500/20",
  },
  {
    name: "Inventory Agent",
    trigger: "PO received or stock at/below reorder point",
    desc: "Checks parts availability against the work order. Flags any shortages. Creates a draft purchase order for admin review.",
    icon: Package,
    color: "text-emerald-400",
    bg: "bg-emerald-500/10",
    border: "border-emerald-500/20",
  },
  {
    name: "Workflow Agent",
    trigger: "Work order stage change or SLA breach detected",
    desc: "Monitors all active work orders. Sends internal alert when a vehicle has been in a stage longer than the SLA threshold.",
    icon: Workflow,
    color: "text-violet-400",
    bg: "bg-violet-500/10",
    border: "border-violet-500/20",
  },
  {
    name: "Comms Agent",
    trigger: "Key lifecycle events triggered",
    desc: "Drafts customer-facing email at: PO confirmed, vehicle in, QC passed, ready for pickup. All drafts queued for human review before sending.",
    icon: MessageSquare,
    color: "text-blue-400",
    bg: "bg-blue-500/10",
    border: "border-blue-500/20",
  },
  {
    name: "Collections Agent",
    trigger: "Invoice overdue by configured number of days",
    desc: "Drafts follow-up email. Escalates by invoice age. Logs every action to the customer record for full visibility.",
    icon: DollarSign,
    color: "text-red-400",
    bg: "bg-red-500/10",
    border: "border-red-500/20",
  },
];

const statusMap: Record<string, { label: string; color: string }> = {
  pending: { label: "Pending Review", color: "bg-amber-500/15 text-amber-400" },
  approved: { label: "Approved", color: "bg-emerald-500/15 text-emerald-400" },
  sent: { label: "Sent", color: "bg-blue-500/15 text-blue-400" },
  dismissed: { label: "Dismissed", color: "bg-zinc-500/15 text-zinc-400" },
};

function AccountingSection() {
  const { toast } = useToast();
  const [reportDialog, setReportDialog] = useState<{ open: boolean; content: string; title: string }>({
    open: false, content: "", title: ""
  });

  const { data: summary, isLoading } = useQuery<any>({
    queryKey: ["/api/accounting/summary"],
    queryFn: () => apiRequest("GET", "/api/accounting/summary").then(r => r.json()),
  });

  const reportMutation = useMutation({
    mutationFn: (type: string) => apiRequest("POST", "/api/accounting/generate-report", { type }).then(r => r.json()),
    onSuccess: (data, type) => {
      const titles: Record<string, string> = {
        weekly: "Weekly Financial Report",
        monthly: "Monthly Financial Report",
        ar: "Accounts Receivable Report",
        ap: "Accounts Payable Report",
      };
      setReportDialog({ open: true, content: data.summary, title: titles[type] || "Report" });
      toast({ title: "Report generated" });
    },
    onError: () => toast({ title: "Report failed", variant: "destructive" }),
  });

  const ar = summary?.accountsReceivable || { total: 0, count: 0, overdue: 0 };
  const ap = summary?.accountsPayable || { total: 0, count: 0 };

  return (
    <div className="space-y-4" data-testid="accounting-section">
      <div className="flex items-center gap-2">
        <TrendingUp size={16} className="text-amber-400" />
        <h2 className="text-sm font-semibold font-display text-white">Finance & Accounting</h2>
        <span className="text-xs text-zinc-600 font-body">Live calculations from quotes, POs, and work orders</span>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-4 gap-3">
        <div className="bg-[#161624] border border-white/5 rounded-lg p-3.5" data-testid="card-ar">
          <div className="flex items-center gap-2 mb-2">
            <Receipt size={14} className="text-emerald-400" />
            <span className="text-xs text-zinc-500 font-body">Accounts Receivable</span>
          </div>
          <div className="text-lg font-bold font-display text-white">{isLoading ? "—" : fmt(ar.total)}</div>
          <div className="text-[10px] text-zinc-500 font-body mt-0.5">{ar.count} open invoices · {ar.overdue} overdue</div>
          <Button
            size="sm"
            variant="outline"
            className="mt-2 border-white/10 text-zinc-400 hover:text-white h-6 text-[10px] font-body w-full"
            onClick={() => reportMutation.mutate("ar")}
            disabled={reportMutation.isPending}
            data-testid="button-export-ar"
          >
            Export AR Report
          </Button>
        </div>

        <div className="bg-[#161624] border border-white/5 rounded-lg p-3.5" data-testid="card-ap">
          <div className="flex items-center gap-2 mb-2">
            <CreditCard size={14} className="text-red-400" />
            <span className="text-xs text-zinc-500 font-body">Accounts Payable</span>
          </div>
          <div className="text-lg font-bold font-display text-white">{isLoading ? "—" : fmt(ap.total)}</div>
          <div className="text-[10px] text-zinc-500 font-body mt-0.5">{ap.count} open POs</div>
          <Button
            size="sm"
            variant="outline"
            className="mt-2 border-white/10 text-zinc-400 hover:text-white h-6 text-[10px] font-body w-full"
            onClick={() => reportMutation.mutate("ap")}
            disabled={reportMutation.isPending}
            data-testid="button-export-ap"
          >
            Export AP Report
          </Button>
        </div>

        <div className="bg-[#161624] border border-white/5 rounded-lg p-3.5" data-testid="card-open-deals">
          <div className="flex items-center gap-2 mb-2">
            <BarChart2 size={14} className="text-blue-400" />
            <span className="text-xs text-zinc-500 font-body">Open Deals Value</span>
          </div>
          <div className="text-lg font-bold font-display text-white">{isLoading ? "—" : fmt(summary?.openDealsValue || 0)}</div>
          <div className="text-[10px] text-zinc-500 font-body mt-0.5">Pipeline value</div>
        </div>

        <div className="bg-[#161624] border border-white/5 rounded-lg p-3.5" data-testid="card-delivered">
          <div className="flex items-center gap-2 mb-2">
            <Check size={14} className="text-violet-400" />
            <span className="text-xs text-zinc-500 font-body">Delivered This Month</span>
          </div>
          <div className="text-lg font-bold font-display text-white">{isLoading ? "—" : summary?.deliveredThisMonth || 0}</div>
          <div className="text-[10px] text-zinc-500 font-body mt-0.5">Completed builds</div>
        </div>
      </div>

      {/* Weekly Revenue Chart + Report Buttons */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-[#161624] border border-white/5 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-3">
            <BarChart2 size={13} className="text-amber-400" />
            <span className="text-xs font-semibold font-display text-white">Weekly Revenue (Last 8 Weeks)</span>
          </div>
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={summary?.weeklyRevenue || []} barGap={2}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="week" tick={{ fill: "#71717a", fontSize: 9, fontFamily: "DM Sans" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "#71717a", fontSize: 9, fontFamily: "DM Sans" }} axisLine={false} tickLine={false} tickFormatter={v => `$${(v / 1000).toFixed(0)}k`} />
                <Tooltip
                  contentStyle={{ background: "#1e1e30", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, fontSize: 11, fontFamily: "DM Sans" }}
                  labelStyle={{ color: "#fff", fontWeight: 600 }}
                  formatter={(v: any, name: string) => [fmt(v), name === "revenue" ? "Revenue" : "Cost"]}
                />
                <Bar dataKey="revenue" name="revenue" fill="#F59E0B" radius={[2, 2, 0, 0]} />
                <Bar dataKey="cost" name="cost" fill="#6B7280" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-[#161624] border border-white/5 rounded-lg p-4">
          <div className="flex items-center gap-2 mb-3">
            <FileText size={13} className="text-amber-400" />
            <span className="text-xs font-semibold font-display text-white">Generate Reports</span>
          </div>
          <div className="space-y-2">
            <Button
              className="w-full bg-amber-500 text-black hover:bg-amber-400 font-body text-xs h-8 font-semibold"
              onClick={() => reportMutation.mutate("weekly")}
              disabled={reportMutation.isPending}
              data-testid="button-weekly-report"
            >
              Generate Weekly Report
            </Button>
            <Button
              className="w-full bg-amber-500/20 text-amber-400 hover:bg-amber-500/30 font-body text-xs h-8 font-semibold border border-amber-500/20"
              onClick={() => reportMutation.mutate("monthly")}
              disabled={reportMutation.isPending}
              data-testid="button-monthly-report"
            >
              Generate Monthly Report
            </Button>
            <div className="text-[10px] text-zinc-600 font-body pt-1">
              Reports are logged to the Agent activity feed with full audit trail.
            </div>
          </div>
        </div>
      </div>

      {/* Report Dialog */}
      {reportDialog.open && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" data-testid="report-dialog">
          <div className="bg-[#161624] border border-white/10 rounded-xl p-6 w-[560px] max-w-full max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold font-display text-white">{reportDialog.title}</h3>
              <button onClick={() => setReportDialog(d => ({ ...d, open: false }))} className="text-zinc-500 hover:text-white">
                <X size={16} />
              </button>
            </div>
            <pre className="text-xs text-zinc-300 font-body whitespace-pre-wrap leading-relaxed bg-black/20 p-4 rounded-lg">
              {reportDialog.content}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Agents() {
  const { toast } = useToast();

  const { data: logs = [], isLoading } = useQuery<AgentLog[]>({
    queryKey: ["/api/agent-logs"],
    queryFn: () => apiRequest("GET", "/api/agent-logs").then(r => r.json()),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, status, reviewedBy }: { id: number; status: string; reviewedBy?: string }) =>
      apiRequest("PATCH", `/api/agent-logs/${id}`, { status, reviewedBy }).then(r => r.json()),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/agent-logs"] });
      queryClient.invalidateQueries({ queryKey: ["/api/dashboard/stats"] });
      toast({ title: "Agent output actioned" });
    },
  });

  const pendingLogs = logs.filter(l => l.status === "pending");
  const reviewedLogs = logs.filter(l => l.status !== "pending");

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl font-display font-bold text-white">AI Agents</h1>
        <p className="text-xs text-zinc-500 font-body mt-0.5">5 agents powered by Claude API · Review-before-send model</p>
      </div>

      {/* Finance & Accounting Section */}
      <AccountingSection />

      {/* Agent Cards */}
      <div className="grid grid-cols-5 gap-3">
        {agentDefs.map((agent, i) => {
          const Icon = agent.icon;
          const agentLogs = logs.filter(l => l.agentName === agent.name);
          const pendingCount = agentLogs.filter(l => l.status === "pending").length;
          return (
            <div key={agent.name} className={`bg-[#161624] border rounded-lg p-3.5 ${pendingCount > 0 ? `border-${agent.color.split("-")[1]}-500/30` : "border-white/5"}`} data-testid={`agent-card-${i}`}>
              <div className="flex items-center justify-between mb-2.5">
                <div className={`w-8 h-8 rounded-md ${agent.bg} flex items-center justify-center`}>
                  <Icon size={15} className={agent.color} />
                </div>
                {pendingCount > 0 && (
                  <span className="text-[10px] bg-amber-500 text-black font-bold px-1.5 py-0.5 rounded-full">
                    {pendingCount}
                  </span>
                )}
              </div>
              <div className={`text-xs font-bold font-display ${agent.color} mb-1`}>{agent.name}</div>
              <div className="text-[10px] text-zinc-600 font-body leading-snug mb-2">{agent.trigger}</div>
              <div className="text-[10px] text-zinc-500 font-body leading-snug line-clamp-3">{agent.desc}</div>
              <div className="mt-2 pt-2 border-t border-white/5 flex items-center justify-between">
                <span className="text-[10px] text-zinc-600 font-body">{agentLogs.length} total</span>
                <span className={`text-[10px] font-semibold font-body ${pendingCount > 0 ? "text-amber-400" : "text-emerald-400"}`}>
                  {pendingCount > 0 ? `${pendingCount} pending` : "Clear"}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Pending Queue */}
      {pendingLogs.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <Clock size={14} className="text-amber-400" />
            <h2 className="text-sm font-semibold font-display text-white">Pending Review ({pendingLogs.length})</h2>
          </div>
          <div className="space-y-3">
            {pendingLogs.map(log => {
              const agentDef = agentDefs.find(a => a.name === log.agentName);
              const Icon = agentDef?.icon || Bot;
              return (
                <div key={log.id} className="bg-[#161624] border border-amber-500/15 rounded-lg p-4" data-testid={`agent-log-pending-${log.id}`}>
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-start gap-3 flex-1">
                      <div className={`w-8 h-8 rounded-md ${agentDef?.bg || "bg-zinc-500/10"} flex items-center justify-center flex-shrink-0 mt-0.5`}>
                        <Icon size={15} className={agentDef?.color || "text-zinc-400"} />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <span className={`text-sm font-bold font-display ${agentDef?.color || "text-zinc-400"}`}>{log.agentName}</span>
                          <span className="badge-status bg-amber-500/15 text-amber-400">PENDING REVIEW</span>
                        </div>
                        <div className="text-xs text-zinc-500 font-body mb-2">Trigger: {log.triggerEvent}</div>
                        <p className="text-sm text-zinc-300 font-body leading-relaxed">{log.outputSummary}</p>
                        <div className="text-xs text-zinc-600 font-body mt-2">
                          {log.createdAt ? new Date(log.createdAt).toLocaleString() : ""}
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col gap-2 flex-shrink-0">
                      <Button
                        size="sm"
                        className="bg-emerald-600 text-white hover:bg-emerald-500 font-body text-xs h-7 font-semibold"
                        onClick={() => updateMutation.mutate({ id: log.id, status: "approved", reviewedBy: "Admin" })}
                        disabled={updateMutation.isPending}
                        data-testid={`button-approve-log-${log.id}`}
                      >
                        <Check size={12} className="mr-1" /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-white/10 text-zinc-400 hover:text-white hover:bg-white/10 font-body text-xs h-7"
                        onClick={() => updateMutation.mutate({ id: log.id, status: "sent", reviewedBy: "Admin" })}
                        disabled={updateMutation.isPending}
                        data-testid={`button-send-log-${log.id}`}
                      >
                        Send
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-zinc-600 hover:text-red-400 font-body text-xs h-7"
                        onClick={() => updateMutation.mutate({ id: log.id, status: "dismissed" })}
                        disabled={updateMutation.isPending}
                        data-testid={`button-dismiss-log-${log.id}`}
                      >
                        <X size={12} className="mr-1" /> Dismiss
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Activity Log */}
      <div>
        <div className="flex items-center gap-2 mb-3">
          <h2 className="text-sm font-semibold font-display text-white">Activity Log</h2>
          <span className="text-xs text-zinc-600 font-body">All agent outputs logged with full audit trail</span>
        </div>
        <div className="bg-[#161624] border border-white/5 rounded-lg overflow-hidden">
          {isLoading ? (
            <div className="p-4 text-center text-zinc-600 text-sm font-body">Loading...</div>
          ) : logs.length === 0 ? (
            <div className="p-8 text-center text-zinc-600 text-sm font-body">No agent activity yet</div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/5">
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Agent</th>
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Trigger</th>
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Summary</th>
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Status</th>
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Reviewed By</th>
                  <th className="text-left px-4 py-2.5 text-xs text-zinc-500 font-semibold font-body">Time</th>
                </tr>
              </thead>
              <tbody>
                {logs.map(log => {
                  const agentDef = agentDefs.find(a => a.name === log.agentName);
                  const s = statusMap[log.status] || statusMap.dismissed;
                  return (
                    <tr key={log.id} className="border-b border-white/5 hover:bg-white/3 transition-colors" data-testid={`agent-log-row-${log.id}`}>
                      <td className="px-4 py-2.5">
                        <span className={`text-xs font-semibold font-body ${agentDef?.color || "text-zinc-400"}`}>{log.agentName}</span>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-zinc-500 font-body max-w-[160px] truncate">{log.triggerEvent}</td>
                      <td className="px-4 py-2.5 text-xs text-zinc-400 font-body max-w-[280px]">
                        <p className="line-clamp-2">{log.outputSummary}</p>
                      </td>
                      <td className="px-4 py-2.5">
                        <span className={`badge-status ${s.color}`}>{s.label}</span>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-zinc-600 font-body">{log.reviewedBy || "—"}</td>
                      <td className="px-4 py-2.5 text-xs text-zinc-600 font-body">
                        {log.createdAt ? new Date(log.createdAt).toLocaleDateString() : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Footer note */}
      <div className="text-xs text-zinc-700 font-body border-t border-white/5 pt-4">
        All agent outputs are logged in Supabase (agent_logs table). Every draft, send, and dismissal is recorded with timestamp and reviewer name. Agents operate in review-before-send mode — no autonomous actions without human approval.
      </div>
    </div>
  );
}
