/* Karten: today's reviews and new words, the card faces, the end-of-session summary and adding your own words. */
'use strict';

let RUN = null; /* {sess, id, info, shownAt, revealed} */

function cardFrontHTML(info, kind) {
  const deck = DECKS[info.deck] || DECKS.core;
  const tag = `<span class="tag">${kind === 'new' ? 'NEU' : kind === 'again' ? 'NOCHMAL' : 'REVIEW'}</span> <span class="muted small">${esc(deck.name)}${info.rank ? ' · #' + info.rank : ''}</span>`;
  if (info.deck === 'chat') return `<div class="face front">${tag}<div class="prompt">${esc(info.en)}</div><div class="muted small">Say it in German, as you'd text it.</div></div>`;
  const f = frontText(info);
  return `<div class="face front">${tag}<div class="word">${f.art ? `<span class="art g-${esc(info.g.replace('/', ''))}">${esc(f.art)}</span> ` : ''}${esc(f.word)}</div>
    ${info.ff ? '<div class="fftag">Falscher Freund</div>' : ''}</div>`;
}
function cardBackHTML(info) {
  if (info.deck === 'chat') {
    return `<div class="face back"><div class="answer de">${esc(info.w)}</div>
      ${info.ex ? `<div class="ex"><div class="de">${markHead(info.ex, info)}</div><div class="en">${esc(info.exen)}</div></div>` : ''}
      ${info.note ? `<div class="note">${esc(info.note)}</div>` : ''}</div>`;
  }
  const sfx = suffixHint(info);
  /* the red box already says it: drop the note's own false-friend and Spanish sentences */
  const note = info.deck === 'ff' ? '' : info.ff ? info.note.split(/\.\s+/).map(x => x.replace(/\.$/, '')).filter(x => !/^(False friend|Spanish( trap)?:)/i.test(x) && x !== info.ff.replace(/\.$/, '')).join('. ') : info.note;
  const plText = info.pos === 'n' ? (info.g === 'pl' ? 'plural only' : info.pl && info.pl !== '–' ? `Pl. <b>die ${esc(info.pl)}</b>` : 'no plural') : '';
  return `<div class="face back">
    <div class="answer">${esc(info.en)}</div>
    ${plText ? `<div class="pl">${plText}</div>` : ''}
    ${info.ex ? `<div class="ex"><div class="de">${markHead(info.ex, info)}</div><div class="en">${esc(info.exen || '')}</div></div>` : ''}
    ${info.ff ? `<div class="ffwarn"><b>Falscher Freund.</b> ${esc(info.ff)}</div>` : ''}
    ${note ? `<div class="note">${esc(note)}</div>` : ''}
    ${sfx ? `<div class="note muted">${sfx.holds ? 'Suffix rule' : 'Exception to the suffix rule'}: ${esc(sfx.text)}</div>` : ''}
    ${info.src ? `<div class="note muted">From: ${esc(info.src)}</div>` : ''}
    <div class="dicts small">${DICTS.map(([n, u]) => `<a href="${u(info.w.replace(/·/g, '').split(' / ')[0])}" target="_blank" rel="noopener">${n}</a>`).join(' · ')}</div>
  </div>`;
}

function viewCards() {
  const sess = todaySession();
  if (!sess.queue.length) return viewCardsDone();
  const q = sess.queue[0], info = cardInfo(q.id, mine());
  if (!info) { sess.queue.shift(); saveSession(sess); return viewCards(); }
  RUN = { sess, q, info, shownAt: now(), revealed: false };
  const left = sess.queue.length, rev = sess.queue.filter(x => x.kind === 'review').length;
  app().innerHTML = `${topBar('Karten', `${left} left · ${rev} reviews · ${sess.queue.filter(x => x.kind === 'new').length} new`)}
    <div class="cardwrap" id="cw">${cardFrontHTML(info, q.kind)}<div id="backslot"></div></div>
    <div class="grade" id="grade"><button class="btn primary block big" id="show">Show answer <span class="kbd">space</span></button></div>
    ${sess.deferred ? `<p class="small muted">${plural(sess.deferred, 'overdue review')} moved to tomorrow to keep today under ${S.maxReviews}.</p>` : ''}`;
  $('#show').onclick = reveal;
  tick('cards');
}
function reveal() {
  if (!RUN || RUN.revealed) return;
  RUN.revealed = true; RUN.revealMs = now() - RUN.shownAt;
  $('#backslot').innerHTML = cardBackHTML(RUN.info);
  $('#grade').innerHTML = `<div class="grade3">
    <button class="btn again" data-g="again">Nochmal<small>forgot</small></button>
    <button class="btn good primary" data-g="good">Gut<small>recalled</small></button>
    <button class="btn easy" data-g="easy">${RUN.q.kind === 'new' ? 'Kenn ich' : 'Leicht'}<small>${RUN.q.kind === 'new' ? 'knew it already' : 'instant'}</small></button></div>
    <div class="row between small"><button class="btn ghost sm" id="susp">Retire this card</button><span class="muted"><span class="kbd">1</span> <span class="kbd">2</span> <span class="kbd">3</span></span></div>`;
  $$('[data-g]').forEach(b => b.onclick = () => answer(b.dataset.g));
  $('#susp').onclick = () => confirmSheet('Retire this card? It leaves your reviews for good (you can bring it back from Wörter).', 'Retire', () => suspend(RUN.info.id));
  tick('cards');
}
function answer(tap) {
  if (!RUN || !RUN.revealed) return;
  const { sess, q, info } = RUN, t = now();
  const times = kvGet('times', []);
  const g = gradeFromTap(tap, RUN.revealMs, times.length >= 20 ? median(times) : null);
  let card = MEM.cards[info.id];
  const wasNew = !card;
  if (!card) card = newCard(info.id);
  const rBefore = card.state === 'review' ? rNow(card, t) : null;
  const ivl = schedule(card, g, t, S.retention);
  saveCard(card);
  addLog({ t, id: info.id, g, ms: RUN.revealMs, kind: q.kind, r: rBefore == null ? null : Math.round(rBefore * 100) / 100 });
  if (q.kind === 'review' && g > 1 && RUN.revealMs < 60000) { times.push(RUN.revealMs); kvSet('times', times.slice(-200)); }
  const st = dayStats();
  if (wasNew) { st.newCards++; sess.stats.newSeen++; const nx = kvGet('next', []); if (nx.includes(info.id)) kvSet('next', nx.filter(x => x !== info.id)); }
  else if (q.kind === 'review') { st.reviews++; sess.stats.reviews++; }
  if (g === 1) { st.again++; sess.stats.again++; } else if (g === 2) sess.stats.hard++; else if (g === 3) sess.stats.good++; else sess.stats.easy++;
  saveDay(st);
  sessionAnswer(sess, info.id, g, wasNew || (sess.cs[info.id] && sess.cs[info.id].isNew));
  saveSession(sess);
  tick('cards');
  markActive();
  RUN = null;
  if (ivl && g > 1 && !sess.queue.some(x => x.id === info.id)) flashCoin(g);
  viewCards();
}
function flashCoin(g) {
  const c = document.createElement('div'); c.className = 'coinfx'; c.textContent = g === 4 ? '✦' : '●';
  document.body.appendChild(c); setTimeout(() => c.remove(), 650);
}
function suspend(id) {
  const c = MEM.cards[id] || newCard(id);
  c.susp = true; if (c.state === 'new') { c.state = 'review'; c.s = 3650; c.d = 1; c.last = now(); c.due = today() + 3650; }
  saveCard(c);
  const sess = todaySession(); sess.queue = sess.queue.filter(q => q.id !== id); saveSession(sess);
  RUN = null; toast('Retired.'); viewCards();
}
function viewCardsDone() {
  const sess = todaySession(), s = sess.stats, q = quotaToday();
  const seen = s.reviews + s.newSeen, acc = s.reviews ? 1 - (s.again / Math.max(1, s.reviews + s.newSeen)) : null;
  const tomorrow = reviewStates().filter(c => c.due === today() + 1).length;
  const vs = vocabStats(reviewStates(), now());
  app().innerHTML = `${topBar('Karten', 'Done for today')}
    <div class="card center"><div class="big-num">✓</div><h2>${seen ? 'Today\'s cards are done' : 'Nothing due right now'}</h2>
      <p>${plural(s.reviews, 'review')} · ${s.newSeen} new · ${plural(s.again, 'slip')}</p>
      <p class="muted small">Tomorrow: about ${plural(tomorrow, 'review')}. You now recall ${vs.known.toLocaleString()} words (≈${pct(vs.coverage)} of running text).</p></div>
    ${q.why ? `<div class="banner">${q.why === 'crunch' ? 'Minimum day: new cards are paused.' : `Your reviews are filling this phase's ${PH().min.cards}-minute slot, so new cards were ${q.why}. The research's rule: when reviews outgrow their slot, cut new cards before reviews.`}</div>` : ''}
    <div class="card"><h3>Want more?</h3>
      <p class="small muted">Each extra new card adds roughly ten reviews over the coming weeks. Never add big batches: that's how review piles explode.</p>
      <div class="row"><button class="btn" id="more5" ${q.why === 'paused' || isCrunch() ? 'disabled' : ''}>Learn 5 more</button><a class="btn" href="#/drill/${suggestedStation()}">Do a drill</a><a class="btn" href="#/lesesaal">Read something</a></div></div>
    <a class="btn block" href="#/">Back to the vault</a>`;
  const m = $('#more5'); if (m) m.onclick = () => { const k = addMoreNew(5); toast(k ? `Added ${k} new words.` : 'No new words left in your decks.'); if (k) viewCards(); };
  markActive();
}
document.addEventListener('keydown', e => {
  if (!RUN || e.target.matches('input, textarea, select')) return;
  if (!RUN.revealed && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal(); return; }
  if (RUN.revealed) {
    if (e.key === '1') answer('again');
    else if (e.key === '2' || e.key === ' ' || e.key === 'Enter') { e.preventDefault(); answer('good'); }
    else if (e.key === '3') answer('easy');
  }
});
ROUTES.karten = viewCards;

/* ---------- your own words (sentence mining) ---------- */
function viewAddCard(prefill) {
  const p = Object.assign({ w: '', g: '', pl: '', en: '', ex: '', exen: '', note: '', src: '' }, prefill || kvGet('addDraft', {}));
  app().innerHTML = `${topBar('Make a card', 'Sentence mining: a word you met while reading', p.back || '#/woerter')}
    <div class="card stack">
      <p class="small muted">Make most cards receptive: German in front; English, the plural and your sentence on the back. Card only words that will come back. Skip transparent compounds and the long tail: 57% of word types in a corpus occur just once.</p>
      <label class="field">German word<input id="aw" value="${esc(p.w)}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="e.g. Ungeziefer"></label>
      <label class="field">For a noun: article<select id="ag"><option value="">not a noun</option>${['m', 'f', 'n', 'pl'].map(g => `<option value="${g}" ${p.g === g ? 'selected' : ''}>${ARTICLE[g]}${g === 'pl' ? ' (plural only)' : ''}</option>`).join('')}</select></label>
      <label class="field">Plural (nouns)<input id="apl" value="${esc(p.pl)}" placeholder="e.g. Ungeziefer"></label>
      <label class="field">Meaning<input id="aen" value="${esc(p.en)}" placeholder="e.g. vermin"></label>
      <label class="field">Your sentence<textarea id="aex" rows="3">${esc(p.ex)}</textarea></label>
      <label class="field">Note (optional)<input id="ano" value="${esc(p.note)}" placeholder="e.g. Kafka, Die Verwandlung"></label>
      <div class="row end"><a class="btn ghost" href="${esc(p.back || '#/woerter')}">Cancel</a><button class="btn primary" id="asave">Add to my cards</button></div>
    </div>`;
  const draft = () => ({ w: $('#aw').value.trim(), g: $('#ag').value, pl: $('#apl').value.trim(), en: $('#aen').value.trim(), ex: $('#aex').value.trim(), note: $('#ano').value.trim(), src: p.src || '' });
  $$('#app input, #app textarea, #app select').forEach(el => el.addEventListener('input', () => kvSet('addDraft', draft())));
  $('#asave').onclick = () => {
    const d = draft();
    if (!d.w || !d.en) return toast('A card needs the German word and its meaning.');
    const list = mine();
    const id = 'mine:' + Date.now().toString(36);
    list.push(Object.assign({ id, pos: d.g ? 'n' : '', created: today() }, d));
    kvSet('mine', list); kvSet('addDraft', {});
    toast('Added. It comes up first among tomorrow\'s new cards.');
    go(prefill && prefill.back ? prefill.back : '#/woerter');
  };
}
ROUTES.neu = () => viewAddCard(null);

/* ---------- Wörter: browse and search every card ---------- */
let WQ = { q: '', deck: 'all', show: 60 };
function viewWords() {
  const n = now(), m = mine();
  const status = id => { const c = MEM.cards[id]; if (!c) return ['new', 'not started']; if (c.susp) return ['susp', 'retired']; const r = rNow(c, n); return c.s >= 21 ? ['mature', 'long-term'] : r >= 0.85 ? ['known', 'learning'] : ['shaky', 'due soon']; };
  const all = CARDS.map((c, i) => ({ id: c[0], deck: c[1], w: c[2], en: c[6], g: c[4], pos: c[3], rank: c[12] })).concat(m.map(x => ({ id: x.id, deck: 'mine', w: x.w, en: x.en, g: x.g, pos: x.pos, rank: 0 })));
  const ql = norm(WQ.q);
  const list = all.filter(c => (WQ.deck === 'all' || c.deck === WQ.deck) && (!ql || norm(c.w).includes(ql) || norm(c.en).includes(ql)));
  const counts = {}; for (const c of all) { const s = status(c.id)[0]; counts[s] = (counts[s] || 0) + 1; }
  const nextQ = new Set(kvGet('next', []));
  app().innerHTML = `${topBar('Wörter', `${all.length.toLocaleString()} cards · ${(counts.mature || 0).toLocaleString()} long-term · ${((counts.known || 0) + (counts.shaky || 0)).toLocaleString()} learning`)}
    <div class="row"><input class="grow search" id="wq" placeholder="Search German or English" value="${esc(WQ.q)}" autocomplete="off"><a class="btn" href="#/neu">+ Card</a></div>
    <div class="chips">${['all', 'core', 'ff', 'akad', 'philo', 'chat', 'abk', 'mine'].map(d => `<button class="chip ${WQ.deck === d ? 'on' : ''}" data-d="${d}">${d === 'all' ? 'All' : esc(DECKS[d].name)}</button>`).join('')}</div>
    <div class="wlist">${list.slice(0, WQ.show).map(c => { const [k, label] = status(c.id); return `<button class="wrow" data-id="${esc(c.id)}"><span class="dot ${k}"></span><span class="grow"><b>${c.pos === 'n' && c.g ? `<span class="art g-${esc(c.g.replace('/', ''))}">${ARTICLE[c.g] || ''}</span> ` : ''}${esc(c.w)}</b> <span class="muted">${esc(c.en)}</span></span><span class="small muted">${c.rank ? '#' + c.rank : ''}${nextQ.has(c.id) ? ' · next' : ''} · ${label}</span></button>`; }).join('')}</div>
    ${list.length > WQ.show ? `<button class="btn block" id="wmore">Show more (${(list.length - WQ.show).toLocaleString()})</button>` : ''}`;
  const qi = $('#wq');
  qi.oninput = () => { WQ.q = qi.value; WQ.show = 60; clearTimeout(viewWords.h); viewWords.h = setTimeout(() => { viewWords(); const el = $('#wq'); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, 200); };
  $$('[data-d]').forEach(b => b.onclick = () => { WQ.deck = b.dataset.d; WQ.show = 60; viewWords(); });
  $$('.wrow').forEach(b => b.onclick = () => wordSheet(b.dataset.id));
  const mo = $('#wmore'); if (mo) mo.onclick = () => { WQ.show += 200; viewWords(); };
}
function wordSheet(id, opts = {}) {
  const info = cardInfo(id, mine()); if (!info) return;
  const c = MEM.cards[id], nx = kvGet('next', []);
  const stateText = !c ? 'Not started yet.' : c.susp ? 'Retired.' : `Next review ${c.due <= today() ? 'today' : fmtDay(c.due)} · recall now ${pct(rNow(c, now()))} · ${plural(c.lapses, 'lapse')}`;
  const sh = openSheet(`${cardFrontHTML(info, c ? 'review' : 'new')}${cardBackHTML(info)}
    <p class="small muted">${stateText}</p>
    <div class="row">${!c ? (nx.includes(id) ? '<span class="tag">Queued for your next new cards</span>' : '<button class="btn primary" data-next>Learn this next</button>') : ''}
      ${c && c.susp ? '<button class="btn" data-unsusp>Bring it back</button>' : ''}
      ${c && !c.susp ? '<button class="btn ghost" data-susp>Retire</button>' : ''}</div>`, 'cardsheet');
  const b1 = sh.querySelector('[data-next]'); if (b1) b1.onclick = () => { kvSet('next', nx.concat([id]).slice(-100)); closeSheet(); toast('It will come up among your next new cards.'); if (opts.after) opts.after(); else if (location.hash.startsWith('#/woerter')) viewWords(); };
  const b2 = sh.querySelector('[data-unsusp]'); if (b2) b2.onclick = () => { c.susp = false; c.due = today(); saveCard(c); closeSheet(); toast('Back in your reviews.'); if (location.hash.startsWith('#/woerter')) viewWords(); };
  const b3 = sh.querySelector('[data-susp]'); if (b3) b3.onclick = () => { c.susp = true; saveCard(c); closeSheet(); toast('Retired.'); if (location.hash.startsWith('#/woerter')) viewWords(); };
}
ROUTES.woerter = viewWords;
