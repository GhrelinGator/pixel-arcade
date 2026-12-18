#!/usr/bin/env python3
"""Derive data/derived.json from the decks: which word forms belong to which card (for the reader's
glosses) and each card's share of running German text (for the coverage meter and frequency order).

Needs: pip install wordfreq simplemma german-nouns   (the build itself does not)
Usage: python3 tools/derive.py
"""
import csv, importlib.util, json, os, re, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from decks import load_decks  # noqa: E402

import simplemma
from wordfreq import top_n_list, word_frequency

cards = load_decks(ROOT)
print(len(cards), 'cards')

# lemma keys -> card indices (single words only; phrases and abbreviations are not glossed word by word)
index = defaultdict(list)
for i, c in enumerate(cards):
    if c['pos'] in ('phr', 'abbr'):
        continue
    for k in c['keys']:
        if k.startswith('sich ') and ' ' not in k[5:]:
            k = k[5:]
        if ' ' not in k:
            index[k].append(i)
            if 'ß' in k:
                index[k.replace('ß', 'ss')].append(i)  # wordfreq spells ß as ss

# noun inflections from Wiktionary (german-nouns)
noun_forms = defaultdict(set)
spec = importlib.util.find_spec('german_nouns')
with open(os.path.join(list(spec.submodule_search_locations)[0], 'nouns.csv'), encoding='utf-8') as f:
    for row in csv.DictReader(f):
        lem = row['lemma']
        if 'Substantiv' not in row['pos'] or lem.lower().replace('ß', 'ss') not in index:
            continue
        for k, v in row.items():
            if k in ('lemma', 'pos') or k.startswith('genus') or not v:
                continue
            noun_forms[v.lower().replace('ß', 'ss')].add(lem.lower().replace('ß', 'ss'))

# principal parts listed in the notes ("nimmt · nahm · genommen"). Only the German forms around the dots count;
# for separable verbs only the joined forms (aufgenommen), since "nahm … auf" is linked by the reader instead.
part_forms = defaultdict(set)
for i, c in enumerate(cards):
    if c['pos'] != 'v' or '·' not in c['note']:
        continue
    head = c['w'].replace('sich ', '')
    prefix = head.split('·')[0] if '·' in head else ''
    for part in c['note'].split('.')[0].split('·'):
        part = re.split(r'[(;"=]', part)[0]
        for w in part.lower().split():
            if not re.fullmatch(r'[a-zäöüß]+', w):
                continue
            if w in ('ist', 'hat') and head not in ('sein', 'haben'):
                continue
            if prefix and not (w.startswith(prefix) and len(w) > len(prefix) + 2):
                continue
            part_forms[w.replace('ß', 'ss')].add(i)

# contractions of preposition + article
CONTRACT = {'im': 'in', 'ins': 'in', 'am': 'an', 'ans': 'an', 'zum': 'zu', 'zur': 'zu', 'beim': 'bei', 'vom': 'von',
            'aufs': 'auf', 'fürs': 'für', 'ums': 'um', 'durchs': 'durch', 'übers': 'über', 'unters': 'unter', 'vors': 'vor'}

N = 200000
forms = top_n_list('de', N)
form_map = {}
cov = defaultdict(float)
total = 0.0
for w in forms:
    fr = word_frequency(w, 'de')
    total += fr
    cands = set()
    lem = simplemma.lemmatize(w, lang='de').lower()
    if w in CONTRACT:
        cands.update(index.get(CONTRACT[w], []))
    elif w in part_forms:
        cands.update(part_forms[w])  # an irregular form listed on a card belongs to that card
    else:
        for key in {w, lem, lem.replace('ß', 'ss')} | noun_forms.get(w, set()):
            cands.update(index.get(key, []))
    if re.fullmatch(r'sein(e|en|er|em|es)', w):
        cands = {i for i in cands if cards[i]['w'].startswith('sein /')} or cands
    if not cands:
        continue
    cands = sorted(cands)
    credit = [i for i in cands if cards[i]['deck'] == 'core'] or cands
    for i in credit:
        cov[cards[i]['id']] += fr / len(credit)
    # keep the reader's map compact: forms that are not just the headword itself, among the top 120k
    if len(form_map) < 120000:
        form_map[w] = [cards[i]['id'] for i in cands][:4]

print(f'{len(form_map)} forms mapped; total frequency of top {N} forms = {total:.3f}')
core_ids = [c['id'] for c in cards if c['deck'] == 'core']
zero = [c['w'] for c in cards if c['deck'] == 'core' and cov[c['id']] == 0]
print('core cards with no frequency:', len(zero), zero[:40])
ranked = sorted(core_ids, key=lambda i: -cov[i])
s = 0
for n, i in enumerate(ranked, 1):
    s += cov[i]
    if n in (100, 500, 1000, 1500, 2000, len(ranked)):
        print(f'top {n} core cards cover {100 * s:.1f}% of running words')
out = {'cov': {k: round(v, 8) for k, v in cov.items() if v > 0}, 'forms': form_map}
with open(os.path.join(ROOT, 'data', 'derived.json'), 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
print('wrote data/derived.json', os.path.getsize(os.path.join(ROOT, 'data', 'derived.json')) // 1024, 'KB')
