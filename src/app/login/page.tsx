import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { isAuthConfigured, isServerAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (await isServerAuthenticated()) {
    redirect("/dashboard");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-12 dark:bg-zinc-950">
      <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-8 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-sm font-bold text-white dark:bg-zinc-100 dark:text-zinc-900">
            SL
          </div>
          <div>
            <h1 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Social Lead Bot
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Admin Dashboard Sign In
            </p>
          </div>
        </div>

        <LoginForm authConfigured={isAuthConfigured()} />
      </div>
    </main>
  );
}
