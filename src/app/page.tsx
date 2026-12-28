import Link from "next/link";

export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-6 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-4 flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-900 text-xs font-bold text-white dark:bg-zinc-100 dark:text-zinc-900">
            SL
          </div>
          <div>
            <p className="text-sm font-semibold">Social Lead Bot</p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Instagram Comment-to-DM → WhatsApp
            </p>
          </div>
        </div>

        <p className="mb-6 text-sm text-zinc-600 dark:text-zinc-300">
          API and automation webhook endpoints are running. Sign in to manage keyword rules,
          track leads, inspect webhook logs, and configure hot-lead alerts.
        </p>

        <div className="flex items-center gap-3">
          <Link
            href="/dashboard"
            className="inline-flex flex-1 items-center justify-center rounded-lg bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
          >
            Open Dashboard
          </Link>
          <Link
            href="/api/health"
            className="inline-flex items-center justify-center rounded-lg border border-zinc-200 px-4 py-2 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
          >
            Health
          </Link>
        </div>
      </div>
    </main>
  );
}
