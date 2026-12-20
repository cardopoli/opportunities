# Site kit update log

## 20 December 2026 - Weekly email: sender switch (handover C, step 1)

scripts/digest.py can now send through Gmail (default, unchanged) or Cloudflare SMTP, chosen by the secret DIGEST_PROVIDER. Cloudflare: smtp.mx.cloudflare.net, port 465, implicit TLS, username the literal string api_token, password DIGEST_CF_TOKEN (Email Sending: Edit only), From DIGEST_FROM. Optional DIGEST_REPLY_TO for either. The workflow's manual run asks for "only_to": a test run that sends to that one address from the list. One refused address no longer stops the others; the run still fails at the end and names who missed out. Nothing changes until Enrico adds DIGEST_PROVIDER=cloudflare; Gmail stays active. Tests: 5 new (40 pass). Source: docs/handover-2026-12-20-email-and-signin.md in cardopoli/website-services.
