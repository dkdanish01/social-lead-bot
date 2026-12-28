"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { IconBell } from "@/components/Icons";
import { StatusBadge } from "@/components/StatusBadge";

const subscribeNoop = () => () => undefined;
const getClientOrigin = () => window.location.origin;
const getServerOrigin = () => "";

interface EnvStatus {
  mongoConfigured: boolean;
  metaVerifyTokenConfigured: boolean;
  metaAppSecretConfigured: boolean;
  metaAccessTokenConfigured: boolean;
  igAccountConfigured: boolean;
  whatsappCloudConfigured?: boolean;
  linkedinConfigured?: boolean;
  geminiConfigured?: boolean;
  cronSecretConfigured?: boolean;
  graphBaseUrl: string;
  graphApiVersion: string | null;
  dryRun: boolean;
  allowUnsignedWebhooks: boolean;
  authConfigured: boolean;
  alerts: {
    telegramConfigured: boolean;
    webhookConfigured: boolean;
    anyConfigured: boolean;
  };
}

export default function SettingsPage() {
  const [env, setEnv] = useState<EnvStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [testingAlert, setTestingAlert] = useState(false);
  const [alertFeedback, setAlertFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const origin = useSyncExternalStore(subscribeNoop, getClientOrigin, getServerOrigin);
  const webhookUrl = origin ? `${origin}/api/webhook/meta` : "/api/webhook/meta";

  useEffect(() => {
    let active = true;
    fetch("/api/dashboard/stats", { cache: "no-store" })
      .then(async (response) => {
        const json = (await response.json()) as {
          ok: boolean;
          env?: EnvStatus;
          error?: string;
        };
        if (!active) return;
        if (!response.ok || !json.ok || !json.env) {
          setError(json.error ?? "Failed to load environment status");
          return;
        }
        setError(null);
        setEnv(json.env);
      })
      .catch(() => {
        if (active) setError("Network error while loading settings");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleCopyUrl() {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function handleTestAlert() {
    setTestingAlert(true);
    setAlertFeedback(null);
    setError(null);

    try {
      const response = await fetch("/api/alerts/test", { method: "POST" });
      const json = (await response.json()) as {
        ok: boolean;
        dryRun?: boolean;
        skipped?: boolean;
        channels?: Array<{ channel: string; ok: boolean; error?: string }>;
        error?: string;
      };

      if (!response.ok && !json.channels) {
        setError(json.error ?? "Test alert failed");
        return;
      }

      if (json.skipped) {
        setAlertFeedback(
          "No external alert channel configured yet (set TELEGRAM_BOT_TOKEN + TELEGRAM_CHAT_ID or ALERT_WEBHOOK_URL)."
        );
      } else if (json.ok) {
        setAlertFeedback(
          json.dryRun
            ? "Test alert logged in DRY_RUN mode (check server logs)."
            : "Test alert dispatched successfully!"
        );
      } else {
        const errors = (json.channels ?? [])
          .filter((ch) => !ch.ok)
          .map((ch) => `${ch.channel}: ${ch.error ?? "failed"}`)
          .join(", ");
        setError(`Alert failed: ${errors || "unknown error"}`);
      }
    } catch {
      setError("Network error while testing alert");
    } finally {
      setTestingAlert(false);
    }
  }

  const checks = env
    ? [
        { label: "MongoDB URI", ok: env.mongoConfigured },
        { label: "Admin Dashboard Auth", ok: env.authConfigured },
        { label: "META_VERIFY_TOKEN", ok: env.metaVerifyTokenConfigured },
        { label: "META_APP_SECRET", ok: env.metaAppSecretConfigured },
        { label: "META_ACCESS_TOKEN", ok: env.metaAccessTokenConfigured },
        { label: "IG_ACCOUNT_ID", ok: env.igAccountConfigured },
        { label: "WhatsApp Cloud API (Optional)", ok: Boolean(env.whatsappCloudConfigured) },
        { label: "LinkedIn Auto-Post (Optional)", ok: Boolean(env.linkedinConfigured) },
        { label: "GEMINI_API_KEY (Optional AI)", ok: Boolean(env.geminiConfigured) },
        { label: "CRON_SECRET (Scheduler)", ok: Boolean(env.cronSecretConfigured) },
        { label: "Telegram Hot-Lead Alerts", ok: env.alerts.telegramConfigured },
        { label: "Generic Webhook Alerts", ok: env.alerts.webhookConfigured },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Settings &amp; Alerts</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">
          Environment readiness check (secrets are never exposed in the UI).
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Meta Webhook Callback URL */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="text-sm font-semibold">Meta Webhook Callback URL</h2>
        <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
          Paste this URL into your Meta App Dashboard (after deploying to Vercel).
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            readOnly
            value={webhookUrl}
            className="flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
          />
          <button
            type="button"
            onClick={() => void handleCopyUrl()}
            className="rounded-lg border border-zinc-200 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            {copied ? "Copied!" : "Copy URL"}
          </button>
        </div>
      </section>

      {/* Hot-Lead Alert Test */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold">Hot-Lead Alerts</h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              Supports free Telegram Bot push alerts (<code>TELEGRAM_BOT_TOKEN</code> +{" "}
              <code>TELEGRAM_CHAT_ID</code>) or any webhook (<code>ALERT_WEBHOOK_URL</code>).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleTestAlert()}
            disabled={testingAlert}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            <IconBell />
            <span>{testingAlert ? "Sending..." : "Send Test Alert"}</span>
          </button>
        </div>

        {alertFeedback && (
          <p className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
            {alertFeedback}
          </p>
        )}
      </section>

      {/* Environment Status */}
      <section className="rounded-xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="border-b border-zinc-200 px-5 py-3.5 dark:border-zinc-800">
          <h2 className="text-sm font-semibold">Configuration Checklist</h2>
        </div>

        {loading && !env ? (
          <p className="px-5 py-8 text-center text-sm text-zinc-500">Loading status...</p>
        ) : (
          <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
            {checks.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between px-5 py-3 text-sm"
              >
                <span className="font-mono text-xs text-zinc-700 dark:text-zinc-300">
                  {item.label}
                </span>
                <StatusBadge
                  status={item.ok ? "active" : "paused"}
                  label={item.ok ? "Configured" : "Missing"}
                />
              </div>
            ))}

            {env && (
              <>
                <div className="flex items-center justify-between px-5 py-3 text-sm">
                  <span className="font-mono text-xs text-zinc-700 dark:text-zinc-300">
                    DRY_RUN
                  </span>
                  <StatusBadge
                    status={env.dryRun ? "opted_out" : "active"}
                    label={env.dryRun ? "true (Safe Mode)" : "false (Live)"}
                  />
                </div>
                <div className="flex items-center justify-between px-5 py-3 text-sm">
                  <span className="font-mono text-xs text-zinc-700 dark:text-zinc-300">
                    ALLOW_UNSIGNED_WEBHOOKS
                  </span>
                  <StatusBadge
                    status={env.allowUnsignedWebhooks ? "failed" : "active"}
                    label={env.allowUnsignedWebhooks ? "true (Local Only!)" : "false (Enforced)"}
                  />
                </div>
                <div className="flex items-center justify-between px-5 py-3 text-sm">
                  <span className="font-mono text-xs text-zinc-700 dark:text-zinc-300">
                    Graph Endpoint
                  </span>
                  <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                    {env.graphBaseUrl}
                    {env.graphApiVersion ? `/${env.graphApiVersion}` : ""}
                  </span>
                </div>
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
