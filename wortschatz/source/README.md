# Wortschatz

A local-first German study game for one learner, built from the research doc "Learning German efficiently: an evidence-based plan for reading, media and texting" (December 2026). The goal is reading serious texts (philosophy, academic, literary), following media, and texting. Speaking is skipped on purpose.

Live: https://ghrelingator.github.io/pixel-arcade/wortschatz/

## What it does

- **The vault.** Every word that reaches long-term memory (FSRS stability of 21 days or more) adds gold to one of four heaps, one per frequency band (1–500, –1k, –2k, 2k+ and extras). Words still being learned lie on the floor as silver. Six gems show mastery of the drill stations, and the chest opens as you pass phase gates. The headline numbers are words recalled now (recall above 85%) and the share of running text those words cover.
- **Karten (cards).** FSRS-6 at 90% desired retention. Due reviews come first, lowest recall first, capped at 200 a day. Then about 10 new words a day: mined words first, then words queued from the reader, then the extra decks (at most 30% of the quota), then core words in frequency order. When the projected review load outgrows the phase's flashcard minutes, new cards are halved or paused, never reviews. A new word must be recalled twice in a session, with at least four cards between showings; a "Good" after a long hesitation counts as Hard.
- **Decks.** 2,135 core words ordered by a modern frequency list (wordfreq, mapped to lemmas), with article, plural, an example and its translation, and principal parts for irregular verbs. Plus false friends (with Spanish as tie-breaker; seven of them in week one), an academic core, philosophy and Kapital terms, texting phrases (the only English → German cards), and abbreviations. 2,486 cards in all; you add your own from reading.
- **Werkstatt (drills).** Six stations in the research's ranking of German's reading hurdles: Verb-Jagd (verb second, then jump to the clause end), Fall-Detektiv (case decides who did what), Falsche Freunde, Lautverschiebung (the six sound-shift rules, plus two bonus patterns), Akademie (extended adjectives, passive substitutes, Konjunktiv I and II, da-words) and Chat (the four checks before sending, modal particles, typed replies). Items unlock with your Martin & Ng units and are spaced in Leitner boxes (1, 3, 7, 16, 35 days).
- **Lesesaal (reader).** Eight texts from A1 to Hegel, including the openings of Kafka's *Verwandlung*, Kant's *Was ist Aufklärung?* and *Das Kapital*, each with a new English translation and glosses. Paste anything else. Tap a word for its card or gloss (separable verbs are joined: *fängt … an* → an·fangen), queue it as your next new card, or make your own card with the sentence.
- **Today.** The phase's daily split from the research (Phase 1: cards 15, reading grammar 20, intensive reading 10, listening 10, texting 5 minutes). Cards, drills and the reader log their own time; the course, outside reading, listening and real chats are logged with a tap. A 15-minute minimum day pauses new cards.
- **Habit.** An if-then plan, a streak that forgives one missed day at a time, a 66-day habit bar and a 12-week heatmap.
- **Fahrplan (roadmap).** Five phases over about two years, each with its focus, its daily split and a free self-test as its gate. You move on when you pass the gate, not by the calendar. Martin & Ng unit tracker, if-then plan, progress checks and the free toolkit.
- **Notes for a tutor.** A Markdown summary of words you keep forgetting, drill accuracy and texting slips, for pasting into an AI chat. The Chat station also builds a chat-partner prompt that targets your most frequent slip.
- **Data stays local.** IndexedDB, JSON backup and restore, a weekly backup reminder, and export to Anki.

## Build and test

```
python3 tools/derive.py   # only when decks change; needs: pip install wordfreq simplemma german-nouns
python3 tools/deck_check.py   # deck lint: fields, duplicates, headword in the example, Wiktionary gender and plural
python3 build.py          # -> ../index.html (single file), sw.js, manifest, icons
node test/logic_test.js   # FSRS-6 vs py-fsrs examples, new-card picking, throttle, relearning, drills, streaks, reader, typed answers
python3 -m http.server 8765   # from the repo root, then:
python3 test/ui_flow.py   # end to end on a phone viewport (Playwright + Chrome)
```

Content lives in `data/`: `core_01–09.txt`, `ff.txt`, `akad.txt`, `philo.txt`, `chat.txt`, `abk.txt` (one card per line: headword|pos|gender|plural|English|example|translation|note), `ff_tags.txt` (core cards that are false friends), `drills.txt` and `texts.json`.

## Caveats

- No review by a German teacher yet. Genders and plurals were checked against Wiktionary and every example was checked for its headword, but glosses and sentences are machine-written. Retire any card that looks wrong.
- The coverage figure counts names, numbers and rare words against you, so real page coverage runs somewhat higher.

## Licenses

Code: MIT. Decks, drills and derived data: CC BY-SA 4.0. See LICENSE.
