import type {
  ContentCaptions,
  ContentImageConfig,
  ContentType,
} from "@/models/ContentItem";

export interface ContentGenerateInput {
  clientName: string;
  niche?: string;
  brandTone?: string;
  offerSummary?: string;
  whatsappNumber?: string;
  type: ContentType;
  topic: string;
  goal: "leads" | "viral" | "trust" | "offer";
  language: "hinglish" | "english";
  keywordTrigger?: string;
}

export interface GeneratedContentPack {
  source: "gemini" | "template";
  title: string;
  keywordTrigger: string;
  reelHook: string;
  reelScript: string;
  captions: ContentCaptions;
  hashtags: string[];
  imageConfig: ContentImageConfig;
}

function normalizeTagWord(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 24);
}

function buildHashtags(input: ContentGenerateInput): string[] {
  const nicheSlug = normalizeTagWord(input.niche || "business");
  const topicWords = input.topic
    .split(/\s+/)
    .map(normalizeTagWord)
    .filter((w) => w.length >= 3)
    .slice(0, 3);
  const clientSlug = normalizeTagWord(input.clientName);

  const base = [
    nicheSlug && `#${nicheSlug}`,
    nicheSlug && `#${nicheSlug}india`,
    ...topicWords.map((w) => `#${w}`),
    clientSlug && `#${clientSlug}`,
    "#leadgeneration",
    "#digitalmarketing",
    "#growthmarketing",
    "#smallbusinessindia",
    "#reelsindia",
    "#explorepage",
    "#businessgrowth",
    "#whatsappbusiness",
  ].filter(Boolean) as string[];

  return Array.from(new Set(base)).slice(0, 12);
}

function buildTemplatePack(input: ContentGenerateInput): GeneratedContentPack {
  const niche = input.niche?.trim() || "business";
  const keyword = (input.keywordTrigger?.trim() || "INFO")
    .toUpperCase()
    .replace(/[^A-Z0-9_]/g, "")
    .slice(0, 16) || "INFO";
  const offer = input.offerSummary?.trim() || `proven ${niche} solution`;
  const cleanTopic = input.topic.trim();
  const handle = `@${normalizeTagWord(input.clientName) || "brand"}`;
  const hashtags = buildHashtags(input);
  const topTags = hashtags.slice(0, 8).join(" ");

  const isHinglish = input.language === "hinglish";

  const goalHeadline: Record<ContentGenerateInput["goal"], string> = isHinglish
    ? {
        leads: `${cleanTopic}: 3 Proven Steps`,
        viral: `Log ${cleanTopic} mein yeh galti kyun karte hain?`,
        trust: `${cleanTopic} ka Asli Sach`,
        offer: `Limited Offer: ${cleanTopic}`,
      }
    : {
        leads: `${cleanTopic}: 3 Steps That Convert`,
        viral: `Stop Making This Mistake With ${cleanTopic}`,
        trust: `What Most People Miss About ${cleanTopic}`,
        offer: `Special Offer: ${cleanTopic}`,
      };

  const reelHook = isHinglish
    ? `Agar aap ${cleanTopic} se real results chahte ho, to next 20 seconds skip mat karna!`
    : `If you want real results with ${cleanTopic}, stop scrolling for the next 20 seconds.`;

  const reelScript = isHinglish
    ? [
        `[0-3s HOOK — Bold text on screen]`,
        `"${reelHook}"`,
        ``,
        `[3-10s PROBLEM]`,
        `"Zyadatar log ${niche} mein sirf random try karte hain, isliye time aur paisa dono waste hota hai."`,
        ``,
        `[10-22s VALUE — 3 Quick Points]`,
        `1. Clear goal set karo (${cleanTopic}).`,
        `2. Step-by-step system follow karo — guesswork band karo.`,
        `3. Right guidance lo: ${offer}.`,
        ``,
        `[22-28s CTA]`,
        `"Poora guide aur pricing WhatsApp par chahiye? Neeche '${keyword}' comment karo — seedha DM bhej dunga!"`,
      ].join("\n")
    : [
        `[0-3s HOOK — Bold on-screen caption]`,
        `"${reelHook}"`,
        ``,
        `[3-10s PROBLEM]`,
        `"Most people in ${niche} guess their way through this — and lose both time and leads."`,
        ``,
        `[10-22s VALUE — 3 Quick Points]`,
        `1. Focus on one clear outcome: ${cleanTopic}.`,
        `2. Use a repeatable system instead of random tactics.`,
        `3. Get faster results with ${offer}.`,
        ``,
        `[22-28s CTA]`,
        `"Comment '${keyword}' below and I'll DM you the full breakdown + direct WhatsApp link!"`,
      ].join("\n");

  const captions: ContentCaptions = isHinglish
    ? {
        instagram: [
          `${goalHeadline[input.goal]} 🚀`,
          ``,
          `${reelHook}`,
          ``,
          `✅ 1. Sahi strategy chuno`,
          `✅ 2. Consistency rakho`,
          `✅ 3. ${offer}`,
          ``,
          `Full details direct WhatsApp par chahiye?`,
          `Comment "${keyword}" aur apna DM check karo! 👇`,
          ``,
          topTags,
        ].join("\n"),
        facebook: [
          `${goalHeadline[input.goal]}`,
          ``,
          `${cleanTopic} ke liye sabse zaroori cheez hai ek clear roadmap. ${input.clientName} mein hum clients ko help karte hain: ${offer}.`,
          ``,
          `Agar aap details jaanna chahte hain, to neeche "${keyword}" comment karein — hum aapko seedha WhatsApp link message karenge!`,
          ``,
          hashtags.slice(0, 5).join(" "),
        ].join("\n"),
        linkedin: [
          `${goalHeadline[input.goal]}`,
          ``,
          `Working across ${niche}, one pattern keeps repeating:`,
          `Results rarely come from doing more — they come from doing the right step consistently.`,
          ``,
          `Here is the 3-step framework we use with ${input.clientName}:`,
          `→ Define the exact outcome for ${cleanTopic}`,
          `→ Remove friction between discovery and inquiry`,
          `→ Follow up fast (${offer})`,
          ``,
          `Want the checklist? Drop "${keyword}" in the comments or send a DM and I'll share it.`,
          ``,
          hashtags.slice(0, 5).join(" "),
        ].join("\n"),
        whatsapp: [
          `*${goalHeadline[input.goal]}* 🔥`,
          ``,
          `${cleanTopic} ke baare mein quick update from *${input.clientName}*!`,
          `${offer}`,
          ``,
          `Reply *${keyword}* to get complete details right here on WhatsApp. 📲`,
        ].join("\n"),
      }
    : {
        instagram: [
          `${goalHeadline[input.goal]} 🚀`,
          ``,
          `${reelHook}`,
          ``,
          `✅ 1. Clarify your target outcome`,
          `✅ 2. Follow a repeatable system`,
          `✅ 3. Leverage ${offer}`,
          ``,
          `Want the full details straight on WhatsApp?`,
          `Comment "${keyword}" below and check your DMs! 👇`,
          ``,
          topTags,
        ].join("\n"),
        facebook: [
          `${goalHeadline[input.goal]}`,
          ``,
          `Getting real results with ${cleanTopic} doesn't have to be complicated. At ${input.clientName}, we help clients succeed with ${offer}.`,
          ``,
          `Comment "${keyword}" below and we'll message you the complete guide and direct WhatsApp link!`,
          ``,
          hashtags.slice(0, 5).join(" "),
        ].join("\n"),
        linkedin: [
          `${goalHeadline[input.goal]}`,
          ``,
          `In ${niche}, consistency beats complexity every single time.`,
          ``,
          `Our 3-step approach to ${cleanTopic} at ${input.clientName}:`,
          `→ Start with one measurable goal`,
          `→ Build a frictionless lead-to-conversation flow`,
          `→ Deliver fast value with ${offer}`,
          ``,
          `Comment "${keyword}" if you'd like the full breakdown sent directly to you.`,
          ``,
          hashtags.slice(0, 5).join(" "),
        ].join("\n"),
        whatsapp: [
          `*${goalHeadline[input.goal]}*`,
          ``,
          `Quick update from *${input.clientName}*: ${offer}`,
          ``,
          `Reply *${keyword}* now and we'll send full details here on WhatsApp.`,
        ].join("\n"),
      };

  return {
    source: "template",
    title: cleanTopic.slice(0, 80),
    keywordTrigger: keyword,
    reelHook,
    reelScript,
    captions,
    hashtags,
    imageConfig: {
      headline: goalHeadline[input.goal].slice(0, 60),
      subheadline: (isHinglish
        ? `${offer} • Real results bina guesswork`
        : `${offer} • Simple, proven & actionable`
      ).slice(0, 90),
      ctaLabel: `Comment "${keyword}"`,
      handle,
      theme: input.goal === "offer" ? "sunset_promo" : input.goal === "leads" ? "emerald_growth" : "dark_bold",
      aspect: input.type === "reel_script" || input.type === "story" ? "story" : "portrait",
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readStr(obj: Record<string, unknown>, key: string, fallback: string): string {
  const value = obj[key];
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

async function generateWithGemini(
  input: ContentGenerateInput,
  fallback: GeneratedContentPack
): Promise<GeneratedContentPack | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.0-flash";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const prompt = `You are a senior social media agency strategist in India.
Create a complete, high-converting social media content pack in ${
    input.language === "hinglish" ? "natural Hinglish (Roman script)" : "crisp English"
  }.

Client: ${input.clientName}
Niche: ${input.niche || "General Business"}
Brand tone: ${input.brandTone || "Friendly, clear, direct CTA"}
Offer: ${input.offerSummary || "Consultation / Service"}
Content type: ${input.type}
Topic: ${input.topic}
Primary goal: ${input.goal}
Comment keyword trigger: ${fallback.keywordTrigger}

Return STRICT JSON ONLY matching this exact schema (no markdown fences):
{
  "title": "short internal title",
  "keywordTrigger": "${fallback.keywordTrigger}",
  "reelHook": "scroll-stopping 1 sentence hook",
  "reelScript": "timed 25-30s reel script with [0-3s HOOK], [3-12s PROBLEM], [12-22s VALUE], [22-28s CTA]",
  "captions": {
    "instagram": "caption with line breaks, emojis, and CTA to comment keyword",
    "facebook": "conversational facebook caption with CTA",
    "linkedin": "structured value-driven linkedin post with CTA",
    "whatsapp": "short punchy whatsapp status/broadcast message"
  },
  "hashtags": ["#tag1", "#tag2", "#tag3", "#tag4", "#tag5", "#tag6", "#tag7", "#tag8", "#tag9", "#tag10"],
  "imageHeadline": "bold max 8 words poster headline",
  "imageSubheadline": "short supporting 1-line subtitle"
}`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.8,
        },
      }),
      signal: AbortSignal.timeout(15_000),
    });

    if (!response.ok) return null;
    const data: unknown = await response.json();
    if (!isRecord(data) || !Array.isArray(data.candidates)) return null;

    const firstCandidate = data.candidates[0];
    if (!isRecord(firstCandidate) || !isRecord(firstCandidate.content)) return null;
    const parts = firstCandidate.content.parts;
    if (!Array.isArray(parts) || !isRecord(parts[0]) || typeof parts[0].text !== "string") {
      return null;
    }

    const cleanedText = parts[0].text
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/```$/i, "")
      .trim();

    const parsed: unknown = JSON.parse(cleanedText);
    if (!isRecord(parsed)) return null;

    const caps = isRecord(parsed.captions) ? parsed.captions : {};
    const hashtags = Array.isArray(parsed.hashtags)
      ? parsed.hashtags
          .filter((tag): tag is string => typeof tag === "string" && tag.trim().length > 1)
          .map((tag) => (tag.trim().startsWith("#") ? tag.trim() : `#${tag.trim()}`))
          .slice(0, 15)
      : fallback.hashtags;

    return {
      source: "gemini",
      title: readStr(parsed, "title", fallback.title).slice(0, 100),
      keywordTrigger: readStr(parsed, "keywordTrigger", fallback.keywordTrigger)
        .toUpperCase()
        .replace(/[^A-Z0-9_]/g, "")
        .slice(0, 16) || fallback.keywordTrigger,
      reelHook: readStr(parsed, "reelHook", fallback.reelHook),
      reelScript: readStr(parsed, "reelScript", fallback.reelScript),
      captions: {
        instagram: readStr(caps, "instagram", fallback.captions.instagram),
        facebook: readStr(caps, "facebook", fallback.captions.facebook),
        linkedin: readStr(caps, "linkedin", fallback.captions.linkedin),
        whatsapp: readStr(caps, "whatsapp", fallback.captions.whatsapp),
      },
      hashtags: hashtags.length > 0 ? hashtags : fallback.hashtags,
      imageConfig: {
        ...fallback.imageConfig,
        headline: readStr(parsed, "imageHeadline", fallback.imageConfig.headline).slice(0, 70),
        subheadline: readStr(
          parsed,
          "imageSubheadline",
          fallback.imageConfig.subheadline
        ).slice(0, 100),
      },
    };
  } catch {
    return null;
  }
}

/**
 * Generates a full multi-platform social content pack using Gemini AI when configured,
 * falling back cleanly to the built-in viral agency template engine.
 */
export async function generateContentPack(
  input: ContentGenerateInput
): Promise<GeneratedContentPack> {
  const fallback = buildTemplatePack(input);
  const aiPack = await generateWithGemini(input, fallback);
  return aiPack ?? fallback;
}
