"use client";

import { useEffect, useState } from "react";
import { useSelectedClient } from "@/components/ClientContext";

interface AnalyticsResponse {
  ok: boolean;
  days: number;
  totals: {
    totalLeads: number;
    repliedLeads: number;
    optedOutLeads: number;
    failedLeads: number;
    responseRate: number;
  };
  bySource: Array<{ source: string; count: number }>;
  topKeywords: Array<{ keyword: string; count: number }>;
  dailySeries: Array<{ date: string; label: string; count: number }>;
  contentByStatus: Record<string, number>;
  error?: string;
}

const SOURCE_LABELS: Record<string, string> = {
  instagram_comment: "Instagram Comments",
  website_form: "Website Forms",
  facebook_comment: "Facebook Comments",
  linkedin: "LinkedIn",
  whatsapp: "WhatsApp",
  manual: "Manual Entry",
};

export default function AnalyticsPage() {
  const { selectedClientId, selectedClient } = useSelectedClient();
  const [days, setDays] = useState<7 | 14 | 30>(30);
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ days: String(days) });
    if (selectedClientId !== "all") params.set("clientId", selectedClientId);

    fetch(`/api/analytics?${params.toString()}`, { cache: "no-store" })
      .then(async (response) => {
        const json = (await response.json()) as AnalyticsResponse;
        if (!active) return;
        if (!response.ok || !json.ok) {
          setError(json.error ?? "Failed to load analytics");
          return;
        }
        setError(null);
        setData(json);
      })
      .catch(() => {
        if (active) setError("Network error while loading analytics");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedClientId, days]);

  const maxDaily = Math.max(1, ...(data?.dailySeries.map((d) => d.count) ?? [0]));
  const totalSources = Math.max(
    1,
    (data?.bySource ?? []).reduce((sum, s) => sum + s.count, 0)
  );
  const maxKeyword = Math.max(1, ...(data?.topKeywords.map((k) => k.count) ?? [0]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {selectedClient ? `${selectedClient.name} — Analytics` : "Growth & Analytics"}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Track lead volume, top-converting keywords, and channel performance.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
          {([7, 14, 30] as const).map((period) => (
            <button
              key={period}
              type="button"
              onClick={() => setDays(period)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                days === period
                  ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                  : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400"
              }`}
            >
              {period}d
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500">Leads ({days}d)</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            {loading && !data ? "—" : data?.totals.totalLeads ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500">Auto-Replied</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            {loading && !data ? "—" : data?.totals.repliedLeads ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500">Auto-Reply Rate</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums">
            {loading && !data ? "—" : `${data?.totals.responseRate ?? 0}%`}
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <p className="text-xs font-medium text-zinc-500">Opt-Outs</p>
          <p className="mt-2 text-2xl font-semibold tabular-nums text-amber-600 dark:text-amber-400">
            {loading && !data ? "—" : data?.totals.optedOutLeads ?? 0}
          </p>
        </div>
      </div>

      {/* Daily Bar Chart */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-sm font-semibold">Daily Lead Trend (Last {days} Days)</h2>
        <div className="mt-5 flex h-44 items-end gap-1 overflow-x-auto pb-1">
          {(data?.dailySeries ?? []).map((point) => {
            const pct = Math.max(point.count > 0 ? 10 : 3, (point.count / maxDaily) * 100);
            return (
              <div
                key={point.date}
                className="group flex min-w-[14px] flex-1 flex-col items-center justify-end gap-1"
                title={`${point.label}: ${point.count} lead(s)`}
              >
                <span className="text-[10px] font-medium text-zinc-400 opacity-0 transition group-hover:opacity-100">
                  {point.count}
                </span>
                <div
                  style={{ height: `${pct}%` }}
                  className={`w-full rounded-t transition-all ${
                    point.count > 0
                      ? "bg-emerald-500 group-hover:bg-emerald-600"
                      : "bg-zinc-200 dark:bg-zinc-800"
                  }`}
                />
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Source Breakdown */}
        <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-semibold">Leads by Channel</h2>
          <div className="mt-4 space-y-3">
            {!data || data.bySource.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-500">
                No leads recorded in this period yet.
              </p>
            ) : (
              data.bySource.map((row) => {
                const pct = Math.round((row.count / totalSources) * 100);
                return (
                  <div key={row.source} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        {SOURCE_LABELS[row.source] ?? row.source}
                      </span>
                      <span className="tabular-nums text-zinc-500">
                        {row.count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full rounded-full bg-zinc-900 dark:bg-zinc-100"
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Top Keywords */}
        <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <h2 className="text-sm font-semibold">Top Trigger Keywords</h2>
          <div className="mt-4 space-y-3">
            {!data || data.topKeywords.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-500">
                No keyword triggers matched yet.
              </p>
            ) : (
              data.topKeywords.map((row) => {
                const pct = Math.round((row.count / maxKeyword) * 100);
                return (
                  <div key={row.keyword} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-mono font-semibold text-zinc-800 dark:text-zinc-200">
                        {row.keyword}
                      </span>
                      <span className="tabular-nums text-zinc-500">{row.count}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div
                        style={{ width: `${pct}%` }}
                        className="h-full rounded-full bg-emerald-500"
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      </div>

      {/* Content Pipeline Summary */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-sm font-semibold">Content Pipeline</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { key: "draft", label: "Drafts" },
            { key: "approved", label: "Approved" },
            { key: "scheduled", label: "Scheduled" },
            { key: "published", label: "Published" },
          ].map((stage) => (
            <div
              key={stage.key}
              className="rounded-lg border border-zinc-100 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950"
            >
              <p className="text-xs text-zinc-500">{stage.label}</p>
              <p className="mt-1 text-xl font-semibold tabular-nums">
                {data?.contentByStatus[stage.key] ?? 0}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
