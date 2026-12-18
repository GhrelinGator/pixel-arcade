/* Lesesaal: a glossed reader. Tap a word for its card or gloss; turn unknown words into your own cards. */
'use strict';

const userTexts = () => kvGet('texts', []);
const findText = id => TEXTS.find(t => t.id === id) || userTexts().find(t => t.id === id);
function covLabel(c) {
  if (c >= 0.98) return 'extensive: read it fast';
  if (c >= 0.95) return 'near the 95% line';
  if (c >= 0.85) return 'intensive: read closely';
  return 'hard: lean on glosses and the English';
}
function viewLesesaal() {
  const ks = knownSet();
  const row = t => {
    const c = textCoverage(tokenize(t.de), ks);
    return `<a class="trow" href="#/lesen/${esc(t.id)}"><div class="grow"><b>${esc(t.title)}</b><div class="small muted">${esc(t.source || 'Your text')}</div></div>
      <div class="right"><span class="tag">${esc(t.level || '—')}</span><div class="small mono">${pct(c.known)} known</div></div></a>`;
  };
  const mineT = userTexts();
  app().innerHTML = `${topBar('Lesesaal', 'Glossed reading: tap any word')}
    <p class="small muted">Glossed reading nearly doubles how many new words stick (45% vs 27% right away; Yanagisawa et al. 2020), and glosses in your own language work best. The percentage is how many words of each text you can recall right now.</p>
    <div class="tlist">${TEXTS.map(row).join('')}</div>
    <h3>Your texts</h3>
    ${mineT.length ? `<div class="tlist">${mineT.map(row).join('')}</div>` : '<p class="small muted">Paste anything: a nachrichtenleicht story, a page of Kafka, a paragraph of Das Kapital.</p>'}
    <div class="card stack"><label class="field">Title<input id="pt" placeholder="e.g. nachrichtenleicht, 18 December"></label>
      <label class="field">German text<textarea id="pd" rows="6" placeholder="Paste German text here"></textarea></label>
      <div class="row end"><button class="btn primary" id="psave">Add to the Lesesaal</button></div>
      <p class="small muted">Sources: <a href="${LINKS.nachrichtenleicht[1]}" target="_blank" rel="noopener">nachrichtenleicht</a> · <a href="${LINKS.gutenberg[1]}" target="_blank" rel="noopener">Projekt Gutenberg</a> · <a href="${LINKS.dta[1]}" target="_blank" rel="noopener">Deutsches Textarchiv</a> · <a href="${LINKS.marxists[1]}" target="_blank" rel="noopener">marxists.org</a></p></div>`;
  $('#psave').onclick = () => {
    const de = $('#pd').value.trim(); if (de.length < 20) return toast('Paste a bit more text first.');
    const t = { id: 'u' + Date.now().toString(36), title: $('#pt').value.trim() || de.slice(0, 40) + '…', de, level: '', source: 'Your text', gloss: {} };
    kvSet('texts', mineT.concat([t])); go('#/lesen/' + t.id);
  };
}
ROUTES.lesesaal = viewLesesaal;

let RD = null;
function viewRead(id) {
  const t = findText(id); if (!t) return go('#/lesesaal');
  const toks = tokenize(t.de), ks = knownSet(), c = textCoverage(toks, ks);
  const act = c.known >= 0.95 ? 'extensive' : 'intensive';
  RD = { t, toks, act, opened: now(), taps: 0 };
  const gl = t.gloss || {};
  const cls = tok => {
    const ix = lookupWord(tok.w);
    if (!ix.length) return gl[tok.w] || gl[tok.w.toLowerCase()] ? 'g' : 'x';
    if (ix.some(j => ks.has(CARDS[j][0]))) return 'k';
    if (ix.some(j => MEM.cards[CARDS[j][0]])) return 'l';
    return 'n';
  };
  const body = toks.map((tok, i) => tok.w ? `<span class="w ${cls(tok)}" data-i="${i}">${esc(tok.w)}</span>` : esc(tok.s).replace(/\n/g, '<br>')).join('');
  const userT = !TEXTS.includes(t);
  app().innerHTML = `${topBar(t.title, esc(t.source || ''), '#/lesesaal')}
    <div class="covline small"><span><b>${pct(c.known)}</b> of the words known · ${esc(covLabel(c.known))}</span>
      <label class="toggle"><input type="checkbox" id="hl" checked> Marks</label></div>
    <article class="reading hl" id="rd">${body}</article>
    ${t.en ? `<details class="card small" id="en"><summary>English (read it beside the German, as the plan suggests for hard texts)</summary><p>${esc(t.en).replace(/\n/g, '<br>')}</p></details>` : ''}
    <div class="row"><button class="btn primary" id="done">Done reading</button>${userT ? '<button class="btn ghost" id="del">Delete text</button>' : ''}</div>
    <p class="small muted">Gold dots: in your decks, not started. Teal dots: glossed for this text only. Shaded: you're learning it. Plain: you know it, or it's not in the decks. Tap any word.</p>`;
  $('#hl').onchange = e => $('#rd').classList.toggle('hl', e.target.checked);
  $('#rd').onclick = e => { const w = e.target.closest('.w'); if (w) readerSheet(+w.dataset.i); };
  $('#done').onclick = () => {
    const before = dayStats().sec[act];
    stopClock(1800);
    const added = Math.round((dayStats().sec[act] - before) / 60);
    toast(added ? `Logged ${added} min of ${ACTS[act].label.toLowerCase()}.` : 'Logged (under a minute).'); go('#/lesesaal');
  };
  const del = $('#del'); if (del) del.onclick = () => confirmSheet('Delete this text from the Lesesaal?', 'Delete', () => { kvSet('texts', userTexts().filter(x => x.id !== t.id)); go('#/lesesaal'); });
  tick(act, 600);
}
ROUTES.lesen = viewRead;

function sentenceAround(toks, i) {
  let a = i, b = i;
  while (a > 0 && !(toks[a - 1].s && /[.!?\n]/.test(toks[a - 1].s))) a--;
  while (b < toks.length - 1 && !(toks[b].s && /[.!?\n]/.test(toks[b].s))) b++;
  return toks.slice(a, b + 1).map(t => t.w || t.s).join('').replace(/\s+/g, ' ').trim();
}
function readerSheet(i) {
  const { t, toks } = RD, word = toks[i].w;
  tick(RD.act, 600); RD.taps++;
  const ix = lookupInContext(toks, i).slice(0, 3);
  const g = t.gloss && (t.gloss[word] || t.gloss[word.toLowerCase()] || t.gloss[word[0].toUpperCase() + word.slice(1)]);
  const sentence = sentenceAround(toks, i);
  const nx = kvGet('next', []);
  const cards = ix.map(j => {
    const info = cardInfo(CARDS[j][0]), c = MEM.cards[info.id], f = frontText(info);
    const status = !c ? (nx.includes(info.id) ? 'queued for your next new cards' : 'not started') : c.susp ? 'retired' : rNow(c, now()) >= 0.85 ? 'you know it' : 'you\'re learning it';
    return `<div class="gl"><div><b>${f.art ? `<span class="art g-${esc(info.g.replace('/', ''))}">${esc(f.art)}</span> ` : ''}${esc(f.word)}</b> <span class="muted small">${esc(DECKS[info.deck].name)}${info.rank ? ' · #' + info.rank : ''}</span></div>
      <div>${esc(info.en)}${info.pos === 'n' && info.pl && info.pl !== '–' ? ` <span class="muted small">(Pl. ${esc(info.pl)})</span>` : ''}</div>
      ${info.note ? `<div class="small muted">${esc(info.note)}</div>` : ''}
      <div class="row between small"><span class="muted">${status}</span>${!c && !nx.includes(info.id) ? `<button class="btn sm" data-next="${esc(info.id)}">Learn this next</button>` : ''}</div></div>`;
  }).join('');
  const sh = openSheet(`<div class="lbl">Tapped</div><h2 class="de">${esc(word)}</h2>
    ${g ? `<div class="gloss">${esc(g)}</div>` : ''}
    ${cards || (g ? '' : '<p class="muted">Not in the decks.</p>')}
    <p class="small quote">${esc(sentence)}</p>
    <div class="row">${!ix.length || g ? `<button class="btn" id="mk">Make a card</button>` : ''}
      ${DICTS.map(([n, u]) => `<a class="btn sm ghost" href="${u(word)}" target="_blank" rel="noopener">${n}</a>`).join('')}</div>`);
  sh.querySelectorAll('[data-next]').forEach(b => b.onclick = () => { kvSet('next', kvGet('next', []).concat([b.dataset.next]).slice(-100)); b.replaceWith(Object.assign(document.createElement('span'), { className: 'tag', textContent: 'queued' })); toast('It will come up among your next new cards.'); });
  const mk = sh.querySelector('#mk');
  if (mk) mk.onclick = () => { closeSheet(); stopClock(600); viewAddCard({ w: word, en: g || '', ex: sentence, src: t.title, back: '#/lesen/' + t.id }); };
}
