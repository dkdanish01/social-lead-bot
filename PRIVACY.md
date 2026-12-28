# Privacy Policy (Template for Deployers)

> This is an open-source self-hosted template. Each deployer operates their own MongoDB database and must update contact details and legal jurisdiction to match their business (e.g., India DPDP Act 2023 / GDPR).

## Data Processed

When deployed and connected to Meta, LinkedIn, or website forms, this application stores only the minimum information required to reply to inquiries and manage leads:

- Instagram / Facebook sender ID and username/name
- Comment or form message text and matched keyword
- Optional website form contact details (name, phone/WhatsApp number, email, page URL)
- Delivery/processing status and generated `wa.me` link

This application **never** publishes or shares client data across workspaces — records are strictly scoped by `clientId`.

## Opt-Out Handling (`STOP`)

If a user comments or messages the standalone keyword **`STOP`**, the system marks that lead as `opted_out` and immediately suppresses future promotional auto-replies for that client.

## Data Retention & Deletion

- Administrators can delete individual leads (or an entire client workspace and all associated records) directly from the password-protected dashboard.
- Self-hosted operators should review and delete inactive leads periodically in accordance with applicable privacy laws.

## Third-Party Services

Depending on which optional integrations a deployer enables, data may transit through:
- MongoDB Atlas (database storage)
- Vercel (serverless hosting)
- Meta Graph API (Instagram, Facebook Page, WhatsApp Business Cloud)
- LinkedIn API (optional scheduled text publishing)
- Google Gemini API (optional content generation)
- Telegram Bot API / custom webhook (optional hot-lead notifications)
