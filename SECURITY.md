# Security Policy

## Reporting a Vulnerability

If you discover a security issue in this repository, please **do not** open a public GitHub issue with sensitive details. Instead, open a private security advisory on GitHub (`Security -> Advisories -> Report a vulnerability`) or contact the maintainer (`dkdanish01`) directly.

## Built-In Security Controls

- **Zero hardcoded secrets:** All credentials are read strictly from environment variables (`.env*` is gitignored except `.env.example`).
- **Webhook signature verification:** Meta webhooks (`/api/webhook/meta`, `/api/webhook/whatsapp`) verify `X-Hub-Signature-256` against the raw request body using `crypto.timingSafeEqual`.
- **Authenticated admin surface:** Every dashboard page and admin API route validates an HMAC-SHA256 signed `HttpOnly`, `SameSite=Lax`, `Secure` (production) session cookie.
- **Brute-force & spam protection:** Rate limiting on `/api/auth/login` and `/api/webhook/website/[key]`, plus hidden honeypot filtering for public website forms.
- **CSV injection defense:** Lead exports neutralize formula prefixes (`=`, `+`, `-`, `@`).
- **HTTP security headers:** `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, and `HSTS` are enabled globally in `next.config.ts`.
- **Non-leaky config screen:** `/dashboard/settings` displays only boolean readiness flags — never raw secrets, tokens, or database URIs.

## Production Deployment Checklist

1. Set **`ALLOW_UNSIGNED_WEBHOOKS=false`** in production (Vercel).
2. Use a strong, unique **`ADMIN_PASSWORD`** and a random 64-hex **`SESSION_SECRET`**.
3. Set a random **`CRON_SECRET`** for `/api/cron/publish`.
4. Keep **`DRY_RUN=true`** until you verify Meta App webhook subscriptions, then flip to `DRY_RUN=false`.
5. Never commit `.env`, `.env.local`, or real client data to git.
6. Restrict MongoDB Atlas database user permissions to the single application database and rotate passwords periodically.
