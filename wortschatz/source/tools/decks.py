"""Shared deck loader for build.py and the tools. Pure standard library."""
import os, re

DECKS = [  # (deck id, files) in the order decks are listed in the game
    ('core', [f'core_0{i}.txt' for i in range(1, 10)]),
    ('ff', ['ff.txt']),
    ('akad', ['akad.txt']),
    ('philo', ['philo.txt']),
    ('chat', ['chat.txt']),
    ('abk', ['abk.txt']),
]


def keys_of(w):
    """Lookup keys for a headword: 'an·fangen' -> ['anfangen'], 'der / die / das' -> ['der', 'die', 'das']."""
    out = []
    for part in re.split(r'\s*/\s*', w):
        part = re.sub(r'\(.*?\)', '', part).replace('·', '').strip().lower()
        part = re.sub(r'^(der|die|das) (?=\w)', '', part) if ' ' in part and part.split()[0] in ('der', 'die', 'das') and len(part.split()) == 2 else part
        if part:
            out.append(part)
    return out


def slug(w):
    s = w.replace('·', '').replace(' / ', '_').strip()
    s = re.sub(r'[\s/]+', '_', s)
    s = re.sub(r'[?!.…,]', '', s)
    return s


def load_decks(root):
    cards, seen = [], set()
    for deck, files in DECKS:
        for name in files:
            with open(os.path.join(root, 'data', name), encoding='utf-8') as f:
                for line in f:
                    line = line.rstrip('\n')
                    if not line.strip() or line.startswith('#'):
                        continue
                    w, pos, g, pl, en, ex, exen, note = [x.strip() for x in line.split('|')]
                    cid = f'{deck}:{slug(w)}'
                    if cid in seen:
                        cid += ':' + pos
                    seen.add(cid)
                    cards.append({'id': cid, 'deck': deck, 'w': w, 'pos': pos, 'g': g, 'pl': pl, 'en': en,
                                  'ex': ex, 'exen': exen, 'note': note, 'keys': keys_of(w)})
    return cards


def load_ff_tags(root):
    tags = {}
    with open(os.path.join(root, 'data', 'ff_tags.txt'), encoding='utf-8') as f:
        for line in f:
            line = line.rstrip('\n')
            if not line.strip() or line.startswith('#'):
                continue
            w, pos, warn = line.split('|')
            tags[(w, pos)] = warn
    return tags
