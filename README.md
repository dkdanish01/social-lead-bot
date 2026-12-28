# Social Lead Bot — Open-Source Multi-Client Agency Automation

Self-hosted, free-tier-friendly **Social Media & Lead Automation Hub** built with **Next.js (App Router), TypeScript, Tailwind CSS, and MongoDB (Mongoose)**. Designed for Vercel serverless deployment.

Capture leads from **Instagram, Facebook Pages, Website Forms, WhatsApp Business Cloud, and LinkedIn**, auto-reply with prefilled `wa.me` links, draft multi-platform captions & Reel scripts, design **1080px branded PNGs** right in the browser, schedule posts, and track growth analytics — all inside one password-protected dashboard.

> **Safety first:** Ships in `DRY_RUN=true` mode with zero hardcoded secrets so anyone can clone, run, and test safely before connecting live API credentials.

## Key Features

- **Multi-Client Workspaces (`/dashboard/clients`):** Isolate leads, rules, content, and alert channels per client.
- **Instagram & Facebook Comment-to-DM (`/api/webhook/meta`):** HMAC-SHA256 verified, deduplicated (`11000` MongoDB lock), self-comment safe, whole-word keyword matching, `STOP` opt-out compliance.
- **Website Lead Form Webhook (`/api/webhook/website/[key]`):** CORS-enabled endpoint with ready HTML embed snippets, honeypot spam trap, rate limiting, and instant `wa.me` redirect.
- **WhatsApp Business Cloud Webhook (`/api/webhook/whatsapp`):** Optional inbound message capture, `STOP` opt-out, and auto-greeting (`DRY_RUN`-aware).
- **Content Studio & Calendar (`/dashboard/content`):**
  - Multi-platform copy (Instagram, Facebook, LinkedIn, WhatsApp), hashtags, keywords & timed Reel scripts (Hinglish & English)
  - Optional **Gemini AI** support with automatic free smart-template fallback
  - **100% browser-based 1080px Branded Image PNG Builder** (5 themes, 3 ratios, custom photo upload)
  - **1-click Keyword Rule Sync** + Vercel Cron Scheduler (`/api/cron/publish`) + optional LinkedIn auto-publishing
- **Unified Leads CRM (`/dashboard/leads`):** Search, channel/status filters, manual LinkedIn/call entry, CSV export (formula-injection protected).
- **Growth Analytics (`/dashboard/analytics`):** 7/14/30-day lead trend chart, channel breakdown, top keywords, and content pipeline.
- **Hot-Lead Alerts:** Free Telegram Bot push alerts or generic webhook (Discord, Slack, n8n, Zapier) with per-client chat ID overrides.

## Quick Start

```bash
git clone https://github.com/dkdanish01/social-lead-bot.git
cd social-lead-bot
npm install
cp .env.example .env.local
```

Fill in `.env.local` (at minimum `MONGODB_URI`, `ADMIN_PASSWORD`, and a random 64-hex `SESSION_SECRET`), then:

```bash
npm run seed   # Creates default client, unique indexes, and sample PRICE/INFO rules
npm run dev    # Starts http://localhost:3000
```

Generate strong secrets with Node.js:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## Environment Variables

See [`.env.example`](.env.example) for the complete list and comments:

| Required | Optional |
| --- | --- |
| `MONGODB_URI` | `GEMINI_API_KEY`, `GEMINI_MODEL` |
| `ADMIN_PASSWORD` | `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` |
| `SESSION_SECRET` | `ALERT_WEBHOOK_URL` |
| `META_VERIFY_TOKEN` | `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_AUTO_REPLY_ENABLED` |
| `META_APP_SECRET` | `LINKEDIN_ACCESS_TOKEN`, `LINKEDIN_AUTHOR_URN` |
| `META_ACCESS_TOKEN`, `IG_ACCOUNT_ID` | `CRON_SECRET` |
| `META_GRAPH_BASE_URL`, `META_GRAPH_API_VERSION` | |
| `DRY_RUN`, `ALLOW_UNSIGNED_WEBHOOKS` | |

## Deploying to Vercel

1. Push your fork/clone to GitHub and import it into Vercel.
2. Configure all environment variables in **Project Settings → Environment Variables**.
3. **Critical:** Set `ALLOW_UNSIGNED_WEBHOOKS=false` in Production.
4. Keep `DRY_RUN=true` until your Meta webhook subscription is verified, then switch to `DRY_RUN=false`.
5. Set MongoDB Atlas Network Access for Vercel and use a least-privilege database user.

## Verification

```bash
npx tsc --noEmit
npm run lint
npm run build
```

`next build` succeeds without a live MongoDB connection.

## Security & Privacy

- Read [`SECURITY.md`](SECURITY.md) before exposing an instance publicly.
- Read [`PRIVACY.md`](PRIVACY.md) for self-hosting privacy & Meta App Review template details.
- Never commit `.env*` files (already excluded in `.gitignore`).

## License

[MIT](LICENSE) — © 2026 [dkdanish01](https://github.com/dkdanish01)
