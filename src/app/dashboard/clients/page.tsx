"use client";

import { useState, useSyncExternalStore, type FormEvent } from "react";
import { useSelectedClient, type ClientSummary } from "@/components/ClientContext";
import { IconCopy, IconPlus, IconTrash } from "@/components/Icons";
import { StatusBadge } from "@/components/StatusBadge";

const subscribeNoop = () => () => undefined;
const getClientOrigin = () => window.location.origin;
const getServerOrigin = () => "";

interface ClientFormState {
  name: string;
  niche: string;
  brandTone: string;
  offerSummary: string;
  whatsappNumber: string;
  igAccountId: string;
  facebookPageId: string;
  linkedinOrgId: string;
  websiteUrl: string;
  alertTelegramChatId: string;
  isActive: boolean;
}

const EMPTY_FORM: ClientFormState = {
  name: "",
  niche: "",
  brandTone: "Friendly, clear, direct CTA",
  offerSummary: "",
  whatsappNumber: "",
  igAccountId: "",
  facebookPageId: "",
  linkedinOrgId: "",
  websiteUrl: "",
  alertTelegramChatId: "",
  isActive: true,
};

export default function ClientsPage() {
  const { clients, loading, refreshClients, setSelectedClientId } = useSelectedClient();
  const origin = useSyncExternalStore(subscribeNoop, getClientOrigin, getServerOrigin);

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ClientFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [snippetClient, setSnippetClient] = useState<ClientSummary | null>(null);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
    setError(null);
  }

  function openEdit(client: ClientSummary) {
    setEditingId(client._id);
    setForm({
      name: client.name,
      niche: client.niche ?? "",
      brandTone: client.brandTone ?? "",
      offerSummary: client.offerSummary ?? "",
      whatsappNumber: client.whatsappNumber,
      igAccountId: client.igAccountId ?? "",
      facebookPageId: client.facebookPageId ?? "",
      linkedinOrgId: client.linkedinOrgId ?? "",
      websiteUrl: client.websiteUrl ?? "",
      alertTelegramChatId: client.alertTelegramChatId ?? "",
      isActive: client.isActive,
    });
    setShowForm(true);
    setError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);

    try {
      const endpoint = editingId ? `/api/clients/${editingId}` : "/api/clients";
      const method = editingId ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });

      const json = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to save client");
        return;
      }

      setShowForm(false);
      setEditingId(null);
      setForm(EMPTY_FORM);
      await refreshClients();
    } catch {
      setError("Network error while saving client");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(client: ClientSummary) {
    setBusyId(client._id);
    setError(null);
    try {
      const response = await fetch(`/api/clients/${client._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !client.isActive }),
      });
      const json = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to update client");
        return;
      }
      await refreshClients();
    } finally {
      setBusyId(null);
    }
  }

  async function rotateKey(client: ClientSummary) {
    if (
      !window.confirm(
        `Rotate website lead webhook key for "${client.name}"? Old forms using the previous URL will stop working.`
      )
    ) {
      return;
    }

    setBusyId(client._id);
    setError(null);
    try {
      const response = await fetch(`/api/clients/${client._id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rotateKey: true }),
      });
      const json = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to rotate webhook key");
        return;
      }
      await refreshClients();
      setSnippetClient(null);
    } finally {
      setBusyId(null);
    }
  }

  async function deleteClient(client: ClientSummary) {
    if (
      !window.confirm(
        `Delete client "${client.name}" and ALL its rules, leads, and webhook logs?`
      )
    ) {
      return;
    }

    setBusyId(client._id);
    setError(null);
    try {
      const response = await fetch(`/api/clients/${client._id}`, { method: "DELETE" });
      const json = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to delete client");
        return;
      }
      await refreshClients();
    } finally {
      setBusyId(null);
    }
  }

  function getWebhookUrl(key: string): string {
    return `${origin || "https://your-domain.vercel.app"}/api/webhook/website/${key}`;
  }

  async function copyText(text: string, tag: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(tag);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setCopiedId(null);
    }
  }

  function buildEmbedSnippet(client: ClientSummary): string {
    const url = getWebhookUrl(client.websiteLeadKey);
    return `<form action="${url}" method="POST">
  <input name="fullName" placeholder="Your Name" required />
  <input name="phone" placeholder="WhatsApp Number (+91...)" required />
  <input name="email" type="email" placeholder="Email (optional)" />
  <textarea name="message" placeholder="What are you looking for?"></textarea>
  <input name="_gotcha" style="display:none" tabindex="-1" autocomplete="off" />
  <button type="submit">Get Details on WhatsApp</button>
</form>`;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Clients &amp; Channels</h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Manage each client&apos;s Instagram, Facebook, LinkedIn, Website form, and WhatsApp Business settings.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
        >
          <IconPlus />
          <span>Add Client</span>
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
              {editingId ? `Edit Client — ${form.name}` : "Add Client Workspace"}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              Cancel
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Client Name *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Acme Fitness Studio"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                WhatsApp Business Number *
              </label>
              <input
                type="text"
                required
                value={form.whatsappNumber}
                onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })}
                placeholder="919876543210"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Niche / Industry
              </label>
              <input
                type="text"
                value={form.niche}
                onChange={(e) => setForm({ ...form, niche: e.target.value })}
                placeholder="Gym, Real Estate, Dental Clinic..."
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Brand Tone (used by Content Studio)
              </label>
              <input
                type="text"
                value={form.brandTone}
                onChange={(e) => setForm({ ...form, brandTone: e.target.value })}
                placeholder="Bold, friendly, Hinglish..."
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Instagram Account ID
              </label>
              <input
                type="text"
                value={form.igAccountId}
                onChange={(e) => setForm({ ...form, igAccountId: e.target.value })}
                placeholder="17841400000000000"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Facebook Page ID
              </label>
              <input
                type="text"
                value={form.facebookPageId}
                onChange={(e) => setForm({ ...form, facebookPageId: e.target.value })}
                placeholder="Optional (Phase 5 auto-routing)"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                LinkedIn Page / Org ID
              </label>
              <input
                type="text"
                value={form.linkedinOrgId}
                onChange={(e) => setForm({ ...form, linkedinOrgId: e.target.value })}
                placeholder="Optional"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Website URL
              </label>
              <input
                type="url"
                value={form.websiteUrl}
                onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })}
                placeholder="https://client-website.com"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Offer / Service Summary
              </label>
              <input
                type="text"
                value={form.offerSummary}
                onChange={(e) => setForm({ ...form, offerSummary: e.target.value })}
                placeholder="Free 7-day trial, custom plans starting at ₹1999/mo..."
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                Telegram Alert Chat ID (optional override)
              </label>
              <input
                type="text"
                value={form.alertTelegramChatId}
                onChange={(e) => setForm({ ...form, alertTelegramChatId: e.target.value })}
                placeholder="Falls back to global TELEGRAM_CHAT_ID"
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <label className="flex items-center gap-2 self-end pb-2 text-sm text-zinc-700 dark:text-zinc-300">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                className="h-4 w-4 accent-zinc-900"
              />
              <span>Workspace active</span>
            </label>
          </div>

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
              {saving ? "Saving..." : editingId ? "Save Changes" : "Create Client"}
            </button>
          </div>
        </form>
      )}

      {/* Client Embed Snippet Modal Card */}
      {snippetClient && (
        <section className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">
              Website Lead Form Embed — {snippetClient.name}
            </h2>
            <button
              type="button"
              onClick={() => setSnippetClient(null)}
              className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              Close
            </button>
          </div>

          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Paste this HTML form on any website (WordPress, Webflow, static HTML) or POST JSON
            directly to the webhook URL. Leads save under <strong>{snippetClient.name}</strong> and
            trigger instant hot-lead alerts.
          </p>

          <pre className="overflow-x-auto rounded-lg bg-zinc-950 p-3.5 text-xs text-zinc-100">
            <code>{buildEmbedSnippet(snippetClient)}</code>
          </pre>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void copyText(buildEmbedSnippet(snippetClient), `snip_${snippetClient._id}`)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900"
            >
              <IconCopy />
              <span>
                {copiedId === `snip_${snippetClient._id}` ? "Copied HTML!" : "Copy HTML Form"}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void rotateKey(snippetClient)}
              className="rounded-lg border border-zinc-200 px-3.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
            >
              Rotate Key
            </button>
          </div>
        </section>
      )}

      {/* Client Cards */}
      <div className="grid gap-4 md:grid-cols-2">
        {loading && clients.length === 0 ? (
          <p className="col-span-full py-10 text-center text-sm text-zinc-500">
            Loading clients...
          </p>
        ) : (
          clients.map((client) => {
            const webhookUrl = getWebhookUrl(client.websiteLeadKey);
            return (
              <div
                key={client._id}
                className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold">{client.name}</h3>
                        {client.isDefault && (
                          <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                            DEFAULT
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        {client.niche || "General"} • +{client.whatsappNumber}
                      </p>
                    </div>
                    <StatusBadge
                      status={client.isActive ? "active" : "paused"}
                      label={client.isActive ? "Active" : "Paused"}
                    />
                  </div>

                  {/* Connected Channels */}
                  <div className="flex flex-wrap gap-1.5 text-[11px]">
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium ${
                        client.igAccountId
                          ? "bg-pink-50 text-pink-700 dark:bg-pink-950/60 dark:text-pink-300"
                          : "bg-zinc-100 text-zinc-400 dark:bg-zinc-800"
                      }`}
                    >
                      IG {client.igAccountId ? "✓" : "—"}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium ${
                        client.facebookPageId
                          ? "bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                          : "bg-zinc-100 text-zinc-400 dark:bg-zinc-800"
                      }`}
                    >
                      FB {client.facebookPageId ? "✓" : "—"}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 font-medium ${
                        client.linkedinOrgId
                          ? "bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300"
                          : "bg-zinc-100 text-zinc-400 dark:bg-zinc-800"
                      }`}
                    >
                      LI {client.linkedinOrgId ? "✓" : "—"}
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      Web Form ✓
                    </span>
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      WA ✓
                    </span>
                  </div>

                  {/* Stats */}
                  <div className="flex gap-4 text-xs text-zinc-600 dark:text-zinc-300">
                    <span>
                      <strong className="font-semibold">{client.leadCount}</strong> leads
                    </span>
                    <span>
                      <strong className="font-semibold">{client.ruleCount}</strong> rules
                    </span>
                  </div>

                  {/* Website Webhook Quick Copy */}
                  <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 dark:border-zinc-800 dark:bg-zinc-950">
                    <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-zinc-600 dark:text-zinc-400">
                      {webhookUrl}
                    </span>
                    <button
                      type="button"
                      onClick={() => void copyText(webhookUrl, `url_${client._id}`)}
                      className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium text-zinc-700 hover:bg-zinc-200 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                      {copiedId === `url_${client._id}` ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedClientId(client._id)}
                      className="rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
                    >
                      Select
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(client)}
                      className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setSnippetClient(client)}
                      className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
                    >
                      Form Code
                    </button>
                    <button
                      type="button"
                      disabled={busyId === client._id}
                      onClick={() => void toggleActive(client)}
                      className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200"
                    >
                      {client.isActive ? "Pause" : "Activate"}
                    </button>
                  </div>

                  {!client.isDefault && (
                    <button
                      type="button"
                      disabled={busyId === client._id}
                      onClick={() => void deleteClient(client)}
                      className="rounded-md p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
                      title="Delete client"
                    >
                      <IconTrash />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
