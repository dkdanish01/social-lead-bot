"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSelectedClient } from "@/components/ClientContext";
import {
  IconDownload,
  IconExternal,
  IconPlus,
  IconRefresh,
  IconTrash,
} from "@/components/Icons";
import { StatusBadge } from "@/components/StatusBadge";

interface LeadItem {
  _id: string;
  clientId?: { _id: string; name: string } | string;
  igUserId?: string;
  username?: string;
  fullName?: string;
  phone?: string;
  email?: string;
  source: string;
  lastCommentText: string;
  matchedKeyword?: string;
  status: "new" | "replied" | "opted_out" | "failed";
  whatsappLink?: string;
  errorMessage?: string;
  updatedAt: string;
}

const STATUS_FILTERS = [
  { value: "", label: "All Status" },
  { value: "replied", label: "Replied" },
  { value: "new", label: "New" },
  { value: "opted_out", label: "Opted Out" },
  { value: "failed", label: "Failed" },
];

const SOURCE_OPTIONS = [
  { value: "", label: "All Channels" },
  { value: "instagram_comment", label: "Instagram" },
  { value: "website_form", label: "Website Form" },
  { value: "facebook_comment", label: "Facebook" },
  { value: "linkedin", label: "LinkedIn" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "manual", label: "Manual" },
];

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getClientName(lead: LeadItem): string {
  if (lead.clientId && typeof lead.clientId === "object") {
    return lead.clientId.name;
  }
  return "";
}

export default function LeadsPage() {
  const { clients, selectedClientId, selectedClient } = useSelectedClient();

  const [items, setItems] = useState<LeadItem[]>([]);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [addForm, setAddForm] = useState({
    clientId: "",
    fullName: "",
    phone: "",
    email: "",
    source: "linkedin",
    message: "",
  });
  const [adding, setAdding] = useState(false);

  const loadLeads = useCallback(async () => {
    try {
      const params = new URLSearchParams({ limit: "50" });
      if (selectedClientId !== "all") params.set("clientId", selectedClientId);
      if (statusFilter) params.set("status", statusFilter);
      if (sourceFilter) params.set("source", sourceFilter);
      if (search.trim()) params.set("q", search.trim());

      const response = await fetch(`/api/leads?${params.toString()}`, {
        cache: "no-store",
      });
      const json = (await response.json()) as {
        ok: boolean;
        items?: LeadItem[];
        pagination?: { total: number };
        error?: string;
      };

      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to fetch leads");
        return;
      }

      setError(null);
      setItems(json.items ?? []);
      setTotal(json.pagination?.total ?? 0);
    } catch {
      setError("Network error while loading leads");
    } finally {
      setLoading(false);
    }
  }, [selectedClientId, statusFilter, sourceFilter, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLeads();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadLeads]);

  async function handleAddLead(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAdding(true);
    setError(null);
    try {
      const targetClientId =
        addForm.clientId || (selectedClientId !== "all" ? selectedClientId : "");
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...addForm, clientId: targetClientId }),
      });
      const json = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to add lead");
        return;
      }
      setShowAdd(false);
      setAddForm({
        clientId: "",
        fullName: "",
        phone: "",
        email: "",
        source: "linkedin",
        message: "",
      });
      await loadLeads();
    } finally {
      setAdding(false);
    }
  }

  async function updateLeadStatus(id: string, status: LeadItem["status"]) {
    setBusyId(id);
    setError(null);
    try {
      const response = await fetch(`/api/leads/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to update lead status");
        return;
      }
      await loadLeads();
    } finally {
      setBusyId(null);
    }
  }

  async function deleteLead(id: string) {
    if (!window.confirm("Delete this lead permanently?")) return;
    setBusyId(id);
    setError(null);
    try {
      const response = await fetch(`/api/leads/${id}`, { method: "DELETE" });
      const json = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to delete lead");
        return;
      }
      await loadLeads();
    } finally {
      setBusyId(null);
    }
  }

  const exportParams = new URLSearchParams();
  if (selectedClientId !== "all") exportParams.set("clientId", selectedClientId);
  if (statusFilter) exportParams.set("status", statusFilter);
  if (sourceFilter) exportParams.set("source", sourceFilter);
  const exportUrl = `/api/leads/export?${exportParams.toString()}`;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {selectedClient ? `${selectedClient.name} — Leads` : "Unified Leads CRM"}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            {total} lead{total === 1 ? "" : "s"} across Instagram, Website, LinkedIn &amp; manual intake.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAdd((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-2 text-sm font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
          >
            <IconPlus />
            <span>Add Lead</span>
          </button>
          <a
            href={exportUrl}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <IconDownload />
            <span>CSV</span>
          </a>
          <button
            type="button"
            onClick={() => void loadLeads()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <IconRefresh className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {showAdd && (
        <form
          onSubmit={handleAddLead}
          className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Add Manual / LinkedIn Lead</h2>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="text-xs text-zinc-500 hover:text-zinc-900"
            >
              Cancel
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={addForm.clientId || (selectedClientId !== "all" ? selectedClientId : "")}
              onChange={(e) => setAddForm({ ...addForm, clientId: e.target.value })}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            >
              <option value="">Default Client</option>
              {clients.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={addForm.source}
              onChange={(e) => setAddForm({ ...addForm, source: e.target.value })}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            >
              <option value="linkedin">LinkedIn</option>
              <option value="facebook_comment">Facebook</option>
              <option value="whatsapp">WhatsApp</option>
              <option value="website_form">Website</option>
              <option value="manual">Manual</option>
            </select>
            <input
              type="text"
              placeholder="Full Name"
              value={addForm.fullName}
              onChange={(e) => setAddForm({ ...addForm, fullName: e.target.value })}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
            <input
              type="text"
              placeholder="Phone / WhatsApp (+91...)"
              value={addForm.phone}
              onChange={(e) => setAddForm({ ...addForm, phone: e.target.value })}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
            <input
              type="email"
              placeholder="Email (optional)"
              value={addForm.email}
              onChange={(e) => setAddForm({ ...addForm, email: e.target.value })}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
            <input
              type="text"
              placeholder="Notes / inquiry message"
              value={addForm.message}
              onChange={(e) => setAddForm({ ...addForm, message: e.target.value })}
              className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={adding}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
            >
              {adding ? "Saving..." : "Save Lead"}
            </button>
          </div>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {STATUS_FILTERS.map((filter) => {
            const active = statusFilter === filter.value;
            return (
              <button
                key={filter.label}
                type="button"
                onClick={() => setStatusFilter(filter.value)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  active
                    ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                    : "border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                }`}
              >
                {filter.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            {SOURCE_OPTIONS.map((opt) => (
              <option key={opt.label} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search name, phone, email, keyword..."
            className="w-full rounded-lg border border-zinc-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-zinc-900 sm:w-64 dark:border-zinc-700 dark:bg-zinc-900"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-zinc-200 text-sm dark:divide-zinc-800">
            <thead className="bg-zinc-50 text-left text-xs font-medium text-zinc-500 dark:bg-zinc-900/60 dark:text-zinc-400">
              <tr>
                <th className="px-4 py-3">Lead</th>
                <th className="px-4 py-3">Channel</th>
                <th className="px-4 py-3">Message / Keyword</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Updated</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {items.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-sm text-zinc-500 dark:text-zinc-400"
                  >
                    {loading ? "Loading leads..." : "No matching leads found."}
                  </td>
                </tr>
              ) : (
                items.map((lead) => {
                  const clientName = getClientName(lead);
                  return (
                    <tr
                      key={lead._id}
                      className="align-top hover:bg-zinc-50/70 dark:hover:bg-zinc-800/40"
                    >
                      <td className="px-4 py-3">
                        <p className="font-medium text-zinc-900 dark:text-zinc-100">
                          {lead.fullName ?? (lead.username ? `@${lead.username}` : "Lead")}
                        </p>
                        <p className="font-mono text-[11px] text-zinc-400">
                          {lead.phone ?? lead.email ?? lead.igUserId}
                        </p>
                        {clientName && selectedClientId === "all" && (
                          <p className="mt-0.5 text-[11px] text-zinc-500">{clientName}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-medium capitalize text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                          {lead.source.replace("_", " ")}
                        </span>
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        {lead.matchedKeyword && (
                          <span className="mb-1 inline-flex rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-semibold text-white dark:bg-zinc-100 dark:text-zinc-900">
                            {lead.matchedKeyword}
                          </span>
                        )}
                        <p className="line-clamp-2 text-xs text-zinc-700 dark:text-zinc-300">
                          {lead.lastCommentText}
                        </p>
                        {lead.errorMessage && (
                          <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                            {lead.errorMessage}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1.5">
                          <StatusBadge status={lead.status} />
                          <select
                            aria-label={`Change status for ${lead.fullName ?? lead.username ?? lead._id}`}
                            value={lead.status}
                            disabled={busyId === lead._id}
                            onChange={(event) =>
                              void updateLeadStatus(
                                lead._id,
                                event.target.value as LeadItem["status"]
                              )
                            }
                            className="rounded border border-zinc-200 bg-white px-1.5 py-0.5 text-[11px] text-zinc-600 outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                          >
                            <option value="new">new</option>
                            <option value="replied">replied</option>
                            <option value="opted_out">opted_out</option>
                            <option value="failed">failed</option>
                          </select>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-zinc-500 dark:text-zinc-400">
                        {formatDate(lead.updatedAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {lead.whatsappLink && (
                            <a
                              href={lead.whatsappLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                            >
                              <span>WhatsApp</span>
                              <IconExternal />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void deleteLead(lead._id)}
                            disabled={busyId === lead._id}
                            className="rounded-md p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                            title="Delete lead"
                          >
                            <IconTrash />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
