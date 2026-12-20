# Site kit update log

## 20 December 2026 - Weekly email: sender switch (handover C, step 1)

scripts/digest.py can now send through Gmail (default, unchanged) or Cloudflare SMTP, chosen by the secret DIGEST_PROVIDER. Cloudflare: smtp.mx.cloudflare.net, port 465, implicit TLS, username the literal string api_token, password DIGEST_CF_TOKEN (Email Sending: Edit only), From DIGEST_FROM. Optional DIGEST_REPLY_TO for either. The workflow's manual run asks for "only_to": a test run that sends to that one address from the list. One refused address no longer stops the others; the run still fails at the end and names who missed out. Nothing changes until Enrico adds DIGEST_PROVIDER=cloudflare; Gmail stays active. Tests: 5 new (40 pass). Source: docs/handover-2026-12-20-email-and-signin.md in cardopoli/website-services.

## 20 December 2026 - Weekly email: a half-set Cloudflare sender now fails loudly

Approved by Enrico. If DIGEST_PROVIDER is "cloudflare" but DIGEST_CF_TOKEN or DIGEST_FROM is missing, digest.py now stops with a red run naming the missing secret, instead of quietly sending nothing with a green run. Gmail without secrets still prints previews as before. Test updated (41 pass). Checked read-only in Cloudflare: cardopoli.com Email Routing is on with a catch-all forward to Enrico, so replies to opportunities@cardopoli.com already reach him; no new routing rule needed.

## 20 December 2026 - Plan: Opportunities for everyone

Approved by Enrico (newsletter with a code, remove his Dropbox bits, Claude adds the tenant in website-services, plan first). docs/public-subscriptions-plan.md: how subscribing works, pieces, six phases, PECR and cost checks, four questions for him. Nothing built yet.

## 20 December 2026 - Plan decisions recorded

Enrico's answers added to docs/public-subscriptions-plan.md: standard privacy note (text in the plan), workers.dev address, 200-subscriber cap for the first month, public emails list leads only.
