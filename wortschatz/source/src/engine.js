/* Wortschatz engine: the FSRS-6 memory model (shared with Station 528, checked against py-fsrs),
   study days, scheduling at a fixed desired retention, and small helpers. No DOM in this file. */
'use strict';

const DAY = 86400000;
const ROLLOVER_H = 4; /* a study day runs 4am to 4am, like Anki */

/* ---------- FSRS-6 ---------- */
const FSRS_W = [0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796,
  1.4835, 0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542];
const S_MIN = 0.001, S_MAX = 36500;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const fsrsFactor = w => Math.pow(0.9, -1 / w[20]) - 1;
function retr(tDays, s, w = FSRS_W) {
  if (!(s > 0)) return 0;
  return Math.pow(1 + fsrsFactor(w) * Math.max(0, tDays) / s, -w[20]);
}
const initS = (g, w = FSRS_W) => Math.max(S_MIN, w[g - 1]);
const initDRaw = (g, w = FSRS_W) => w[4] - Math.exp(w[5] * (g - 1)) + 1;
const initD = (g, w = FSRS_W) => clamp(initDRaw(g, w), 1, 10);
function nextD(d, g, w = FSRS_W) {
  const dp = d + (-w[6] * (g - 3)) * (10 - d) / 9;
  return clamp(w[7] * initDRaw(4, w) + (1 - w[7]) * dp, 1, 10);
}
function sRecall(d, s, r, g, w = FSRS_W) {
  const hard = g === 2 ? w[15] : 1, easy = g === 4 ? w[16] : 1;
  return clamp(s * (1 + Math.exp(w[8]) * (11 - d) * Math.pow(s, -w[9]) * (Math.exp((1 - r) * w[10]) - 1) * hard * easy), S_MIN, S_MAX);
}
function sForget(d, s, r, w = FSRS_W) {
  const longTerm = w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp((1 - r) * w[14]);
  return clamp(Math.min(longTerm, s / Math.exp(w[17] * w[18])), S_MIN, S_MAX);
}
function sShortTerm(s, g, w = FSRS_W) {
  let inc = Math.exp(w[17] * (g - 3 + w[18])) * Math.pow(s, -w[19]);
  if (g >= 2) inc = Math.max(inc, 1);
  return clamp(s * inc, S_MIN, S_MAX);
}
/* One review. card: {s, d, last}. Elapsed time counts whole study days; a same-day review uses the short-term formula. */
function fsrsStep(card, g, now, w = FSRS_W) {
  if (!card.last) return { s: initS(g, w), d: initD(g, w) };
  const tDays = Math.max(0, dayOf(now) - dayOf(card.last));
  let s;
  if (tDays < 1) s = sShortTerm(card.s, g, w);
  else s = g === 1 ? sForget(card.d, card.s, retr(tDays, card.s, w), w) : sRecall(card.d, card.s, retr(tDays, card.s, w), g, w);
  return { s, d: nextD(card.d, g, w) };
}
function ivlDays(s, retention, maxIvl, w = FSRS_W) {
  const t = s / fsrsFactor(w) * (Math.pow(retention, -1 / w[20]) - 1);
  return clamp(Math.round(t), 1, Math.max(1, maxIvl));
}
function fuzzIvl(ivl, maxIvl, rnd) {
  if (ivl < 2.5) return ivl;
  let delta = 1;
  for (const [a, b, f] of [[2.5, 7, 0.15], [7, 20, 0.1], [20, Infinity, 0.05]]) delta += f * Math.max(Math.min(ivl, b) - a, 0);
  const lo = Math.max(2, Math.round(ivl - delta)), hi = Math.min(Math.round(ivl + delta), maxIvl);
  if (hi <= lo) return clamp(lo, 1, Math.max(1, maxIvl));
  return Math.floor(rnd() * (hi - lo + 1)) + lo;
}

/* ---------- days ---------- */
function dayOf(ms) {
  const d = new Date(ms - ROLLOVER_H * 3600000);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
}
function dayOfDate(iso) { const [y, m, d] = iso.split('-').map(Number); return Math.floor(Date.UTC(y, m - 1, d) / DAY); }
function dateOfDay(day) { return new Date(day * DAY).toISOString().slice(0, 10); }
function msOfDay(day) { const d = new Date(day * DAY); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12).getTime(); }
function weekStart(day) { return day - ((day + 3) % 7); } /* Monday; day 0 (1970-01-01) was a Thursday */

/* ---------- cards ---------- */
const MAX_IVL = 3650;
function newCard(id) {
  return { id, state: 'new', s: 0, d: 0, last: null, due: null, reps: 0, lapses: 0, intro: null };
}
const rNow = (card, now) => card.state === 'new' || !card.last ? 0 : retr((now - card.last) / DAY, card.s);
/* Apply one grade (1 Again, 2 Hard, 3 Good, 4 Easy). Returns the new interval in days. */
function schedule(card, g, now, retention, rnd) {
  const today = dayOf(now);
  const st = fsrsStep(card, g, now);
  card.s = st.s; card.d = st.d; card.last = now; card.reps++;
  if (card.state === 'new') { card.state = 'review'; card.intro = card.intro == null ? today : card.intro; }
  if (g === 1) card.lapses++;
  let ivl = ivlDays(card.s, retention, MAX_IVL);
  ivl = clamp(fuzzIvl(ivl, MAX_IVL, rnd || Math.random), 1, MAX_IVL);
  card.due = today + ivl;
  return ivl;
}

/* ---------- typed answers ---------- */
function norm(s) {
  return String(s).toLowerCase().replace(/ß/g, 'ss').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[’'`´]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function lev(a, b) {
  if (a === b) return 0;
  const m = a.length, n = b.length; if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

/* ---------- random & stats ---------- */
function mulberry32(a) {
  return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const median = xs => { if (!xs.length) return null; const a = xs.slice().sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };
function shuffle(arr, rnd = Math.random) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); }
