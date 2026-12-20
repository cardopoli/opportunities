// Weekly email for one subscriber: same rules as scripts/digest.py, leads only (no broken-sources line).
import {match, daysLeft, money, encodeProfile} from '../../assets/score.mjs';

export const PAGE = 'https://cardopoli.github.io/opportunities/';
const NEW_DAYS = 7, SOON_DAYS = 30, NEW_MIN = 35, SOON_MIN = 45, PER_SECTION = 12;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const day = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', {day: 'numeric', month: 'short', timeZone: 'UTC'});

function when(item, today) {
  const d = daysLeft(item, today);
  if (d == null) return item.status === 'rolling' ? 'rolling' : 'deadline not found';
  return `closes ${day(item.deadline)} (${d === 0 ? 'today' : d === 1 ? 'tomorrow' : d + ' days'})`;
}

export function build(data, profile, idx, today) {
  const items = (data.items || []).filter(i => i.present !== false && i.status !== 'closed');
  const since = new Date(today.getTime() - NEW_DAYS * 864e5).toISOString().slice(0, 10);
  const scored = items.map(i => [match(i, profile, idx), i]);
  const left = i => daysLeft(i, today);
  const isNew = scored.filter(([m, i]) => m.score >= NEW_MIN && (i.first_seen || '').slice(0, 10) >= since)
    .sort((a, b) => b[0].score - a[0].score || (a[1].deadline || '9999').localeCompare(b[1].deadline || '9999')).slice(0, PER_SECTION);
  const soon = scored.filter(([m, i]) => m.score >= SOON_MIN && left(i) != null && left(i) >= 0 && left(i) <= SOON_DAYS)
    .sort((a, b) => a[1].deadline.localeCompare(b[1].deadline) || b[0].score - a[0].score).slice(0, PER_SECTION);
  return {profile, new: isNew, soon, total: items.length};
}

// links: {view, manage, unsubscribe}
export function render(d, today, links) {
  const name = d.profile.name || 'your profile';
  const wc = today.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', timeZone: 'UTC'});
  const subject = `Opportunities: ${d.new.length} new, ${d.soon.length} closing soon (w/c ${wc})`;
  const txt = [`Opportunities this week, matched to “${name}”`, `${d.total} open leads tracked. Your view: ${links.view}`, ''];
  const h = ['<div style="font:15px/1.5 Helvetica,Arial,sans-serif;color:#111;max-width:640px">',
    `<h1 style="font-size:24px;margin:0 0 4px">Opportunities this week</h1><p style="color:#666;margin:0 0 20px">Matched to “${esc(name)}” · ${d.total} open leads tracked · <a href="${esc(links.view)}" style="color:#d88424">open your view</a></p>`];
  for (const [label, rows] of [['New this week', d.new], [`Closing in the next ${SOON_DAYS} days`, d.soon]]) {
    txt.push(label + ':');
    h.push(`<h2 style="font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:#d88424;border-top:3px solid #111;padding-top:8px;margin:22px 0 10px">${label}</h2>`);
    if (!rows.length) { txt.push('  (nothing this week)'); h.push('<p style="color:#999;margin:0">Nothing this week.</p>'); continue; }
    h.push('<ul style="padding-left:18px;margin:0">');
    for (const [m, i] of rows) {
      const url = i.url || PAGE, why = (m.reasons || []).slice(0, 3).join(', ');
      const meta = [i.source || '', when(i, today), money(i.amount), `match ${m.score}` + (why ? ` (${why})` : '')].filter(Boolean).join(' · ');
      txt.push(`- ${i.title}\n  ${meta}\n  ${url}`);
      h.push(`<li style="margin:0 0 14px"><a href="${esc(url)}" style="color:#111;font-weight:600;text-decoration:none">${esc(i.title)}</a><br><span style="color:#666;font-size:13px">${esc(meta)}</span></li>`);
    }
    h.push('</ul>'); txt.push('');
  }
  const note = "Listings are leads found automatically: check eligibility, deadlines and fees on the funder's page.";
  const foot = `You get this because you subscribed on ${PAGE}. Change your profile: ${links.manage} · Unsubscribe: ${links.unsubscribe} · Run by Enrico Policardo (cardopoli.com), opportunities@cardopoli.com`;
  txt.push(note, '', foot);
  h.push(`<p style="color:#999;font-size:12px">${note}</p><p style="color:#999;font-size:12px;border-top:1px solid #ddd;padding-top:10px">You get this because you subscribed on the Opportunities page. <a href="${esc(links.manage)}" style="color:#666">Change your profile</a> · <a href="${esc(links.unsubscribe)}" style="color:#666">Unsubscribe</a><br>Run by Enrico Policardo (cardopoli.com) · opportunities@cardopoli.com</p></div>`);
  return {subject, text: txt.join('\n'), html: h.join('')};
}

export const viewLink = profile => PAGE + '#p=' + encodeProfile(profile);
