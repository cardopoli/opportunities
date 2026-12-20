// Opportunities subscriptions: confirm by emailed code (website-services OpportunitiesAuth), private D1 list,
// manage and one-click unsubscribe by signed links, weekly send on a Monday cron.
// Off switches: SUBSCRIBE_ENABLED and SEND_ENABLED must be exactly "true". Explicit mode is required for subscriptions and sending.
// Owner mode additionally requires the private SUBSCRIBE_ONLY_TO address.
import {index as indexTree, decodeProfile, encodeProfile} from '../../assets/score.mjs';
import {build, render, viewLink, PAGE} from './email.mjs';

export const ORIGIN = 'https://cardopoli.github.io';
export const CONSENT = 'v1-2026-12-20';
const SENDER = {email: 'opportunities@cardopoli.com', name: 'Opportunities'};
const MANAGE_DAYS = 30;
const enc = new TextEncoder();
const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('');
const randomId = () => hex(crypto.getRandomValues(new Uint8Array(16)));
const now = () => new Date().toISOString();
const emailOf = v => typeof v === 'string' ? v.trim().toLowerCase() : '';
const emailOk = v => v.length <= 254 && /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/.test(v);
const on = v => v === 'true';
const subscriptionMode = env => env.SUBSCRIBE_MODE === 'public' ? 'public'
  : env.SUBSCRIBE_MODE === 'owner' && emailOk(emailOf(env.SUBSCRIBE_ONLY_TO)) ? 'owner' : 'closed';
const subscriptionOpen = env => on(env.SUBSCRIBE_ENABLED) && subscriptionMode(env) !== 'closed';
const allowedEmail = (env, email) => subscriptionMode(env) === 'public'
  || (subscriptionMode(env) === 'owner' && email === emailOf(env.SUBSCRIBE_ONLY_TO));

// ---------- signed links ----------
async function mac(env, text) {
  if (typeof env.LINK_SECRET !== 'string' || env.LINK_SECRET.length < 32) throw Error('LINK_SECRET missing');
  const key = await crypto.subtle.importKey('raw', enc.encode(env.LINK_SECRET), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(text))).slice(0, 40);
}
export async function sign(env, purpose, id, days = 0) {
  const exp = days ? Math.floor(Date.now() / 1000) + days * 86400 : 0;
  return `${id}.${exp}.${await mac(env, `${purpose}:${id}:${exp}`)}`;
}
export async function check(env, purpose, token) {
  const m = /^([a-f0-9]{32})\.(\d{1,12})\.([a-f0-9]{40})$/.exec(typeof token === 'string' ? token : '');
  if (!m) return null;
  const [, id, exp, sig] = m;
  if (Number(exp) && Number(exp) < Date.now() / 1000) return null;
  const want = await mac(env, `${purpose}:${id}:${exp}`);
  let diff = 0; for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ sig.charCodeAt(i);
  return diff ? null : id;
}

// ---------- profile ----------
// Same rules the page uses for shared links: anything else is dropped.
export function cleanProfile(p) {
  try {
    const out = decodeProfile(encodeProfile(p || {}));
    return out.skills.length ? out : null;
  } catch { return null; }
}

// ---------- HTTP ----------
const cors = {'Access-Control-Allow-Origin': ORIGIN, 'Vary': 'Origin', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Max-Age': '86400'};
const json = (body, status = 200) => new Response(JSON.stringify(body), {status, headers: {'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors}});
const page = (title, body, status = 200) => new Response(`<!doctype html><html lang="en-GB"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><body style="font:16px/1.5 Helvetica,Arial,sans-serif;color:#111;max-width:560px;margin:48px auto;padding:0 20px"><p style="font-size:12px;letter-spacing:.08em;font-weight:700">OPPORTUNITIES<span style="color:#d88424">.</span></p>${body}</body></html>`, {status, headers: {'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'"}});

async function body(req) {
  if ((req.headers.get('content-length') || 0) > 16384) return null;
  try { return await req.json(); } catch { return null; }
}
const activeCount = env => env.DB.prepare('SELECT COUNT(*) AS n FROM subscribers WHERE confirmed_at IS NOT NULL AND unsubscribed_at IS NULL').first('n');

async function requestCode(req, env) {
  if (!subscriptionOpen(env)) return json({ok: false, reason: 'closed'}, 503);
  const b = await body(req);
  const email = emailOf(b?.email), profile = cleanProfile(b?.profile);
  if (!b || !emailOk(email) || !profile || b.consent !== true) return json({ok: false, reason: 'invalid'}, 400);
  if (!allowedEmail(env, email)) return json({ok: false, reason: 'closed'}, 503);
  const existing = await env.DB.prepare('SELECT id FROM subscribers WHERE email = ? AND confirmed_at IS NOT NULL AND unsubscribed_at IS NULL').bind(email).first();
  if (!existing && (await activeCount(env)) >= Number(env.CAP || 200)) return json({ok: false, reason: 'full'}, 503);
  const r = await env.AUTH.requestCode({origin: ORIGIN, email, ip: req.headers.get('cf-connecting-ip') || '', turnstile: b.turnstile});
  if (!r?.ok) return json({ok: false, reason: r?.reason || 'unavailable'}, r?.reason === 'rate-limited' ? 429 : 400);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM pending WHERE created_at < ?").bind(new Date(Date.now() - 3600e3).toISOString()),
    env.DB.prepare('INSERT OR REPLACE INTO pending (challenge, email, profile, created_at) VALUES (?, ?, ?, ?)').bind(r.challenge, email, JSON.stringify(profile), now()),
  ]);
  return json({ok: true, challenge: r.challenge});
}

async function confirm(req, env) {
  if (!subscriptionOpen(env)) return json({ok: false, reason: 'closed'}, 503);
  const b = await body(req);
  const email = emailOf(b?.email);
  if (!b || !emailOk(email) || typeof b.code !== 'string' || typeof b.challenge !== 'string') return json({ok: false, reason: 'invalid'}, 400);
  if (!allowedEmail(env, email)) return json({ok: false, reason: 'closed'}, 503);
  const pending = await env.DB.prepare('SELECT profile FROM pending WHERE challenge = ? AND email = ?').bind(b.challenge, email).first();
  if (!pending) return json({ok: false, reason: 'invalid-or-expired'}, 400);
  const r = await env.AUTH.verifyCode({origin: ORIGIN, email, code: b.code, challenge: b.challenge});
  if (!r?.ok || emailOf(r.email) !== email) return json({ok: false, reason: r?.reason || 'invalid-or-expired'}, 400);
  const row = await env.DB.prepare('SELECT id FROM subscribers WHERE email = ?').bind(email).first();
  const id = row?.id || randomId(), t = now();
  await env.DB.batch([
    row
      ? env.DB.prepare('UPDATE subscribers SET profile = ?, confirmed_at = ?, consent_version = ?, unsubscribed_at = NULL WHERE id = ?').bind(pending.profile, t, CONSENT, id)
      : env.DB.prepare('INSERT INTO subscribers (id, email, profile, created_at, confirmed_at, consent_version) VALUES (?, ?, ?, ?, ?, ?)').bind(id, email, pending.profile, t, t, CONSENT),
    env.DB.prepare('DELETE FROM pending WHERE challenge = ?').bind(b.challenge),
  ]);
  return json({ok: true, manage: await sign(env, 'manage', id, MANAGE_DAYS)});
}

async function profileGet(req, env) {
  const b = await body(req);
  const id = await check(env, 'manage', b?.t);
  const row = id && await env.DB.prepare('SELECT email, profile FROM subscribers WHERE id = ? AND unsubscribed_at IS NULL').bind(id).first();
  if (!row) return json({ok: false, reason: 'invalid-or-expired'}, 400);
  const [user, domain] = row.email.split('@');
  return json({ok: true, email: user.slice(0, 2) + '…@' + domain, profile: JSON.parse(row.profile)});
}
async function profileSave(req, env) {
  const b = await body(req);
  const id = await check(env, 'manage', b?.t), profile = cleanProfile(b?.profile);
  if (!id || !profile) return json({ok: false, reason: 'invalid-or-expired'}, 400);
  const r = await env.DB.prepare('UPDATE subscribers SET profile = ? WHERE id = ? AND unsubscribed_at IS NULL').bind(JSON.stringify(profile), id).run();
  return r.meta?.changes ? json({ok: true}) : json({ok: false, reason: 'invalid-or-expired'}, 400);
}

// GET shows a button (mail scanners follow links; they must not unsubscribe anyone). POST unsubscribes,
// including the RFC 8058 one-click POST that mail apps send.
async function unsubscribe(req, env, url) {
  const t = url.searchParams.get('t') || '';
  const id = await check(env, 'unsubscribe', t);
  if (!id) return page('Link not valid', '<h1 style="font-size:24px">This link is not valid.</h1><p>To stop the emails, reply to any of them and say so.</p>', 400);
  if (req.method === 'POST') {
    await env.DB.prepare('UPDATE subscribers SET unsubscribed_at = COALESCE(unsubscribed_at, ?) WHERE id = ?').bind(now(), id).run();
    return page('Unsubscribed', `<h1 style="font-size:24px">You're unsubscribed.</h1><p>No more Opportunities emails. You can subscribe again any time on <a href="${PAGE}">the Opportunities page</a>.</p>`);
  }
  return page('Unsubscribe', `<h1 style="font-size:24px">Stop the Monday emails?</h1><form method="post" action="?t=${encodeURIComponent(t)}"><button style="font:inherit;font-weight:700;padding:10px 16px;border:1px solid #111;background:#111;color:#fff;cursor:pointer">Unsubscribe</button></form>`);
}

export async function handle(req, env) {
  const url = new URL(req.url);
  if (url.pathname === '/u') return unsubscribe(req, env, url);
  if (url.pathname.startsWith('/api/')) {
    if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
    if (req.headers.get('origin') !== ORIGIN) return json({ok: false, reason: 'origin'}, 403);
    if (req.method === 'POST' && url.pathname === '/api/code') return requestCode(req, env);
    if (req.method === 'POST' && url.pathname === '/api/confirm') return confirm(req, env);
    if (req.method === 'POST' && url.pathname === '/api/profile/get') return profileGet(req, env);
    if (req.method === 'POST' && url.pathname === '/api/profile') return profileSave(req, env);
    if (req.method === 'POST' && url.pathname === '/api/status') {
      const visible = subscriptionMode(env) === 'public' || (subscriptionMode(env) === 'owner' && (await body(req))?.preview === true);
      return json({ok: true, open: subscriptionOpen(env) && visible && (await activeCount(env)) < Number(env.CAP || 200)});
    }
  }
  return new Response('Not found', {status: 404});
}

// ---------- weekly send ----------
export async function weekly(env, today = new Date()) {
  if (!on(env.SEND_ENABLED)) return {skipped: 'SEND_ENABLED is off'};
  const only = emailOf(env.SEND_ONLY_TO || '');
  // Before public launch an accidental unrestricted send fails closed.
  if (subscriptionMode(env) !== 'public' && (!only || !allowedEmail(env, only))) return {skipped: 'Owner-only sender requires its configured recipient'};
  const {results} = await env.DB.prepare('SELECT id, email, profile, last_sent_at FROM subscribers WHERE confirmed_at IS NOT NULL AND unsubscribed_at IS NULL').all();
  if (!results.length) return {sent: 0, failed: []};
  const get = p => fetch(PAGE + p, {cf: {cacheTtl: 0}}).then(r => { if (!r.ok) throw Error(p + ' ' + r.status); return r.json(); });
  const [data, tree] = await Promise.all([get('data/opportunities.json'), get('data/skills.json')]);
  const idx = indexTree(tree);
  const week = today.toISOString().slice(0, 10);
  let sent = 0; const failed = [];
  for (const s of results) {
    if (only && s.email !== only) continue;
    if (!only && s.last_sent_at && s.last_sent_at.slice(0, 10) === week) continue; // never twice in one day
    try {
      const profile = JSON.parse(s.profile);
      const unsub = `https://${env.WORKER_HOST}/u?t=${await sign(env, 'unsubscribe', s.id)}`;
      const manage = PAGE + '#manage=' + await sign(env, 'manage', s.id, MANAGE_DAYS);
      const mail = render(build(data, profile, idx, today), today, {view: viewLink(profile), manage, unsubscribe: unsub});
      await env.EMAIL.send({from: SENDER, to: s.email, replyTo: SENDER.email, subject: mail.subject, text: mail.text, html: mail.html,
        headers: {'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click'}});
      await env.DB.prepare('UPDATE subscribers SET last_sent_at = ? WHERE id = ?').bind(now(), s.id).run();
      sent++;
    } catch (e) { failed.push(s.id.slice(0, 6) + ': ' + (e.code || e.message)); }
  }
  console.log(JSON.stringify({weekly: week, sent, failed}));
  return {sent, failed};
}

export default {
  fetch: (req, env) => handle(req, env).catch(e => { console.log('error', e.message); return json({ok: false, reason: 'unavailable'}, 500); }),
  scheduled: (event, env, ctx) => ctx.waitUntil(weekly(env)),
};
