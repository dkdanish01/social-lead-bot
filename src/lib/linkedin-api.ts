import { isDryRun } from "@/lib/meta-api";

export interface LinkedInPublishResult {
  ok: boolean;
  dryRun: boolean;
  postId?: string;
  error?: string;
}

const REQUEST_TIMEOUT_MS = 10_000;

export function isLinkedInConfigured(): boolean {
  return Boolean(
    process.env.LINKEDIN_ACCESS_TOKEN?.trim() &&
      process.env.LINKEDIN_AUTHOR_URN?.trim()
  );
}

/**
 * Publishes a text post to LinkedIn via the official UGC/Posts REST API.
 * Respects DRY_RUN=true.
 */
export async function publishLinkedInPost(input: {
  text: string;
  authorUrn?: string;
  accessToken?: string;
}): Promise<LinkedInPublishResult> {
  const authorUrn =
    input.authorUrn?.trim() ||
    process.env.LINKEDIN_AUTHOR_URN?.trim() ||
    "urn:li:organization:dry-run";

  const payload = {
    author: authorUrn,
    lifecycleState: "PUBLISHED",
    specificContent: {
      "com.linkedin.ugc.ShareContent": {
        shareCommentary: { text: input.text },
        shareMediaCategory: "NONE",
      },
    },
    visibility: {
      "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC",
    },
  };

  if (isDryRun()) {
    console.info("[DRY_RUN] LinkedIn Post -> POST https://api.linkedin.com/v2/ugcPosts", JSON.stringify(payload));
    return {
      ok: true,
      dryRun: true,
      postId: `dry-run-li-${Date.now()}`,
    };
  }

  const accessToken =
    input.accessToken?.trim() || process.env.LINKEDIN_ACCESS_TOKEN?.trim();
  if (!accessToken || authorUrn === "urn:li:organization:dry-run") {
    return {
      ok: false,
      dryRun: false,
      error: "Missing LINKEDIN_ACCESS_TOKEN or LINKEDIN_AUTHOR_URN",
    };
  }

  try {
    const response = await fetch("https://api.linkedin.com/v2/ugcPosts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Restli-Protocol-Version": "2.0.0",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      return {
        ok: false,
        dryRun: false,
        error: `LinkedIn API returned HTTP ${response.status}`,
      };
    }

    const postId = response.headers.get("x-restli-id") ?? undefined;
    return { ok: true, dryRun: false, postId };
  } catch (error) {
    const message = error instanceof Error ? error.message : "LinkedIn publish error";
    return { ok: false, dryRun: false, error: message };
  }
}
