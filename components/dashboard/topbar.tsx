"use client";

import { Bell } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// Map a path to (title, subtitle). Anything not matched falls through to the
// default labels — fine for the scaffolding stage.
const PAGE_META: Record<string, { title: string; subtitle: string }> = {
  "/dashboard":   { title: "Dashboard",       subtitle: "Today’s overview" },
  "/intake":      { title: "Intake Queue",    subtitle: "New patient submissions" },
  "/appointments":{ title: "Appointments",    subtitle: "Upcoming schedule" },
  "/prior-auth":  { title: "Prior Auth",      subtitle: "Pending authorisations" },
  "/tasks":       { title: "Tasks",           subtitle: "Open work" },
  "/workflows":   { title: "Workflow Engine", subtitle: "Automations" },
  "/activity":    { title: "AI Activity Log", subtitle: "Recent actions" },
  "/settings":    { title: "Settings",        subtitle: "Clinic configuration" },
};

function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

export function Topbar() {
  const pathname = usePathname();
  const now = useNow();

  const meta =
    PAGE_META[pathname] ??
    PAGE_META[
      Object.keys(PAGE_META).find((k) => pathname.startsWith(k)) ?? ""
    ] ??
    { title: "Dashboard", subtitle: "" };

  // Placeholder until alerts are wired up.
  const hasAlerts = true;

  return (
    <header className="flex items-center justify-between border-b border-raemy-gray-border bg-white px-6 py-4">
      <div>
        <h1 className="font-serif text-2xl text-raemy-navy leading-tight">
          {meta.title}
        </h1>
        {meta.subtitle && (
          <p className="text-sm text-muted-foreground">{meta.subtitle}</p>
        )}
      </div>

      <div className="flex items-center gap-5">
        <div className="flex items-center gap-2 rounded-full bg-raemy-green/10 px-3 py-1.5 text-xs font-medium text-raemy-green">
          <span className="relative inline-flex h-2 w-2">
            <span className="absolute inset-0 rounded-full bg-raemy-green-light animate-pulse-dot" />
            <span className="relative h-2 w-2 rounded-full bg-raemy-green" />
          </span>
          All workflows running
        </div>

        <div
          className="font-mono text-sm tabular-nums text-raemy-navy/80"
          suppressHydrationWarning
        >
          {now
            ? now.toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              })
            : "—"}
        </div>

        <button
          type="button"
          className="relative rounded-full p-2 text-raemy-navy/70 hover:bg-raemy-gray-bg hover:text-raemy-navy"
          aria-label="Notifications"
        >
          <Bell className="h-5 w-5" />
          {hasAlerts && (
            <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-destructive" />
          )}
        </button>
      </div>
    </header>
  );
}
