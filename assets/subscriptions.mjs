// Newsletter only: no account, cookies, or persisted email, code, challenge or manage token.
import {encodeProfile, decodeProfile} from './score.mjs';

export const API = 'https://opportunities.cardopoli.workers.dev';
const $ = id => document.getElementById(id);
const validManage = t => /^[a-f0-9]{32}\.\d{1,12}\.[a-f0-9]{40}$/.test(t || '');
export const newsletterProfile = p => {
  try {
    const clean = decodeProfile(encodeProfile(p));
    return clean.skills.length ? clean : null;
  } catch { return null; }
};

export async function post(path, body, request = fetch) {
  try {
    const r = await request(API + '/api/' + path, {
      method: 'POST', headers: {'Content-Type': 'application/json'},
      credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(30000), body: JSON.stringify(body),
    });
    const result = await r.json();
    return result?.ok === true && r.ok ? result : {ok: false, reason: result?.reason || 'unavailable'};
  } catch { return {ok: false, reason: 'unavailable'}; }
}

export function messageFor(reason, step) {
  if (reason === 'full' || reason === 'closed') return 'Subscriptions are paused for now. Please try again later.';
  if (reason === 'challenge-required') return 'Please complete the verification again, then send your code.';
  if (reason === 'rate-limited') return 'Too many requests. Wait a minute before trying again. If you have already requested several codes, try again in an hour.';
  if (step === 'manage' && (reason === 'invalid-or-expired' || reason === 'invalid')) return 'This profile link is invalid or has expired. Use the Change my profile link in your latest email, or email opportunities@cardopoli.com.';
  if (step === 'confirm' && (reason === 'invalid-or-expired' || reason === 'invalid')) return 'That code is incorrect or has expired. Check your code or request a new one.';
  if (reason === 'invalid') return 'Check your email address, consent and selected profile.';
  if (reason === 'invalid-or-expired') return 'The verification has expired. Please complete it again.';
  if (reason === 'recipient-plan-restricted') return 'We cannot deliver a code to that email address at the moment.';
  return 'The email service is unavailable at the moment. Please try again.';
}

function feedback(id, message = '', bad = false) {
  $(id).textContent = message;
  $(id).classList.toggle('bad', bad);
}
function busy(form, yes) {
  form.setAttribute('aria-busy', String(yes));
  for (const control of form.querySelectorAll('input, button, select')) control.disabled = yes;
}

let scriptPromise;
function loadTurnstile() {
  if (window.turnstile?.render) return Promise.resolve(window.turnstile);
  if (!scriptPromise) scriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.referrerPolicy = 'no-referrer';
    const fail = () => { clearTimeout(timer); script.remove(); reject(Error('Verification unavailable')); };
    const timer = setTimeout(fail, 15000);
    script.onload = () => {
      if (!window.turnstile?.render) return fail();
      clearTimeout(timer);
      resolve(window.turnstile);
    };
    script.onerror = fail;
    document.head.append(script);
  }).catch(error => { scriptPromise = undefined; throw error; });
  return scriptPromise;
}

// The app supplies the existing profile-question renderer, not a second skill list.
export function initSubscriptions({getProfile, getProfileName, chooseProfile, drawQuestions, kindLabels, showManage, showLeads}) {
  const sitekey = document.querySelector('meta[name="opportunities-turnstile-sitekey"]')?.content.trim();
  let open = false, phase = 'request', pending = null, confirmed = null;
  let widget = null, token = '', verificationLoading = false;
  let manageToken = null, manageDraft = null, manageGeneration = 0;

  function refresh() {
    $('subscribe').hidden = !open;
    if (!open) return;
    const p = newsletterProfile(getProfile());
    $('sub-choose').hidden = phase !== 'request' || !!p;
    $('sub-request').hidden = phase !== 'request' || !p;
    $('sub-confirm').hidden = phase !== 'confirm';
    $('sub-done').hidden = phase !== 'done';
    $('sub-closed').hidden = phase !== 'paused';
    if (p) $('sub-profile').textContent = 'Matching profile: ' + getProfileName() + '. Search and temporary filters are not included.';
  }

  function resetVerification() {
    token = '';
    if (widget !== null) {
      try { window.turnstile.reset(widget); }
      catch { $('sub-retry').hidden = false; }
    }
  }
  async function verifyWidget() {
    if (widget !== null || verificationLoading || !open || phase !== 'request') return;
    if (!sitekey) {
      feedback('sub-feedback', 'Email verification is not ready yet. Please try again later.', true);
      return;
    }
    verificationLoading = true;
    $('sub-retry').hidden = true;
    try {
      const turnstile = await loadTurnstile();
      if (phase !== 'request') return;
      widget = turnstile.render($('sub-turnstile'), {
        sitekey, action: 'email-login', theme: 'light',
        size: $('sub-turnstile').clientWidth < 300 ? 'compact' : 'flexible',
        callback: value => { token = value; $('sub-retry').hidden = true; },
        'expired-callback': () => { token = ''; $('sub-retry').hidden = false; },
        'error-callback': () => {
          token = ''; $('sub-retry').hidden = false;
          feedback('sub-feedback', 'Verification could not load. Please retry.', true);
        },
      });
    } catch {
      $('sub-retry').hidden = false;
      feedback('sub-feedback', 'Verification could not load. Please retry.', true);
    } finally { verificationLoading = false; }
  }

  $('sub-choose-profile').onclick = chooseProfile;
  // Do not fetch Turnstile on an ordinary visit, or when registration is closed.
  $('sub-request').addEventListener('focusin', verifyWidget);
  $('sub-retry').onclick = () => {
    feedback('sub-feedback');
    if (widget !== null) resetVerification(); else verifyWidget();
  };
  $('sub-request').onsubmit = async e => {
    e.preventDefault();
    if (phase !== 'request' || $('sub-send').disabled) return;
    const profile = newsletterProfile(getProfile());
    if (!profile) { feedback('sub-feedback', 'Choose at least one skill first.', true); return; }
    if (!$('sub-consent').checked) { feedback('sub-feedback', 'Tick the consent box to subscribe.', true); return; }
    if (!token) {
      await verifyWidget();
      if (sitekey) feedback('sub-feedback', 'Complete the verification, then send your code.', true);
      return;
    }
    const email = $('sub-email').value.trim().toLowerCase();
    const requestProfile = getProfileName();
    const verification = token;
    busy($('sub-request'), true);
    feedback('sub-feedback', 'Sending your code…');
    const r = await post('code', {email, profile, consent: true, turnstile: verification});
    token = '';
    busy($('sub-request'), false);
    if (r.ok && typeof r.challenge === 'string' && r.challenge) {
      pending = {email, challenge: r.challenge};
      phase = 'confirm';
      $('sub-code-help').textContent = 'Enter the six-digit code from opportunities@cardopoli.com. It expires after ten minutes. Your email profile: ' + requestProfile + '.';
      feedback('sub-feedback', 'Code sent. Check your inbox and junk folder.');
      refresh(); $('sub-code').focus();
    } else {
      if (['full', 'closed'].includes(r.reason)) { phase = 'paused'; refresh(); }
      else resetVerification();
      feedback('sub-feedback', messageFor(r.reason, 'request'), true);
    }
  };

  $('sub-back').onclick = () => {
    pending = null; phase = 'request'; $('sub-code').value = '';
    feedback('sub-feedback'); refresh(); resetVerification(); $('sub-email').focus();
  };
  $('sub-confirm').onsubmit = async e => {
    e.preventDefault();
    if (phase !== 'confirm' || !pending || $('sub-confirm-button').disabled) return;
    const code = $('sub-code').value.trim();
    if (!/^\d{6}$/.test(code)) { feedback('sub-feedback', 'Enter the six-digit code.', true); return; }
    busy($('sub-confirm'), true);
    feedback('sub-feedback', 'Confirming your subscription…');
    const r = await post('confirm', {...pending, code});
    busy($('sub-confirm'), false);
    if (r.ok) {
      confirmed = validManage(r.manage) ? r.manage : null;
      pending = null; phase = 'done';
      $('sub-email').value = ''; $('sub-code').value = ''; $('sub-consent').checked = false;
      $('sub-manage').hidden = !confirmed;
      feedback('sub-feedback'); refresh();
      if (confirmed) $('sub-manage').focus();
    } else {
      if (['closed', 'full'].includes(r.reason)) { phase = 'paused'; pending = null; $('sub-code').value = ''; refresh(); }
      feedback('sub-feedback', messageFor(r.reason, 'confirm'), true);
      if (phase === 'confirm') { $('sub-code').focus(); $('sub-code').select(); }
    }
  };

  function drawManage() {
    if (manageDraft) drawQuestions('m', manageDraft);
  }
  function fillManage() {
    $('m-search').value = ''; drawManage();
    $('m-as').value = manageDraft.as;
    $('m-stage').value = manageDraft.stage;
    $('m-breadth').value = String(manageDraft.breadth);
    $('m-free').checked = manageDraft.free_only;
    $('m-exclude').value = manageDraft.exclude.join(', ');
    $('m-kinds').replaceChildren(...Object.entries(kindLabels).map(([key, label]) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.textContent = label;
      b.setAttribute('aria-pressed', String(manageDraft.kinds.includes(key)));
      b.onclick = () => {
        manageDraft.kinds = manageDraft.kinds.includes(key) ? manageDraft.kinds.filter(k => k !== key) : [...manageDraft.kinds, key];
        b.setAttribute('aria-pressed', String(manageDraft.kinds.includes(key)));
      };
      return b;
    }));
  }
  async function loadManage(t) {
    const generation = ++manageGeneration;
    manageToken = t; manageDraft = null;
    $('manage-form').hidden = true; $('manage-email').hidden = true; $('manage-email').textContent = '';
    $('manage-retry').hidden = true; busy($('manage-form'), false); feedback('manage-save-feedback');
    showManage(); $('manage-title').focus();
    if (!validManage(t)) {
      feedback('manage-feedback', messageFor('invalid-or-expired', 'manage'), true); return;
    }
    feedback('manage-feedback', 'Loading your email profile…');
    const r = await post('profile/get', {t});
    if (generation !== manageGeneration) return;
    if (!r.ok) {
      feedback('manage-feedback', messageFor(r.reason, 'manage'), true);
      $('manage-retry').hidden = ['invalid', 'invalid-or-expired'].includes(r.reason);
      return;
    }
    manageDraft = newsletterProfile(r.profile);
    if (!manageDraft) {
      feedback('manage-feedback', 'Your email profile could not be loaded. Please contact opportunities@cardopoli.com.', true);
      return;
    }
    $('manage-email').textContent = 'Email subscription: ' + String(r.email || '');
    $('manage-email').hidden = false;
    fillManage(); $('manage-form').hidden = false;
    feedback('manage-feedback', 'Change your answers, then save your email profile.');
  }
  function leaveManage() {
    ++manageGeneration; manageToken = null; manageDraft = null;
    $('manage-form').hidden = true;
    $('manage-email').textContent = '';
    $('m-families').replaceChildren(); $('m-skills').replaceChildren(); $('m-based').replaceChildren(); $('m-kinds').replaceChildren();
    $('m-search').value = ''; $('m-exclude').value = '';
    // Do not keep the bearer link in browser storage, share URLs or navigation history.
    if (location.hash.startsWith('#manage=')) history.replaceState(null, '', location.pathname + location.search);
  }
  function manageFromHash() {
    if (!location.hash.startsWith('#manage=')) return false;
    const t = location.hash.slice('#manage='.length);
    // Remove the bearer token from the address bar before any later normal-page interaction.
    history.replaceState(null, '', location.pathname + location.search);
    loadManage(t);
    return true;
  }

  $('sub-manage').onclick = () => { if (confirmed) loadManage(confirmed); };
  $('manage-retry').onclick = () => { if (manageToken) loadManage(manageToken); };
  $('manage-exit').onclick = () => { leaveManage(); showLeads(); };
  $('m-search').oninput = drawManage;
  $('manage-form').onsubmit = async e => {
    e.preventDefault();
    if (!manageDraft || !manageToken || $('manage-save').disabled) return;
    const p = newsletterProfile({...manageDraft, as: $('m-as').value, stage: $('m-stage').value,
      breadth: Number($('m-breadth').value), free_only: $('m-free').checked,
      exclude: $('m-exclude').value.split(',').map(x => x.trim().toLowerCase()).filter(Boolean)});
    if (!p) { feedback('manage-save-feedback', 'Choose at least one thing you do.', true); $('m-families').querySelector('button')?.focus(); return; }
    const generation = manageGeneration;
    busy($('manage-form'), true);
    feedback('manage-save-feedback', 'Saving your email profile…');
    const r = await post('profile', {t: manageToken, profile: p});
    if (generation !== manageGeneration) return;
    busy($('manage-form'), false);
    if (r.ok) {
      manageDraft = p;
      feedback('manage-save-feedback', 'Email profile saved. Your next Monday email will use these answers.');
    } else feedback('manage-save-feedback', messageFor(r.reason, 'manage'), true);
  };

  const preview = new URLSearchParams(location.search).get('test') === '1';
  post('status', preview ? {preview: true} : {}).then(r => { open = r.ok === true && r.open === true; refresh(); });
  return {refresh, manageFromHash, leaveManage};
}
