"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSelectedClient } from "@/components/ClientContext";
import {
  IconBolt,
  IconCalendar,
  IconCopy,
  IconRefresh,
  IconSparkles,
  IconTrash,
} from "@/components/Icons";
import { SocialImageBuilder } from "@/components/SocialImageBuilder";
import { StatusBadge } from "@/components/StatusBadge";
import type {
  ContentCaptions,
  ContentImageConfig,
  ContentPlatform,
  ContentStatus,
  ContentType,
} from "@/models/ContentItem";

interface ContentItemRecord {
  _id: string;
  clientId?: { _id: string; name: string; whatsappNumber?: string } | string;
  title: string;
  type: ContentType;
  topic: string;
  keywordTrigger?: string;
  reelHook?: string;
  reelScript?: string;
  captions: ContentCaptions;
  hashtags: string[];
  imageConfig?: ContentImageConfig;
  mediaUrl?: string;
  platforms: ContentPlatform[];
  status: ContentStatus;
  scheduledAt?: string;
  publishedAt?: string;
  publishLog?: string;
  updatedAt: string;
}

const DEFAULT_IMAGE: ContentImageConfig = {
  headline: "Grow Leads on Autopilot",
  subheadline: "Turn Instagram comments & website clicks into WhatsApp chats.",
  ctaLabel: 'Comment "PRICE"',
  handle: "@yourbrand",
  theme: "emerald_growth",
  aspect: "portrait",
};

const PLATFORM_TABS: Array<{ key: ContentPlatform; label: string }> = [
  { key: "instagram", label: "Instagram" },
  { key: "facebook", label: "Facebook" },
  { key: "linkedin", label: "LinkedIn" },
  { key: "whatsapp", label: "WhatsApp" },
];

const CALENDAR_FILTERS = [
  { value: "", label: "All" },
  { value: "draft", label: "Draft" },
  { value: "approved", label: "Approved" },
  { value: "scheduled", label: "Scheduled" },
  { value: "published", label: "Published" },
  { value: "failed", label: "Failed" },
];

export default function ContentStudioPage() {
  const { clients, selectedClientId, selectedClient, refreshClients } = useSelectedClient();

  const [activeTab, setActiveTab] = useState<"studio" | "calendar">("studio");
  const [items, setItems] = useState<ContentItemRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loadingList, setLoadingList] = useState(true);

  // Generator inputs
  const [targetClientId, setTargetClientId] = useState("");
  const [type, setType] = useState<ContentType>("post");
  const [topic, setTopic] = useState("");
  const [goal, setGoal] = useState<"leads" | "viral" | "trust" | "offer">("leads");
  const [language, setLanguage] = useState<"hinglish" | "english">("hinglish");
  const [keywordTrigger, setKeywordTrigger] = useState("PRICE");

  // Working draft state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [reelHook, setReelHook] = useState("");
  const [reelScript, setReelScript] = useState("");
  const [captions, setCaptions] = useState<ContentCaptions>({
    instagram: "",
    facebook: "",
    linkedin: "",
    whatsapp: "",
  });
  const [hashtagsText, setHashtagsText] = useState("");
  const [imageConfig, setImageConfig] = useState<ContentImageConfig>(DEFAULT_IMAGE);
  const [scheduledAt, setScheduledAt] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [captionTab, setCaptionTab] = useState<ContentPlatform>("instagram");
  const [packSource, setPackSource] = useState<"gemini" | "template" | null>(null);

  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [syncingRule, setSyncingRule] = useState(false);
  const [runningCron, setRunningCron] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedTag, setCopiedTag] = useState<string | null>(null);

  const loadContent = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (selectedClientId !== "all") params.set("clientId", selectedClientId);
      if (statusFilter) params.set("status", statusFilter);
      const response = await fetch(`/api/content?${params.toString()}`, {
        cache: "no-store",
      });
      const json = (await response.json()) as {
        ok: boolean;
        items?: ContentItemRecord[];
        error?: string;
      };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to load content calendar");
        return;
      }
      setError(null);
      setItems(json.items ?? []);
    } catch {
      setError("Network error while loading content");
    } finally {
      setLoadingList(false);
    }
  }, [selectedClientId, statusFilter]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (selectedClientId !== "all") params.set("clientId", selectedClientId);
    if (statusFilter) params.set("status", statusFilter);

    fetch(`/api/content?${params.toString()}`, { cache: "no-store" })
      .then(async (response) => {
        const json = (await response.json()) as {
          ok: boolean;
          items?: ContentItemRecord[];
          error?: string;
        };
        if (!active) return;
        if (!response.ok || !json.ok) {
          setError(json.error ?? "Failed to load content calendar");
          return;
        }
        setError(null);
        setItems(json.items ?? []);
      })
      .catch(() => {
        if (active) setError("Network error while loading content");
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });

    return () => {
      active = false;
    };
  }, [selectedClientId, statusFilter]);

  const effectiveClientId =
    targetClientId || (selectedClientId !== "all" ? selectedClientId : clients[0]?._id ?? "");
  const effectiveClient = clients.find((c) => c._id === effectiveClientId) ?? null;

  async function handleGenerate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!topic.trim()) return;

    setGenerating(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch("/api/content/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: effectiveClientId,
          type,
          topic: topic.trim(),
          goal,
          language,
          keywordTrigger: keywordTrigger.trim(),
        }),
      });

      const json = (await response.json()) as {
        ok: boolean;
        error?: string;
        pack?: {
          source: "gemini" | "template";
          title: string;
          keywordTrigger: string;
          reelHook: string;
          reelScript: string;
          captions: ContentCaptions;
          hashtags: string[];
          imageConfig: ContentImageConfig;
        };
      };

      if (!response.ok || !json.ok || !json.pack) {
        setError(json.error ?? "Failed to generate content");
        return;
      }

      setEditingId(null);
      setTitle(json.pack.title);
      setKeywordTrigger(json.pack.keywordTrigger);
      setReelHook(json.pack.reelHook);
      setReelScript(json.pack.reelScript);
      setCaptions(json.pack.captions);
      setHashtagsText(json.pack.hashtags.join(" "));
      setImageConfig(json.pack.imageConfig);
      setPackSource(json.pack.source);
      setNotice(
        json.pack.source === "gemini"
          ? "Generated with Gemini AI! Review, tweak your image PNG, and save/schedule."
          : "Generated with built-in Agency Templates! (Add GEMINI_API_KEY anytime for AI copy.)"
      );
    } catch {
      setError("Network error while generating content");
    } finally {
      setGenerating(false);
    }
  }

  async function handleSave(status: ContentStatus) {
    if (!title.trim()) {
      setError("Enter a topic or generate content before saving.");
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);

    try {
      const hashtags = hashtagsText
        .split(/[\s,]+/)
        .map((h) => h.trim())
        .filter(Boolean);

      const endpoint = editingId ? `/api/content/${editingId}` : "/api/content";
      const method = editingId ? "PATCH" : "POST";

      const response = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: effectiveClientId,
          title: title.trim(),
          topic: topic.trim() || title.trim(),
          type,
          keywordTrigger: keywordTrigger.trim(),
          reelHook,
          reelScript,
          captions,
          hashtags,
          imageConfig,
          mediaUrl: mediaUrl.trim(),
          status: status === "scheduled" && !scheduledAt ? "approved" : status,
          ...(scheduledAt ? { scheduledAt: new Date(scheduledAt).toISOString() } : {}),
        }),
      });

      const json = (await response.json()) as {
        ok: boolean;
        item?: ContentItemRecord;
        error?: string;
      };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to save content item");
        return;
      }

      if (json.item?._id) setEditingId(json.item._id);
      setNotice(`Saved to Content Calendar as "${status}".`);
      await loadContent();
    } catch {
      setError("Network error while saving content");
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncRule() {
    const cleanKeyword = keywordTrigger.trim().toUpperCase();
    if (!cleanKeyword || !effectiveClient) {
      setError("Select a client and enter a keyword trigger first.");
      return;
    }

    setSyncingRule(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch("/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientId: effectiveClient._id,
          keyword: cleanKeyword,
          replyMessage: `Thanks for commenting ${cleanKeyword}! Here is your direct WhatsApp link for full details (reply STOP anytime to opt out):`,
          publicReplyText: "Sent you the details in your DM! Check Message Requests too.",
          whatsappNumber: effectiveClient.whatsappNumber,
          whatsappPrefillText: `Hi ${effectiveClient.name}! I commented ${cleanKeyword} regarding "${title || topic}".`,
          isActive: true,
        }),
      });

      const json = (await response.json()) as { ok: boolean; error?: string };
      if (response.status === 409) {
        setNotice(`Rule "${cleanKeyword}" is already active for ${effectiveClient.name}.`);
      } else if (!response.ok || !json.ok) {
        setError(json.error ?? "Failed to sync automation rule");
      } else {
        setNotice(`Created live auto-DM rule "${cleanKeyword}" for ${effectiveClient.name}!`);
        await refreshClients();
      }
    } finally {
      setSyncingRule(false);
    }
  }

  async function copyText(text: string, tag: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedTag(tag);
      setTimeout(() => setCopiedTag(null), 1800);
    } catch {
      setCopiedTag(null);
    }
  }

  function loadIntoStudio(item: ContentItemRecord) {
    const clientIdStr =
      item.clientId && typeof item.clientId === "object"
        ? item.clientId._id
        : item.clientId ?? "";
    setEditingId(item._id);
    setTargetClientId(clientIdStr);
    setType(item.type);
    setTopic(item.topic);
    setTitle(item.title);
    setKeywordTrigger(item.keywordTrigger ?? "");
    setReelHook(item.reelHook ?? "");
    setReelScript(item.reelScript ?? "");
    setCaptions(
      item.captions ?? { instagram: "", facebook: "", linkedin: "", whatsapp: "" }
    );
    setHashtagsText((item.hashtags ?? []).join(" "));
    if (item.imageConfig) setImageConfig(item.imageConfig);
    setMediaUrl(item.mediaUrl ?? "");
    setScheduledAt(
      item.scheduledAt ? new Date(item.scheduledAt).toISOString().slice(0, 16) : ""
    );
    setActiveTab("studio");
  }

  async function updateItemStatus(id: string, status: ContentStatus) {
    setError(null);
    const response = await fetch(`/api/content/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const json = (await response.json()) as { ok: boolean; error?: string };
    if (!response.ok || !json.ok) {
      setError(json.error ?? "Failed to update status");
      return;
    }
    await loadContent();
  }

  async function deleteItem(id: string) {
    if (!window.confirm("Delete this content item?")) return;
    const response = await fetch(`/api/content/${id}`, { method: "DELETE" });
    if (response.ok) await loadContent();
  }

  async function runSchedulerNow() {
    setRunningCron(true);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch("/api/cron/publish", { method: "POST" });
      const json = (await response.json()) as {
        ok: boolean;
        checked?: number;
        published?: number;
        failed?: number;
        dryRun?: boolean;
        error?: string;
      };
      if (!response.ok || !json.ok) {
        setError(json.error ?? "Scheduler run failed");
        return;
      }
      setNotice(
        `Scheduler checked ${json.checked ?? 0} due item(s): ${json.published ?? 0} published/notified, ${json.failed ?? 0} failed${json.dryRun ? " (DRY_RUN)" : ""}.`
      );
      await loadContent();
    } finally {
      setRunningCron(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">
            {selectedClient ? `${selectedClient.name} — Content Studio` : "Content Studio"}
          </h1>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            Generate captions, hashtags, keywords &amp; Reel scripts, design 1080px PNGs, and schedule posts.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setActiveTab("studio")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              activeTab === "studio"
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400"
            }`}
          >
            <IconSparkles className="h-3.5 w-3.5" />
            <span>Studio</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("calendar")}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              activeTab === "calendar"
                ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400"
            }`}
          >
            <IconCalendar className="h-3.5 w-3.5" />
            <span>Calendar ({items.length})</span>
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {activeTab === "studio" ? (
        <div className="space-y-6">
          {/* Step 1: Generator */}
          <form
            onSubmit={handleGenerate}
            className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">
                1. Generate Multi-Platform Copy, Hashtags &amp; Reel Script
              </h2>
              {packSource && (
                <span className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  Source: {packSource === "gemini" ? "Gemini AI" : "Smart Template"}
                </span>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <select
                value={effectiveClientId}
                onChange={(e) => setTargetClientId(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                {clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                value={type}
                onChange={(e) => setType(e.target.value as ContentType)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option value="post">Social Post</option>
                <option value="carousel">Carousel Post</option>
                <option value="reel_script">Reel Script</option>
                <option value="story">Story / WA Status</option>
              </select>

              <select
                value={goal}
                onChange={(e) => setGoal(e.target.value as typeof goal)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option value="leads">Goal: WhatsApp Leads</option>
                <option value="viral">Goal: Viral Reach</option>
                <option value="trust">Goal: Authority / Trust</option>
                <option value="offer">Goal: Promo Offer</option>
              </select>

              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as typeof language)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              >
                <option value="hinglish">Hinglish</option>
                <option value="english">English</option>
              </select>

              <input
                type="text"
                value={keywordTrigger}
                onChange={(e) => setKeywordTrigger(e.target.value.toUpperCase())}
                placeholder="Keyword (e.g. PRICE)"
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm uppercase dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <input
                type="text"
                required
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Post/Reel topic (e.g. Weight loss in 30 days, Dental teeth whitening offer, Real estate site visit)"
                className="flex-1 rounded-lg border border-zinc-300 bg-white px-3.5 py-2 text-sm outline-none focus:border-zinc-900 dark:border-zinc-700 dark:bg-zinc-950"
              />
              <button
                type="submit"
                disabled={generating}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-900 px-5 py-2 text-sm font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
              >
                <IconSparkles />
                <span>{generating ? "Generating..." : "Generate Pack"}</span>
              </button>
            </div>
          </form>

          {/* Step 2: Captions, Hashtags & Keyword Sync */}
          <section className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">
                2. All-Platform Captions, Hashtags &amp; Auto-DM Keyword
              </h2>
              <button
                type="button"
                disabled={syncingRule || !keywordTrigger.trim()}
                onClick={() => void handleSyncRule()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                <IconBolt className="h-3.5 w-3.5" />
                <span>{syncingRule ? "Syncing..." : `Sync "${keywordTrigger || "..."}" Auto-DM Rule`}</span>
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PLATFORM_TABS.map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setCaptionTab(tab.key)}
                  className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                    captionTab === tab.key
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "border border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <textarea
                rows={7}
                value={captions[captionTab]}
                onChange={(e) =>
                  setCaptions({ ...captions, [captionTab]: e.target.value })
                }
                placeholder={`Write or generate ${captionTab} caption...`}
                className="w-full rounded-lg border border-zinc-300 bg-white px-3.5 py-2.5 text-sm leading-relaxed dark:border-zinc-700 dark:bg-zinc-950"
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void copyText(captions[captionTab], `cap_${captionTab}`)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
                >
                  <IconCopy />
                  <span>
                    {copiedTag === `cap_${captionTab}`
                      ? "Copied!"
                      : `Copy ${captionTab} caption`}
                  </span>
                </button>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Hashtags
                </label>
                <button
                  type="button"
                  onClick={() => void copyText(hashtagsText, "tags")}
                  className="text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400"
                >
                  {copiedTag === "tags" ? "Copied!" : "Copy hashtags"}
                </button>
              </div>
              <input
                type="text"
                value={hashtagsText}
                onChange={(e) => setHashtagsText(e.target.value)}
                placeholder="#fitness #leadgeneration #reelsindia ..."
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
              />
            </div>

            {/* Reel Script Box */}
            <div className="space-y-2 border-t border-zinc-100 pt-4 dark:border-zinc-800">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Reel Hook &amp; Filming Script (copy for CapCut / Canva / editor)
                </label>
                <button
                  type="button"
                  onClick={() =>
                    void copyText(`${reelHook}\n\n${reelScript}`.trim(), "script")
                  }
                  className="text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400"
                >
                  {copiedTag === "script" ? "Copied Script!" : "Copy Script"}
                </button>
              </div>
              <input
                type="text"
                value={reelHook}
                onChange={(e) => setReelHook(e.target.value)}
                placeholder="Opening 3-second scroll-stopping hook..."
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
              />
              <textarea
                rows={6}
                value={reelScript}
                onChange={(e) => setReelScript(e.target.value)}
                placeholder="[0-3s HOOK]... [3-10s PROBLEM]... [10-22s VALUE]... [22-28s CTA]..."
                className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 font-mono text-xs leading-relaxed dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>
          </section>

          {/* Step 3: Branded Social Image Builder */}
          <section className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <div>
              <h2 className="text-sm font-semibold">
                3. Branded Social Image Creator (Instant 1080px PNG)
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                Works 100% locally in your browser — download PNGs for Instagram, Facebook, LinkedIn, WhatsApp Status &amp; Reel Covers.
              </p>
            </div>
            <SocialImageBuilder
              value={imageConfig}
              onChange={setImageConfig}
              fileNameBase={title || topic || "social-post"}
            />
          </section>

          {/* Step 4: Save & Schedule */}
          <section className="space-y-4 rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <h2 className="text-sm font-semibold">4. Save &amp; Schedule</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Internal post title"
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
              <input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
              <input
                type="url"
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder="Hosted image/video URL (optional)"
                className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-950"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave("draft")}
                className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-700 dark:text-zinc-200"
              >
                Save Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave("approved")}
                className="rounded-lg border border-sky-200 bg-sky-50 px-4 py-2 text-xs font-medium text-sky-700 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
              >
                Mark Approved
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave("scheduled")}
                className="rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
              >
                {saving ? "Saving..." : "Schedule Post"}
              </button>
            </div>
          </section>
        </div>
      ) : (
        /* Calendar Tab */
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-1.5">
              {CALENDAR_FILTERS.map((f) => (
                <button
                  key={f.label}
                  type="button"
                  onClick={() => setStatusFilter(f.value)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                    statusFilter === f.value
                      ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900"
                      : "border border-zinc-200 bg-white text-zinc-600 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={runningCron}
                onClick={() => void runSchedulerNow()}
                className="rounded-lg bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900"
              >
                {runningCron ? "Running..." : "Run Scheduler Now"}
              </button>
              <button
                type="button"
                onClick={() => void loadContent()}
                className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-300"
              >
                <IconRefresh className={`h-4 w-4 ${loadingList ? "animate-spin" : ""}`} />
              </button>
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {items.length === 0 ? (
              <p className="col-span-full rounded-xl border border-dashed border-zinc-300 py-10 text-center text-sm text-zinc-500 dark:border-zinc-700">
                No content saved yet. Use the Studio tab to generate &amp; schedule your first post!
              </p>
            ) : (
              items.map((item) => {
                const clientLabel =
                  item.clientId && typeof item.clientId === "object"
                    ? item.clientId.name
                    : "";
                return (
                  <div
                    key={item._id}
                    className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold">{item.title}</h3>
                          <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            {clientLabel ? `${clientLabel} • ` : ""}
                            {item.type.replace("_", " ")}
                            {item.keywordTrigger ? ` • Keyword: ${item.keywordTrigger}` : ""}
                          </p>
                        </div>
                        <StatusBadge status={item.status} />
                      </div>

                      <p className="line-clamp-3 text-xs text-zinc-600 dark:text-zinc-300">
                        {item.captions?.instagram || item.reelHook || item.topic}
                      </p>

                      {item.scheduledAt && (
                        <p className="text-[11px] font-medium text-violet-600 dark:text-violet-400">
                          Scheduled: {new Date(item.scheduledAt).toLocaleString("en-IN")}
                        </p>
                      )}
                      {item.publishLog && (
                        <p className="text-[11px] text-zinc-400">{item.publishLog}</p>
                      )}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => loadIntoStudio(item)}
                          className="rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200"
                        >
                          Open in Studio
                        </button>
                        {item.status !== "published" && (
                          <button
                            type="button"
                            onClick={() => void updateItemStatus(item._id, "published")}
                            className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                          >
                            Mark Published
                          </button>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void deleteItem(item._id)}
                        className="rounded-md p-1.5 text-zinc-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Delete"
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
      )}
    </div>
  );
}
