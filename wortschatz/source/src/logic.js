/* Wortschatz logic: card content, new-card selection, the review throttle, in-session relearning,
   drill spacing, streaks, coverage, reader lookups and answer checking. Pure functions; no DOM. */
'use strict';

/* ---------- card content ---------- */
const F = { id: 0, deck: 1, w: 2, pos: 3, g: 4, pl: 5, en: 6, ex: 7, exen: 8, note: 9, ff: 10, cov: 11, rank: 12 };
const CARD_IX = Object.create(null);
CARDS.forEach((c, i) => { CARD_IX[c[0]] = i; });
const DECKS = {
  core: { name: 'Kernwortschatz', en: 'Core words, most frequent first' },
  ff: { name: 'Falsche Freunde', en: 'False friends' },
  akad: { name: 'Akademisch', en: 'Academic core' },
  philo: { name: 'Philosophie & Kapital', en: 'Kant, Hegel, Marx' },
  chat: { name: 'Chat-Sätze', en: 'Texting phrases (English → German)' },
  abk: { name: 'Abkürzungen', en: 'Abbreviations' },
  mine: { name: 'Meine Wörter', en: 'Words you mined from reading' },
};
const DECK_LIST = { core: [], ff: FF_STREAM.slice(), akad: [], philo: [], chat: [], abk: [] };
CARDS.forEach((c, i) => { if (c[1] !== 'ff' && DECK_LIST[c[1]]) DECK_LIST[c[1]].push(i); });
/* lookup keys of each card's headword, for the reader */
const KEYS = Object.create(null);
CARDS.forEach((c, i) => {
  if (c[3] === 'phr' || c[3] === 'abbr') return;
  for (let part of c[2].split(/\s*\/\s*/)) {
    part = part.replace(/\(.*?\)/g, '').replace(/·/g, '').trim().toLowerCase().replace(/^sich /, '');
    if (!part || part.includes(' ')) continue;
    const k = part.replace(/ß/g, 'ss');
    (KEYS[k] = KEYS[k] || []).push(i);
  }
});
function cardInfo(id, mine) {
  if (id.startsWith('mine:')) {
    const m = (mine || []).find(x => x.id === id);
    return m ? Object.assign({ deck: 'mine', rank: 0, cov: 0, ff: '', pos: m.pos || '' }, m) : null;
  }
  const i = CARD_IX[id];
  if (i == null) return null;
  const c = CARDS[i];
  return { id: c[0], deck: c[1], w: c[2], pos: c[3], g: c[4], pl: c[5], en: c[6], ex: c[7], exen: c[8], note: c[9], ff: c[10], cov: c[11], rank: c[12], ix: i };
}
const ARTICLE = { m: 'der', f: 'die', n: 'das', pl: 'die', 'm/f': 'der/die', 'm/n': 'der/das', 'f/n': 'die/das' };
/* "an·fangen" stays as is; nouns get their article */
function frontText(info) {
  if (info.pos === 'n' && info.g && !/^(das|der|die) /.test(info.w)) return { art: ARTICLE[info.g] || '', word: info.w };
  return { art: '', word: info.w };
}
/* The research's strongest suffix rules, shown on noun cards as a reading cue (not drilled). */
const SUFFIX_RULES = [
  [/(ung|heit|keit|schaft|ion|tät|ik|ie|ur)$/, 'f', '-ung, -heit, -keit, -schaft, -ion, -tät, -ik, -ie, -ur → feminine'],
  [/(chen|lein|ment|um)$/, 'n', '-chen, -lein, -ment, -um → neuter'],
  [/(ismus|ant)$/, 'm', '-ismus, -ant → masculine'],
];
function suffixHint(info) {
  if (info.pos !== 'n' || !info.g) return null;
  for (const [re, g, text] of SUFFIX_RULES) if (re.test(info.w)) return { text, holds: info.g === g || info.g.includes(g) };
  return null;
}

/* ---------- new cards ---------- */
/* Which extra decks feed new cards today, and how many each. Extras share at most ~30% of the quota. */
function extraPlan(settings, dayN, phase) {
  const on = (k, autoOn) => settings.decks[k] === 'on' || (settings.decks[k] === 'auto' && autoOn);
  const plan = [];
  if (on('ff', true)) plan.push(['ff', dayN < 7 ? 3 : 2]);
  if (on('chat', dayN >= 14)) plan.push(['chat', 1]);
  if (on('akad', dayN >= 30)) plan.push(['akad', phase >= 3 ? 2 : 1]);
  if (on('abk', dayN >= 7)) plan.push(['abk', 1]);
  if (on('philo', phase >= 3)) plan.push(['philo', 1]);
  return plan;
}
/* Pick today's new cards: mined words first (the research: from Phase 2 most new cards come from reading),
   then words queued from the reader, then the extra decks, then core words in frequency order. */
function pickNew(quota, opts) {
  const { have, mineQueue = [], nextQueue = [], extras = [] } = opts;
  const out = [], taken = new Set();
  const add = id => { if (out.length < quota && !have(id) && !taken.has(id)) { out.push(id); taken.add(id); return true; } return false; };
  for (const id of mineQueue) add(id);
  for (const id of nextQueue) add(id);
  /* extras: chosen first so the budget holds, then spread among the core words (every third card) */
  let budget = Math.max(1, Math.round(quota * 0.3));
  const extra = [];
  for (const [deck, n] of extras) {
    let k = 0;
    for (const i of DECK_LIST[deck]) {
      if (k >= n || budget <= 0 || out.length + extra.length >= quota) break;
      const id = CARDS[i][0];
      if (!have(id) && !taken.has(id)) { extra.push(id); taken.add(id); k++; budget--; }
    }
  }
  const core = [];
  for (const i of DECK_LIST.core) { if (out.length + extra.length + core.length >= quota) break; const id = CARDS[i][0]; if (!have(id) && !taken.has(id)) { core.push(id); taken.add(id); } }
  while (extra.length || core.length) {
    for (let k = 0; k < 2 && core.length; k++) out.push(core.shift());
    if (extra.length) out.push(extra.shift());
  }
  return out;
}
/* The research's rule: when reviews outgrow their slot, cut new cards before reviews.
   capacity = reviews that fit the phase's flashcard minutes at your usual pace. */
function throttle(quota, load) {
  const { dueNow, dueWeek, secPer, slotMin } = load;
  const capacity = Math.max(20, slotMin * 60 / Math.max(3, secPer));
  const avg = (dueNow + dueWeek) / 8;
  if (avg > capacity) return { quota: 0, why: 'paused', capacity: Math.round(capacity) };
  if (avg > 0.8 * capacity) return { quota: Math.floor(quota / 2), why: 'halved', capacity: Math.round(capacity) };
  return { quota, why: '', capacity: Math.round(capacity) };
}

/* ---------- in-session relearning ---------- */
const GAP = 4; /* at least four other cards between repeats */
/* sess: {queue:[{id, kind}], cs:{id:{right, wrong, isNew}}}. Returns true if the card comes back this session. */
function sessionAnswer(sess, id, grade, wasNew) {
  const cs = sess.cs[id] || (sess.cs[id] = { right: 0, wrong: 0, isNew: !!wasNew });
  if (grade === 1) cs.wrong++; else cs.right++;
  const qi = sess.queue.findIndex(q => q.id === id);
  if (qi >= 0) sess.queue.splice(qi, 1);
  let back;
  if (grade === 1) back = true;                                  /* forgotten: see it again soon */
  else if (grade === 4) back = false;                            /* easy or "knew it": done */
  else if (cs.isNew) back = cs.right < 2;                        /* a new word must be recalled once more after a gap */
  else back = false;                                             /* a review or a relearned lapse: done */
  if (back) sess.queue.splice(Math.min(GAP + (grade === 1 ? 0 : 2), sess.queue.length), 0, { id, kind: 'again' });
  return back;
}
/* Good after a long hesitation counts as Hard: still recalled, but with effort. */
function gradeFromTap(tap, ms, medianMs) {
  if (tap === 'again') return 1;
  if (tap === 'easy') return 4;
  const slow = Math.max(15000, 3 * (medianMs || 6000));
  return ms > slow ? 2 : 3;
}

/* ---------- drills: Leitner boxes ---------- */
const BOX_DAYS = [0, 1, 3, 7, 16, 35];
function drillPick(items, state, today, n, unlocked, rnd = Math.random) {
  const open = items.filter(it => it.u == null || it.u <= unlocked);
  const seen = open.filter(it => state[it.id]), unseen = open.filter(it => !state[it.id]);
  const due = seen.filter(it => state[it.id][1] <= today).sort((a, b) => state[a.id][0] - state[b.id][0] || state[a.id][1] - state[b.id][1]);
  const fresh = unseen.slice().sort((a, b) => (a.u || 0) - (b.u || 0));
  const freshMix = shuffle(fresh.slice(0, Math.max(n * 2, 8)), rnd);
  const ahead = seen.filter(it => state[it.id][1] > today).sort((a, b) => state[a.id][0] - state[b.id][0]);
  const out = [];
  for (const pool of [due, freshMix, ahead]) for (const it of pool) { if (out.length >= n) break; if (!out.includes(it)) out.push(it); }
  return shuffle(out, rnd);
}
function drillMark(state, id, correct, today) {
  const st = state[id] || [0, today, 0, 0, today];
  let box = st[0];
  if (!state[id]) box = correct ? 2 : 1;
  else box = correct ? Math.min(5, box + 1) : 1;
  state[id] = [box, today + BOX_DAYS[box], st[2] + (correct ? 1 : 0), st[3] + (correct ? 0 : 1), today];
  return state[id];
}
function drillMastery(items, state, unlocked) {
  const open = items.filter(it => it.u == null || it.u <= unlocked);
  if (!open.length) return 0;
  return open.filter(it => state[it.id] && state[it.id][0] >= 3).length / open.length;
}

/* ---------- habit ---------- */
/* A day counts when you studied at least 10 minutes or cleared your reviews. One missed day between
   active days doesn't break the streak (Lally: missing a single day did not derail habit formation). */
function streakInfo(activeDays, today) {
  const set = new Set(activeDays);
  let d = set.has(today) ? today : today - 1, n = 0, forgiven = 0;
  if (!set.has(d)) { if (set.has(d - 1)) { forgiven = 1; d = d - 1; } else return { streak: 0, forgiven: 0, alive: false }; }
  while (true) {
    if (set.has(d)) { n++; d--; continue; }
    if (set.has(d - 1)) { forgiven++; d--; continue; }
    break;
  }
  return { streak: n, forgiven, alive: true };
}

/* ---------- vocabulary stats ---------- */
function vocabStats(states, now) {
  let started = 0, young = 0, mature = 0, known = 0, covPpm = 0;
  for (const c of states) {
    if (c.state !== 'review' || c.susp) continue;
    started++;
    if (c.s >= 21) mature++; else young++;
    const r = rNow(c, now);
    if (r >= 0.85) {
      known++;
      const i = CARD_IX[c.id];
      if (i != null) covPpm += CARDS[i][11];
    }
  }
  return { started, young, mature, known, coverage: covPpm / 1e6 };
}

/* ---------- reader ---------- */
const SEP_PREFIXES = new Set(['ab', 'an', 'auf', 'aus', 'bei', 'ein', 'fest', 'her', 'heraus', 'hin', 'hinaus', 'hinweg', 'los', 'mit', 'nach', 'teil', 'vor', 'vorbei', 'weg', 'weiter', 'zu', 'zurück', 'zusammen', 'dar', 'durch', 'statt', 'hervor', 'um']);
function tokenize(text) {
  const out = [], re = /([A-Za-zÄÖÜäöüßéèàçÉ]+(?:-[A-Za-zÄÖÜäöüß]+)*)|([^A-Za-zÄÖÜäöüßéèàçÉ]+)/g;
  let m;
  while ((m = re.exec(text))) out.push(m[1] ? { w: m[1] } : { s: m[2] });
  return out;
}
const normKey = w => w.toLowerCase().replace(/ß/g, 'ss');
function lookupWord(word) {
  const k = normKey(word);
  let ix = FORMS[k];
  ix = ix == null ? [] : Array.isArray(ix) ? ix.slice() : [ix];
  for (const i of KEYS[k] || []) if (!ix.includes(i)) ix.push(i);
  return ix;
}
/* "Der Film fängt um acht an." – tapping fängt also offers an·fangen. */
function separableFor(tokens, at) {
  for (let j = at + 1; j < tokens.length; j++) {
    const t = tokens[j];
    if (t.s && /[.!?;:]/.test(t.s)) break;
    if (t.s && /,/.test(t.s)) break;
    if (t.w) {
      const nxt = tokens.slice(j + 1).find(x => x.w || /[.!?;:,]/.test(x.s || ''));
      const last = !nxt || !nxt.w;
      if (last && SEP_PREFIXES.has(t.w.toLowerCase())) return t.w.toLowerCase();
    }
  }
  return null;
}
function lookupInContext(tokens, at) {
  const word = tokens[at].w, base = lookupWord(word);
  const pre = separableFor(tokens, at);
  if (!pre) return base;
  const joined = [];
  for (const i of base) {
    if (CARDS[i][3] !== 'v') continue;
    const inf = CARDS[i][2].replace(/·/g, '').toLowerCase();
    for (const j of KEYS[normKey(pre + inf)] || []) if (!joined.includes(j)) joined.push(j);
  }
  return joined.concat(base.filter(i => !joined.includes(i)));
}
/* Share of a text's words you know now (cards with recall ≥ 85%), and of words in the decks at all. */
function textCoverage(tokens, knownSet) {
  let words = 0, known = 0, inDeck = 0;
  tokens.forEach((t, i) => {
    if (!t.w || /^[A-ZÄÖÜ]{2,}$/.test(t.w)) return;
    words++;
    const ix = lookupWord(t.w);
    if (ix.length) inDeck++;
    if (ix.some(j => knownSet.has(CARDS[j][0]))) known++;
  });
  return { words, known: words ? known / words : 0, inDeck: words ? inDeck / words : 0 };
}

/* ---------- typed answers (texting drills) ---------- */
const SPANISH = new Set(['y', 'pero', 'que', 'muy', 'porque', 'tambien', 'cuando', 'donde', 'entonces', 'con', 'para', 'si']);
function checkTyped(input, answers) {
  const n = norm(input);
  if (!n) return { ok: false, kind: 'empty' };
  const toks = s => norm(s).replace(/'/g, ' ').split(' ').filter(Boolean);
  const it = toks(input);
  const spanish = it.filter(t => SPANISH.has(t));
  let best = null;
  for (const a of answers) {
    const na = norm(a);
    if (na === n || na.replace(/'/g, '') === n.replace(/'/g, '')) return { ok: true, kind: 'exact', answer: a };
    const d = lev(na, n);
    if (d <= Math.max(1, Math.floor(na.length / 15))) return { ok: true, kind: 'typo', answer: a }; /* a swapped pair of letters is two edits */
    const at = toks(a);
    const same = at.length === it.length && at.slice().sort().join(' ') === it.slice().sort().join(' ');
    if (same) { best = { ok: false, kind: 'order', answer: a }; continue; }
    if (!best || d < best.d) best = { ok: false, kind: 'other', answer: a, d };
  }
  if (spanish.length) return { ok: false, kind: 'spanish', answer: best.answer, words: spanish };
  return best;
}
