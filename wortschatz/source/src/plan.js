/* The plan from the research doc: five phases, their daily split, gates and free resources. Static data. */
'use strict';

/* Activities in the daily split. inApp: Wortschatz can do (part of) it; the rest is logged. */
const ACTS = {
  cards: { label: 'Flashcards', de: 'Karten', inApp: true, hint: 'Due reviews first, then new words.' },
  grammar: { label: 'Reading grammar', de: 'Grammatik', inApp: true, hint: 'Your Martin & Ng unit, plus a Werkstatt drill.' },
  intensive: { label: 'Intensive reading', de: 'Lesen (intensiv)', inApp: true, hint: 'Short, hard text read closely with glosses and parsing.' },
  extensive: { label: 'Extensive reading', de: 'Lesen (extensiv)', inApp: false, hint: 'Lots of easy text you understand almost fully.' },
  listening: { label: 'Listening and viewing', de: 'Hören', inApp: false, hint: 'Dedicated time, German captions where available.' },
  texting: { label: 'Texting and writing', de: 'Texten', inApp: true, hint: 'Five minutes of typed German: a drill or a real chat.' },
};
const ACT_ORDER = ['cards', 'grammar', 'intensive', 'extensive', 'listening', 'texting'];

const PHASES = [
  null,
  { n: 1, slug: 'decode', name: 'Decode', months: [1, 4], hours: 120,
    min: { intensive: 10, extensive: 0, listening: 10, cards: 15, grammar: 20, texting: 5 },
    focus: 'Reading grammar, top-frequency words, the sound-shift decoder.',
    fill: ['One Martin & Ng unit a week.', 'A short paragraph translated daily.', 'nachrichtenleicht with audio.', 'Three sentences using the week\'s grammar.'],
    gate: 'Pass a Yale-style mock exam on easy scholarly prose: about 270 words, 75 minutes, dictionary allowed, graded pass or fail.',
    listen: ['nachrichtenleicht', 'easygerman', 'coffeebreak'], read: ['nachrichtenleicht', 'martinng'] },
  { n: 2, slug: 'volume', name: 'Volume', months: [5, 9], hours: 275,
    min: { intensive: 5, extensive: 20, listening: 15, cards: 15, grammar: 0, texting: 5 },
    focus: 'Easy reading, learner audio, cards mined from reading, first texting.',
    fill: ['nachrichtenleicht, library graded readers and learner podcasts.', 'Daily chat with a partner.', 'Make most new cards from words you meet while reading.'],
    gate: 'Read nachrichtenleicht with few lookups (about 2,700 cards).',
    listen: ['easygerman', 'langsam', 'nachrichtenleicht'], read: ['nachrichtenleicht', 'libby'] },
  { n: 3, slug: 'native', name: 'Native input', months: [10, 14], hours: 425,
    min: { intensive: 10, extensive: 15, listening: 20, cards: 10, grammar: 0, texting: 5 },
    focus: 'Native YouTube and podcasts, familiar novels, a first serious chapter.',
    fill: ['Native YouTube with German captions.', 'Novels you already know in English.', 'Your first serious chapter beside a translation: the opening chapter of Das Kapital is a good one.'],
    gate: 'Pass the reading and listening parts of a Goethe B1 model test.',
    listen: ['terrax', 'langsam', 'reactor'], read: ['megadigital', 'marxists', 'gutenberg'] },
  { n: 4, slug: 'serious', name: 'Serious reading', months: [15, 19], hours: 580,
    min: { intensive: 15, extensive: 15, listening: 15, cards: 10, grammar: 0, texting: 5 },
    focus: 'Native novels and nonfiction, a daily philosophy session.',
    fill: ['Native novels and nonfiction.', 'Sternstunde Philosophie.', 'A daily 15-minute philosophy session.'],
    gate: 'B2-level reading and listening (about 4,500 cards).',
    listen: ['sternstunde', 'terrax'], read: ['dta', 'gutenberg', 'megadigital'] },
  { n: 5, slug: 'philosophy', name: 'Philosophy', months: [20, 24], hours: 730,
    min: { intensive: 20, extensive: 15, listening: 15, cards: 5, grammar: 0, texting: 5 },
    focus: 'Systematic philosophy with commentaries, input for upkeep.',
    fill: ['Systematic philosophy with commentaries.', 'Novels and podcasts for maintenance.', 'Save Heidegger for last: he puzzles native readers too.'],
    gate: 'Academic prose with occasional lookups (C1 range).',
    listen: ['sternstunde'], read: ['dta', 'megadigital', 'marxists'] },
];

const CHECKS = [
  ['End of Phase 1', 'A Yale-style mock exam: about 270 words of a field text you care about, 75 minutes, dictionary allowed', 'Whether you can decode scholarly prose'],
  ['End of each later phase', 'Goethe-Institut quick online test, 15–20 minutes', 'Rough CEFR level'],
  ['Phase 3 onward', 'Goethe-Zertifikat model tests, reading and listening parts', 'Exam-level skill'],
  ['Every 3 months from B1', 'LexTALE German', 'Vocabulary trend'],
  ['Anytime', 'DIALANG', 'Diagnostics (a legacy site that may break)'],
];

/* Free resources from the research doc's toolkit. */
const LINKS = {
  martinng: ['Martin & Ng, A Foundation Course in Reading German', 'https://wisc.pb.unizin.org/readinggerman/', 'The free reading-grammar course: 16 units, one a week.'],
  grimm: ['Grimm Grammar', 'https://coerll.utexas.edu/gg/', 'Free grammar lookups.'],
  nachrichtenleicht: ['nachrichtenleicht', 'https://www.nachrichtenleicht.de', 'Plain-German news with audio for every story.'],
  dw: ['DW Learn German', 'https://learngerman.dw.com', 'Free courses A1–B1; also home of "Langsam gesprochene Nachrichten".'],
  langsam: ['DW: Langsam gesprochene Nachrichten', 'https://learngerman.dw.com', 'Slowly spoken news, pitched at about B2 (find it on DW Learn German).'],
  easygerman: ['Easy German', 'https://www.easygerman.org', 'Podcast and street interviews.'],
  coffeebreak: ['Coffee Break German', 'https://coffeebreaklanguages.com', 'A gentle podcast to start listening.'],
  terrax: ['Terra X on YouTube', 'https://www.youtube.com/results?search_query=Terra+X', 'ZDF explainers; many clips are Creative Commons.'],
  sternstunde: ['Sternstunde Philosophie', 'https://www.youtube.com/results?search_query=Sternstunde+Philosophie', 'SRF\'s weekly philosophy talk show.'],
  reactor: ['Language Reactor', 'https://www.languagereactor.com', 'German captions with a pop-up dictionary in desktop Chrome.'],
  dta: ['Deutsches Textarchiv', 'https://www.deutschestextarchiv.de', 'About 5,500 works, 17th to early 20th century, with page scans.'],
  gutenberg: ['Projekt Gutenberg-DE', 'https://www.projekt-gutenberg.org', 'Free German literature.'],
  megadigital: ['MEGAdigital', 'https://megadigital.bbaw.de', 'The Kapital volumes of the critical edition, free.'],
  marxists: ['marxists.org (Deutsch)', 'https://www.marxists.org/deutsch/', 'Marx, Engels, Hegel and more in German.'],
  libby: ['Libby', 'https://libbyapp.com', 'Your library may lend graded readers and the Routledge frequency dictionary.'],
  writestreak: ['r/WriteStreakGerman', 'https://www.reddit.com/r/WriteStreakGerman/', 'Native corrections on short texts, A1–C2.'],
  hellotalk: ['HelloTalk', 'https://www.hellotalk.com', 'Texting partners; unlimited chat, daily translation caps.'],
  tandem: ['Tandem', 'https://www.tandem.net', 'Texting partners; 10 new chats a day.'],
  lute: ['Lute v3', 'https://github.com/LuteOrg/lute-v3', 'Open-source reader for long texts (one-time setup).'],
  anki: ['Anki', 'https://apps.ankiweb.net', 'If you ever move your cards: Settings → Export for Anki.'],
  lextale: ['LexTALE', 'https://www.lextale.com', 'A quick vocabulary test for advanced learners.'],
  dialang: ['DIALANG', 'https://dialangweb.lancaster.ac.uk', 'Free diagnostic tests.'],
  goethe: ['Goethe-Institut', 'https://www.goethe.de', 'Quick online placement test and free model tests.'],
};

const DICTS = [
  ['DWDS', w => 'https://www.dwds.de/wb/' + encodeURIComponent(w)],
  ['Wiktionary', w => 'https://de.wiktionary.org/wiki/' + encodeURIComponent(w)],
  ['dict.cc', w => 'https://www.dict.cc/?s=' + encodeURIComponent(w)],
];

/* Word goals from the research doc's coverage table (German planning targets, in lemmas). */
const GOALS = [
  { key: 'texting', label: 'Texting', lo: 2000, hi: 3000, note: '2,000–3,000 lemmas' },
  { key: 'media', label: 'Podcasts, YouTube, TV', lo: 4000, hi: 5000, note: '4,000–5,000 lemmas (95% coverage)' },
  { key: 'novels', label: 'Novels and news', lo: 5000, hi: 10000, note: '5,000+; about 10,000 for comfort' },
  { key: 'academic', label: 'Academic and philosophy', lo: 10000, hi: 10000, note: '10,000+ plus the academic core' },
];

/* Drill stations of the Werkstatt, in the research's ranking of German's hurdles. */
const STATIONS = [
  { key: 'verbs', name: 'Verb-Jagd', en: 'Verb hunt', rank: 1, gem: '#e05a47', when: 'Weeks 1–4', what: 'Find the verb in slot two, then jump to the clause end.', act: 'grammar' },
  { key: 'case', name: 'Fall-Detektiv', en: 'Case detective', rank: 2, gem: '#4fb0ad', when: 'Weeks 1–6', what: 'The article, not the position, tells you who did what.', act: 'grammar' },
  { key: 'ff', name: 'Falsche Freunde', en: 'False friends', rank: 3, gem: '#b07cf2', when: 'Day one on', what: 'Silent misreadings, with Spanish as tie-breaker.', act: 'grammar' },
  { key: 'shift', name: 'Lautverschiebung', en: 'Sound-shift decoder', rank: 3, gem: '#f2c14e', when: 'Week one', what: 'Six rules that unlock thousands of English cognates.', act: 'grammar' },
  { key: 'akad', name: 'Akademie', en: 'Scholarly machinery', rank: 4, gem: '#5b9df0', when: 'Months 2–4', what: 'Extended adjectives, passive substitutes, Konjunktiv I and II, da-words.', act: 'grammar' },
  { key: 'chat', name: 'Chat', en: 'Texting', rank: 6, gem: '#5fc27a', when: 'Daily, 5 minutes', what: 'The four checks before you send, particles, typed replies.', act: 'texting' },
];
const SHIFT_RULES = {
  tz: 'English t → German z (ten → zehn)',
  ts: 'English t → German s, ss, ß after vowels (water → Wasser)',
  ppf: 'English p → German pf (pepper → Pfeffer)',
  pf: 'English p → German f, ff after vowels (ship → Schiff)',
  kch: 'English k → German ch after vowels (book → Buch)',
  dt: 'English d → German t (door → Tür)',
  thd: 'Bonus: English th → German d (thing → Ding)',
  ghch: 'Bonus: English gh → German ch (night → Nacht)',
};
const CHECK_NAMES = {
  v2: 'Verb second',
  end: 'Verb last after dass, weil, ob, wenn …',
  subj: 'Subject present',
  es: 'No stray Spanish (y, pero, que, muy …)',
};
