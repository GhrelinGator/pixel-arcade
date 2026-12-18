#!/usr/bin/env python3
"""Lint the vocabulary decks in data/*.txt.

Checks: 8 fields per line, known parts of speech, nouns have a gender and a plural,
no duplicate cards, the example sentence actually contains the headword, and (when the
optional Wiktionary noun table is installed: pip install german-nouns) that each noun's
gender and plural agree with Wiktionary. Prints problems; exits 1 if there are any.

Usage: python3 tools/deck_check.py [files...]
"""
import csv, glob, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
POS = {'n', 'v', 'adj', 'adv', 'prep', 'conj', 'pron', 'art', 'part', 'num', 'int', 'phr', 'abbr'}
GEN = {'m', 'f', 'n', 'pl', 'm/n', 'm/f', 'f/n'}


def load_nouns():
    try:
        import importlib.util
        spec = importlib.util.find_spec('german_nouns')
        path = os.path.join(list(spec.submodule_search_locations)[0], 'nouns.csv')
    except Exception:
        return None
    info = {}
    with open(path, encoding='utf-8') as f:
        for row in csv.DictReader(f):
            lem = row['lemma']
            if 'Substantiv' not in row['pos']:
                continue
            e = info.setdefault(lem, {'g': set(), 'pl': set()})
            for k in ('genus', 'genus 1', 'genus 2', 'genus 3', 'genus 4'):
                if row.get(k):
                    e['g'].add(row[k])
            for k, v in row.items():
                if k.startswith('nominativ plural') and v:
                    e['pl'].add(v)
    return info


def parse(path):
    out = []
    with open(path, encoding='utf-8') as f:
        for n, line in enumerate(f, 1):
            line = line.rstrip('\n')
            if not line.strip() or line.startswith('#'):
                continue
            out.append((n, line.split('|')))
    return out


def head_forms(w):
    """Search keys for a headword: 'an·fangen' -> ['anfangen', 'fangen', 'an'], 'der / die / das' -> each."""
    parts = [p.strip() for p in re.split(r'\s*/\s*', w)]
    keys = []
    for p in parts:
        p = re.sub(r'\(.*?\)', '', p).strip()
        if '·' in p:
            pre, base = p.split('·', 1)
            keys += [pre + base, base, pre]
        else:
            keys.append(p)
    return [k for k in keys if k]


def stem_ok(keys, example, pos, note=''):
    plain = str.maketrans('äöüé', 'aoue')
    ex = example.lower()
    toks = re.findall(r"[a-zäöüßé]+", ex)
    toks += [t.translate(plain) for t in toks]  # Umstand ~ Umständen
    keys = list(keys) + [k.lower().translate(plain) for k in keys]
    # principal parts listed in the note ("verlor · verloren") count as forms of the headword
    parts = set(re.findall(r"[a-zäöüß]+", note.split('.')[0].lower())) if '·' in note else set()
    if parts & set(toks):
        return True
    try:
        import simplemma
        lem = {simplemma.lemmatize(t, lang='de').lower() for t in toks}
    except Exception:
        lem = set()
    squashed = re.sub(r'\s+', '', ex)
    for k in keys:
        kl = k.lower()
        if kl in toks or kl in lem:
            return True
        if ' ' in kl:
            # multi-word headwords ("an sich", "sich verhalten"): the phrase, or every word, must be there
            if kl.replace(' ', '') in squashed:
                return True
            if all(stem_ok([w], example, pos) for w in kl.split()):
                return True
            continue
        # irregular stems and inflections: accept a shared stem of 4+ letters (or the whole short word)
        stem = kl[:max(3, min(len(kl) - 2, 5))] if len(kl) > 4 else kl
        if any(t.startswith(stem) or stem in t for t in toks):
            return True
    return False


def main(files):
    if not files:
        sys.path.insert(0, os.path.join(ROOT, 'tools'))
        from decks import DECKS
        files = [os.path.join(ROOT, 'data', name) for _, names in DECKS for name in names]
    nouns = load_nouns()
    problems = []
    seen = {}
    total = 0
    for path in files:
        name = os.path.basename(path)
        for n, f in parse(path):
            where = f'{name}:{n}'
            total += 1
            if len(f) != 8:
                problems.append(f'{where}: {len(f)} fields (want 8): {"|".join(f)[:80]}')
                continue
            w, pos, g, pl, en, ex, exen, note = [x.strip() for x in f]
            if pos not in POS:
                problems.append(f'{where}: unknown part of speech {pos!r}')
            if not w or not en:
                problems.append(f'{where}: missing headword or meaning')
            key = (w, pos, en.split(';')[0])
            if (w, pos) in seen:
                problems.append(f'{where}: duplicate of {seen[(w, pos)]} ({w}, {pos})')
            seen[(w, pos)] = where
            if pos == 'n':
                if g not in GEN:
                    problems.append(f'{where}: noun {w} needs gender m/f/n/pl, has {g!r}')
                if g != 'pl' and not pl:
                    problems.append(f'{where}: noun {w} needs a plural (or – for none)')
                if nouns is not None and g in GEN and g != 'pl' and w in nouns:
                    ni = nouns[w]
                    gs = set(g.split('/'))
                    if ni['g'] and not gs & ni['g']:
                        problems.append(f'{where}: gender {g} for {w}, Wiktionary has {sorted(ni["g"])}')
                    if pl and pl != '–' and ni['pl'] and pl not in ni['pl']:
                        problems.append(f'{where}: plural {pl} for {w}, Wiktionary has {sorted(ni["pl"])}')
            elif g and pos != 'n':
                problems.append(f'{where}: gender given for non-noun {w}')
            if pos in ('phr', 'abbr'):
                core_w = re.sub(r'[.?!…]+$', '', w).replace('…', '').strip().lower()
                parts = [p.strip() for p in core_w.split('/')]
                ex_toks = set(re.findall(r"[a-zäöüß0-9']+", ex.lower()))
                if ex and not any(p and (p in ex.lower() or p.replace(' ', '') in ex.lower().replace(' ', '')
                                         or set(re.findall(r"[a-zäöüß0-9']+", p)) <= ex_toks) for p in parts):
                    problems.append(f'{where}: example may not contain {w!r}: {ex}')
            elif ex and not stem_ok(head_forms(w), ex, pos, note):
                problems.append(f'{where}: example may not contain {w!r}: {ex}')
            if ex and not exen:
                problems.append(f'{where}: example without translation')
            for fld in (w, en, ex, exen, note):
                if '  ' in fld or fld != fld.strip():
                    problems.append(f'{where}: stray spaces in {fld!r}')
    for p in problems:
        print(p)
    print(f'{total} cards, {len(problems)} problems')
    return 1 if problems else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
