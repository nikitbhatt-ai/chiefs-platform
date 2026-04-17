import { Link, useLocation } from "wouter";
import {
  LayoutDashboard, Users, FileText, Package, Wrench, Bot, ShoppingCart,
  AlertTriangle, Clock, BarChart3, LogOut, User, Shield, Car, Inbox, Truck, PenTool
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";

interface NavItem {
  path: string;
  label: string;
  icon: any;
  roles: string[]; // which roles can see this nav item
  section?: string;
}

const navItems: NavItem[] = [
  { path: "/", label: "Dashboard", icon: LayoutDashboard, roles: ["admin", "sales", "warehouse", "tech"], section: "Operations" },
  { path: "/leads", label: "Leads Inbox", icon: Inbox, roles: ["admin", "sales"] },
  { path: "/vehicles", label: "Vehicle Lot", icon: Truck, roles: ["admin", "sales", "warehouse"], section: "Operations" },
  { path: "/cad-builder", label: "CAD Builder", icon: PenTool, roles: ["admin", "sales"] },
  { path: "/crm", label: "CRM", icon: Users, roles: ["admin", "sales"] },
  { path: "/quotes", label: "Quote Builder", icon: FileText, roles: ["admin", "sales"] },
  { path: "/inventory", label: "Inventory", icon: Package, roles: ["admin", "warehouse"] },
  { path: "/purchase-orders", label: "Purchase Orders", icon: ShoppingCart, roles: ["admin", "warehouse"], section: "Supply Chain" },
  { path: "/work-orders", label: "Work Orders", icon: Wrench, roles: ["admin", "warehouse", "tech"] },
  { path: "/timeclock", label: "Time Clock", icon: Clock, roles: ["admin", "warehouse", "tech"], section: "Workforce" },
  { path: "/vin-decoder", label: "VIN Decoder", icon: Car, roles: ["admin", "sales", "warehouse", "tech"] },
  { path: "/reporting", label: "Reporting", icon: BarChart3, roles: ["admin", "sales"], section: "Analytics" },
  { path: "/agents", label: "AI Agents", icon: Bot, roles: ["admin"], section: "System" },
];

const roleColors: Record<string, string> = {
  admin: "text-amber-400",
  sales: "text-blue-400",
  warehouse: "text-emerald-400",
  tech: "text-violet-400",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { user, logout, hasRole } = useAuth();

  const { data: stats } = useQuery({
    queryKey: ["/api/dashboard/stats"],
    queryFn: () => apiRequest("GET", "/api/dashboard/stats").then(r => r.json()),
    refetchInterval: 30000,
  });

  // Filter nav items by user role
  const visibleNav = navItems.filter(item => user && item.roles.includes(user.role));

  // Group by section
  let lastSection = "";

  return (
    <div className="flex h-screen bg-background overflow-hidden">
      {/* Sidebar */}
      <aside className="w-[220px] flex-shrink-0 bg-[#080810] border-r border-white/5 flex flex-col">
        {/* Logo */}
        <div className="px-4 pt-5 pb-4 border-b border-white/5">
          <div className="flex items-center gap-2.5">
            <svg aria-label="Chiefs Pursuit Surplus" viewBox="0 0 32 32" width="28" height="28" fill="none">
              <polygon points="16,2 30,28 2,28" stroke="#F59E0B" strokeWidth="2.5" fill="none" strokeLinejoin="round"/>
              <line x1="16" y1="10" x2="16" y2="19" stroke="#F59E0B" strokeWidth="2.5" strokeLinecap="round"/>
              <circle cx="16" cy="23" r="1.5" fill="#F59E0B"/>
            </svg>
            <div>
              <div className="text-[11px] font-bold tracking-widest text-amber-400 uppercase font-display leading-none">Chiefs</div>
              <div className="text-[9px] text-zinc-500 tracking-wider uppercase leading-tight font-body">Pursuit Surplus</div>
            </div>
          </div>
        </div>

        {/* Nav */}
        <nav className="flex-1 pt-2 pb-4 overflow-y-auto">
          {visibleNav.map(({ path, label, icon: Icon, section }) => {
            const active = location === path;
            const showSection = section && section !== lastSection;
            if (section) lastSection = section;
            return (
              <div key={path}>
                {showSection && (
                  <div className="section-header mb-1 mt-2 first:mt-0">{section}</div>
                )}
                <Link href={path}>
                  <div
                    className={`nav-item ${active ? "nav-active" : ""}`}
                    data-testid={`nav-${label.toLowerCase().replace(/\s+/g, "-")}`}
                  >
                    <Icon size={15} className={active ? "text-amber-400" : ""} />
                    <span>{label}</span>
                    {label === "AI Agents" && stats?.agentQueue > 0 && (
                      <span className="ml-auto bg-amber-500 text-black text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center">
                        {stats.agentQueue}
                      </span>
                    )}
                    {label === "Inventory" && stats?.lowStockParts > 0 && (
                      <span className="ml-auto">
                        <AlertTriangle size={12} className="text-red-500" />
                      </span>
                    )}
                    {label === "Purchase Orders" && stats?.openPOs > 0 && (
                      <span className="ml-auto text-[10px] text-orange-400 font-body font-semibold">{stats.openPOs}</span>
                    )}
                    {label === "Leads Inbox" && stats?.newLeads > 0 && (
                      <span className="ml-auto bg-amber-500 text-black text-[10px] font-bold rounded-full w-5 h-5 flex items-center justify-center">
                        {stats.newLeads}
                      </span>
                    )}
                  </div>
                </Link>
              </div>
            );
          })}
        </nav>

        {/* User info + logout */}
        <div className="px-4 py-3 border-t border-white/5">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-7 h-7 rounded-full bg-white/5 flex items-center justify-center flex-shrink-0">
              <User size={12} className="text-zinc-500" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-xs text-white font-body truncate">{user?.displayName}</div>
              <div className={`text-[10px] font-semibold font-body ${roleColors[user?.role || ""] || "text-zinc-500"}`}>
                {user?.role === "admin" && <Shield size={9} className="inline mr-0.5" />}
                {(user?.role || "").charAt(0).toUpperCase()}{(user?.role || "").slice(1)}
              </div>
            </div>
            <button
              onClick={logout}
              className="p-1.5 text-zinc-600 hover:text-red-400 transition-colors"
              data-testid="button-logout"
            >
              <LogOut size={13} />
            </button>
          </div>
          <div className="text-[10px] text-zinc-600 font-body">v2.0 · April 2026</div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto" data-testid="main-content">
        {children}
      </main>
    </div>
  );
}
