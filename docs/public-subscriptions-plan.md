# Opportunities for everyone - plan (draft for Enrico's yes)

Written 20 December 2026 by Claude (Hugo + Pages + Cloudflare chat). Nothing here is built yet. Each phase is one approved commit, logged in SITE-KIT-LOG.md.

## What Enrico chose (20 Dec)

- A newsletter with a code, not an account: subscribe with email + six-digit code; change or unsubscribe from links in every email. No passwords, no session cookies.
- His own Dropbox sync and the "Copy key" buttons are removed from the page. He subscribes like everyone else.
- Claude adds the Opportunities tenant to website-services (ChatGPT's repo), following its rules and logged for ChatGPT.
- Written plan first.

## How it works for a visitor

1. On https://cardopoli.github.io/opportunities/ they answer the profile questions as now and see their leads.
2. A box under the results: "Get these every Monday by email". They type their email, tick an unticked consent box, pass Turnstile, press Send code.
3. They get a six-digit code from opportunities@cardopoli.com, type it in: subscribed. Their profile is saved with the subscription.
4. Every Monday they get their own matches. Each email has: who sends it and a contact address, "Change my profile", "Unsubscribe" (one click, plus the List-Unsubscribe header so mail apps show their own button).
5. Unsubscribing stops mail at once and keeps the address on a do-not-send list.

## Pieces

| Piece | Where | What |
|---|---|---|
| Page | this repo, index.html + assets/app.mjs | Remove Dropbox sync and key buttons; add the subscribe box and privacy note. Browsing stays as it is, no sign-in needed to use the tool. |
| Code by email | website-services | New `OpportunitiesAuth` tenant (host cardopoli.github.io, own flag `AUTH_OPPS_ENABLED`, own Turnstile secret), sender opportunities@cardopoli.com. Inactive until tested. Same limits as the shared design (3 codes per address per hour, 10-minute codes, five tries). |
| Opportunities Worker | this repo, new `worker/` folder, deployed to Cloudflare | `POST /code`, `POST /confirm`, `GET/POST /manage`, `POST /unsubscribe`; accepts only the exact page origin; calls OpportunitiesAuth through a service binding. |
| Subscriber store | Cloudflare D1, private | email, profile, confirmed at, consent wording version, unsubscribed at. Nothing else. |
| Weekly sender | same Worker, Monday 20:00 UTC cron | Reads data/opportunities.json from the public site, matches each subscriber with assets/score.mjs (the page's own code, no second copy), sends through Cloudflare. |
| Old digest | .github/workflows/weekly-email.yml | Kept as a fallback; its Monday schedule switched off once the new sender has run well twice. |

Links in emails carry a signed token per subscriber (HMAC, no expiry for unsubscribe, 30 days for "change profile"), never the email in plain text.

## Progress

- Phase 1 done 20 Dec (9f77e79). Phase 2 done by ChatGPT 20 Dec (website-services 879ea35, inactive). Phase 3 deployed inactive 20 Dec: Worker opportunities.cardopoli.workers.dev, D1 `opportunities`; see worker/README.md.

## Phases (each needs Enrico's yes)

1. Page clean-up: remove Dropbox sync and key buttons. The GitHub digest keeps reading the profile last saved in his Dropbox (the secrets stay), but he can no longer change it from the page; his own subscription replaces it in phase 5.
2. Tenant in website-services, inactive; tests; note in its handover for ChatGPT.
3. Worker + D1 + subscribe/confirm/manage/unsubscribe, inactive; tested end to end with Enrico's address only.
4. Weekly sender: one run to Enrico only.
5. Go live: Turnstile widget on the page, privacy note (Enrico's words), flag on.
6. Switch off the GitHub Monday schedule.

## Rules and costs checked (20 Dec 2026)

- UK PECR: individuals need consent for marketing email; consent must be a positive step, never a pre-ticked box; every email names the sender and gives a way to opt out, acted on promptly, with a do-not-contact list. The code step works as a double opt-in (good practice, not a legal requirement). No tracking pixels. Not legal advice; Enrico may want a check before launch, especially for EU subscribers.
- Cloudflare: Workers Paid includes 3,000 sent emails a month, then $0.35 per 1,000. Weekly, that covers roughly 700 subscribers before any extra cost.
- The shared sign-in checks the exact origin. On GitHub Pages that origin is https://cardopoli.github.io, shared with Enrico's other github.io pages (all his).

## Decided by Enrico (20 Dec, 20:24)

1. Privacy note: standard wording (below), shown under the subscribe box.
2. Worker on a free workers.dev address; no DNS change.
3. Cap: 200 confirmed subscribers for the first month; past that the box says subscriptions are paused.
4. Public emails list only the leads; Enrico's fallback digest keeps the sources-not-answering line.

### Privacy note (standard wording)

Consent line next to the unticked box: "Email me my Opportunities matches every Monday. I can unsubscribe at any time."

Note: "We store your email address, the profile you chose and when you subscribed, only to send you this weekly email. We don't share it or use it for anything else, and the emails contain no tracking. Every email has a link to change your profile or unsubscribe; unsubscribing stops the emails straight away. Run by Enrico Policardo (cardopoli.com). Questions: opportunities@cardopoli.com."
