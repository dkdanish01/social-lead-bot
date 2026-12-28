"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSelectedClient } from "@/components/ClientContext";
import { IconRefresh } from "@/components/Icons";
import { StatusBadge } from "@/components/StatusBadge";

interface EventItem {
  _id: string;
  clientId?: { _id: string; name: string } | string;
  channel?: string;
  eventId: string;
  eventType: string;
  status: string;
  rawSummary: string;
  errorMessage?: string;
  createdAt: string;
}

const EVENT_FILTERS = [
  { value: "", label: "All Status" },
  { value: "processed", label: "Processed" },
  { value: "ignored", label: "Ignored" },
  { value: "failed", label: "Failed" },
  { value: "processing", label: "Processing" },
];

const CHANNEL_FILTERS = [
  { value: "", label: "All Channels" },
  { value: "instagram", label: "Instagram" },
  { value: "website", label: "Website" },
  { value: "facebook", label: "Facebook" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "whatsapp", label: "WhatsApp" },
];

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function EventsPage() {
  const { clients, selectedClientId, selectedClient } = useSelectedClient();

  const [items, setItems] = useState<EventItem[]>([]);
  const [filter, setFilter] = useState("");
  const [channelFilter, setChannelFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [simClientId, setSimClientId] = useState("");
  const [simUsername, setSimUsername] = useState("test_viewer");
  const [simText, setSimText] = useState("Can you share the PRICE?");
  const [simulating, setSimulating] = useState(false);
  const [simResult, setSimResult] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (selectedClientId !== "all") params.set("clientId", selectedClientId);
      if (filter) params.set("status", filter);
      if (channelFilter) params.set("channel", channelFilter);

      const response = await fetch(`/api/events?${params.toString()}`, {
        cache: "no-store",
      });
      const json = (await response.json()) as {
        ok: boolean;
        items?: EventItem[];
        error?: string;
      };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to fetch webhook events");
        return;
      }
      setError(null);
      setItems(json.items ?? []);
    } catch {
      setError("Network error while loading events");
    } finally {
      setLoading(false);
    }
  }, [selectedClientId, filter, channelFilter]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams({ limit: "50" });
    if (selectedClientId !== "all") params.set("clientId", selectedClientId);
    if (filter) params.set("status", filter);
    if (channelFilter) params.set("channel", channelFilter);

    fetch(`/api/events?${params.toString()}`, { cache: "no-store" })
      .then(async (response) => {
        const json = (await response.json()) as {
          ok: boolean;
          items?: EventItem[];
          error?: string;
        };
        if (!active) return;
        if (!response.ok || !json.ok) {
          setError(json.error ?? "Failed to fetch webhook events");
          return;
        }
        setError(null);
        setItems(json.items ?? []);
      })
      .catch(() => {
        if (active) setError("Network error while loading events");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [selectedClientId, filter, channelFilter]);

  async function handleSimulate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSimulating(true);
    setSimResult(null);
    setError(null);

    try {
      const targetClientId =
        simClientId || (selectedClientId !== "all" ? selectedClientId : "");

      const response = await fetch("/api/webhook/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: targetClientId,
          username: simUsername,
          text: simText,
        }),
      });
      const json = (await response.json()) as {
        ok: boolean;
        dryRun?: boolean;
        results?: Array<{
          status: string;
          clientName?: string;
          matchedKeyword?: string;
          reason?: string;
        }>;
        error?: string;
      };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Simulation failed");
        return;
      }

      const first = json.results?.[0];
      setSimResult(
        `Result: ${first?.status ?? "done"}` +
          (first?.clientName ? ` • Client: ${first.clientName}` : "") +
          (first?.matchedKeyword ? ` • Keyword: ${first.matchedKeyword}` : "") +
          (first?.reason ? ` • Reason: ${first.reason}` : "") +
          (json.dryRun ? " (DRY_RUN)" : " (LIVE)")
      );
      await loadEvents();
    } catch {
      setError("Network error during simulation");
    } finally {
      setSimulating(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {selectedClient ? `${selectedClient.name} — Webhook Logs` : "Webhook Logs"}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Audit deduplicated Instagram &amp; Website events or simulate comments safely below.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadEvents()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
        >
          <IconRefresh className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Simulator */}
      <form
        onSubmit={handleSimulate}
        className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
      >
        <h2 className="text-sm font-semibold">Instagram Comment Simulator</h2>
        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
          Runs your exact multi-client webhook processor (respects <code>DRY_RUN</code> and opt-outs).
        </p>

        <div className="mt-3 grid gap-3 sm:grid-cols-4">
          <select
            value={simClientId || (selectedClientId !== "all" ? selectedClientId : "")}
            onChange={(e) => setSimClientId(e.target.value)}
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
          >
            <option value="">Default Client</option>
            {clients.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={simUsername}
            onChange={(event) => setSimUsername(event.target.value)}
            placeholder="Instagram username"
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
          />
          <input
            type="text"
            required
            value={simText}
            onChange={(event) => setSimText(event.target.value)}
            placeholder="Comment text (e.g. PRICE, INFO, STOP)"
            className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 sm:col-span-2 dark:border-zinc-700 dark:bg-zinc-950"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-emerald-700 dark:text-emerald-400">{simResult}</div>
          <button
            type="submit"
            disabled={simulating}
            className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
          >
            {simulating ? "Running..." : "Simulate Comment"}
          </button>
        </div>
      </form>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {EVENT_FILTERS.map((item) => {
            const active = filter === item.value;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => setFilter(item.value)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <select
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value)}
          className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
        >
          {CHANNEL_FILTERS.map((opt) => (
            <option key={opt.label} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {items.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400">
              {loading ? "Loading webhook logs..." : "No webhook events found."}
            </p>
          ) : (
            items.map((event) => (
              <div key={event._id} className="space-y-1.5 px-5 py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {event.channel ?? "instagram"}
                    </span>
                    <span className="font-mono text-xs font-medium text-zinc-800 dark:text-zinc-200">
                      {event.eventId}
                    </span>
                    <StatusBadge status={event.status} />
                  </div>
                  <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                    {formatDate(event.createdAt)}
                  </span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-300">{event.rawSummary}</p>
                {event.errorMessage && (
                  <p className="text-xs text-rose-600 dark:text-rose-400">
                    Error: {event.errorMessage}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
