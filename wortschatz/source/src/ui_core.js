/* Wortschatz UI core: helpers, settings, routing, day stats and today's card queue. */
'use strict';

const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const app = () => $('#app');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (x, d = 0) => x == null ? '—' : (100 * x).toFixed(d) + '%';
const plural = (n, one, many) => `${n.toLocaleString()} ${n === 1 ? one : (many || one + 's')}`;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2800); }
self.toast = toast;

/* ---------- settings ---------- */
const DEFAULTS = {
  setupDone: false, startDay: null, phase: 1, gates: {}, newPerDay: 10, maxReviews: 200, retention: 0.9,
  decks: { ff: 'auto', chat: 'auto', akad: 'auto', abk: 'auto', philo: 'auto' },
  unitsDone: [], usesCourse: true, plan: '', lastExportAt: null,
};
let S = null;
function loadSettings() {
  S = Object.assign({}, DEFAULTS, kvGet('settings', {}));
  S.decks = Object.assign({}, DEFAULTS.decks, S.decks || {});
}
function saveSettings() { return kvSet('settings', S); }
const now = () => Date.now();
const today = () => dayOf(now());
const dayN = () => S.startDay == null ? 0 : Math.max(0, today() - S.startDay);
const planMonth = () => Math.floor(dayN() / 30.44) + 1;
const PH = () => PHASES[S.phase] || PHASES[1];
const fmtDay = d => new Date(msOfDay(d)).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
const unlockedUnit = () => S.usesCourse ? Math.max(4, (S.unitsDone.length ? Math.max(...S.unitsDone) : 0) + 1) : 16;
const currentUnit = () => { for (let u = 1; u <= 16; u++) if (!S.unitsDone.includes(u)) return u; return null; };
const mine = () => kvGet('mine', []);
const isCrunch = () => kvGet('crunch', null) === today();

/* ---------- day stats & time ---------- */
const dayKey = d => 'day:' + dateOfDay(d);
function dayStats(d = today()) {
  const st = kvGet(dayKey(d), null) || {};
  st.sec = Object.assign({ cards: 0, grammar: 0, intensive: 0, extensive: 0, listening: 0, texting: 0 }, st.sec || {});
  for (const k of ['reviews', 'newCards', 'again', 'drillItems', 'drillRight', 'pages']) st[k] = st[k] || 0;
  return st;
}
function saveDay(st, d = today()) { return kvSet(dayKey(d), st); }
function addTime(act, secs) {
  if (!(secs > 0)) return;
  const st = dayStats(); st.sec[act] = (st.sec[act] || 0) + secs; saveDay(st); markActive();
}
const totalMin = (st = dayStats()) => Object.values(st.sec).reduce((a, b) => a + b, 0) / 60;
function markActive() {
  const st = dayStats(), t = today();
  const cleared = st.reviews > 0 && dueCount() === 0;
  if (totalMin(st) < 10 && !cleared) return;
  const days = kvGet('activeDays', []);
  if (!days.includes(t)) { days.push(t); days.sort((a, b) => a - b); kvSet('activeDays', days.slice(-800)); }
}
/* active time: gaps between interactions count, capped, so a phone left on the table doesn't */
const CLOCK = { act: null, at: 0, cap: 30 };
function tick(act, cap = 60) {
  const t = now();
  if (CLOCK.act === act && CLOCK.at) addTime(act, Math.min(cap, (t - CLOCK.at) / 1000));
  CLOCK.act = act; CLOCK.at = t; CLOCK.cap = cap;
}
/* leaving an activity: count the time since the last interaction, up to that activity's cap */
function stopClock(cap) { if (CLOCK.act && CLOCK.at) addTime(CLOCK.act, Math.min(cap == null ? CLOCK.cap : cap, (now() - CLOCK.at) / 1000)); CLOCK.act = null; CLOCK.at = 0; }

/* ---------- card states ---------- */
const reviewStates = () => Object.values(MEM.cards).filter(c => c.state === 'review' && !c.susp);
const dueCount = () => { const t = today(), s = kvGet('sess:cards'); if (s && s.day === t) return s.queue.filter(q => q.kind !== 'new').length; return reviewStates().filter(c => c.due <= t).length; };
const have = id => !!MEM.cards[id];
const secPerReview = () => { const xs = kvGet('times', []); return xs.length >= 20 ? median(xs) / 1000 : 8; };
function knownSet() { const n = now(); return new Set(reviewStates().filter(c => rNow(c, n) >= 0.85).map(c => c.id)); }

function quotaToday() {
  if (isCrunch()) return { quota: 0, why: 'crunch' };
  const t = today(), states = reviewStates();
  const dueNow = states.filter(c => c.due <= t).length, dueWeek = states.filter(c => c.due > t && c.due <= t + 7).length;
  const r = throttle(S.newPerDay, { dueNow, dueWeek, secPer: secPerReview(), slotMin: Math.max(5, PH().min.cards) });
  return r;
}
/* Today's queue: due reviews first (lowest recall first, capped), then new words. Built once per study day. */
function todaySession() {
  const t = today(), n = now();
  let sess = kvGet('sess:cards');
  if (sess && sess.day === t) return sess;
  const due = reviewStates().filter(c => c.due <= t).sort((a, b) => rNow(a, n) - rNow(b, n));
  const take = due.slice(0, S.maxReviews), rest = due.slice(S.maxReviews);
  for (const c of rest) { c.due = t + 1; saveCard(c); }
  const q = quotaToday();
  const newIds = pickNew(q.quota, { have, mineQueue: mine().filter(m => !have(m.id)).map(m => m.id), nextQueue: kvGet('next', []), extras: extraPlan(S, dayN(), S.phase) });
  sess = { day: t, queue: take.map(c => ({ id: c.id, kind: 'review' })).concat(newIds.map(id => ({ id, kind: 'new' }))),
    cs: {}, stats: { reviews: 0, newSeen: 0, again: 0, hard: 0, good: 0, easy: 0 }, deferred: rest.length, quotaWhy: q.why, extraNew: 0 };
  kvSet('sess:cards', sess);
  return sess;
}
function saveSession(sess) { return kvSet('sess:cards', sess); }
function addMoreNew(k) {
  const sess = todaySession();
  const queued = new Set(sess.queue.map(q => q.id));
  const ids = pickNew(k, { have: id => have(id) || queued.has(id), mineQueue: mine().filter(m => !have(m.id)).map(m => m.id), nextQueue: kvGet('next', []), extras: extraPlan(S, dayN(), S.phase) });
  for (const id of ids) sess.queue.push({ id, kind: 'new' });
  sess.extraNew += ids.length; saveSession(sess);
  return ids.length;
}

/* ---------- routing ---------- */
function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
window.addEventListener('hashchange', () => render());
const ROUTES = {};
function render() {
  closeSheet();
  stopClock();
  window.scrollTo(0, 0);
  if (!S.setupDone) return viewSetup();
  const h = location.hash.replace(/^#\/?/, '');
  const [r, ...args] = h.split('/');
  const fn = ROUTES[r] || ROUTES[''];
  fn(...args.map(decodeURIComponent));
}
function topBar(title, sub, back = '#/') {
  return `<div class="top"><a class="ib" href="${back}" aria-label="Back">←</a><div class="grow"><h1>${esc(title)}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div></div>`;
}
function openSheet(html, cls = '') {
  closeSheet();
  const bg = document.createElement('div'); bg.className = 'sheet-bg';
  bg.innerHTML = `<div class="sheet ${cls}" role="dialog" aria-modal="true"><button class="ib sheet-x" aria-label="Close">✕</button>${html}</div>`;
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('.sheet-x')) closeSheet(); });
  document.body.appendChild(bg);
  return bg.querySelector('.sheet');
}
function closeSheet() { $$('.sheet-bg').forEach(n => n.remove()); }
function confirmSheet(text, yes, onYes) {
  const sh = openSheet(`<p>${text}</p><div class="row end"><button class="btn ghost" data-no>Cancel</button><button class="btn primary" data-yes>${esc(yes)}</button></div>`);
  sh.querySelector('[data-no]').onclick = closeSheet;
  sh.querySelector('[data-yes]').onclick = () => { closeSheet(); onYes(); };
}
async function copyText(text, done = 'Copied.') {
  try { await navigator.clipboard.writeText(text); toast(done); }
  catch (e) { const ta = document.createElement('textarea'); ta.value = text; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast(done); } catch (e2) { toast('Could not copy. Select the text and copy it yourself.'); } ta.remove(); }
}
function download(name, text, type = 'text/plain') {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
/* the German example with its headword picked out */
function markHead(ex, info) {
  const keys = [];
  for (let part of info.w.split(/\s*\/\s*/)) {
    part = part.replace(/\(.*?\)/g, '').replace(/[?!.…]/g, '').trim();
    if (part.includes('·')) { const [pre, base] = part.split('·'); keys.push(pre + base, base.slice(0, Math.max(3, base.length - 2))); }
    else keys.push(part.replace(/^sich /, ''));
  }
  let html = esc(ex);
  const stems = keys.filter(k => k.length >= 2).map(k => k.length > 5 ? k.slice(0, k.length - 2) : k);
  for (const st of stems.sort((a, b) => b.length - a.length)) {
    const re = new RegExp(`(^|[^\\wäöüßÄÖÜ])(${st.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\wäöüß]*)`, 'i');
    if (re.test(html)) { html = html.replace(re, '$1<mark>$2</mark>'); break; }
  }
  return html;
}
