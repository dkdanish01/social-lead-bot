import crypto from "crypto";
import mongoose, { type Types } from "mongoose";
import AutomationRule from "@/models/AutomationRule";
import Client from "@/models/Client";
import Lead from "@/models/Lead";
import WebhookEvent from "@/models/WebhookEvent";

export interface ClientLean {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  niche?: string;
  brandTone?: string;
  offerSummary?: string;
  whatsappNumber: string;
  igAccountId?: string;
  facebookPageId?: string;
  linkedinOrgId?: string;
  websiteUrl?: string;
  websiteLeadKey: string;
  alertTelegramChatId?: string;
  isActive: boolean;
  isDefault: boolean;
}

export function generateWebsiteLeadKey(): string {
  return crypto.randomBytes(18).toString("base64url");
}

export function slugifyClientName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || `client-${Date.now()}`;
}

async function dropLegacyGlobalIndex(collectionName: string, indexName: string): Promise<void> {
  const db = mongoose.connection.db;
  if (!db) return;

  try {
    const indexes = await db.collection(collectionName).indexes();
    if (indexes.some((idx) => idx.name === indexName)) {
      await db.collection(collectionName).dropIndex(indexName);
      console.info(`[Migration] Dropped legacy index ${collectionName}.${indexName}`);
    }
  } catch {
    // Ignore if collection does not exist yet or index was already dropped.
  }
}

declare global {
  var __slbMultiClientReady: Promise<void> | undefined;
}

/**
 * Safely migrates Phase 1/2 single-tenant indexes and backfills missing `clientId`
 * values onto the default client workspace (runs once per serverless cold start).
 */
export async function ensureMultiClientReady(): Promise<ClientLean> {
  if (!globalThis.__slbMultiClientReady) {
    globalThis.__slbMultiClientReady = (async () => {
      await dropLegacyGlobalIndex("leads", "igUserId_1");
      await dropLegacyGlobalIndex("automationrules", "keyword_1");

      let defaultClient = await Client.findOne({ isDefault: true })
        .lean<ClientLean | null>();

      if (!defaultClient) {
        defaultClient = await Client.findOne({})
          .sort({ createdAt: 1 })
          .lean<ClientLean | null>();

        if (defaultClient) {
          await Client.updateOne(
            { _id: defaultClient._id },
            { $set: { isDefault: true } }
          );
        }
      }

      if (!defaultClient) {
        const envIgAccountId = process.env.IG_ACCOUNT_ID?.trim() || undefined;
        const created = await Client.create({
          name: "Default Client",
          slug: "default",
          niche: "General",
          whatsappNumber: "919876543210",
          ...(envIgAccountId ? { igAccountId: envIgAccountId } : {}),
          websiteLeadKey: generateWebsiteLeadKey(),
          isActive: true,
          isDefault: true,
        });
        defaultClient = created.toObject() as ClientLean;
      }

      // Backfill legacy Phase 1/2 records without clientId.
      const backfillFilter = {
        $or: [{ clientId: { $exists: false } }, { clientId: null }],
      };

      await Promise.all([
        Lead.updateMany(backfillFilter, { $set: { clientId: defaultClient._id } }),
        AutomationRule.updateMany(backfillFilter, {
          $set: { clientId: defaultClient._id },
        }),
        WebhookEvent.updateMany(backfillFilter, {
          $set: { clientId: defaultClient._id, channel: "instagram" },
        }),
      ]);

      await Promise.all([
        Client.createIndexes(),
        Lead.createIndexes(),
        AutomationRule.createIndexes(),
        WebhookEvent.createIndexes(),
      ]);
    })().catch((error) => {
      globalThis.__slbMultiClientReady = undefined;
      throw error;
    });
  }

  await globalThis.__slbMultiClientReady;

  const client =
    (await Client.findOne({ isDefault: true }).lean<ClientLean | null>()) ??
    (await Client.findOne({}).sort({ createdAt: 1 }).lean<ClientLean | null>());

  if (!client) {
    throw new Error("Default client workspace could not be initialized");
  }

  return client;
}

/**
 * Resolves the target Client for an incoming Instagram webhook entry.
 */
export async function resolveClientByIgAccount(
  entryId: string | undefined
): Promise<ClientLean> {
  const defaultClient = await ensureMultiClientReady();

  if (entryId) {
    const matched = await Client.findOne({
      igAccountId: entryId,
      isActive: true,
    }).lean<ClientLean | null>();

    if (matched) {
      return matched;
    }
  }

  return defaultClient;
}

/**
 * Resolves the target Client for an incoming Facebook Page webhook entry.
 */
export async function resolveClientByFacebookPage(
  pageId: string | undefined
): Promise<ClientLean> {
  const defaultClient = await ensureMultiClientReady();

  if (pageId) {
    const matched = await Client.findOne({
      facebookPageId: pageId,
      isActive: true,
    }).lean<ClientLean | null>();

    if (matched) {
      return matched;
    }
  }

  return defaultClient;
}
