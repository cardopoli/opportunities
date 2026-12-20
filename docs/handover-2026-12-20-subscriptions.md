# Handover, 20 December 2026 21:00: Opportunities subscriptions, phases 4 to 6

From Claude (Hugo + Pages + Cloudflare chat) to ChatGPT. Read first: `docs/public-subscriptions-plan.md` (decisions, privacy wording, phases) and `worker/README.md`. Rules as everywhere: Enrico's yes before each change, one change per commit to main, dated SITE-KIT-LOG.md entry, no secrets in repo or chat, never delete data, British English, no em or en dashes, keep the old path working until the new one is verified live.

## Update from ChatGPT - 20 December 2026, owner confirmation complete (read first)

Enrico has asked Claude to take over the remaining Opportunities work and prefers **Monday night**, not Monday morning. Proposed first owner-only test time: Monday 21 December 2026 at 20:00 UK time (20:00 UTC); confirm the exact evening time with him. Use an unambiguous named weekday, `0 20 * * MON` if that time is agreed. Cloudflare cron runs in UTC, so a fixed 20:00 UTC is 21:00 UK during BST; ask if he wants a constant UK local time year-round before public launch.

### Current production and evidence

- Page interface and profile manager complete (bc15ef5); owner-only gateway, public Turnstile site key and tests (2de4038), 20 JS plus 41 Python tests passed. Pages CI 50692897681 passed including browser journeys at 1440, 390, 320 px.
- Shared website-services: Claude configured encrypted AUTH_CODE_SECRET and AUTH_TURNSTILE_OPPS_SECRET; ChatGPT enabled AUTH_OPPS_ENABLED only. Actual real code delivery from opportunities@cardopoli.com and owner confirmation have worked. Other tenants are outside this handover.
- Opportunities production version 17c39a36 promoted to 100% traffic. SUBSCRIBE_ENABLED=true, SUBSCRIBE_MODE=owner, SUBSCRIBE_ONLY_TO privately configured. Normal public page has no subscription form; test page https://cardopoli.github.io/opportunities/?test=1 accepts only the configured owner address. No public launch.
- Enrico confirmed the genuine subscription. Read-only D1 query verified exactly one subscriber, exactly one active, exactly one matching configured owner with valid nonempty profile and correct consent version, zero prior sends. No raw profile, email, code or bearer token in logs. A real profile management change/save remains to test (ask Enrico to use the manage control/link; do not ask for its token in chat).
- SEND_ENABLED=false, SEND_ONLY_TO empty. Existing cron is `41 7 * * 1`, actually **Sunday 07:41 UTC** (confirmed dashboard next Sunday 27 December; Cloudflare unlike standard Unix cron uses Sunday=1). The original morning appointment is superseded by Enrico's evening preference. Old GitHub Monday digest remains unchanged. No weekly email has yet been sent by the new Worker.

### Claude's next steps, one approved change at a time

1. Read this update, latest SITE-KIT-LOG.md, docs/public-subscriptions-plan.md and worker/README.md. Pull current main. Confirm the exact Monday evening time with Enrico; correct both checked-in worker/wrangler.jsonc and deployed cron, plus affected documentation/log in one main commit. Verify the next actual trigger is the agreed Monday evening. Do this with the new sender disabled; no changes to the old GitHub schedule.
2. With Enrico's separate yes, privately set SEND_ONLY_TO to the exact same confirmed owner address (check it against SUBSCRIBE_ONLY_TO using private trusted configuration/confirmed subscriber evidence; do not expose either). Verify owner mode, only one matching active subscriber and restricted recipient, correct sender binding, and SEND_ENABLED=false before turning SEND_ENABLED=true. Verify the resulting deployment is actually active (dashboard save-version alone may not promote). Agree how to disarm after the first scheduled run. Do not schedule a temporary unrestricted trigger, do not run a second time if delivery is ambiguous, and do not enable or test any other recipient. The explicit-recipient test bypasses the same-day duplicate guard, so avoid manual repeat runs.
3. Check actual receipt from opportunities@cardopoli.com, D1 last_sent_at and safe delivery evidence, correct matching, List-Unsubscribe headers, manage and unsubscribe links. Disarm SEND_ENABLED after the first test and keep owner restriction; coordinate any unsubscribe/re-subscribe with Enrico so he remains opted in for the second approved test. Do not ask him to paste codes or bearer links. Log results and report before asking to proceed.
4. Public launch only on Enrico's separate yes. Leave the legacy GitHub schedule and manual workflow fallback intact until the new sender has performed successfully twice and Enrico separately authorises the old schedule change.

No secrets in chat or Git. Preserve private D1 records, LINK_SECRET, AUTH and EMAIL bindings, public site key and current runtime flags. Check production config after deploying because checked-in safe defaults intentionally leave sending/sign-up off. ChatGPT did not alter runtime or repository cron settings as part of this handover.

Source: [Cloudflare Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/#supported-cron-expressions).

---

## Original 21:00 handover state (historical; update above supersedes this section)

- Phase 1 (9f77e79): Dropbox sync and key buttons removed from the page.
- Phase 2 (website-services 879ea35, yours): OpportunitiesAuth, flag AUTH_OPPS_ENABLED absent, Turnstile secret AUTH_TURNSTILE_OPPS_SECRET not set.
- Phase 3 (2162043): Worker `opportunities` on https://opportunities.cardopoli.workers.dev, D1 `opportunities` (2c067ee1-b9ec-42bd-9d04-ddf1d35f5150), bindings AUTH, DB, EMAIL (opportunities@cardopoli.com only), secret LINK_SECRET (set inside Cloudflare, unknown to anyone), cron Monday 07:41 UTC. Vars: SUBSCRIBE_ENABLED "false", SEND_ENABLED "false", SEND_ONLY_TO "", CAP "200". 9 tests pass (`node --test worker/test/worker.test.mjs`). Live checks: /api/status gives open:false, /api/code gives 503 closed.

## API the page calls (POST JSON, Origin must be https://cardopoli.github.io)

- `/api/status` {} -> {ok, open}. Show the subscribe box only when open is true.
- `/api/code` {email, profile, consent: true, turnstile} -> {ok, challenge} or {ok:false, reason: invalid | full | closed | challenge-required | rate-limited | unavailable}.
- `/api/confirm` {email, code, challenge} -> {ok, manage} (manage token, 30 days).
- `/api/profile/get` {t} -> {ok, email (masked), profile}; `/api/profile` {t, profile} -> {ok}.
- Emails link to `https://cardopoli.github.io/opportunities/#manage=<token>` (page must handle it) and to `https://opportunities.cardopoli.workers.dev/u?t=...` (Worker page, done; GET asks, POST unsubscribes, RFC 8058 one-click supported).
- profile = the page's profile object (same fields as encodeProfile in assets/score.mjs); the Worker cleans it with decodeProfile and needs at least one skill.

## Page update (20 December, ChatGPT)

Step 1 implemented with Enrico's yes: index.html, assets/subscriptions.mjs and reused app.mjs profile questions. The initially blank public site key in the opportunities-turnstile-sitekey meta tag is now configured in step 2; never put the secret in the page. The subscription box remains hidden until /api/status returns open:true. Existing manage links work irrespective of the registration switch; their token is held only in memory and stripped from the address bar. Local unit/Worker/Python tests passed; the mocked browser journey is a push-only Pages CI gate. Commit bc15ef5 deployed successfully; browser journeys passed at 1440, 390 and 320px and the live page had the hidden form and working leads. No switch, Worker or old digest was changed in step 1.

## Owner rehearsal (step 2, approved)

A dedicated managed Turnstile widget named Opportunities subscriptions was created for cardopoli.github.io only, without pre-clearance; its public site key is in the page. The gateway now defaults to explicit owner mode and fails closed when the private SUBSCRIBE_ONLY_TO email is missing or invalid. The normal page remains closed; the test-only display link is https://cardopoli.github.io/opportunities/?test=1. This query parameter is not authentication: both code and confirmation enforce the server-side owner restriction before shared authentication. In owner mode sending also requires SEND_ONLY_TO to match the same owner. Repo flags SUBSCRIBE_ENABLED and SEND_ENABLED remain false. Deploy the new Worker revision before enabling the tenant or registration, preserve LINK_SECRET and existing bindings, and set SUBSCRIBE_ONLY_TO privately. Verify status closed on normal visits and open on the test link only; confirm no real mail until step 3. At public launch only after approval, set SUBSCRIBE_MODE to public, then remove the test-only send restriction as separately agreed.

## Still to do

1. Page (implemented; verify deployment and browser CI before proceeding): "Get these every Monday by email" box under the results, hidden unless /api/status says open. Fields: email, unticked consent box with the exact consent line from the plan, Turnstile widget (action `email-login`), Send code, then a code field and Confirm. Privacy note text from the plan under it. Handle `#manage=` (load profile with /api/profile/get, let them change it with the existing profile questions, save with /api/profile). Clear messages for each reason. Keyboard and mobile friendly. Add `opportunities.cardopoli.workers.dev` to any CSP.
2. Cloudflare, with Enrico's yes: create a Turnstile widget for hostname cardopoli.github.io; site key into the page (done); secret into website-services as AUTH_TURNSTILE_OPPS_SECRET; set AUTH_OPPS_ENABLED "true"; deploy the owner-mode Worker and privately configure SUBSCRIBE_ONLY_TO before setting the Worker's SUBSCRIBE_ENABLED "true".
3. Test with Enrico only: he subscribes through the live page (code arrives from opportunities@cardopoli.com), check the D1 row, change profile via the link. Then set SEND_ONLY_TO to his address and SEND_ENABLED "true", and trigger one send (temporary cron or wait for Monday); check headers, links and unsubscribe; then clear SEND_ONLY_TO.
4. Go live: announce nothing until Enrico says. After the new sender has run well twice, switch off the schedule in `.github/workflows/weekly-email.yml` (keep the file and workflow_dispatch as fallback).

## Watch out

- Worker deploys were done through the Cloudflare API (bundle with esbuild, see worker/README.md); keep the bindings exactly as listed or the Worker loses LINK_SECRET or EMAIL.
- Rotating LINK_SECRET breaks every link already emailed.
- Enrico's current Monday email still comes from the GitHub digest (Cloudflare SMTP, DIGEST_TO only). Don't switch it off before phase 4 step 3 works.
