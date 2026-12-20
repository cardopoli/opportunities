import {test} from 'node:test';
import assert from 'node:assert/strict';
import {API, newsletterProfile, post, messageFor} from '../assets/subscriptions.mjs';

test('newsletter snapshots contain only the profile fields; no local state, identifiers or drafts', () => {
  const p = {name: 'You', skills: ['photobook'], based: ['UK'], breadth: 2, as: 'individual',
    stage: 'established', kinds: ['grant'], free_only: true, exclude: ['architecture'],
    id: 'private', updatedAt: 123, hidden: {id: true}, email: 'test@example.test'};
  assert.deepEqual(newsletterProfile(p), {
    name: 'You', skills: ['photobook'], based: ['UK'], breadth: 2, as: 'individual',
    stage: 'established', kinds: ['grant'], free_only: true, exclude: ['architecture'],
  });
  assert.equal(newsletterProfile(null), null);
  assert.equal(newsletterProfile({skills: []}), null);
});

test('API uses the exact HTTPS endpoint, POST JSON, no cookies or referrer', async () => {
  const r = await post('code', {email: 'test@example.test'}, async (url, options) => {
    assert.equal(url, API + '/api/code');
    assert.equal(options.method, 'POST');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.referrerPolicy, 'no-referrer');
    assert.equal(options.redirect, 'error');
    assert.deepEqual(JSON.parse(options.body), {email: 'test@example.test'});
    return new Response(JSON.stringify({ok: true, challenge: 'challenge'}), {status: 200});
  });
  assert.deepEqual(r, {ok: true, challenge: 'challenge'});
});

test('failed, offline or malformed responses never count as success', async () => {
  const response = (body, status) => async () => new Response(body, {status});
  assert.deepEqual(await post('status', {}, response('{"ok":true,"open":true}', 500)), {ok:false, reason:'unavailable'});
  assert.deepEqual(await post('code', {}, response('{"ok":false,"reason":"full"}', 503)), {ok:false, reason:'full'});
  assert.deepEqual(await post('status', {}, response('not json', 200)), {ok:false, reason:'unavailable'});
  assert.deepEqual(await post('status', {}, async () => { throw Error('offline'); }), {ok:false, reason:'unavailable'});
  assert.match(messageFor('invalid-or-expired', 'confirm'), /code/i);
  assert.match(messageFor('invalid-or-expired', 'manage'), /latest email/i);
  assert.match(messageFor('full', 'request'), /paused/i);
  assert.match(messageFor('rate-limited', 'request'), /Wait a minute/i);
});
