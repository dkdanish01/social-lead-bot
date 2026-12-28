import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { DashboardShell } from "@/components/DashboardShell";
import { isServerAuthenticated } from "@/lib/auth";
import { isDryRun } from "@/lib/meta-api";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: ReactNode;
}) {
  if (!(await isServerAuthenticated())) {
    redirect("/login");
  }

  return (
    <DashboardShell
      dryRun={isDryRun()}
      allowUnsignedWebhooks={process.env.ALLOW_UNSIGNED_WEBHOOKS === "true"}
    >
      {children}
    </DashboardShell>
  );
}
