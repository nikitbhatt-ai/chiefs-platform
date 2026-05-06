"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Inbox,
  Calendar,
  ShieldCheck,
  ListChecks,
  Workflow,
  Activity,
  Settings,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
};

// Badge counts are placeholders for now — wire to live data in a later step.
const NAV: NavItem[] = [
  { href: "/dashboard",        label: "Dashboard",       icon: LayoutDashboard },
  { href: "/intake",           label: "Intake Queue",    icon: Inbox,        badge: 0 },
  { href: "/appointments",     label: "Appointments",    icon: Calendar,     badge: 0 },
  { href: "/prior-auth",       label: "Prior Auth",      icon: ShieldCheck,  badge: 0 },
  { href: "/tasks",            label: "Tasks",           icon: ListChecks,   badge: 0 },
  { href: "/workflows",        label: "Workflow Engine", icon: Workflow },
  { href: "/activity",         label: "AI Activity Log", icon: Activity },
  { href: "/settings",         label: "Settings",        icon: Settings },
];

export function Sidebar({
  clinicName,
  userName,
  userRole,
  userEmail,
}: {
  clinicName: string;
  userName: string;
  userRole: string;
  userEmail: string;
}) {
  const pathname = usePathname();
  const initials = userName
    .split(" ")
    .map((n) => n[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <aside className="flex w-64 flex-col bg-raemy-navy text-white">
      {/* Brand block */}
      <div className="border-b border-white/10 px-5 py-5">
        <div className="font-serif text-xl leading-tight">{clinicName}</div>
        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] uppercase tracking-[0.18em] text-white/60">
          <span className="relative inline-flex h-2 w-2">
            <span className="absolute inset-0 rounded-full bg-raemy-green-light animate-pulse-dot" />
            <span className="relative h-2 w-2 rounded-full bg-raemy-green" />
          </span>
          Powered by Raemy AI
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 space-y-1 px-3 py-4">
        {NAV.map((item) => {
          const active =
            pathname === item.href || pathname.startsWith(item.href + "/");
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "group flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-white/10 text-white"
                  : "text-white/70 hover:bg-white/5 hover:text-white"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{item.label}</span>
              {typeof item.badge === "number" && (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                    item.badge > 0
                      ? "bg-raemy-green text-white"
                      : "bg-white/10 text-white/50"
                  )}
                >
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* User card */}
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 rounded-md bg-white/5 p-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-raemy-green text-sm font-semibold text-white">
            {initials || "•"}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium text-white">
              {userName}
            </div>
            <div className="truncate text-xs capitalize text-white/60">
              {userRole.replace("_", " ")}
            </div>
          </div>
        </div>
        <div className="mt-2 truncate px-2 text-[11px] text-white/40">
          {userEmail}
        </div>
      </div>
    </aside>
  );
}
