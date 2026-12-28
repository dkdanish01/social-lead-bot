import path from "path";
import dotenv from "dotenv";
import mongoose from "mongoose";
import { ensureMultiClientReady } from "../src/lib/clients";
import { connectToDatabase } from "../src/lib/mongodb";
import AutomationRule from "../src/models/AutomationRule";

// Load .env.local first (Next.js convention), then fall back to .env
dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
dotenv.config({ path: path.resolve(process.cwd(), ".env") });

interface SeedRule {
  keyword: string;
  replyMessage: string;
  publicReplyText?: string;
  whatsappNumber: string;
  whatsappPrefillText: string;
  isActive: boolean;
}

// Replace whatsappNumber with your business WhatsApp number (country code + digits).
const SAMPLE_RULES: SeedRule[] = [
  {
    keyword: "PRICE",
    replyMessage:
      "Thanks for your interest! Tap the link below to get our latest pricing sheet directly on WhatsApp (reply STOP anytime to opt out):",
    publicReplyText: "Just sent you the details in your DMs! Check your Message Requests too.",
    whatsappNumber: "919876543210",
    whatsappPrefillText: "Hi! I commented PRICE on Instagram and would like your pricing details.",
    isActive: true,
  },
  {
    keyword: "INFO",
    replyMessage:
      "Hey! Here is our quick WhatsApp link so we can share full details and answer your questions (reply STOP anytime to opt out):",
    publicReplyText: "Sent you the info via DM — please check your Message Requests!",
    whatsappNumber: "919876543210",
    whatsappPrefillText: "Hi! I commented INFO on Instagram and would like to learn more.",
    isActive: true,
  },
];

async function seedRules(): Promise<void> {
  await connectToDatabase();
  const defaultClient = await ensureMultiClientReady();

  for (const rule of SAMPLE_RULES) {
    await AutomationRule.findOneAndUpdate(
      { clientId: defaultClient._id, keyword: rule.keyword },
      { $set: { ...rule, clientId: defaultClient._id } },
      { upsert: true }
    );
    console.info(`[Seed] Upserted rule "${rule.keyword}" for client "${defaultClient.name}"`);
  }

  console.info(
    `[Seed] Done. Seeded ${SAMPLE_RULES.length} rules on client "${defaultClient.name}".`
  );
}

seedRules()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[Seed] Failed:", message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => undefined);
  });
