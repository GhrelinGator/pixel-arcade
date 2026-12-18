/* Logic and content checks. Run after build.py: node test/logic_test.js */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const SRC = path.join(__dirname, '..', 'src');
const code = ['engine.js', 'content.js', 'plan.js', 'logic.js'].map(f => fs.readFileSync(path.join(SRC, f), 'utf8')).join('\n;\n');
const ctx = { console, out: {} };
vm.createContext(ctx);
vm.runInContext(code + `
;out.E = { retr, initS, initD, sRecall, sForget, sShortTerm, ivlDays, fsrsStep, schedule, newCard, dayOf, msOfDay, DAY, mulberry32, rNow,
  CARDS, CARD_IX, FF_STREAM, FORMS, DRILLS, TEXTS, DECK_LIST, KEYS, PHASES, GOALS, STATIONS,
  pickNew, throttle, sessionAnswer, gradeFromTap, drillPick, drillMark, drillMastery, BOX_DAYS, streakInfo, vocabStats,
  tokenize, lookupWord, lookupInContext, textCoverage, checkTyped, cardInfo, suffixHint, extraPlan, GAP };`, ctx);
const E = ctx.out.E;
let fails = 0, n = 0;
const ok = (c, msg) => { n++; if (!c) { fails++; console.log('FAIL', msg); } };
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, `${msg}: got ${a}, want ${b}`);
const id = w => E.CARDS.find(c => c[2] === w)[0];

/* ---- FSRS-6 (same code as Station 528; py-fsrs examples) ---- */
near(E.ivlDays(E.sRecall(10, 100, 0.9, 3), 0.9, 36500), 125, 0, 'py-fsrs example D=10');
near(E.ivlDays(E.sRecall(5, 100, 0.9, 3), 0.9, 36500), 250, 0, 'py-fsrs example D=5');
near(E.retr(37, 37), 0.9, 1e-9, 'R(S,S)=0.9');
ok(E.initS(1) < E.initS(2) && E.initS(2) < E.initS(3) && E.initS(3) < E.initS(4), 'initial stability ordered');
ok(E.sShortTerm(2, 3) >= 2 && E.sShortTerm(2, 1) < 2, 'same-day Good never lowers S; Again does');
ok(E.ivlDays(10, 0.85, 999) > E.ivlDays(10, 0.95, 999), 'higher retention target -> shorter interval');
{
  const t0 = E.msOfDay(20800), c = E.newCard('x');
  const ivl = E.schedule(c, 3, t0, 0.9, () => 0.5);
  ok(c.state === 'review' && ivl === 2 && c.due === E.dayOf(t0) + 2, `new card Good -> 2 days, got ${ivl}`);
  E.schedule(c, 1, t0 + 2 * E.DAY, 0.9, () => 0.5);
  ok(c.lapses === 1 && c.due === E.dayOf(t0) + 3, 'lapse comes back the next day');
  for (let trial = 0; trial < 300; trial++) {
    const rnd = E.mulberry32(trial + 1), card = E.newCard('y');
    let t = E.msOfDay(20800) + rnd() * 3e7;
    for (let k = 0; k < 30; k++) {
      const today = E.dayOf(t), g = 1 + Math.floor(rnd() * 4);
      E.schedule(card, g, t, 0.9, rnd);
      ok(card.due > today && card.due <= today + 3650, 'due after today, within the max interval');
      ok(card.s > 0 && card.d >= 1 && card.d <= 10, 'state stays in range');
      t += Math.max(0.05, (card.due - today) * (0.5 + rnd() * 1.5)) * E.DAY;
    }
    if (fails > 10) break;
  }
}

/* ---- content ---- */
ok(new Set(E.CARDS.map(c => c[0])).size === E.CARDS.length, 'card ids are unique');
ok(E.CARDS.length >= 2400, 'about 2,500 cards');
const core = E.CARDS.filter(c => c[1] === 'core');
ok(core[0][2] === 'der / die / das' && core.every((c, i) => c[12] === i + 1), 'core deck ranked by frequency, der/die/das first');
ok(core.slice(0, 10).map(c => c[2]).join(',').includes('und'), 'und in the top 10');
ok(E.FF_STREAM.every(i => E.CARDS[i] && E.CARDS[i][10]), 'every false-friend card carries a warning');
ok(['aktuell', 'eventuell', 'konsequent', 'also', 'bald', 'bekommen', 'Gift'].every((w, i) => E.CARDS[E.FF_STREAM[i]][2] === w), 'week-one false friends come first');
for (const [k, arr] of Object.entries(E.DRILLS)) ok(new Set(arr.map(x => x.id)).size === arr.length, `drill ids unique in ${k}`);
ok(E.DRILLS.verbs.every(v => v.t.filter(t => t[1] === 'f').length === 1), 'one finite verb per verbs item');
ok(E.PHASES.slice(1).every(p => Object.values(p.min).reduce((a, b) => a + b, 0) === 60), 'every phase splits 60 minutes');
ok(E.suffixHint(E.cardInfo(id('Zeitung'))).holds === true && E.suffixHint(E.cardInfo(id('Restaurant'))).holds === false, 'suffix rules: Zeitung follows -ung; Restaurant is an exception to -ant');

/* ---- new cards ---- */
{
  const have = () => false;
  const picks = E.pickNew(10, { have, extras: [['ff', 3]] });
  ok(picks.length === 10, 'quota filled');
  ok(picks[0] === id('der / die / das'), 'the first new card is the most frequent word, got ' + picks[0]);
  const ffPos = picks.map((p, i) => [p, i]).filter(([p]) => E.CARDS[E.CARD_IX[p]][10]).map(([, i]) => i);
  ok(ffPos.length === 3 && ffPos[0] === 2, `three false friends spread among core words, at ${ffPos}`);
  const mineFirst = E.pickNew(5, { have, mineQueue: ['mine:a', 'mine:b'], extras: [] });
  ok(mineFirst[0] === 'mine:a' && mineFirst[1] === 'mine:b' && mineFirst.length === 5, 'mined words come first');
  const nextQ = E.pickNew(3, { have, nextQueue: [id('Kapitel')], extras: [] });
  ok(nextQ[0] === id('Kapitel'), 'words queued from the reader come next');
  const skip = E.pickNew(3, { have: x => x === id('der / die / das'), extras: [] });
  ok(!skip.includes(id('der / die / das')), 'started cards are skipped');
  const all = E.pickNew(5000, { have, extras: [['ff', 999], ['akad', 999]] });
  ok(new Set(all).size === all.length, 'no duplicates even when decks overlap');
}
{
  const S = { decks: { ff: 'auto', chat: 'auto', akad: 'auto', abk: 'auto', philo: 'auto' } };
  ok(E.extraPlan(S, 0, 1).map(x => x[0]).join() === 'ff', 'day one: only false friends');
  ok(E.extraPlan(S, 40, 1).map(x => x[0]).join() === 'ff,chat,akad,abk', 'month two adds texting, academic, abbreviations');
  ok(E.extraPlan(S, 400, 3).some(x => x[0] === 'philo'), 'Phase 3 adds philosophy');
  ok(E.extraPlan({ decks: Object.assign({}, S.decks, { ff: 'off' }) }, 0, 1).length === 0, 'off means off');
}

/* ---- throttle: cut new cards before reviews ---- */
ok(E.throttle(10, { dueNow: 30, dueWeek: 200, secPer: 8, slotMin: 15 }).quota === 10, 'light load keeps the quota');
ok(E.throttle(10, { dueNow: 150, dueWeek: 700, secPer: 8, slotMin: 15 }).quota === 5, 'heavy load halves it');
ok(E.throttle(10, { dueNow: 400, dueWeek: 900, secPer: 8, slotMin: 15 }).quota === 0, 'overload pauses new cards');

/* ---- in-session relearning ---- */
{
  const sess = { queue: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }, { id: 'e' }, { id: 'f' }, { id: 'g' }], cs: {} };
  ok(E.sessionAnswer(sess, 'a', 3, true) === true, 'a new word recalled once comes back');
  ok(sess.queue.findIndex(q => q.id === 'a') === Math.min(E.GAP + 2, 6), 'after a gap');
  ok(E.sessionAnswer(sess, 'a', 3, true) === false, 'recalled twice: done');
  ok(E.sessionAnswer(sess, 'b', 1, true) === true && sess.queue.findIndex(q => q.id === 'b') === E.GAP, 'forgotten: back after four cards');
  ok(E.sessionAnswer(sess, 'c', 4, true) === false, '"knew it" ends a new word');
  ok(E.sessionAnswer(sess, 'd', 3, false) === false, 'a review recalled is done');
  ok(E.sessionAnswer(sess, 'e', 1, false) === true && E.sessionAnswer(sess, 'e', 3, false) === false, 'a lapse needs one recall');
  ok(E.gradeFromTap('good', 40000, 5000) === 2 && E.gradeFromTap('good', 4000, 5000) === 3 && E.gradeFromTap('again', 1, 1) === 1 && E.gradeFromTap('easy', 1, 1) === 4, 'grades from taps; slow Good counts as Hard');
}

/* ---- drills ---- */
{
  const items = [{ id: 'u1', u: 1 }, { id: 'u2', u: 2 }, { id: 'u9', u: 9 }, { id: 'x' }];
  const st = {}, t = 20800;
  const p = E.drillPick(items, st, t, 8, 4, E.mulberry32(1));
  ok(p.length === 3 && !p.some(x => x.id === 'u9'), 'locked units stay out');
  E.drillMark(st, 'u1', true, t); E.drillMark(st, 'u2', false, t);
  ok(st.u1[0] === 2 && st.u1[1] === t + 3, 'first try right -> box 2, back in 3 days');
  ok(st.u2[0] === 1 && st.u2[1] === t + 1, 'miss -> box 1, back tomorrow');
  const p2 = E.drillPick(items, st, t + 1, 1, 4, E.mulberry32(2));
  ok(p2[0].id === 'u2', 'due items come first');
  E.drillMark(st, 'u1', true, t + 3); E.drillMark(st, 'u1', false, t + 6);
  ok(st.u1[0] === 1 && st.u1[2] === 2 && st.u1[3] === 1, 'a later miss drops back to box 1 and keeps the tally');
  ok(Math.abs(E.drillMastery(items, { u1: [3], u2: [4], x: [1] }, 4) - 2 / 3) < 1e-9, 'mastery = share in box 3+');
}

/* ---- habit ---- */
{
  const t = 20800;
  ok(E.streakInfo([t - 3, t - 2, t], t).streak === 3 && E.streakInfo([t - 3, t - 2, t], t).forgiven === 1, 'one missed day is forgiven');
  ok(E.streakInfo([t - 5, t - 2], t).streak === 1, 'two missed days in a row end a streak');
  ok(E.streakInfo([t - 2, t - 1], t).alive && E.streakInfo([t - 2, t - 1], t).streak === 2, 'today not done yet: streak still alive');
  ok(E.streakInfo([], t).streak === 0, 'empty');
}

/* ---- reader ---- */
{
  const look = w => E.lookupWord(w).map(i => E.CARDS[i][2]);
  ok(look('Häuser').includes('Haus'), 'Häuser -> Haus');
  ok(look('nahm').includes('nehmen'), 'nahm -> nehmen');
  ok(look('Straße').includes('Straße') && look('weiß').some(w => w === 'wissen' || w === 'weiß'), 'ß words');
  ok(look('zum').includes('zu'), 'zum -> zu');
  const toks = E.tokenize('Der Film fängt um acht Uhr an. Er kommt.');
  const at = toks.findIndex(x => x.w === 'fängt');
  ok(E.CARDS[E.lookupInContext(toks, at)[0]][2] === 'an·fangen', 'fängt … an -> an·fangen');
  const at2 = toks.findIndex(x => x.w === 'kommt');
  ok(E.CARDS[E.lookupInContext(toks, at2)[0]][2] === 'kommen', 'no prefix across the sentence end');
  const cov = E.textCoverage(E.tokenize('Der Mann und die Frau'), new Set([id('der / die / das'), id('und')]));
  ok(cov.words === 5 && Math.abs(cov.known - 3 / 5) < 1e-9, 'text coverage counts known words');
}

/* ---- texting answers ---- */
{
  const fix = ['Ich komme nicht, weil ich krank bin.'];
  ok(E.checkTyped('ich komme nicht weil ich krank bin', fix).ok, 'case and punctuation do not matter');
  ok(E.checkTyped('Ich komme nicht, weil ich bin krank.', fix).kind === 'order', 'same words, wrong order');
  ok(E.checkTyped('Ich komme nicht, weil ich krnak bin.', fix).ok, 'a small typo passes');
  ok(E.checkTyped('Ich komme nicht, pero ich bin krank.', fix).kind === 'spanish', 'stray Spanish');
  ok(!E.checkTyped('Hallo', fix).ok, 'wrong is wrong');
  ok(E.checkTyped("Sorry, ich hab's vergessen.", ["Sorry, ich hab's vergessen."]).ok, 'apostrophes');
}

/* ---- coverage ---- */
{
  const t = Date.now();
  const st = [{ id: id('der / die / das'), state: 'review', s: 30, d: 5, last: t, due: 0 }, { id: id('und'), state: 'review', s: 2, d: 5, last: t - 20 * E.DAY, due: 0 }];
  const v = E.vocabStats(st, t);
  ok(v.mature === 1 && v.young === 1 && v.known === 1 && v.coverage > 0.05, 'known = recall above 85%; coverage weighs frequency');
}

console.log(`${n - fails}/${n} checks passed`);
process.exit(fails ? 1 : 0);
