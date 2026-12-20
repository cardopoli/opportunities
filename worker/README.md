# Opportunities subscriptions Worker

Live at https://opportunities.cardopoli.workers.dev (API only; the page stays on GitHub Pages). Plan and decisions: `../docs/public-subscriptions-plan.md`.

- `src/index.mjs`: `/api/code`, `/api/confirm`, `/api/profile/get`, `/api/profile`, `/api/status` (POST, only from https://cardopoli.github.io), `/u` unsubscribe page and RFC 8058 one-click POST, Monday cron `weekly()`.
- `src/email.mjs`: the weekly email, same rules as `scripts/digest.py`, leads only. Matching is the page's own `assets/score.mjs`.
- `migrations/0001_init.sql`: D1 `opportunities` (2c067ee1-b9ec-42bd-9d04-ddf1d35f5150): `subscribers`, `pending`.
- Bindings: AUTH (service website-services, entrypoint OpportunitiesAuth), DB, EMAIL (sender opportunities@cardopoli.com only). Secret LINK_SECRET was generated inside Cloudflare and never written down; rotating it invalidates every manage and unsubscribe link already sent.

## Switches (Worker variables)

- `SUBSCRIBE_ENABLED` "true" opens sign-up (website-services also needs `AUTH_OPPS_ENABLED` and the Turnstile secret).
- `SEND_ENABLED` "true" lets the Monday cron send. `SEND_ONLY_TO` limits a send to one address (test).
- `CAP` (200): new sign-ups refused at this many active subscribers.

## Tests and deploy

`node --test worker/test/worker.test.mjs` (Node 22+, D1 stood in by node:sqlite).
Deployed by Claude through the Cloudflare API: bundle with `esbuild worker/src/index.mjs --bundle --format=esm --platform=neutral --minify`, upload as module `index.mjs` with the bindings above, compatibility date 2026-11-10, cron `41 7 * * 1`. `wrangler deploy` from this folder also works with a Cloudflare token (secret stays as is).
