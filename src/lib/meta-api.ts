export interface MetaApiResult {
  ok: boolean;
  dryRun: boolean;
  endpoint: string;
  payload: Record<string, unknown>;
  status?: number;
  messageId?: string;
  error?: string;
}

export interface PrivateReplyInput {
  commentId: string;
  message: string;
  igAccountId?: string;
}

export interface PublicCommentReplyInput {
  commentId: string;
  message: string;
}

const REQUEST_TIMEOUT_MS = 10_000;
const DEFAULT_GRAPH_BASE_URL = "https://graph.instagram.com";

export function isDryRun(): boolean {
  return process.env.DRY_RUN === "true";
}

function stripSlashes(value: string): string {
  return value.replace(/^\/+|\/+$/g, "");
}

function buildGraphEndpoint(path: string): string {
  const rawBaseUrl = process.env.META_GRAPH_BASE_URL?.trim() || DEFAULT_GRAPH_BASE_URL;
  const baseUrl = rawBaseUrl.replace(/\/+$/g, "");
  const version = stripSlashes(process.env.META_GRAPH_API_VERSION?.trim() ?? "");
  const cleanPath = stripSlashes(path);

  return version ? `${baseUrl}/${version}/${cleanPath}` : `${baseUrl}/${cleanPath}`;
}

function extractResponseId(data: unknown): string | undefined {
  if (!data || typeof data !== "object") {
    return undefined;
  }

  const record = data as Record<string, unknown>;
  if (typeof record.message_id === "string") {
    return record.message_id;
  }
  if (typeof record.id === "string") {
    return record.id;
  }
  return undefined;
}

function extractResponseError(data: unknown, fallbackStatus: number): string {
  if (data && typeof data === "object") {
    const record = data as Record<string, unknown>;
    if (record.error && typeof record.error === "object") {
      const errObj = record.error as Record<string, unknown>;
      if (typeof errObj.message === "string") {
        const code = typeof errObj.code === "number" ? ` (code ${errObj.code})` : "";
        return `${errObj.message}${code}`;
      }
    }
  }
  return `Meta Graph API request failed with HTTP ${fallbackStatus}`;
}

async function postToMetaGraph(
  path: string,
  payload: Record<string, unknown>,
  actionLabel: string
): Promise<MetaApiResult> {
  const endpoint = buildGraphEndpoint(path);

  if (isDryRun()) {
    console.info(`[DRY_RUN] ${actionLabel} -> POST ${endpoint}`, JSON.stringify(payload));
    return {
      ok: true,
      dryRun: true,
      endpoint,
      payload,
      status: 200,
      messageId: `dry-run-${Date.now()}`,
    };
  }

  const accessToken = process.env.META_ACCESS_TOKEN?.trim();
  if (!accessToken) {
    return {
      ok: false,
      dryRun: false,
      endpoint,
      payload,
      error: "Missing META_ACCESS_TOKEN environment variable",
    };
  }

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const responseText = await response.text();
    let parsedBody: unknown = undefined;

    if (responseText) {
      try {
        parsedBody = JSON.parse(responseText);
      } catch {
        parsedBody = undefined;
      }
    }

    if (!response.ok) {
      return {
        ok: false,
        dryRun: false,
        endpoint,
        payload,
        status: response.status,
        error: extractResponseError(parsedBody, response.status),
      };
    }

    return {
      ok: true,
      dryRun: false,
      endpoint,
      payload,
      status: response.status,
      messageId: extractResponseId(parsedBody),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown network error";
    return {
      ok: false,
      dryRun: false,
      endpoint,
      payload,
      error: message,
    };
  }
}

/**
 * Sends an Instagram Private Reply (Comment-to-DM) referencing a specific comment_id.
 */
export async function sendInstagramPrivateReply(
  input: PrivateReplyInput
): Promise<MetaApiResult> {
  const accountId = input.igAccountId?.trim() || process.env.IG_ACCOUNT_ID?.trim() || "me";
  const path = `${encodeURIComponent(accountId)}/messages`;

  const payload: Record<string, unknown> = {
    recipient: {
      comment_id: input.commentId,
    },
    message: {
      text: input.message,
    },
  };

  return postToMetaGraph(path, payload, "Instagram Private Reply");
}

/**
 * Sends an optional public reply directly under the Instagram comment
 * (e.g., reminding the commenter to check their DM / Message Requests).
 */
export async function sendInstagramPublicCommentReply(
  input: PublicCommentReplyInput
): Promise<MetaApiResult> {
  const path = `${encodeURIComponent(input.commentId)}/replies`;
  const payload: Record<string, unknown> = {
    message: input.message,
  };

  return postToMetaGraph(path, payload, "Instagram Public Comment Reply");
}

/**
 * Sends a Facebook Page comment reply (works on `graph.facebook.com`).
 */
export async function sendFacebookCommentReply(
  input: PublicCommentReplyInput
): Promise<MetaApiResult> {
  const path = `${encodeURIComponent(input.commentId)}/comments`;
  const payload: Record<string, unknown> = {
    message: input.message,
  };

  return postToMetaGraph(path, payload, "Facebook Page Comment Reply");
}

/**
 * Sends a Facebook Page private reply (Comment-to-Messenger) for a Page comment_id.
 */
export async function sendFacebookPrivateReply(
  input: { pageId?: string; commentId: string; message: string }
): Promise<MetaApiResult> {
  const targetPageId = input.pageId?.trim() || "me";
  const path = `${encodeURIComponent(targetPageId)}/messages`;
  const payload: Record<string, unknown> = {
    recipient: {
      comment_id: input.commentId,
    },
    message: {
      text: input.message,
    },
  };

  return postToMetaGraph(path, payload, "Facebook Page Private Reply");
}
