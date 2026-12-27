# Social Lead Bot (Phase 1 MVP)

Serverless-friendly Instagram Comment-to-DM -> WhatsApp Lead Automation backend built with Next.js (App Router), TypeScript, Tailwind CSS, and MongoDB (Mongoose).

> **Phase 1 scope:** Webhook ingestion, HMAC-SHA256 verification, MongoDB deduplication, opt-out handling (`STOP`), keyword matching, `wa.me` link generation, and `DRY_RUN` Meta Graph API helpers. No dashboard UI or authentication yet.

## 1. Environment Setup

Copy `.env.example` to `.env.local` and fill in your values:

```bash
cp .env.example .env.local
```

Required variables:

| Variable | Description |
| --- | --- |
| `MONGODB_URI` | MongoDB connection string (Atlas free tier works well) |
| `META_VERIFY_TOKEN` | Random secret string for Meta GET webhook handshake |
| `META_APP_SECRET` | Meta App Secret for `X-Hub-Signature-256` HMAC-SHA256 verification |
| `META_ACCESS_TOKEN` | Long-lived Instagram / Meta Graph API token (not called while `DRY_RUN=true`) |
| `IG_ACCOUNT_ID` | Your Instagram Business/Creator Account ID (ignores self-comments) |
| `META_GRAPH_BASE_URL` | `https://graph.instagram.com` (Instagram Login) or `https://graph.facebook.com` (Facebook Login) |
| `META_GRAPH_API_VERSION` | Graph API version (e.g., `v22.0`), kept configurable via env |
| `DRY_RUN` | `true` to log outbound DMs/replies without calling Meta APIs |
| `ALLOW_UNSIGNED_WEBHOOKS` | `true` for local testing ONLY; **must be `false` in production** |

`.env*` is ignored in `.gitignore` (except `.env.example`).

## 2. Install & Seed Example Rules

```bash
npm install
npm run seed
```

`scripts/seed-rules.ts` upserts two example rules (`PRICE` and `INFO`). Update `whatsappNumber` inside `scripts/seed-rules.ts` before going live.

## 3. Run Locally

```bash
npm run dev
```

Health check:

- `GET http://localhost:3000/api/health` -> `{ ok, dbState, dryRun, timestamp }`

## 4. Test Webhooks in Thunder Client

### A. Webhook Verification Handshake (`GET`)

- URL: `http://localhost:3000/api/webhook/meta?hub.mode=subscribe&hub.verify_token=<YOUR_META_VERIFY_TOKEN>&hub.challenge=123456`
- Expected: `200 OK`, body `123456` (`text/plain`).
- Wrong token -> `403 Forbidden`.

### B. Incoming Comment Event (`POST`, `DRY_RUN=true`, `ALLOW_UNSIGNED_WEBHOOKS=true`)

- URL: `http://localhost:3000/api/webhook/meta`
- Header: `Content-Type: application/json`
- Body: copy `docs/sample-ig-comment-webhook.json`
- Expected:
  - `200 OK` with `summary.processed: 1`
  - Terminal logs showing `[DRY_RUN] Instagram Private Reply -> POST ...` and `[DRY_RUN] Instagram Public Comment Reply -> POST ...` with the generated `https://wa.me/...` link
  - MongoDB `leads` collection contains `sample_lead_user` with `status: "replied"`
  - MongoDB `webhookevents` collection contains `eventId: "18012345678901234"` with `status: "processed"`

### C. Verify Duplicate-Event Skipping

- Re-send the exact same `POST` payload (same `value.id`).
- Expected: `200 OK` with `summary.duplicate: 1` and **no** second `[DRY_RUN]` log.

### D. Verify Opt-Out (`STOP`)

- Change `value.id` to a new ID and set `value.text` to `"STOP"`.
- Expected: `200 OK` with `summary.optedOut: 1`, no DM sent, and the lead's `status` is updated to `"opted_out"`.

## 5. Verification Commands

```bash
npx tsc --noEmit
npm run lint
npm run build
```

`next build` succeeds without a live MongoDB connection.

## 6. Deploying to Vercel

1. Push the repository to GitHub/GitLab/Bitbucket and import it into Vercel.
2. Add all variables from `.env.example` in **Project Settings -> Environment Variables**.
3. **Important:** Set `ALLOW_UNSIGNED_WEBHOOKS=false` in Production so every incoming `POST` strictly enforces `X-Hub-Signature-256`.
4. Keep `DRY_RUN=true` until your Meta App webhook subscription and access token are verified, then switch to `DRY_RUN=false`.
5. Configure your Meta App webhook callback URL to `https://<your-domain>/api/webhook/meta` with the same `META_VERIFY_TOKEN`.
