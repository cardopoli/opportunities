# Site kit update log

## 20 December 2026 - Weekly email: sender switch (handover C, step 1)

scripts/digest.py can now send through Gmail (default, unchanged) or Cloudflare SMTP, chosen by the secret DIGEST_PROVIDER. Cloudflare: smtp.mx.cloudflare.net, port 465, implicit TLS, username the literal string api_token, password DIGEST_CF_TOKEN (Email Sending: Edit only), From DIGEST_FROM. Optional DIGEST_REPLY_TO for either. The workflow's manual run asks for "only_to": a test run that sends to that one address from the list. One refused address no longer stops the others; the run still fails at the end and names who missed out. Nothing changes until Enrico adds DIGEST_PROVIDER=cloudflare; Gmail stays active. Tests: 5 new (40 pass). Source: docs/handover-2026-12-20-email-and-signin.md in cardopoli/website-services.

## 20 December 2026 - Weekly email: a half-set Cloudflare sender now fails loudly

Approved by Enrico. If DIGEST_PROVIDER is "cloudflare" but DIGEST_CF_TOKEN or DIGEST_FROM is missing, digest.py now stops with a red run naming the missing secret, instead of quietly sending nothing with a green run. Gmail without secrets still prints previews as before. Test updated (41 pass). Checked read-only in Cloudflare: cardopoli.com Email Routing is on with a catch-all forward to Enrico, so replies to opportunities@cardopoli.com already reach him; no new routing rule needed.

## 20 December 2026 - Plan: Opportunities for everyone

Approved by Enrico (newsletter with a code, remove his Dropbox bits, Claude adds the tenant in website-services, plan first). docs/public-subscriptions-plan.md: how subscribing works, pieces, six phases, PECR and cost checks, four questions for him. Nothing built yet.

## 20 December 2026 - Plan decisions recorded

Enrico's answers added to docs/public-subscriptions-plan.md: standard privacy note (text in the plan), workers.dev address, 200-subscriber cap for the first month, public emails list leads only.

## 20 December 2026 - Phase 1: Dropbox sync and key buttons removed from the page

Approved by Enrico. index.html: the panel is now "Calendar and backup" (calendar, download and restore backup). assets/app.mjs: Dropbox connect, sync, pull/push, add-by-link page reading and "Copy key" buttons removed; old local Dropbox session and app key cleared from the browser (not revoked, so the GitHub digest's refresh token keeps working). assets/dropbox.mjs and dropbox-core.mjs removed from the live repo. Previous page archived in cardopoli/archive (aebb944, opportunities/v1-2026-12-20-before-public). README updated. Tests: score tests 6 pass, Python 41 pass, headless browser check desktop and phone.

## 20 December 2026 - Phase 3: subscriptions Worker deployed, switched off

Approved by Enrico ("good to go"). New worker/ (index.mjs, email.mjs, D1 migration, tests, README). Cloudflare: D1 database `opportunities` (2c067ee1-...), Worker `opportunities` on opportunities.cardopoli.workers.dev with AUTH -> website-services OpportunitiesAuth, DB, EMAIL (opportunities@cardopoli.com only), LINK_SECRET generated inside Cloudflare, Monday cron 07:41 UTC. SUBSCRIBE_ENABLED and SEND_ENABLED are "false". Tests: 9 Worker tests pass (subscribe, refusals, wrong code, cap, profile tokens, unsubscribe GET/POST, weekly with List-Unsubscribe headers, same-day guard, only_to). Live checks from the page origin: /api/status open:false, /api/code 503 closed, bad unsubscribe link shows the not-valid page. Not yet tested end to end: needs AUTH_OPPS_ENABLED and a Turnstile widget (phase 5) or a test path. Page not changed yet.

## 20 December 2026 - Handover of phases 4 to 6 to ChatGPT

docs/handover-2026-12-20-subscriptions.md: what is live and switched off, the Worker API, the remaining page, Cloudflare and test steps, and pitfalls.

## 20 December 2026 - Subscription and email-profile interface, inactive

Approved by Enrico (step 1 of the 21:00 handover). The box under the results is hidden until POST /api/status returns open:true; the exact approved consent and privacy note are included. The public Turnstile site key is deliberately empty until the next approval; widget script loads only on interaction with the open form. Code requests, confirmation and timeouts/errors handled without storing emails, challenges, codes or manage tokens locally. The emailed #manage= link reuses the existing skills/location questions and lets people edit matching options without overwriting their browser profile or saved opportunities; links work even while new sign-ups are closed, and the bearer fragment is removed from the address bar after reading. Transient search/filter settings are not part of the emailed profile. A fresh visit at capacity hides the box because status only returns open:false; a refusal during submission shows the paused message. No Worker, D1 or email workflow changes. Tests: 9 page/score tests, 9 Worker tests and 41 Python tests passed locally; mocked browser journeys added at 1440, 390 and 320px. Local Chromium missing, browser download blocked; the push-only Pages CI browser test gates upload using the runner's Chrome. Live browser results and real email delivery still need verification. Do not enable registration until the UI check passes and Enrico approves the next step.

## 20 December 2026 - Owner-only subscription rehearsal (step 2)

Approved by Enrico. Dedicated managed Turnstile widget for cardopoli.github.io only, pre-clearance disabled; public site key in index.html, never the private secret. Added explicit SUBSCRIBE_MODE owner/public (missing or invalid mode fails closed); owner requires private prototype recipient SUBSCRIBE_ONLY_TO. The normal public page still receives open:false in owner mode; ?test=1 requests the test interface, but both code and confirmation independently reject all other email addresses before shared authentication. Owner-mode weekly sender refuses unless SEND_ONLY_TO exactly matches that owner. Both deployment flags remain false in checked-in config; never activate an older gateway build. Preserve D1, AUTH, EMAIL, LINK_SECRET and Monday schedule. Worker and page tests 20 passed, Python 41 passed locally; push CI now runs Worker tests and checks the owner preview journey at three widths. Step 1 Pages CI 50678829361 passed (1440/390/320px); live page had the new hidden form and working leads. Step 2 requires Pages/Worker deployment and Cloudflare runtime setting verification; no real mail until Enrico approves step 3. Rollback: SUBSCRIBE_ENABLED=false and SEND_ENABLED=false, leave data and existing GitHub digest intact.

## 20 December 2026 - Step 2 runtime checkpoint (sign-up still closed)

Pages run 50692897681 passed, including browser checks at three widths, from 2de4038. The tested single-module Worker was deployed through dashboard quick edit (initial version afb1754d); production settings show AUTH -> website-services OpportunitiesAuth, DB, EMAIL and encrypted LINK_SECRET retained. Configured SUBSCRIBE_MODE=owner and encrypted SUBSCRIBE_ONLY_TO privately; verified both SUBSCRIBE_ENABLED and SEND_ENABLED remain false and SEND_ONLY_TO is empty. Claude separately installed the dedicated Opportunities Turnstile secret; the shared service log and production settings confirm AUTH_CODE_SECRET is absent, so available() cannot return true. Do not enable either flag until Enrico authorises creation of the missing shared code secret and readiness is verified. No email sent or subscriber records changed; old GitHub Monday digest untouched. The dashboard's cron display also appeared to report Sunday rather than the documented Monday; check the exact expression before any sender test, without changing the existing schedule now.

## 20 December 2026 - Step 2 verified: owner-only registration available

Claude's website-services log confirmed AUTH_CODE_SECRET set privately; independently verified encrypted code and Opportunities Turnstile secrets, then set AUTH_OPPS_ENABLED=true only. Opportunities production confirmed owner mode, encrypted SUBSCRIBE_ONLY_TO and preserved AUTH/DB/EMAIL/LINK_SECRET; SUBSCRIBE_ENABLED=true saved as version 17c39a36 and promoted to 100% traffic. Live browser showed the subscription box on https://cardopoli.github.io/opportunities/?test=1 and hidden on the ordinary page; the public site key is configured. SEND_ENABLED=false, SEND_ONLY_TO empty. No code requested, consent submitted, D1 record written or email sent. Existing GitHub Monday digest remains unchanged. Before testing sender, verify the exact Worker cron day (dashboard had shown Sunday); real owner subscription/profile and single-recipient digest still pending Enrico's approval. Rollback: SUBSCRIBE_ENABLED=false and promote the disabled version; keep SEND_ENABLED=false and preserve D1 and LINK_SECRET.

## 20 December 2026 - Step 3 owner registration verified; sender still off

Enrico received the real six-digit email confirmation code and confirmed the subscription on the private rehearsal page. Read-only D1 aggregate verified total=1, active=1, owner with correct consent version and nonempty valid profile=1, prior sends=0. No addresses, codes, profile contents or tokens recorded here. The earlier generic paused message occurred during the owner-only rehearsal; a fresh retry with the configured owner address succeeded. Actual email confirmation now verifies shared authentication; the status endpoint alone only checks mode, flag and capacity. Profile management save remains for the owner to verify. Live Worker settings show SEND_ENABLED=false, SEND_ONLY_TO empty, SUBSCRIBE_MODE=owner. Cron inspected read-only: `41 7 * * 1` next Sunday 27 December at 07:41 UTC, not Monday as the handover claimed (Cloudflare uses Sunday=1). Propose `41 7 * * MON` in the repo config and deployed trigger; leave both send settings unchanged until correction is approved and verified, then arm a strictly owner-only send separately. Legacy GitHub Monday schedule untouched; no newsletter sent.

## 20 December 2026 - Handover back to Claude; prefer Monday evening

Enrico approved correcting the scheduling discrepancy, prefers Monday night and asked Claude to take over. Updated docs/handover-2026-12-20-subscriptions.md with confirmed owner registration, live flags, exact Sunday cron discrepancy, recommended Monday 20:00 UTC (confirm exact time and summer time preference), single-recipient send and disarm sequence, outstanding profile/link tests and old-digest safeguards. Documentation only; no cron, Worker, sender, subscriber, auth or GitHub schedule change. Claude to confirm time, implement the cron correction with sender off, then get Enrico's separate yes for the strictly owner-only send. Rollback: revert this documentation commit only.

## 20 December 2026 - Worker schedule moved to Monday 20:00 UTC (fixes Sunday mistake)

Approved by Enrico (Monday 20:00, test with him only, old digest stays). Claude's phase 3 cron `41 7 * * 1` meant Sunday 07:41 in Cloudflare (1 = Sunday), caught by ChatGPT. Live schedule replaced with `0 20 * * MON` through the API (schedules only: code, vars, secrets and bindings unchanged and re-checked: AUTH, DB, EMAIL, LINK_SECRET, SUBSCRIBE_ONLY_TO; SEND_ENABLED=false, SEND_ONLY_TO empty, SUBSCRIBE_MODE=owner). wrangler.jsonc, worker/README.md and the plan updated. Old GitHub Monday digest untouched. 20:00 UTC is 21:00 UK during BST: decide before summer whether to keep UTC or move it.

## 20 December 2026, 23:59 - First Worker send armed for Monday 21 Dec 07:00, owner only

Approved by Enrico (early morning; test with him only; old digest stays). Schedule changed to `0 7 * * MON` (he preferred mornings over the 20:00 slot). Settings PATCH with non-plain bindings inherited: SEND_ENABLED=true, SEND_ONLY_TO = the one active subscriber (his confirmed address, read from D1, not logged), SUBSCRIBE_MODE=owner unchanged; AUTH, DB, EMAIL, LINK_SECRET, SUBSCRIBE_ONLY_TO kept; new version at 100%. The Worker also refuses to send in owner mode unless SEND_ONLY_TO matches SUBSCRIBE_ONLY_TO. Claude checks at 07:15, then sets SEND_ENABLED=false until Enrico approves the next run. Old GitHub digest (about 07:40) runs as usual for comparison.

## 21 December 2026, 07:15 - First Worker send done, sender switched off again

Monday cron `0 7 * * MON` ran: D1 shows the one active subscriber (owner) with last_sent_at 2026-12-21 07:00:41 UTC. Delivery and content not yet confirmed by Enrico (inbox vs spam, links, Gmail unsubscribe option, comparison with the old digest around 07:40). Worker logs not available through the API query used. Disarmed as agreed: SEND_ENABLED=false (07:15:55, version at 100%); SEND_ONLY_TO, owner mode and all bindings (AUTH, DB, EMAIL, LINK_SECRET, SUBSCRIBE_ONLY_TO) unchanged. Old GitHub digest untouched. No further send until Enrico approves.

## 21 December 2026, 08:03 - Sign-up opened to everyone (sender still off)

Approved by Enrico ("we don't need to be in owner only mode"). Worker SUBSCRIBE_MODE=public via settings PATCH (other bindings inherited, version at 100%). Checked on the normal page in Chrome: /api/status open:true and the "Get these every Monday by email" box shows without ?test=1. SEND_ENABLED stays false and SEND_ONLY_TO still holds Enrico's address, so no new subscriber gets any email until Enrico approves sending to everyone. Old GitHub digest unchanged. Earlier this morning: first owner send arrived 07:00:40 in Gmail (Updates tab).

## 21 December 2026, 08:10 - Sending on for everyone from 28 Dec; Share fix

Approved by Enrico ("ok to both"). Worker: SEND_ENABLED=true, SEND_ONLY_TO empty (settings PATCH, bindings inherited, version 100%); next run Monday 28 Dec 07:00 UTC, all active subscribers (1 at the time: Enrico), cap 200. Claude's scheduled check 28 Dec 07:15: if every active subscriber got it and Enrico's copy arrived, remove only the schedule trigger from .github/workflows/weekly-email.yml (keep manual run as fallback), else SEND_ENABLED=false and keep the old digest. Enrico pre-approved that conditional step.
Share button (assets/app.mjs): phones (coarse pointer with Web Share) open the system share sheet; elsewhere the link is copied and the button itself reads "Link copied ✓" for 2 s, because the status line sits off-screen when the button is reached. Checked headless on desktop (clipboard) and phone (share sheet called); score and subscription tests 9 pass.
