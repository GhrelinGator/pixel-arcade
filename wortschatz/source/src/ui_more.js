/* Tagebuch (log), Fahrplan (roadmap), settings, backups, setup and about. */
'use strict';

/* ---------- Tagebuch ---------- */
function viewLog() {
  const t = today(), st = dayStats(), ph = PH();
  const days = []; for (let d = t - 83; d <= t; d++) days.push(d);
  const minsOf = d => totalMin(dayStats(d));
  const lvl = m => m <= 0 ? 0 : m < 15 ? 1 : m < 30 ? 2 : m < 60 ? 3 : 4;
  const ws = weekStart(t), week = []; for (let d = ws; d <= t; d++) week.push(dayStats(d));
  const wk = act => Math.round(week.reduce((a, s) => a + s.sec[act], 0) / 60);
  const pages = week.reduce((a, s) => a + s.pages, 0), stk = streakInfo(kvGet('activeDays', []), t);
  app().innerHTML = `${topBar('Tagebuch', 'Minutes, cards and pages: input gains take time to show, so log them')}
    <div class="card"><span class="lbl">Today</span>
      ${ACT_ORDER.map(a => `<div class="logrow"><b>${esc(ACTS[a].label)}</b><span class="mono">${Math.round(st.sec[a] / 60)}<span class="muted">/${ph.min[a]}</span> min</span><button class="btn sm" data-log="${a}">+ Log</button></div>`).join('')}
      <p class="small muted">Cards, drills and the Lesesaal log themselves. Log the course, outside reading, listening and real chats here.</p></div>
    <div class="card"><span class="lbl">This week</span>
      ${ACT_ORDER.filter(a => ph.min[a]).map(a => { const w = wk(a), goal = ph.min[a] * 7; return `<div class="goal"><div class="row between"><b>${esc(ACTS[a].label)}</b><span class="small mono">${w} / ${goal} min</span></div><div class="meter"><i style="width:${Math.min(100, w / goal * 100)}%"></i></div></div>`; }).join('')}
      <p class="small muted">${plural(pages, 'page')} logged this week.</p></div>
    <div class="card"><span class="lbl">Last 12 weeks</span>
      <div class="heat">${days.map(d => `<i class="h${lvl(minsOf(d))}${d === t ? ' now' : ''}" title="${dateOfDay(d)}: ${Math.round(minsOf(d))} min"></i>`).join('')}</div>
      <p class="small muted">Streak ${stk.streak} · ${plural(kvGet('activeDays', []).length, 'active day')}. A routine takes about 66 days to feel automatic; missing a single day doesn't derail it, but very irregular weeks do (Lally, UCL 2009).</p></div>
    <div class="card"><h3>Notes for a tutor</h3>
      <p class="small">A Markdown summary of your recent work (words you keep forgetting, drill accuracy, texting slips) to paste into an AI chat. Use AI as a chat partner and explainer, not as the final judge.</p>
      <div class="row"><button class="btn" id="tcopy">Copy</button><button class="btn" id="tdl">Download .md</button></div></div>`;
  bindLogButtons();
  $('#tcopy').onclick = () => copyText(tutorPack(), 'Copied. Paste it into your AI chat.');
  $('#tdl').onclick = () => download(`wortschatz-notes-${dateOfDay(t)}.md`, tutorPack(), 'text/markdown');
}
ROUTES.log = viewLog;
function tutorPack() {
  const n = now(), vs = vocabStats(reviewStates(), n), m = mine();
  const leeches = reviewStates().filter(c => c.lapses >= 3).sort((a, b) => b.lapses - a.lapses).slice(0, 25).map(c => cardInfo(c.id, m)).filter(Boolean);
  const errs = kvGet('texterr', {});
  const lines = [`# Wortschatz notes (${dateOfDay(today())})`, '',
    `Learning German to read serious texts (philosophy, academic, literary), follow media and text; speaking isn't a goal. Phase ${S.phase} (${PH().name}), month ${planMonth()}.`, '',
    `- Words I recall now: ${vs.known} (${vs.mature} in long-term memory); about ${pct(vs.coverage)} of running text.`,
    `- Martin & Ng units done: ${S.unitsDone.length ? S.unitsDone.sort((a, b) => a - b).join(', ') : 'none yet'}.`, '',
    '## Words I keep forgetting', ...(leeches.length ? leeches.map(i => `- ${frontText(i).art ? frontText(i).art + ' ' : ''}${i.w}: ${i.en}`) : ['- none yet']), '',
    '## Drill accuracy (first try)'];
  for (const st of STATIONS) {
    const s = Object.values(kvGet('drill:' + st.key, {})), r = s.reduce((a, x) => a + x[2], 0), w = s.reduce((a, x) => a + x[3], 0);
    if (r + w) lines.push(`- ${st.name} (${st.en}): ${pct(r / (r + w))} of ${r + w}`);
  }
  lines.push('', '## Texting slips', ...Object.entries(CHECK_NAMES).map(([k, nm]) => `- ${nm}: ${errs[k] || 0}`));
  if (m.length) lines.push('', '## Words I mined from reading', ...m.slice(-20).map(x => `- ${x.w}: ${x.en}${x.ex ? ` ("${x.ex}")` : ''}`));
  lines.push('', '## Please', '- Quiz me on the words I keep forgetting, in new sentences.', '- Explain my most frequent texting slip with three short examples, then have me write two messages that use it.', '- Keep corrections minimal and give a one-line reason for each.');
  return lines.join('\n');
}

/* ---------- Fahrplan ---------- */
function splitBar(ph) {
  const cols = { cards: '#f2c14e', grammar: '#e05a47', intensive: '#5b9df0', extensive: '#4fb0ad', listening: '#b07cf2', texting: '#5fc27a' };
  return `<div class="split">${ACT_ORDER.filter(a => ph.min[a]).map(a => `<i style="flex:${ph.min[a]};background:${cols[a]}" title="${ACTS[a].label}: ${ph.min[a]} min">${ph.min[a]}</i>`).join('')}</div>`;
}
function viewPlan() {
  const ph = PH(), next = PHASES[S.phase + 1];
  const due = planMonth() >= ph.months[1];
  app().innerHTML = `${topBar('Fahrplan', 'The two-year roadmap from your research, at about an hour a day')}
    <div class="card"><span class="lbl">Now · month ${planMonth()} of your plan</span><h2>Phase ${ph.n}: ${esc(ph.name)}</h2>
      <p>${esc(ph.focus)}</p><ul class="small">${ph.fill.map(f => `<li>${esc(f)}</li>`).join('')}</ul>
      ${splitBar(ph)}<div class="legend small">${ACT_ORDER.filter(a => ph.min[a]).map(a => `<span>${esc(ACTS[a].label)} ${ph.min[a]}</span>`).join(' · ')}</div>
      <h3>Gate</h3><p>${esc(ph.gate)}</p>
      <p class="small muted">${due ? 'By the calendar it\'s about time to try the gate.' : `The calendar suggests the gate around month ${ph.months[1]}.`} Move on when you pass the gate, not when the calendar says so: every date here is give or take a few months.</p>
      ${next ? `<button class="btn primary" id="gate">I passed the gate → Phase ${next.n}</button>` : '<p><b>Final phase.</b></p>'}</div>
    ${S.usesCourse || S.phase === 1 ? `<div class="card"><h3>Martin & Ng: one unit a week</h3><p class="small"><a href="${LINKS.martinng[1]}" target="_blank" rel="noopener">A Foundation Course in Reading German</a> (free). Pull Subjunctive I forward if you read news: it marks reported claims.</p>
      <div class="units">${UNITS.map((u, i) => `<label class="unit"><input type="checkbox" data-u="${i + 1}" ${S.unitsDone.includes(i + 1) ? 'checked' : ''}> <span class="mono">${i + 1}</span> ${esc(u)}</label>`).join('')}</div></div>` : ''}
    <div class="card"><h3>Your if-then plan</h3><p class="small muted">Tie the hour to something you already do daily. This tactic has a large research base.</p>
      <input id="ifthen" value="${esc(S.plan)}" placeholder="After [an existing daily habit], I do my reviews, then the course."><div class="row end"><button class="btn" id="saveplan">Save</button></div></div>
    <div class="card"><h3>All five phases</h3>${PHASES.slice(1).map(p => `<div class="phase ${p.n === S.phase ? 'on' : ''} ${S.gates[p.n] ? 'passed' : ''}"><div class="row between"><b>${p.n} · ${esc(p.name)}</b><span class="small muted">months ${p.months[0]}–${p.months[1]} · ~${p.hours} h total</span></div>
      ${splitBar(p)}<div class="small">${esc(p.focus)}</div><div class="small muted">Gate: ${esc(p.gate)}${S.gates[p.n] ? ` · passed ${fmtDay(S.gates[p.n])}` : ''}</div></div>`).join('')}</div>
    <div class="card"><h3>Free progress checks</h3><table class="small checks">${CHECKS.map(r => `<tr><td><b>${esc(r[0])}</b></td><td>${esc(r[1])}</td><td class="muted">${esc(r[2])}</td></tr>`).join('')}</table>
      <p class="small muted">Skip paid placement tests and every speaking section. Links: <a href="${LINKS.goethe[1]}" target="_blank" rel="noopener">Goethe-Institut</a> · <a href="${LINKS.lextale[1]}" target="_blank" rel="noopener">LexTALE</a> · <a href="${LINKS.dialang[1]}" target="_blank" rel="noopener">DIALANG</a></p></div>
    <div class="card"><h3>Free toolkit for this phase</h3>${ph.listen.concat(ph.read, ['grimm', 'writestreak', 'reactor', 'lute']).filter((k, i, a) => a.indexOf(k) === i).map(k => `<div class="res"><a href="${LINKS[k][1]}" target="_blank" rel="noopener">${esc(LINKS[k][0])}</a> <span class="small muted">${esc(LINKS[k][2])}</span></div>`).join('')}</div>`;
  const g = $('#gate'); if (g) g.onclick = () => confirmSheet(`Passed the Phase ${ph.n} gate? Wortschatz moves you to Phase ${next.n} (${esc(next.name)}) and its daily split. You can change the phase in Settings.`, 'Yes, move on', () => { S.gates[ph.n] = today(); S.phase = next.n; saveSettings(); kvSet('sess:cards', null); toast(`Phase ${next.n}: ${next.name}. The chest in your vault opened.`); viewPlan(); });
  $$('[data-u]').forEach(cb => cb.onchange = () => { const u = +cb.dataset.u; S.unitsDone = cb.checked ? Array.from(new Set(S.unitsDone.concat([u]))) : S.unitsDone.filter(x => x !== u); saveSettings(); });
  $('#saveplan').onclick = () => { S.plan = $('#ifthen').value.trim(); saveSettings(); toast('Plan saved. It shows on the vault.'); };
}
ROUTES.plan = viewPlan;

/* ---------- settings & backups ---------- */
const sel = (id, opts, cur) => `<select id="${id}">${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
function viewSettings() {
  const autoWhen = { ff: 'from day one (3 a day in week one)', chat: 'from week 3', akad: 'from month 2', abk: 'from week 2', philo: 'from Phase 3' };
  app().innerHTML = `${topBar('Settings', '')}
    <div class="card stack"><h3>Cards</h3>
      <label class="field">New words a day ${sel('snew', [5, 8, 10, 12, 15, 20].map(n => [n, n + (n === 10 ? ' (the plan\'s default)' : '')]), S.newPerDay)}</label>
      <p class="small muted">Expect about ten daily reviews per daily new card: 10 a day fits a 15-minute slot at 6–8 seconds a review and adds about 3,600 words a year.</p>
      <label class="field">Desired retention ${sel('sret', [[0.85, '85%'], [0.88, '88%'], [0.9, '90% (recommended)'], [0.92, '92%'], [0.95, '95%']], S.retention)}</label>
      <p class="small muted">Keep 90%: the Anki manual warns that workload climbs fast above 90% and becomes overwhelming above 97%.</p>
      <label class="field">Most reviews a day ${sel('smax', [100, 150, 200, 300, 500].map(n => [n, n]), S.maxReviews)}</label></div>
    <div class="card stack"><h3>Extra decks</h3><p class="small muted">Extras share at most 30% of each day's new words; the rest is core vocabulary in frequency order.</p>
      ${['ff', 'chat', 'akad', 'abk', 'philo'].map(k => `<label class="field">${esc(DECKS[k].name)} <span class="muted small">${esc(DECKS[k].en)}</span>${sel('d_' + k, [['auto', 'Auto: ' + autoWhen[k]], ['on', 'On now'], ['off', 'Off']], S.decks[k])}</label>`).join('')}</div>
    <div class="card stack"><h3>Plan</h3>
      <label class="field">Phase ${sel('sphase', PHASES.slice(1).map(p => [p.n, `${p.n} · ${p.name}`]), S.phase)}</label>
      <label class="field">Plan start date<input type="date" id="sstart" value="${dateOfDay(S.startDay)}"></label>
      <label class="toggle"><input type="checkbox" id="scourse" ${S.usesCourse ? 'checked' : ''}> I'm following Martin & Ng (drills unlock with my units)</label></div>
    <div class="card stack"><h3>Backup</h3>
      <p class="small">Everything lives in this browser. ${S.lastExportAt ? `Last backup: ${new Date(S.lastExportAt).toLocaleDateString()}.` : 'No backup yet.'} To move to another device, export here and import there.</p>
      <div class="row"><button class="btn primary" id="exp">Export backup</button><label class="btn">Import backup<input type="file" id="imp" accept="application/json,.json" hidden></label></div>
      <div class="row"><button class="btn" id="anki">Export for Anki (.txt)</button></div>
      <p class="small muted" id="persist"></p></div>
    <div class="card stack"><h3>Start over</h3><button class="btn danger" id="wipe">Erase all progress</button></div>
    <p class="small"><a href="#/about">How Wortschatz follows the research, credits and licenses</a></p>`;
  const save = () => {
    S.newPerDay = +$('#snew').value; S.retention = +$('#sret').value; S.maxReviews = +$('#smax').value;
    for (const k of ['ff', 'chat', 'akad', 'abk', 'philo']) S.decks[k] = $('#d_' + k).value;
    S.phase = +$('#sphase').value; S.usesCourse = $('#scourse').checked;
    const sd = $('#sstart').value; if (sd) S.startDay = dayOfDate(sd);
    saveSettings(); const s = kvGet('sess:cards'); if (s && s.day === today() && !s.stats.reviews && !s.stats.newSeen) kvSet('sess:cards', null);
    toast('Saved.');
  };
  $$('#app select, #app input[type=checkbox], #app input[type=date]').forEach(el => el.onchange = save);
  $('#exp').onclick = doExport;
  $('#imp').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const data = JSON.parse(await f.text()); await importAll(data); loadSettings(); toast('Backup restored.'); go('#/'); }
    catch (err) { toast(err.message || 'Could not read that file.'); }
  };
  $('#anki').onclick = ankiExport;
  $('#wipe').onclick = () => confirmSheet('Erase every card, log and setting on this device? Export a backup first if you might want it.', 'Erase', async () => { await wipeAll(); loadSettings(); go('#/'); });
  if (navigator.storage && navigator.storage.persisted) navigator.storage.persisted().then(p => { $('#persist').textContent = p ? 'This browser has promised to keep your data.' : 'This browser may clear the data of sites you don\'t visit for a while. On iPhone, add Wortschatz to your Home Screen and back up weekly.'; });
}
ROUTES.settings = viewSettings;
async function doExport() {
  const data = await exportAll();
  download(`wortschatz-backup-${dateOfDay(today())}.json`, JSON.stringify(data), 'application/json');
  S.lastExportAt = new Date().toISOString(); saveSettings();
  toast('Backup saved. Keep it somewhere other than this device.');
}
function ankiExport() {
  const m = mine(), rows = ['#separator:tab', '#html:true', '#tags column:3'];
  const ids = Object.keys(MEM.cards).concat(m.map(x => x.id)).filter((v, i, a) => a.indexOf(v) === i);
  for (const id of ids) {
    const i = cardInfo(id, m); if (!i) continue;
    const f = frontText(i), clean = s => String(s || '').replace(/[\t\n]/g, ' ');
    const front = i.deck === 'chat' ? i.en : (f.art ? f.art + ' ' : '') + i.w;
    const back = [i.deck === 'chat' ? i.w : i.en, i.pos === 'n' && i.pl && i.pl !== '–' ? 'Pl. die ' + i.pl : '', i.ex ? `<i>${i.ex}</i>` : '', i.exen, i.ff, i.note].filter(Boolean).map(clean).join('<br>');
    rows.push(`${clean(front)}\t${back}\twortschatz::${i.deck}`);
  }
  download(`wortschatz-anki-${dateOfDay(today())}.txt`, rows.join('\n'));
  toast(`Exported ${rows.length - 3} cards. In Anki: File → Import.`);
}

/* ---------- about ---------- */
function viewAbout() {
  const pts = [
    ['Flashcards daily, from day one', 'Spacing has a medium-to-large effect on second-language learning (Kim & Webb 2022). Wortschatz schedules with FSRS-6, the scheduler Anki uses, at 90% desired retention.'],
    ['About 10 new words a day, reviews first', 'Expect about ten daily reviews per daily new card. When reviews outgrow your phase\'s flashcard minutes, new cards are halved or paused, never reviews.'],
    ['Receptive cards in frequency order', 'German and its article in front; English, the plural and an example behind. Productive recall scores about 12 points lower (Yanagisawa & Webb 2022), so only the texting phrases are English → German. The core deck is ordered by a modern frequency list.'],
    ['No pictures, no mnemonics, no gender drills', 'Gloss type made no reliable difference (Yanagisawa et al. 2020); the keyword mnemonic lost to word parts (Wei 2015). Gender is a parsing cue: articles are colored and the strongest suffix rules shown, but never drilled.'],
    ['The Werkstatt follows the hurdle ranking', 'Verb position and case come first, then false friends and the sound-shift decoder, then scholarly machinery (passive substitutes, Konjunktiv I, extended adjectives), then chat register. Drill items unlock with your Martin & Ng units.'],
    ['Glossed reading and sentence mining', 'Glosses nearly double incidental pick-up, and glosses in your own language work best. From Phase 2 most new cards should come from your reading: tap a word, make a card.'],
    ['Typed output for texting', 'Production practice gives more durable production gains, and text chat works about as well as face-to-face. The chat drills check the four things Spanish speakers slip on and tally your recurring slips, since focused feedback appears stronger.'],
    ['A habit, not a sprint', 'An if-then plan, a streak that forgives a single missed day, a 66-day habit bar and a 15-minute minimum day (Lally, UCL 2009).'],
    ['Phases and gates', 'Five phases over about two years, each with the research\'s daily split and a free self-test as its gate. Move on when you pass the gate, not when the calendar says so.'],
    ['What it leaves to you', 'Volume reading, listening and real chats happen outside the app; log them. Speaking drills are skipped on purpose: typed output stands in for them.'],
  ];
  app().innerHTML = `${topBar('About Wortschatz', 'How the game follows your research')}
    ${pts.map(([h, p]) => `<div class="card"><h3>${esc(h)}</h3><p class="small">${esc(p)}</p></div>`).join('')}
    <div class="card small"><h3>Credits and licenses</h3>
      <p>Code: MIT. Decks and drills: CC BY-SA 4.0, written for Wortschatz, with frequency order from <i>wordfreq</i> (Robyn Speer; CC BY-SA 4.0) and genders and plurals checked against Wiktionary via <i>german-nouns</i> (CC BY-SA 4.0). Lemmas via <i>simplemma</i>. FSRS-6 parameters from the open-spaced-repetition project. Lesesaal classics (Grimm, Kafka, Kant, Marx, Hegel) are in the public domain; the English versions are new translations.</p>
      <p>There has been no review by a German teacher yet. If a card looks wrong, retire it and make your own.</p></div>`;
}
ROUTES.about = viewAbout;

/* ---------- setup ---------- */
function viewSetup() {
  app().innerHTML = `<header class="hub-h"><div><div class="logo">WORTSCHATZ</div><div class="sub">German for reading, media and texting</div></div></header>
    <div class="card"><h2>Willkommen</h2>
      <p>This game is the plan from your research, made playable: daily spaced cards for the 2,000 most frequent words (vocabulary is the bottleneck), drills for German's reading hurdles in the order they block you, a glossed reader, and a two-year roadmap with gates. Every word you move into long-term memory adds gold to your vault.</p></div>
    <div class="card stack">
      <label class="field">Start date of your plan<input type="date" id="ss" value="${dateOfDay(today())}"></label>
      <div class="field">Are you following Martin & Ng's free reading course?
        <label class="toggle"><input type="radio" name="course" value="yes" checked> Yes: unlock drills with my units</label>
        <label class="toggle"><input type="radio" name="course" value="no"> No: unlock everything</label></div>
      <label class="field">New words a day ${sel('sn', [5, 8, 10, 12, 15].map(n => [n, n + (n === 10 ? ' (recommended)' : '')]), 10)}</label>
      <label class="field">Your if-then plan<input id="sp" placeholder="After [an existing daily habit], I do my reviews, then the course."></label>
      <p class="small muted">On iPhone, add this page to your Home Screen (Share → Add to Home Screen). Safari can clear the storage of websites you haven't opened in a while, but not of Home Screen apps. Back up weekly either way.</p>
      <button class="btn primary block big" id="go">Open the vault</button></div>`;
  $('#go').onclick = () => {
    S.startDay = dayOfDate($('#ss').value || dateOfDay(today()));
    S.usesCourse = document.querySelector('input[name=course]:checked').value === 'yes';
    S.newPerDay = +$('#sn').value; S.plan = $('#sp').value.trim(); S.setupDone = true;
    saveSettings();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    go('#/');
  };
}
