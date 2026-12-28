"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useSelectedClient } from "@/components/ClientContext";
import { IconExternal, IconPlus, IconTrash } from "@/components/Icons";
import { StatusBadge } from "@/components/StatusBadge";

interface RuleItem {
  _id: string;
  clientId?: { _id: string; name: string } | string;
  keyword: string;
  replyMessage: string;
  publicReplyText?: string;
  whatsappNumber: string;
  whatsappPrefillText: string;
  isActive: boolean;
  updatedAt: string;
}

interface RuleFormState {
  clientId: string;
  keyword: string;
  replyMessage: string;
  publicReplyText: string;
  whatsappNumber: string;
  whatsappPrefillText: string;
  isActive: boolean;
}

const EMPTY_FORM: RuleFormState = {
  clientId: "",
  keyword: "",
  replyMessage:
    "Thanks for commenting! Tap below to continue on WhatsApp (reply STOP anytime to opt out):",
  publicReplyText: "Just sent you the details in your DMs! Check your Message Requests too.",
  whatsappNumber: "",
  whatsappPrefillText: "Hi! I commented on Instagram and would like more details.",
  isActive: true,
};

function previewWhatsAppLink(phone: string, text: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return null;
  const trimmed = text.trim();
  return trimmed
    ? `https://wa.me/${digits}?text=${encodeURIComponent(trimmed)}`
    : `https://wa.me/${digits}`;
}

export default function RulesPage() {
  const { clients, selectedClientId, selectedClient, refreshClients } = useSelectedClient();

  const [rules, setRules] = useState<RuleItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<RuleFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadRules = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (selectedClientId !== "all") params.set("clientId", selectedClientId);
      const response = await fetch(`/api/rules?${params.toString()}`, {
        cache: "no-store",
      });
      const json = (await response.json()) as {
        ok: boolean;
        items?: RuleItem[];
        error?: string;
      };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to load rules");
        return;
      }
      setError(null);
      setRules(json.items ?? []);
    } catch {
      setError("Network error while loading rules");
    } finally {
      setLoading(false);
    }
  }, [selectedClientId]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (selectedClientId !== "all") params.set("clientId", selectedClientId);

    fetch(`/api/rules?${params.toString()}`, { cache: "no-store" })
      .then(async (response) => {
        const json = (await response.json()) as {
          ok: boolean;
          items?: RuleItem[];
          error?: string;
        };
        if (!active) return;
        if (!response.ok || !json.ok) {
          setError(json.error ?? "Failed to load rules");
          return;
        }
        setError(null);
        setRules(json.items ?? []);
      })
      .catch(() => {
        if (active) setError("Network error while loading rules");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedClientId]);

  const previewUrl = useMemo(
    () => previewWhatsAppLink(form.whatsappNumber, form.whatsappPrefillText),
    [form.whatsappNumber, form.whatsappPrefillText]
  );

  function openCreate() {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      clientId: selectedClient?._id ?? clients[0]?._id ?? "",
      whatsappNumber: selectedClient?.whatsappNumber ?? clients[0]?.whatsappNumber ?? "",
    });
    setShowForm(true);
    setError(null);
  }

  function openEdit(rule: RuleItem) {
    setEditingId(rule._id);
    const clientIdStr =
      rule.clientId && typeof rule.clientId === "object"
        ? rule.clientId._id
        : rule.clientId ?? "";
    setForm({
      clientId: clientIdStr,
      keyword: rule.keyword,
      replyMessage: rule.replyMessage,
      publicReplyText: rule.publicReplyText ?? "",
      whatsappNumber: rule.whatsappNumber,
      whatsappPrefillText: rule.whatsappPrefillText,
      isActive: rule.isActive,
    });
    setShowForm(true);
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const endpoint = editingId ? `/api/rules/${editingId}` : "/api/rules";
      const method = editingId ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const json = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to save rule");
        return;
      }

      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await Promise.all([loadRules(), refreshClients()]);
    } catch {
      setError("Network error while saving rule");
    } finally {
      setSaving(false);
    }
  }

  async function toggleRule(rule: RuleItem) {
    setBusyId(rule._id);
    setError(null);
    try {
      const response = await fetch(`/api/rules/${rule._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !rule.isActive }),
      });
      const json = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to toggle rule");
        return;
      }
      await loadRules();
    } finally {
      setBusyId(null);
    }
  }

  async function deleteRule(rule: RuleItem) {
    if (!window.confirm(`Delete keyword rule "${rule.keyword}"?`)) return;
    setBusyId(rule._id);
    setError(null);
    try {
      const response = await fetch(`/api/rules/${rule._id}`, { method: "DELETE" });
      const json = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to delete rule");
        return;
      }
      await Promise.all([loadRules(), refreshClients()]);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {selectedClient ? `${selectedClient.name} — Rules` : "Automation Rules"}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Each client can define independent keyword triggers (e.g., PRICE, INFO, DEMO).
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
        >
          <IconPlus />
          <span>New Rule</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              {editingId ? `Edit Rule (${form.keyword})` : "Create Keyword Rule"}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-800"
            >
              Cancel
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {!editingId && (
              <div>
                <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Client
                </label>
                <select
                  value={form.clientId}
                  onChange={(event) => {
                    const nextClient = clients.find((c) => c._id === event.target.value);
                    setForm({
                      ...form,
                      clientId: event.target.value,
                      whatsappNumber: form.whatsappNumber || nextClient?.whatsappNumber || "",
                    });
                  }}
                  className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
                >
                  {clients.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Keyword (auto-uppercased)
              </label>
              <input
                type="text"
                required
                value={form.keyword}
                onChange={(event) => setForm({ ...form, keyword: event.target.value })}
                placeholder="PRICE"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm uppercase outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                WhatsApp Number
              </label>
              <input
                type="text"
                required
                value={form.whatsappNumber}
                onChange={(event) => setForm({ ...form, whatsappNumber: event.target.value })}
                placeholder="919876543210"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              DM Reply Message (wa.me link appended automatically)
            </label>
            <textarea
              required
              rows={3}
              value={form.replyMessage}
              onChange={(event) => setForm({ ...form, replyMessage: event.target.value })}
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              Public Comment Reply (optional)
            </label>
            <input
              type="text"
              value={form.publicReplyText}
              onChange={(event) => setForm({ ...form, publicReplyText: event.target.value })}
              placeholder="Check your DM / Message Requests!"
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
              WhatsApp Prefill Text
            </label>
            <input
              type="text"
              required
              value={form.whatsappPrefillText}
              onChange={(event) =>
                setForm({ ...form, whatsappPrefillText: event.target.value })
              }
              className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
            />
          </div>

          {previewUrl && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
              <span className="font-medium">Live preview: </span>
              <a
                href={previewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all underline"
              >
                {previewUrl}
              </a>
            </div>
          )}

          <label className="flex items-center gap-2 text-sm text-zinc-700 dark:text-zinc-300">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(event) => setForm({ ...form, isActive: event.target.checked })}
              className="h-4 w-4 rounded border-zinc-300 accent-zinc-900"
            />
            <span>Rule active</span>
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-lg border border-zinc-200 px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
            >
              {saving ? "Saving..." : editingId ? "Save Changes" : "Create Rule"}
            </button>
          </div>
        </form>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {loading && rules.length === 0 ? (
          <p className="col-span-full py-10 text-center text-sm text-zinc-500">
            Loading automation rules...
          </p>
        ) : rules.length === 0 ? (
          <p className="col-span-full rounded-xl border border-dashed border-zinc-300 py-10 text-center text-sm text-zinc-500 dark:border-zinc-700">
            No rules configured yet for this workspace. Click &quot;New Rule&quot; to add one.
          </p>
        ) : (
          rules.map((rule) => {
            const waLink = previewWhatsAppLink(rule.whatsappNumber, rule.whatsappPrefillText);
            const clientLabel =
              rule.clientId && typeof rule.clientId === "object" ? rule.clientId.name : "";
            return (
              <div
                key={rule._id}
                className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="inline-flex rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-bold tracking-wide text-white dark:bg-zinc-100 dark:text-zinc-900">
                          {rule.keyword}
                        </span>
                        {clientLabel && selectedClientId === "all" && (
                          <span className="text-xs text-zinc-500">{clientLabel}</span>
                        )}
                      </div>
                      <p className="mt-1.5 font-mono text-xs text-zinc-500 dark:text-zinc-400">
                        WhatsApp: +{rule.whatsappNumber}
                      </p>
                    </div>
                    <StatusBadge
                      status={rule.isActive ? "active" : "paused"}
                      label={rule.isActive ? "Active" : "Paused"}
                    />
                  </div>

                  <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                    {rule.replyMessage}
                  </p>

                  {rule.publicReplyText && (
                    <p className="rounded-lg bg-zinc-50 px-3 py-2 text-[11px] text-zinc-500 dark:bg-zinc-800/60 dark:text-zinc-400">
                      <span className="font-medium text-zinc-700 dark:text-zinc-300">
                        Public reply:
                      </span>{" "}
                      {rule.publicReplyText}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(rule)}
                      className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      disabled={busyId === rule._id}
                      onClick={() => void toggleRule(rule)}
                      className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200"
                    >
                      {rule.isActive ? "Pause" : "Activate"}
                    </button>
                    {waLink && (
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400"
                      >
                        <span>wa.me</span>
                        <IconExternal />
                      </a>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={busyId === rule._id}
                    onClick={() => void deleteRule(rule)}
                    className="rounded-md p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                    title="Delete rule"
                  >
                    <IconTrash />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
