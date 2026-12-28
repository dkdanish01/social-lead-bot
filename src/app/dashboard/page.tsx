"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useSelectedClient } from "@/components/ClientContext";
import { IconExternal, IconRefresh } from "@/components/Icons";
import { StatusBadge } from "@/components/StatusBadge";

interface DashboardStatsResponse {
  ok: boolean;
  stats: {
    totalClients: number;
    totalLeads: number;
    repliedLeads: number;
    optedOutLeads: number;
    failedLeads: number;
    websiteLeads: number;
    activeRules: number;
    totalRules: number;
    failedEvents: number;
  };
  env: {
    dryRun: boolean;
    allowUnsignedWebhooks: boolean;
    alerts: {
      telegramConfigured: boolean;
      webhookConfigured: boolean;
      anyConfigured: boolean;
    };
  };
  recentLeads: Array<{
    _id: string;
    igUserId?: string;
    username?: string;
    fullName?: string;
    phone?: string;
    email?: string;
    source: string;
    matchedKeyword?: string;
    lastCommentText: string;
    status: string;
    whatsappLink?: string;
    updatedAt: string;
  }>;
  recentEvents: Array<{
    _id: string;
    channel?: string;
    eventId: string;
    status: string;
    rawSummary: string;
    errorMessage?: string;
    createdAt: string;
  }>;
  error?: string;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getLeadLabel(lead: DashboardStatsResponse["recentLeads"][number]): string {
  if (lead.fullName) return lead.fullName;
  if (lead.username) return `@${lead.username}`;
  return lead.phone ?? lead.email ?? lead.igUserId ?? "Lead";
}

export default function DashboardOverviewPage() {
  const { selectedClientId, selectedClient } = useSelectedClient();
  const [data, setData] = useState<DashboardStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (selectedClientId !== "all") params.set("clientId", selectedClientId);
      const response = await fetch(`/api/dashboard/stats?${params.toString()}`, {
        cache: "no-store",
      });
      const json = (await response.json()) as DashboardStatsResponse;
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to load dashboard overview");
        return;
      }
      setError(null);
      setData(json);
    } catch {
      setError("Network error while loading stats");
    } finally {
      setLoading(false);
    }
  }, [selectedClientId]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (selectedClientId !== "all") params.set("clientId", selectedClientId);

    fetch(`/api/dashboard/stats?${params.toString()}`, { cache: "no-store" })
      .then(async (response) => {
        const json = (await response.json()) as DashboardStatsResponse;
        if (!active) return;
        if (!response.ok || !json.ok) {
          setError(json.error ?? "Failed to load dashboard overview");
          return;
        }
        setError(null);
        setData(json);
      })
      .catch(() => {
        if (active) setError("Network error while loading stats");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedClientId]);

  const stats = data?.stats;

  const cards = [
    { label: "Active Clients", value: stats?.totalClients ?? 0, tone: "text-zinc-900 dark:text-zinc-100" },
    { label: "Total Leads", value: stats?.totalLeads ?? 0, tone: "text-zinc-900 dark:text-zinc-100" },
    { label: "IG Replied", value: stats?.repliedLeads ?? 0, tone: "text-emerald-600 dark:text-emerald-400" },
    { label: "Website Leads", value: stats?.websiteLeads ?? 0, tone: "text-sky-600 dark:text-sky-400" },
    { label: "Active Rules", value: stats?.activeRules ?? 0, sub: stats ? `of ${stats.totalRules}` : "", tone: "text-zinc-900 dark:text-zinc-100" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {selectedClient ? `${selectedClient.name} — Overview` : "Agency Overview"}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {selectedClient
              ? `Showing leads, rules, and activity for ${selectedClient.name}.`
              : "Unified snapshot across all active client workspaces."}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadStats()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <IconRefresh className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {data?.env && (data.env.dryRun || data.env.allowUnsignedWebhooks) && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
          <p className="font-medium">Testing mode active</p>
          <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-300">
            {data.env.dryRun && "DRY_RUN=true (DMs and alerts are logged, not sent). "}
            {data.env.allowUnsignedWebhooks &&
              "ALLOW_UNSIGNED_WEBHOOKS=true (set to false in production on Vercel)."}
          </p>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map((card) => (
          <div
            key={card.label}
            className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
          >
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
              {card.label}
            </p>
            <div className="mt-2 flex items-baseline gap-1.5">
              <span className={`text-2xl font-semibold tabular-nums ${card.tone}`}>
                {loading && !data ? "—" : card.value}
              </span>
              {card.sub && (
                <span className="text-xs text-zinc-400 dark:text-zinc-500">{card.sub}</span>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
            <h2 className="text-sm font-semibold">Recent Leads</h2>
            <Link
              href="/dashboard/leads"
              className="text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              View all →
            </Link>
          </div>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {!data || data.recentLeads.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                No leads yet. Test a comment in Webhook Logs or embed a Website Lead Form!
              </p>
            ) : (
              data.recentLeads.map((lead) => (
                <div
                  key={lead._id}
                  className="flex items-center justify-between gap-3 px-5 py-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm font-medium">
                        {getLeadLabel(lead)}
                      </span>
                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {lead.source.replace("_", " ")}
                      </span>
                    </div>
                    <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                      {lead.lastCommentText}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <StatusBadge status={lead.status} />
                    {lead.whatsappLink && (
                      <a
                        href={lead.whatsappLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-md p-1 text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/60"
                        title="Open WhatsApp link"
                      >
                        <IconExternal />
                      </a>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        <section className="rounded-xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
            <h2 className="text-sm font-semibold">Recent Webhook Events</h2>
            <Link
              href="/dashboard/events"
              className="text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              View logs →
            </Link>
          </div>

          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {!data || data.recentEvents.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                No webhook events logged yet.
              </p>
            ) : (
              data.recentEvents.map((event) => (
                <div key={event._id} className="space-y-1 px-5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 truncate">
                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {event.channel ?? "ig"}
                      </span>
                      <span className="truncate font-mono text-xs text-zinc-600 dark:text-zinc-300">
                        {event.eventId}
                      </span>
                    </div>
                    <StatusBadge status={event.status} />
                  </div>
                  <p className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                    {event.rawSummary}
                  </p>
                  <p className="text-[11px] text-zinc-400 dark:text-zinc-500">
                    {formatTime(event.createdAt)}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
