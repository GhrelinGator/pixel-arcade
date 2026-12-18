/* Werkstatt: six drill stations for German's reading hurdles, spaced with Leitner boxes. */
'use strict';

for (const [k, arr] of Object.entries(DRILLS)) for (const it of arr) it.ty = k;
const ROUNDN = 8;
let DR = null;

function viewWerkstatt() {
  const u = currentUnit(), ul = unlockedUnit();
  app().innerHTML = `${topBar('Werkstatt', 'Reading-grammar drills, ranked by how much each hurdle blocks you')}
    ${S.usesCourse ? `<div class="card"><div class="row between"><div><span class="lbl">Martin & Ng course</span><b>${u ? `Unit ${u}: ${esc(UNITS[u - 1])}` : 'All 16 units done'}</b>
      <div class="small muted">Drills unlock with your units (up to Unit ${ul} now). The course teaches; the drills make it automatic.</div></div>
      ${u ? `<button class="btn sm" id="unitdone">Unit ${u} done</button>` : ''}</div>
      <div class="small"><a href="${LINKS.martinng[1]}" target="_blank" rel="noopener">Open the course</a> · <a href="#/plan">All units</a></div></div>` : ''}
    <div class="stations">${STATIONS.map(st => {
      const d = stationDue(st.key), m = drillMastery(stationItems(st.key), kvGet('drill:' + st.key, {}), ul), lvl = Math.round(m * 5);
      const locked = !d.open;
      return `<a class="station ${locked ? 'locked' : ''}" href="#/${locked ? 'werkstatt' : 'station/' + st.key}" data-k="${st.key}">
        <span class="gem" style="--gem:${st.gem};opacity:${lvl ? .45 + .11 * lvl : .25}"></span>
        <div class="grow"><b>${esc(st.name)}</b> <span class="muted small">${esc(st.en)}</span>
          <div class="small">${esc(st.what)}</div>
          <div class="small muted">${locked ? 'Unlocks with Unit 9 (passive voice)' : `${d.due ? `<b class="due">${d.due} due</b> · ` : ''}${d.fresh} new · ${esc(st.when)}`}</div></div>
        <span class="lvl mono">${'◆'.repeat(lvl)}${'◇'.repeat(5 - lvl)}</span></a>`;
    }).join('')}</div>
    ${S.usesCourse ? `<p class="small muted">Not following the course? <button class="btn ghost sm" id="unlockall">Unlock every drill</button></p>` : ''}`;
  const ud = $('#unitdone'); if (ud) ud.onclick = () => { S.unitsDone = Array.from(new Set(S.unitsDone.concat([u]))); saveSettings(); toast(`Unit ${u} done.`); viewWerkstatt(); };
  const ua = $('#unlockall'); if (ua) ua.onclick = () => { S.usesCourse = false; saveSettings(); viewWerkstatt(); };
  $$('.station.locked').forEach(a => a.onclick = e => { e.preventDefault(); toast('Mark Martin & Ng units done as you go (up to Unit 8), or unlock every drill below.'); });
}
ROUTES.werkstatt = viewWerkstatt;

/* station page: what it trains and why, then a round */
function viewStation(key) {
  const st = STATIONS.find(s => s.key === key); if (!st) return go('#/werkstatt');
  const d = stationDue(key), state = kvGet('drill:' + key, {});
  const seen = Object.values(state), right = seen.reduce((a, s) => a + s[2], 0), wrong = seen.reduce((a, s) => a + s[3], 0);
  const why = {
    verbs: 'Main clauses put the conjugated verb second and send participles, infinitives and separable prefixes to the end. Subordinate clauses put the conjugated verb last. So read by finding the verb in slot two, then jumping to the clause end.',
    case: 'Because an object can open a clause ("Den Hund sieht der Mann"), position misleads. The article\'s case ending tells you who did what. You need to read gender and case, not produce them.',
    ff: 'False friends cause silent misreadings in news and scholarship. Several of the worst are Latinate words your Spanish already reads correctly, so Spanish is your tie-breaker.',
    shift: 'English and German share about 60% of basic vocabulary, hidden behind regular sound changes. Treat the rules as guesses and confirm them from context. Consciously applying them predicted cognate success better than English proficiency did (Woll 2016).',
    akad: 'Scholarly prose stacks passives and their substitutes, long participial insertions and both subjunctives. For an extended adjective, bracket everything between the article and its noun, translate the pair first, then reattach the rest.',
    chat: 'Texting is a production skill that input alone under-trains. Weak second languages leak into early output, so check four things before you send: subject present, verb second, verb last after dass or weil, no stray Spanish.',
  }[key];
  const errs = kvGet('texterr', {}), top = Object.entries(errs).filter(([k]) => CHECK_NAMES[k]).sort((a, b) => b[1] - a[1])[0];
  app().innerHTML = `${topBar(st.name, st.en, '#/werkstatt')}
    <div class="card"><p>${esc(why)}</p>
      <p class="small muted">${d.open} items open · ${d.due} due · ${d.fresh} new · ${right + wrong ? pct(right / (right + wrong)) + ' first-try accuracy' : 'not tried yet'}</p>
      <button class="btn primary block big" id="go">Start a round of ${Math.min(ROUNDN, d.open)}</button></div>
    ${key === 'shift' ? `<div class="card"><h3>The rules</h3>${Object.entries(SHIFT_RULES).map(([k, t]) => `<div class="small">${esc(t)}</div>`).join('')}<p class="small muted">Consonants after s, f or ch stay put: stone/Stein, night/Nacht.</p></div>` : ''}
    ${key === 'chat' ? chatExtrasHTML(top) : ''}`;
  $('#go').onclick = () => startDrill(key);
  if (key === 'chat') bindChatExtras();
}
ROUTES.station = viewStation;
ROUTES.drill = key => { if (DR && DR.key === key && DR.i < DR.items.length) return drawDrill(); viewStation(key); };

function startDrill(key) {
  const st = kvGet('drill:' + key, {});
  const items = drillPick(stationItems(key), st, today(), ROUNDN, unlockedUnit());
  if (!items.length) return toast('Nothing open here yet.');
  DR = { key, items, i: 0, right: 0, act: STATIONS.find(s => s.key === key).act };
  if (location.hash !== '#/drill/' + key) location.hash = '#/drill/' + key; else drawDrill();
}
function drillShell(inner, prompt) {
  const it = DR.items[DR.i];
  return `${topBar(STATIONS.find(s => s.key === DR.key).name, `${DR.i + 1} of ${DR.items.length} · ${DR.right} right`, '#/station/' + DR.key)}
    <div class="progress"><i style="width:${DR.i / DR.items.length * 100}%"></i></div>
    ${prompt ? `<p class="prompt-line" id="prompt">${prompt}</p>` : ''}
    <div class="drill" id="drill">${inner}</div><div id="fb"></div>`;
}
function drawDrill() {
  if (!DR) return go('#/werkstatt');
  if (DR.i >= DR.items.length) return drillDone();
  const it = DR.items[DR.i];
  DR.mist = 0; DR.done = false; DR.strict = false;
  tick(DR.act, 90);
  ({ verbs: runVerbs, case: runChoice, ff: runFF, shift: runShift, bracket: runBracket, mc: runChoice, particle: runChoice, precheck: runPrecheck, compose: runCompose })[it.ty](it);
}
function finishItem(correct, fbHTML) {
  if (DR.done) return; DR.done = true;
  if (DR.strict && DR.mist) correct = false;
  const it = DR.items[DR.i], state = kvGet('drill:' + DR.key, {});
  drillMark(state, it.id, correct, today()); kvSet('drill:' + DR.key, state);
  if (correct) DR.right++;
  const st = dayStats(); st.drillItems++; if (correct) st.drillRight++; saveDay(st);
  tick(DR.act, 90);
  $('#fb').innerHTML = `<div class="feedback ${correct ? 'ok' : 'no'}"><b>${correct ? pick(['Richtig!', 'Genau!', 'Stimmt!', 'Sehr gut!']) : pick(['Nicht ganz.', 'Fast.', 'Knapp daneben.'])}</b>${fbHTML || ''}</div>
    <button class="btn primary block big" id="next">Weiter <span class="kbd">enter</span></button>`;
  $('#next').onclick = () => { DR.i++; drawDrill(); };
  $('#next').focus({ preventScroll: true });
  $('#fb').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
const pick = a => a[Math.floor(Math.random() * a.length)];
/* run fn after a beat, but only if the same item is still on screen */
function later(fn, ms = 700) { const cur = DR && DR.items[DR.i]; setTimeout(() => { if (DR && DR.items[DR.i] === cur && !DR.done) fn(); }, ms); }
function drillDone() {
  const st = STATIONS.find(s => s.key === DR.key), m = drillMastery(stationItems(DR.key), kvGet('drill:' + DR.key, {}), unlockedUnit());
  const lvl = Math.round(m * 5);
  app().innerHTML = `${topBar(st.name, 'Round done', '#/werkstatt')}
    <div class="card center"><span class="gem big" style="--gem:${st.gem};opacity:${lvl ? .45 + .11 * lvl : .3}"></span>
      <h2>${DR.right} of ${DR.items.length} right first time</h2>
      <p class="small muted">Gem level ${lvl}/5: the share of this station's items you've got right on spaced repeats. Misses come back tomorrow; hits come back after 3, 7, 16 and 35 days.</p></div>
    <div class="row"><button class="btn primary" id="again">Another round</button><a class="btn" href="#/werkstatt">Werkstatt</a><a class="btn" href="#/">Vault</a></div>`;
  $('#again').onclick = () => startDrill(DR.key);
  markActive();
}
document.addEventListener('keydown', e => {
  if (!DR || e.key !== 'Enter' || e.target.matches('input, textarea')) return;
  const n = $('#next'); if (n) { e.preventDefault(); n.click(); }
});

/* ---------- multiple choice (case, Akademie, particles) ---------- */
function choiceButtons(opts) { return `<div class="opts">${opts.map((o, i) => `<button class="opt" data-i="${i}">${esc(o)}</button>`).join('')}</div>`; }
function bindChoice(opts, correctIx, fb) {
  $$('.opt').forEach(b => b.onclick = () => {
    if (DR.done) return;
    const i = +b.dataset.i;
    $$('.opt').forEach(x => { x.disabled = true; if (+x.dataset.i === correctIx) x.classList.add('right'); });
    if (i !== correctIx) b.classList.add('wrong');
    finishItem(i === correctIx, fb);
  });
}
function runChoice(it) {
  const opts = shuffle([it.a, it.b].concat(it.c ? [it.c] : []));
  let sentence = esc(it.s);
  if (it.ty === 'particle') sentence = sentence.replace(new RegExp(`\\b(${it.p.split(' ').map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'g'), '<mark>$1</mark>');
  const topic = it.ty === 'mc' ? { passiv: 'Passive and its substitutes', konj: 'Konjunktiv', da: 'da-words' }[it.topic] : it.ty === 'case' ? 'Read the case, not the position' : 'Modal particle';
  app().innerHTML = drillShell(`<div class="topic lbl">${esc(topic)}</div><div class="sentence ${it.ty === 'particle' ? 'bubble' : ''}">${sentence}</div><p class="q">${esc(it.q)}</p>${choiceButtons(opts)}`);
  bindChoice(opts, opts.indexOf(it.a), it.why ? `<p>${esc(it.why)}</p>` : '');
}

/* ---------- Verb-Jagd ---------- */
function tokHTML(t, cls = 'tok') { return `<div class="toks">${t.map(([w], i) => `<button class="${cls}" data-i="${i}">${esc(w)}</button>`).join(' ')}</div>`; }
function runVerbs(it) {
  const roles = it.t.map(x => x[1]);
  const hasEnd = roles.includes('e'), sub = roles.indexOf('s'), conj = roles.indexOf('c');
  const steps = ['fin', 'end'].concat(sub >= 0 ? ['sub'] : []);
  let step = 0, endHit = new Set(), stepMist = 0, busy = false;
  const prompts = {
    fin: 'Tap the <b>conjugated verb</b> of the main clause.',
    end: 'Jump to the end of that clause: tap what <b>completes the verb</b>, or say there is nothing.',
    sub: conj >= 0 ? `This clause opens with <b>“${esc(it.t[conj][0])}”</b>. Tap <b>its</b> conjugated verb.` : 'Tap the conjugated verb of the <b>reported</b> clause.',
  };
  app().innerHTML = drillShell(`${tokHTML(it.t)}<div id="nothing"></div>`, prompts.fin);
  const setPrompt = () => { $('#prompt').innerHTML = prompts[steps[step]]; $('#nothing').innerHTML = steps[step] === 'end' ? '<button class="btn sm" id="none">Nothing at the end</button>' : ''; const n = $('#none'); if (n) n.onclick = () => tap(-1); };
  const mark = (i, cls) => { const b = $(`.tok[data-i="${i}"]`); if (b) b.classList.add(cls); };
  const advance = () => { step++; stepMist = 0; if (step >= steps.length) return finish(); setPrompt(); };
  const showStep = () => { const s = steps[step]; if (s === 'fin') mark(roles.indexOf('f'), 'reveal'); if (s === 'end') roles.forEach((r, i) => { if (r === 'e') mark(i, 'reveal'); }); if (s === 'sub') mark(sub, 'reveal'); };
  function tap(i) {
    if (DR.done || busy) return;
    const s = steps[step], r = i >= 0 ? roles[i] : 'none';
    let ok = false;
    if (s === 'fin') ok = r === 'f';
    else if (s === 'end') ok = hasEnd ? r === 'e' : i === -1;
    else ok = r === 's';
    if (ok) {
      if (i >= 0) mark(i, 'hit');
      if (s === 'end' && hasEnd) { endHit.add(i); if (endHit.size < roles.filter(x => x === 'e').length) return; }
      return advance();
    }
    DR.mist++; stepMist++;
    if (i >= 0) { const b = $(`.tok[data-i="${i}"]`); b.classList.add('miss'); setTimeout(() => b.classList.remove('miss'), 500); }
    if (stepMist >= 2) { busy = true; showStep(); later(() => { busy = false; advance(); }); }
  }
  function finish() {
    $$('.tok').forEach((b, i) => { b.disabled = true; const r = roles[i]; b.classList.add(r === 'f' || r === 'e' ? 'v-main' : r === 's' || r === 'p' || r === 'c' ? 'v-sub' : 'v-none'); });
    $('#nothing').innerHTML = '';
    finishItem(DR.mist === 0, `<p class="en">${esc(it.en)}</p>${it.hint ? `<p class="small">${esc(it.hint)}</p>` : ''}<p class="small muted"><span class="sw v-main"></span> main-clause verb bracket · <span class="sw v-sub"></span> subordinate clause</p>`);
  }
  $$('.tok').forEach(b => b.onclick = () => tap(+b.dataset.i));
  setPrompt();
}

/* ---------- Falsche Freunde ---------- */
function runFF(it) {
  const others = DRILLS.ff.filter(x => x.id !== it.id && x.a !== it.a);
  const decoy = others[Math.floor(Math.random() * others.length)].a;
  const opts = shuffle([it.a, it.b, decoy]);
  const stem = it.w.slice(0, Math.max(4, it.w.length - 3)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const s = esc(it.s).replace(new RegExp(`(${stem}[\\wäöüß]*)`, 'i'), '<mark>$1</mark>');
  app().innerHTML = drillShell(`<div class="sentence">${s}</div><p class="q">What does <b>${esc(it.w)}</b> mean here?</p>${choiceButtons(opts)}`);
  bindChoice(opts, opts.indexOf(it.a), `<p>Not “${esc(it.b)}”. ${esc(it.note)}</p>`);
}

/* ---------- Lautverschiebung ---------- */
function runShift(it) {
  const pool = DRILLS.shift.filter(x => x.r !== it.r && x.en !== it.en);
  const decoys = shuffle(pool).slice(0, 3).map(x => x.en.replace(/ \(.*\)$/, ''));
  const opts = shuffle([it.en].concat(decoys));
  app().innerHTML = drillShell(`<div class="bigword">${esc(it.de)}</div><p class="q">Which English word is it related to?</p>${choiceButtons(opts)}
    <button class="btn ghost sm" id="hint">Show the rule</button><div id="hintbox" class="small muted"></div>`, 'Apply the sound shift backwards.');
  $('#hint').onclick = () => { $('#hintbox').textContent = SHIFT_RULES[it.r]; $('#hint').remove(); };
  bindChoice(opts, opts.indexOf(it.en), `<p><b>${esc(it.de)}</b> ↔ <b>${esc(it.en)}</b>: ${esc(SHIFT_RULES[it.r])}.</p>${it.mean ? `<p>But the meaning drifted: today <b>${esc(it.de)}</b> means <b>${esc(it.mean)}</b>. The rule finds the relative; context confirms the meaning.</p>` : ''}`);
}

/* ---------- Akademie: extended adjectives ---------- */
function runBracket(it) {
  const roles = it.t.map(x => x[1]), ai = roles.indexOf('a'), ni = roles.indexOf('n');
  let step = 0, stepMist = 0, busy = false;
  app().innerHTML = drillShell(`<div class="topic lbl">Extended adjective</div>${tokHTML(it.t)}<div id="trans"></div>`, 'Find the <b>article</b> that opens the bracket.');
  const mark = (i, c) => $(`.tok[data-i="${i}"]`).classList.add(c);
  const next = () => {
    step++; stepMist = 0;
    if (step === 1) { $('#prompt').innerHTML = 'Now skip everything in between: tap the <b>noun</b> that article belongs to.'; return; }
    $$('.tok').forEach((b, i) => { b.disabled = true; if (i > ai && i < ni) b.classList.add('v-sub'); });
    mark(ai, 'v-main'); mark(ni, 'v-main');
    $('#prompt').innerHTML = 'Translate the pair first, then reattach the middle:';
    const opts = shuffle([it.a, it.b, it.c]);
    $('#trans').innerHTML = choiceButtons(opts);
    bindChoice(opts, opts.indexOf(it.a), `<p>${esc(it.t[ai][0])} … ${esc(it.t[ni][0])} first, then the middle as a phrase after it.</p>`);
  };
  $$('.tok').forEach(b => b.onclick = () => {
    if (step > 1 || busy) return;
    const i = +b.dataset.i, want = step === 0 ? ai : ni;
    if (i === want) { mark(i, 'hit'); return next(); }
    DR.mist++; stepMist++; b.classList.add('miss'); setTimeout(() => b.classList.remove('miss'), 500);
    if (stepMist >= 2) { busy = true; mark(want, 'reveal'); later(() => { busy = false; next(); }); }
  });
  DR.strict = true; /* a miss on the bracket steps counts against the item even if the translation is right */
}

/* ---------- Chat: the four checks, typed replies ---------- */
function bump(k) { const e = kvGet('texterr', {}); e[k] = (e[k] || 0) + 1; kvSet('texterr', e); }
function runPrecheck(it) {
  const keys = ['v2', 'end', 'subj', 'es'];
  app().innerHTML = drillShell(`<div class="chat"><div class="bubble me">${esc(it.s)}</div></div><p class="q">Before you send: which check fails?</p>${choiceButtons(keys.map(k => CHECK_NAMES[k]))}<div id="fix"></div>`, 'Your draft:');
  $$('.opt').forEach(b => b.onclick = () => {
    const i = +b.dataset.i, ok = keys[i] === it.k;
    $$('.opt').forEach(x => { x.disabled = true; if (keys[+x.dataset.i] === it.k) x.classList.add('right'); });
    if (!ok) { b.classList.add('wrong'); DR.mist++; }
    $('#fix').innerHTML = `<label class="field">Now fix it<input id="fixin" value="${esc(it.s)}" autocomplete="off" autocapitalize="sentences" spellcheck="false"></label><button class="btn primary" id="fixgo">Check</button>`;
    const inp = $('#fixin'); inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
    const go2 = () => {
      const r = checkTyped(inp.value, it.fix);
      if (!r.ok) bump(it.k);
      const right = r.ok && DR.mist === 0;
      finishItem(right, `<p>${r.ok ? 'Sendable: ' : 'Model: '}<b>${esc(r.ok ? r.answer : it.fix[0])}</b></p><p class="small">${esc(it.why)}</p>${r.ok ? '' : `<button class="btn ghost sm" id="mineok">Mine is fine too</button>`}`);
      const mo = $('#mineok'); if (mo) mo.onclick = () => { const st = kvGet('drill:chat', {}); drillMark(st, it.id, true, today()); kvSet('drill:chat', st); DR.right++; mo.replaceWith(Object.assign(document.createElement('span'), { className: 'small muted', textContent: 'Counted as right.' })); };
    };
    $('#fixgo').onclick = go2; inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go2(); } };
  });
}
function runCompose(it) {
  app().innerHTML = drillShell(`<div class="chat"><div class="bubble them">${esc(it.q)}</div></div>
    <label class="field">Type it in German<input id="cin" autocomplete="off" autocapitalize="sentences" spellcheck="false" placeholder="…"></label><button class="btn primary" id="send">Send ➤</button>`, 'Write the message:');
  const inp = $('#cin'); inp.focus();
  const send = () => {
    if (!inp.value.trim()) return;
    const r = checkTyped(inp.value, it.ans);
    if (r.ok) return finishItem(true, `<p>Sendable${r.kind === 'typo' ? ' (small typo)' : ''}: <b>${esc(r.answer)}</b></p>`);
    const label = r.kind === 'order' ? `Right words, wrong order: ${CHECK_NAMES[it.k].toLowerCase()}.` : r.kind === 'spanish' ? `Stray Spanish: ${esc(r.words.join(', '))}.` : '';
    if (r.kind === 'order') bump(it.k); if (r.kind === 'spanish') bump('es');
    finishItem(false, `<p>${label} A model answer: <b>${esc(r.answer)}</b></p>${it.ans.length > 1 ? `<p class="small muted">Also fine: ${it.ans.filter(a => a !== r.answer).slice(0, 2).map(esc).join(' · ')}</p>` : ''}
      ${r.kind === 'other' ? `<p class="small">Compare yours. Did you slip on one of the four checks?</p><div class="row">${Object.entries(CHECK_NAMES).map(([k, n]) => `<button class="btn sm" data-slip="${k}">${esc(n)}</button>`).join('')}<button class="btn sm ghost" data-ok>Mine works too</button></div>` : ''}`);
    $$('[data-slip]').forEach(b => b.onclick = () => { bump(b.dataset.slip); b.parentNode.innerHTML = '<span class="small muted">Noted. Your most frequent slips shape your chat prompt.</span>'; });
    const ok = $('[data-ok]'); if (ok) ok.onclick = () => { const st = kvGet('drill:chat', {}); drillMark(st, it.id, true, today()); kvSet('drill:chat', st); DR.right++; ok.parentNode.innerHTML = '<span class="small muted">Counted as right.</span>'; };
  };
  $('#send').onclick = send; inp.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); send(); } };
}
function chatPrompt() {
  const errs = kvGet('texterr', {}), slips = Object.entries(errs).filter(([k, n]) => CHECK_NAMES[k] && n > 0).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => CHECK_NAMES[k].toLowerCase());
  return `Let's text in German for five minutes. You're a friendly German speaker my age; write short WhatsApp-style messages in Standard German (no dialect), with normal chat particles (doch, mal, halt, ja) and occasional abbreviations (lg, vllt, ka). My level: beginner-to-intermediate reader; my goal is natural texting.

After each of my messages, reply in German first. Then, on a separate line starting with "✎", give a minimal correction of my message with a one-line reason in English. Only correct real errors; don't rewrite for style.${slips.length ? ` Pay special attention to: ${slips.join('; ')}.` : ''} Also watch for: verb second, verb last after dass/weil/ob/wenn, a missing subject, and Spanish words slipping in.

Start by asking me what I'm doing this weekend.`;
}
function chatExtrasHTML(top) {
  return `<div class="card"><h3>A real chat today?</h3>
      <p class="small">Partners (<a href="${LINKS.hellotalk[1]}" target="_blank" rel="noopener">HelloTalk</a>, <a href="${LINKS.tandem[1]}" target="_blank" rel="noopener">Tandem</a>) or an AI chatbot work. Ask for minimal corrections with reasons, and settle doubts with a human (<a href="${LINKS.writestreak[1]}" target="_blank" rel="noopener">r/WriteStreakGerman</a>).</p>
      ${top ? `<p class="small">Your most frequent slip so far: <b>${esc(CHECK_NAMES[top[0]])}</b> (${top[1]}×). The prompt below asks for extra attention to it.</p>` : ''}
      <div class="row"><button class="btn" id="cprompt">Copy a chat-partner prompt</button><button class="btn" data-log="texting">+ Log chat time</button></div>
      <details class="small"><summary>Show the prompt</summary><pre class="prompt">${esc(chatPrompt())}</pre></details>
      <p class="small muted">Corrections that target a few recurring errors appear to work better than correcting everything (Kang & Han 2015; Reynolds & Kao 2022).</p></div>`;
}
function bindChatExtras() { $('#cprompt').onclick = () => copyText(chatPrompt(), 'Prompt copied. Paste it into your chatbot.'); bindLogButtons(); }
