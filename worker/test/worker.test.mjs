// Run: node --test worker/test/  (Node 22+, uses node:sqlite as a stand-in for D1)
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import worker, {handle, weekly, sign, check, cleanProfile, ORIGIN} from '../src/index.mjs';

const root = new URL('../../', import.meta.url);
const schema = readFileSync(new URL('worker/migrations/0001_init.sql', root), 'utf8');

function d1() {
  const db = new DatabaseSync(':memory:'); db.exec(schema);
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async col => { const r = db.prepare(sql).get(...args); return r === undefined ? null : col ? r[col] : {...r}; },
    all: async () => ({results: db.prepare(sql).all(...args).map(r => ({...r}))}),
    run: async () => { const r = db.prepare(sql).run(...args); return {meta: {changes: Number(r.changes)}}; },
  });
  return {raw: db, prepare: sql => stmt(sql), batch: async list => { for (const s of list) await s.run(); }};
}
function env(over = {}) {
  const sent = [], auth = [];
  return {
    sent, auth, DB: d1(), LINK_SECRET: 'x'.repeat(40), SUBSCRIBE_ENABLED: 'true', SUBSCRIBE_MODE: 'public', SEND_ENABLED: 'true', CAP: '200', WORKER_HOST: 'opportunities.example.workers.dev',
    AUTH: {
      requestCode: async p => { auth.push(['request', p]); return {ok: true, challenge: 'c'.repeat(64)}; },
      verifyCode: async p => { auth.push(['verify', p]); return p.code === '123456' ? {ok: true, email: p.email} : {ok: false, reason: 'invalid-or-expired'}; },
    },
    EMAIL: {send: async m => { sent.push(m); return {messageId: 'm' + sent.length}; }},
    ...over,
  };
}
const profile = {name: 'Test', skills: ['photo_documentary'], breadth: 1, based: ['UK'], as: 'individual', stage: 'any', kinds: [], free_only: false, exclude: []};
const post = (path, body, origin = ORIGIN) => new Request('https://w.example' + path, {method: 'POST', headers: {'content-type': 'application/json', origin}, body: JSON.stringify(body)});
const call = async (e, path, body, origin) => { const r = await handle(post(path, body, origin), e); return [r.status, await r.json()]; };
async function subscribe(e, email = 'Someone@Example.com') {
  const [, a] = await call(e, '/api/code', {email, profile, consent: true, turnstile: 'tok'});
  return call(e, '/api/confirm', {email, code: '123456', challenge: a.challenge});
}

test('subscribe: code, confirm, stored lower-case with consent version', async () => {
  const e = env();
  const [s, b] = await subscribe(e);
  assert.equal(s, 200); assert.ok(b.ok); assert.ok(await check(e, 'manage', b.manage));
  const row = e.DB.raw.prepare('SELECT * FROM subscribers').get();
  assert.equal(row.email, 'someone@example.com'); assert.equal(row.consent_version, 'v1-2026-12-20'); assert.ok(row.confirmed_at);
  assert.equal(e.auth[0][1].origin, ORIGIN); assert.equal(e.auth[0][1].turnstile, 'tok');
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) n FROM pending').get().n, 0);
});

test('no consent, bad email, empty profile, wrong origin and closed switch are refused', async () => {
  const e = env();
  assert.equal((await call(e, '/api/code', {email: 'a@b.co', profile, consent: false}))[0], 400);
  assert.equal((await call(e, '/api/code', {email: 'not-an-email', profile, consent: true}))[0], 400);
  assert.equal((await call(e, '/api/code', {email: 'a@b.co', profile: {skills: []}, consent: true}))[0], 400);
  assert.equal((await call(e, '/api/code', {email: 'a@b.co', profile, consent: true}, 'https://evil.example'))[0], 403);
  assert.equal((await call(env({SUBSCRIBE_ENABLED: 'false'}), '/api/code', {email: 'a@b.co', profile, consent: true}))[0], 503);
  assert.equal(e.auth.length, 0);
});

test('wrong code does not subscribe', async () => {
  const e = env();
  const [, a] = await call(e, '/api/code', {email: 'a@b.co', profile, consent: true});
  const [s] = await call(e, '/api/confirm', {email: 'a@b.co', code: '000000', challenge: a.challenge});
  assert.equal(s, 400); assert.equal(e.DB.raw.prepare('SELECT COUNT(*) n FROM subscribers').get().n, 0);
});

test('cap: new addresses refused when full, existing subscriber can still update', async () => {
  const e = env({CAP: '1'});
  await subscribe(e, 'one@example.com');
  assert.deepEqual((await call(e, '/api/code', {email: 'two@example.com', profile, consent: true}))[1].reason, 'full');
  assert.equal((await call(e, '/api/code', {email: 'one@example.com', profile, consent: true}))[0], 200);
});

test('profile: read masked, save cleaned; forged or expired token refused', async () => {
  const e = env();
  const [, b] = await subscribe(e, 'someone@example.com');
  const [, got] = await call(e, '/api/profile/get', {t: b.manage});
  assert.equal(got.email, 'so…@example.com'); assert.deepEqual(got.profile.skills, ['photo_documentary']);
  assert.equal((await call(e, '/api/profile', {t: b.manage, profile: {...profile, skills: ['photobook'], evil: 1}}))[0], 200);
  assert.deepEqual(JSON.parse(e.DB.raw.prepare('SELECT profile FROM subscribers').get().profile).skills, ['photobook']);
  const forged = b.manage.replace(/.$/, c => c === '0' ? '1' : '0');
  assert.equal((await call(e, '/api/profile', {t: forged, profile}))[0], 400);
  const id = b.manage.split('.')[0];
  assert.equal(await check(e, 'unsubscribe', b.manage), null, 'a manage token is not an unsubscribe token');
  assert.ok(await check(e, 'unsubscribe', await sign(e, 'unsubscribe', id)));
});

test('unsubscribe: GET only asks, POST (form or one-click) stops sending', async () => {
  const e = env();
  const [, b] = await subscribe(e);
  const t = await sign(e, 'unsubscribe', b.manage.split('.')[0]);
  const get = await handle(new Request('https://w.example/u?t=' + t), e);
  assert.match(await get.text(), /Stop the Monday emails/); assert.equal(e.DB.raw.prepare('SELECT unsubscribed_at FROM subscribers').get().unsubscribed_at, null);
  const one = await handle(new Request('https://w.example/u?t=' + t, {method: 'POST', body: 'List-Unsubscribe=One-Click'}), e);
  assert.match(await one.text(), /unsubscribed/); assert.ok(e.DB.raw.prepare('SELECT unsubscribed_at FROM subscribers').get().unsubscribed_at);
  await weekly(e); assert.equal(e.sent.length, 0);
  const bad = await handle(new Request('https://w.example/u?t=nope', {method: 'POST'}), e); assert.equal(bad.status, 400);
});

test('weekly: one email each with unsubscribe headers, leads only; off switch, only_to and same-day guard', async () => {
  const data = JSON.parse(readFileSync(new URL('data/opportunities.json', root), 'utf8'));
  const tree = JSON.parse(readFileSync(new URL('data/skills.json', root), 'utf8'));
  const realFetch = globalThis.fetch;
  globalThis.fetch = async u => new Response(JSON.stringify(String(u).endsWith('skills.json') ? tree : data));
  try {
    const e = env();
    await subscribe(e, 'a@example.com'); await subscribe(e, 'b@example.com');
    assert.deepEqual(await weekly({...e, SEND_ENABLED: 'false'}), {skipped: 'SEND_ENABLED is off'});
    await weekly({...e, SEND_ONLY_TO: 'b@example.com'});
    assert.deepEqual(e.sent.map(m => m.to), ['b@example.com']);
    e.sent.length = 0;
    const r = await weekly(e);
    assert.equal(r.sent, 1, 'b already had one today'); assert.deepEqual(e.sent.map(m => m.to), ['a@example.com']);
    const m = e.sent[0];
    assert.deepEqual(m.from, {email: 'opportunities@cardopoli.com', name: 'Opportunities'});
    assert.match(m.headers['List-Unsubscribe'], /^<https:\/\/opportunities\.example\.workers\.dev\/u\?t=[a-f0-9]{32}\.0\.[a-f0-9]{40}>$/);
    assert.equal(m.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    assert.match(m.text, /Unsubscribe: https:\/\//); assert.match(m.html, /#manage=/);
    assert.doesNotMatch(m.text, /Sources not answering/);
  } finally { globalThis.fetch = realFetch; }
});

test('cleanProfile keeps only known fields and needs skills', () => {
  assert.equal(cleanProfile({skills: []}), null);
  assert.equal(cleanProfile('junk'), null);
  const p = cleanProfile({...profile, based: ['UK', 'MARS'], hack: '<script>'});
  assert.deepEqual(p.based, ['UK']); assert.equal(p.hack, undefined);
});

test('other paths 404; preflight allowed only for the page origin header set', async () => {
  const e = env();
  assert.equal((await worker.fetch(new Request('https://w.example/'), e)).status, 404);
  const pre = await handle(new Request('https://w.example/api/code', {method: 'OPTIONS'}), e);
  assert.equal(pre.status, 204); assert.equal(pre.headers.get('access-control-allow-origin'), ORIGIN);
});

test('owner rehearsal: hidden for ordinary visitors, fail closed without owner, only configured address can request and confirm', async () => {
  const owner = 'owner@example.com', other = 'other@example.com';
  const e = env({SUBSCRIBE_MODE: 'owner', SUBSCRIBE_ONLY_TO: ' Owner@Example.com '});
  const body = email => ({email, profile, consent: true, turnstile: 'tok'});
  assert.deepEqual((await call(e, '/api/status', {}))[1], {ok: true, open: false});
  assert.deepEqual((await call(e, '/api/status', {preview: true}))[1], {ok: true, open: true});
  assert.equal((await call(e, '/api/code', body(other)))[1].reason, 'closed');
  assert.equal((await call(e, '/api/confirm', {email: other, code: '123456', challenge: 'c'.repeat(64)}))[1].reason, 'closed');
  assert.equal(e.auth.length, 0, 'rejected requests never reach authentication');
  const [, a] = await call(e, '/api/code', body(owner));
  assert.ok(a.challenge);
  assert.equal((await call(e, '/api/confirm', {email: other, code: '123456', challenge: a.challenge}))[1].reason, 'closed');
  const [s, b] = await call(e, '/api/confirm', {email: ' OWNER@example.com ', code: '123456', challenge: a.challenge});
  assert.equal(s, 200); assert.ok(b.manage);
  assert.deepEqual(e.DB.raw.prepare('SELECT email FROM subscribers').all().map(x => x.email), [owner]);
  for (const over of [{SUBSCRIBE_MODE: 'owner', SUBSCRIBE_ONLY_TO: ''}, {SUBSCRIBE_MODE: undefined}, {SUBSCRIBE_MODE: 'typo'}, {SUBSCRIBE_MODE: 'owner', SUBSCRIBE_ONLY_TO: owner, SUBSCRIBE_ENABLED: 'false'}]) {
    const closed = env(over);
    assert.equal((await call(closed, '/api/status', {preview: true}))[1].open, false);
    assert.equal((await call(closed, '/api/code', body(owner)))[1].reason, 'closed');
    assert.equal(closed.auth.length, 0);
  }
});

test('owner rehearsal sender cannot send without the exact SEND_ONLY_TO restriction', async () => {
  const e = env({SUBSCRIBE_MODE: 'owner', SUBSCRIBE_ONLY_TO: 'owner@example.com'});
  assert.match((await weekly(e)).skipped, /Owner-only/);
  assert.match((await weekly({...e, SEND_ONLY_TO: 'other@example.com'})).skipped, /Owner-only/);
  assert.match((await weekly({...e, SUBSCRIBE_MODE: undefined, SEND_ONLY_TO: 'owner@example.com'})).skipped, /Owner-only/);
  assert.deepEqual(await weekly({...e, SEND_ONLY_TO: 'owner@example.com'}), {sent: 0, failed: []});
  assert.equal(e.sent.length, 0);
});
