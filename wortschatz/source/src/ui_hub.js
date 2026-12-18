/* Hub: the treasure vault, today's plan from the phase's daily split, goals and navigation. */
'use strict';

/* ---------- the vault (pixel art, 160 x 64) ---------- */
const BANDS = [[1, 500, '1–500'], [501, 1000, '–1k'], [1001, 2000, '–2k'], [2001, Infinity, '2k+']];
const HEAPS = [22, 50, 78, 104]; /* heap centers, out of 160 px */
function vaultData() {
  const n = now(), bandN = [0, 0, 0, 0], bandMature = [0, 0, 0, 0];
  const bandOf = id => {
    const i = CARD_IX[id];
    const r = i != null && CARDS[i][1] === 'core' ? CARDS[i][12] : Infinity;
    return BANDS.findIndex(([lo, hi]) => r >= lo && r <= hi);
  };
  CARDS.forEach(c => { bandN[bandOf(c[0])]++; });
  bandN[3] += mine().length;
  let young = 0;
  for (const c of reviewStates()) { if (c.s >= 21) bandMature[bandOf(c.id)]++; else young++; }
  const gems = STATIONS.map(st => drillMastery(stationItems(st.key), kvGet('drill:' + st.key, {}), unlockedUnit()));
  return { frac: bandMature.map((m, i) => bandN[i] ? m / bandN[i] : 0), mature: bandMature, young, gems, gates: Object.keys(S.gates || {}).length, n };
}
function drawVault(cv, v) {
  const g = cv.getContext('2d'), W = 160, H = 64;
  const rnd = mulberry32(528);
  const px = (x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  px(0, 0, '#2a2440', W, H);
  for (let row = 0; row < 9; row++) {                         /* stone wall */
    const y = row * 6, off = row % 2 ? 0 : 7;
    px(0, y, '#1d1930', W, 1);
    for (let x = -off; x < W; x += 14) { px(x, y, '#1d1930', 1, 6); if (rnd() < .35) px(x + 1, y + 1, '#322b4d', 12, 4); }
  }
  px(0, 54, '#171320', W, 10);                                 /* floor */
  for (let x = 0; x < W; x += 20) px(x, 54, '#221d30', 1, 10);
  px(0, 54, '#3a3152', W, 1);
  px(7, 16, '#5a3a22', 3, 9); px(6, 15, '#7a5232', 5, 2);       /* torch */
  for (const [x, y, c] of [[8, 9, '#ffe48c'], [7, 10, '#f2c14e'], [8, 10, '#ffe48c'], [9, 10, '#f2c14e'], [7, 11, '#e07a2e'], [8, 11, '#f2c14e'], [9, 11, '#e07a2e'], [8, 12, '#e07a2e'], [7, 13, '#b4461f'], [8, 13, '#e07a2e'], [9, 13, '#b4461f'], [8, 14, '#b4461f'], [8, 8, '#fff3c4']]) px(x, y, c);
  px(96, 14, '#5a3a22', 58, 2); px(98, 16, '#3a2616', 2, 3); px(150, 16, '#3a2616', 2, 3); /* shelf */
  v.gems.forEach((m, i) => {                                   /* drill gems */
    const x = 101 + i * 8, y = 8, col = STATIONS[i].gem, lvl = Math.round(m * 5);
    g.globalAlpha = lvl ? 0.45 + 0.11 * lvl : 0.2;
    px(x + 2, y, col); px(x + 1, y + 1, col, 3, 1); px(x, y + 2, col, 5, 1); px(x + 1, y + 3, col, 3, 1); px(x + 2, y + 4, col);
    if (lvl) px(x + 1, y + 2, '#ffffff');
    g.globalAlpha = 1;
    if (lvl >= 5) { px(x - 1, y - 1, '#fff3c4'); px(x + 5, y + 1, '#fff3c4'); }
  });
  HEAPS.forEach((cx, i) => {                                   /* coin heaps by frequency band */
    const h = v.frac[i] > 0 ? Math.max(2, Math.round(v.frac[i] * 34)) : 0;
    for (let r = 0; r < h; r++) {
      const y = 53 - r, half = Math.round((h - r) * 0.55) + 2;
      px(cx - half, y, '#f2c14e', half * 2 + 1, 1);
      px(cx + half - 1, y, '#c99a2e', 2, 1);
      px(cx - half, y, '#ffe48c');
    }
    for (let k = 0; k < h * 2; k++) {
      const r = Math.floor(rnd() * h), half = Math.round((h - r) * 0.55) + 1;
      px(cx - half + Math.floor(rnd() * (half * 2)), 53 - r, rnd() < .5 ? '#ffe48c' : '#fff3c4');
    }
  });
  const silver = Math.min(70, v.young);                        /* words still being learned */
  for (let k = 0; k < silver; k++) px(4 + Math.floor(rnd() * 114), 56 + Math.floor(rnd() * 7), rnd() < .5 ? '#c8ccd8' : '#9aa0b4', 2, 1);
  const cx = 128;                                              /* the chest: opens as you pass gates */
  px(cx, 44, '#3a2616', 26, 10); px(cx + 1, 45, '#7a4a2c', 24, 8); px(cx, 48, '#3a2616', 26, 1);
  px(cx + 11, 46, '#f2c14e', 4, 4); px(cx + 12, 47, '#3a2616', 2, 2);
  if (v.gates) {
    px(cx, 36, '#3a2616', 26, 6); px(cx + 1, 37, '#96603a', 24, 4);
    px(cx + 1, 42, '#ffe48c', 24, 2);
    for (let k = 0; k < v.gates; k++) px(cx + 4 + k * 4, 41, ['#e05a47', '#4fb0ad', '#b07cf2', '#5b9df0', '#5fc27a'][k % 5], 3, 2);
    g.globalAlpha = .45; for (let k = 0; k < 5; k++) px(cx + 3 + k * 5, 27 + (k % 2) * 3, '#ffe48c', 1, 8 - (k % 2) * 3); g.globalAlpha = 1;
  } else { px(cx, 40, '#3a2616', 26, 4); px(cx + 1, 41, '#96603a', 24, 2); }
}

/* ---------- today ---------- */
function stationItems(key) {
  if (key === 'akad') return DRILLS.bracket.concat(DRILLS.mc);
  if (key === 'chat') return DRILLS.particle.concat(DRILLS.precheck, DRILLS.compose);
  return DRILLS[key];
}
function stationDue(key) {
  const st = kvGet('drill:' + key, {}), t = today(), u = unlockedUnit();
  const open = stationItems(key).filter(it => it.u == null || it.u <= u);
  return { due: open.filter(it => st[it.id] && st[it.id][1] <= t).length, fresh: open.filter(it => !st[it.id]).length, open: open.length };
}
/* the drill to suggest: whatever is due, else the research's order for this stage */
function suggestedStation() {
  const stage = dayN() < 28 ? ['verbs', 'case', 'ff', 'shift'] : S.phase === 1 ? ['akad', 'verbs', 'case', 'ff', 'shift'] : ['akad', 'case', 'verbs'];
  const cands = stage.map(k => ({ k, ...stationDue(k) })).filter(x => x.open);
  const due = cands.filter(x => x.due).sort((a, b) => b.due - a.due);
  if (due.length) return due[0].k;
  const fresh = cands.filter(x => x.fresh);
  return (fresh.length ? fresh[dayN() % fresh.length] : cands[0] || { k: 'verbs' }).k;
}
function todayRows() {
  const st = dayStats(), ph = PH(), rows = [];
  for (const act of ACT_ORDER) {
    const target = ph.min[act];
    if (!target && act !== 'grammar') continue;
    if (act === 'grammar' && !target && S.phase > 1) continue;
    rows.push({ act, target, done: Math.round(st.sec[act] / 60) });
  }
  return rows;
}
function rowActions(act) {
  const sess = todaySession();
  const left = sess.queue.length;
  switch (act) {
    case 'cards': {
      const rev = sess.queue.filter(q => q.kind !== 'new').length, nw = sess.queue.filter(q => q.kind === 'new').length;
      const what = left ? `${plural(rev, 'review')} · ${nw} new` : 'All done for today';
      return { sub: what, btns: left ? [`<a class="btn primary sm" href="#/karten">${sess.stats.reviews + sess.stats.newSeen ? 'Continue' : 'Start'}</a>`] : [`<a class="btn sm" href="#/karten">More</a>`] };
    }
    case 'grammar': {
      const u = currentUnit(), k = suggestedStation(), stn = STATIONS.find(s => s.key === k);
      const sub = S.usesCourse && u ? `Unit ${u}: ${UNITS[u - 1]}` : 'A Werkstatt drill';
      return { sub, btns: [`<a class="btn primary sm" href="#/drill/${k}">${esc(stn.name)}</a>`, `<button class="btn sm" data-log="grammar">+ Course</button>`] };
    }
    case 'intensive': return { sub: 'A short, hard text with glosses', btns: [`<a class="btn primary sm" href="#/lesesaal">Lesesaal</a>`, `<button class="btn sm" data-log="intensive">+ Log</button>`] };
    case 'extensive': return { sub: 'Easy text, few lookups', btns: [`<button class="btn sm" data-log="extensive">+ Log</button>`] };
    case 'listening': {
      const l = LINKS[PH().listen[0]];
      return { sub: `Try: <a href="${l[1]}" target="_blank" rel="noopener">${esc(l[0])}</a>`, btns: [`<button class="btn sm" data-log="listening">+ Log</button>`] };
    }
    case 'texting': return { sub: 'Five minutes of typed German', btns: [`<a class="btn primary sm" href="#/drill/chat">Chat</a>`, `<button class="btn sm" data-log="texting">+ Log</button>`] };
  }
  return { sub: '', btns: [] };
}
function todayHTML() {
  const st = dayStats(), crunch = isCrunch();
  if (crunch) {
    const done = Math.round(totalMin(st)), sess = todaySession();
    return `<div class="card today">
      <div class="row between"><div><span class="lbl">Heute · minimum day</span><h2>15 minutes</h2></div><button class="btn ghost sm" data-uncrunch>Full day</button></div>
      <p class="small muted">On a crunch day the plan shrinks to the essentials, with new cards paused. Missing a single day doesn't derail a habit, but very irregular days do.</p>
      <div class="task ${sess.queue.length ? '' : 'done'}"><div class="grow"><b>Clear due reviews</b><span class="small muted">${sess.queue.length ? plural(sess.queue.length, 'card') + ' left' : 'Done'}</span></div>${sess.queue.length ? '<a class="btn primary sm" href="#/karten">Go</a>' : ''}</div>
      <div class="task"><div class="grow"><b>Read and listen to one story</b><span class="small muted"><a href="${LINKS.nachrichtenleicht[1]}" target="_blank" rel="noopener">nachrichtenleicht</a> has audio for every story</span></div><button class="btn sm" data-log="intensive">+ Log</button></div>
      <div class="meter"><i style="width:${Math.min(100, done / 15 * 100)}%"></i></div><div class="small muted">${done} of 15 minutes</div>
    </div>`;
  }
  const rows = todayRows(), target = rows.reduce((a, r) => a + r.target, 0), done = Math.round(totalMin(st));
  return `<div class="card today">
    <div class="row between"><div><span class="lbl">Heute · Phase ${S.phase} ${esc(PH().name)} · month ${planMonth()}</span><h2>${done} / ${target} min</h2></div><a class="btn ghost sm" href="#/plan">Plan</a></div>
    <div class="meter"><i style="width:${Math.min(100, done / Math.max(1, target) * 100)}%"></i></div>
    ${rows.map(r => { const a = rowActions(r.act), ok = r.target && r.done >= r.target; return `<div class="task ${ok ? 'done' : ''}">
      <div class="grow"><b>${esc(ACTS[r.act].de)} <span class="muted small">${esc(ACTS[r.act].label)}</span></b><span class="small muted">${a.sub}</span></div>
      <div class="mins mono">${r.done}<span class="muted">/${r.target || '–'}</span></div><div class="acts">${a.btns.join('')}</div></div>`; }).join('')}
    <button class="btn ghost sm" data-crunch>Busy day? Do the 15-minute minimum</button>
  </div>`;
}

function viewHub() {
  const v = vaultData(), vs = vocabStats(reviewStates(), now()), stk = streakInfo(kvGet('activeDays', []), today());
  const habit = kvGet('activeDays', []).length;
  const stale = S.lastExportAt ? (now() - Date.parse(S.lastExportAt)) / DAY > 7 : dayN() >= 7;
  app().innerHTML = `
  <header class="hub-h"><div><div class="logo">WORTSCHATZ</div><div class="sub">German for reading, media and texting</div></div>
    <a class="ib" href="#/settings" aria-label="Settings">⚙</a></header>
  <div class="vault"><canvas id="vault" width="160" height="64" aria-label="Your vault: gold for words in long-term memory, gems for drills"></canvas>
    <div class="vlabels">${BANDS.map((b, i) => `<span style="left:${HEAPS[i] / 1.6}%">${esc(b[2])}</span>`).join('')}<span style="left:88.75%">gates</span></div></div>
  <div class="tiles">
    <a class="tile" href="#/woerter"><div class="lbl">Words known</div><div class="v">${vs.known.toLocaleString()}</div><div class="d">${vs.mature.toLocaleString()} in long-term memory</div></a>
    <button class="tile" data-cov><div class="lbl">Of running text</div><div class="v">≈${pct(vs.coverage)}</div><div class="d">of words in typical German</div></button>
    <a class="tile" href="#/log"><div class="lbl">Streak</div><div class="v">${stk.streak}<span class="flame">${stk.streak ? '🔥' : ''}</span></div><div class="d">${stk.forgiven ? plural(stk.forgiven, 'miss') + ' forgiven · ' : ''}habit ${Math.min(habit, 66)}/66</div></a>
  </div>
  ${S.plan ? `<div class="ifthen"><span class="lbl">Your plan</span> ${esc(S.plan)}</div>` : ''}
  ${stale && dayN() >= 7 ? `<div class="banner">Your progress lives only in this browser. Back it up weekly. <div class="row"><button class="btn sm primary" data-backup>Back up now</button></div></div>` : ''}
  ${todayHTML()}
  <nav class="nav">
    <a href="#/karten"><b>Karten</b><span>Cards</span></a>
    <a href="#/werkstatt"><b>Werkstatt</b><span>Grammar drills</span></a>
    <a href="#/lesesaal"><b>Lesesaal</b><span>Glossed reader</span></a>
    <a href="#/woerter"><b>Wörter</b><span>All words</span></a>
    <a href="#/log"><b>Tagebuch</b><span>Log & history</span></a>
    <a href="#/plan"><b>Fahrplan</b><span>Two-year roadmap</span></a>
  </nav>
  <div class="card goals"><span class="lbl">Word goals (from your research)</span>
    ${GOALS.map(gl => `<div class="goal"><div class="row between"><b>${esc(gl.label)}</b><span class="small muted">${esc(gl.note)}</span></div><div class="meter"><i style="width:${Math.min(100, vs.known / gl.lo * 100)}%"></i></div></div>`).join('')}
    <p class="small muted">The built-in decks hold about 2,500 words. Past the core, the plan says most new cards should come from your own reading: tap words in the Lesesaal to make them.</p>
  </div>
  <footer class="foot"><a href="#/about">How this follows the research</a> · <a href="../">Pixel Arcade</a></footer>`;
  drawVault($('#vault'), v);
  bindLogButtons();
  const cr = $('[data-crunch]'); if (cr) cr.onclick = () => { kvSet('crunch', today()); const s = kvGet('sess:cards'); if (s && s.day === today()) { s.queue = s.queue.filter(q => q.kind !== 'new' || have(q.id)); saveSession(s); } render(); };
  const un = $('[data-uncrunch]'); if (un) un.onclick = () => { kvSet('crunch', null); kvSet('sess:cards', null); render(); };
  const bk = $('[data-backup]'); if (bk) bk.onclick = doExport;
  $('[data-cov]').onclick = () => openSheet(`<h3>Share of running text</h3><p>Every word you can recall right now (recall above 85%) is weighted by how often it occurs in a large mixed corpus of German. The function words come first, so the number climbs fast early on: the top 100 words alone make up about half of what you read.</p><p class="small muted">Names, numbers and rare words count against you here, so your real coverage of a page is somewhat higher. Reading without help takes about 98% coverage; 95% is the bare minimum, and may be enough for listening (Nation 2006; Laufer & Ravenhorst-Kalovski 2010).</p>`);
}

/* quick log sheet, used from the hub and the log page */
function bindLogButtons() { $$('[data-log]').forEach(b => { b.onclick = () => logSheet(b.dataset.log); }); }
function logSheet(act) {
  const sh = openSheet(`<h3>Log ${esc(ACTS[act].label.toLowerCase())}</h3><p class="small muted">${esc(ACTS[act].hint)}</p>
    <div class="row">${[5, 10, 15, 20, 30].map(m => `<button class="btn" data-m="${m}">+${m} min</button>`).join('')}</div>
    ${act === 'extensive' || act === 'intensive' ? `<label class="field">Pages (optional)<input type="number" min="0" inputmode="numeric" id="pg" placeholder="0"></label>` : ''}`);
  sh.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
    addTime(act, +b.dataset.m * 60);
    const pg = sh.querySelector('#pg'); if (pg && +pg.value > 0) { const st = dayStats(); st.pages += +pg.value; saveDay(st); }
    closeSheet(); toast(`Logged ${b.dataset.m} min of ${ACTS[act].label.toLowerCase()}.`); render();
  });
}
ROUTES[''] = viewHub;
