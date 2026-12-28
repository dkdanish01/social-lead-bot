"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { ClientProvider, useSelectedClient } from "@/components/ClientContext";
import {
  IconActivity,
  IconBarChart,
  IconBolt,
  IconBriefcase,
  IconLayout,
  IconLogOut,
  IconMenu,
  IconSettings,
  IconSparkles,
  IconUsers,
} from "@/components/Icons";

interface DashboardShellProps {
  children: ReactNode;
  dryRun: boolean;
  allowUnsignedWebhooks: boolean;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: IconLayout, exact: true },
  { href: "/dashboard/clients", label: "Clients & Channels", icon: IconBriefcase, exact: false },
  { href: "/dashboard/content", label: "Content Studio", icon: IconSparkles, exact: false },
  { href: "/dashboard/leads", label: "Leads", icon: IconUsers, exact: false },
  { href: "/dashboard/analytics", label: "Analytics", icon: IconBarChart, exact: false },
  { href: "/dashboard/rules", label: "Automation Rules", icon: IconBolt, exact: false },
  { href: "/dashboard/events", label: "Webhook Logs", icon: IconActivity, exact: false },
  { href: "/dashboard/settings", label: "Settings & Alerts", icon: IconSettings, exact: false },
];

function ClientSwitcher() {
  const { clients, selectedClientId, setSelectedClientId, loading } = useSelectedClient();

  return (
    <div className="border-b border-zinc-200 px-3 py-3 dark:border-zinc-800">
      <label
        htmlFor="sidebar-client-select"
        className="mb-1 block px-1 text-[10px] font-semibold tracking-wider text-zinc-400 uppercase"
      >
        Workspace
      </label>
      <select
        id="sidebar-client-select"
        value={selectedClientId}
        disabled={loading && clients.length === 0}
        onChange={(event) => setSelectedClientId(event.target.value)}
        className="w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-2 text-xs font-medium text-zinc-800 outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200 dark:focus:border-zinc-300"
      >
        <option value="all">All Clients ({clients.length})</option>
        {clients.map((client) => (
          <option key={client._id} value={client._id}>
            {client.name}
            {!client.isActive ? " (Paused)" : ""}
          </option>
        ))}
      </select>
    </div>
  );
}

function DashboardShellInner({
  children,
  dryRun,
  allowUnsignedWebhooks,
}: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  function isActive(href: string, exact: boolean): boolean {
    return exact ? pathname === href : pathname.startsWith(href);
  }

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-zinc-200 bg-white/95 px-4 py-3 backdrop-blur lg:hidden dark:border-zinc-800 dark:bg-zinc-900/95">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 dark:text-zinc-300 dark:hover:bg-zinc-800"
            aria-label="Toggle navigation"
          >
            <IconMenu />
          </button>
          <span className="text-sm font-semibold tracking-tight">Social Lead Bot</span>
        </div>
        <div className="flex items-center gap-2">
          {dryRun ? (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
              DRY_RUN
            </span>
          ) : (
            <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
              LIVE
            </span>
          )}
        </div>
      </header>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div className="flex min-h-screen">
        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-zinc-200 bg-white transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0 dark:border-zinc-800 dark:bg-zinc-900 ${
            mobileOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex items-center gap-2.5 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-900 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-900">
              SL
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">Social Lead Bot</p>
              <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                Multi-Client Agency Hub
              </p>
            </div>
          </div>

          <ClientSwitcher />

          <nav className="flex-1 space-y-1 p-3">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href, item.exact);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                  }`}
                >
                  <Icon />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="space-y-3 border-t border-zinc-200 p-4 dark:border-zinc-800">
            <div className="flex flex-wrap gap-1.5">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  dryRun
                    ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                    : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                }`}
              >
                {dryRun ? "DRY_RUN: ON" : "LIVE MODE"}
              </span>
              {allowUnsignedWebhooks && (
                <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-medium text-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
                  UNSIGNED
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-zinc-200 px-3 py-2 text-sm font-medium text-zinc-700 transition-colors hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <IconLogOut />
              <span>{loggingOut ? "Signing out..." : "Sign out"}</span>
            </button>
          </div>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}

export function DashboardShell(props: DashboardShellProps) {
  return (
    <ClientProvider>
      <DashboardShellInner {...props} />
    </ClientProvider>
  );
}
