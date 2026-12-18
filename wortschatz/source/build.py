#!/usr/bin/env python3
"""Build Wortschatz into ../ (a single self-contained index.html plus PWA files).

The decks (data/*.txt), drills (data/drills.txt), texts (data/texts.json) and derived data
(data/derived.json, made by tools/derive.py) are parsed, checked and embedded as src/content.js.
Usage: python3 build.py
"""
import hashlib, json, os, re, shutil, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, 'src')
OUT = os.path.dirname(ROOT)  # wortschatz/
sys.path.insert(0, os.path.join(ROOT, 'tools'))
from decks import load_decks, load_ff_tags  # noqa: E402

JS = ['engine.js', 'content.js', 'plan.js', 'logic.js', 'db.js', 'ui_core.js', 'ui_hub.js', 'ui_cards.js', 'ui_drills.js', 'ui_reader.js', 'ui_more.js', 'boot.js']
FF_FIRST = ['aktuell', 'eventuell', 'konsequent', 'also', 'bald', 'bekommen', 'Gift']  # the research's "this week" list
UNITS = ['Basics', 'Cases, present tense', 'Articles, simple past', 'Verbs with prefixes; adjective endings',
         'Prepositions, reflexives', 'Conjunctions, comparatives', 'Perfect tenses and participles', 'Werden, relative clauses',
         'Passive voice', 'Modal verbs', 'Infinitive usages', 'Da-compounds', 'Extended adjective constructions',
         'Subjunctive I', 'Subjunctive II', 'Finishing touches']


def fail(msg):
    print('BUILD ERROR:', msg)
    sys.exit(1)


def short_id(*parts):
    return hashlib.md5('|'.join(parts).encode()).hexdigest()[:8]


def parse_drills(path):
    sections, cur = {}, None
    with open(path, encoding='utf-8') as f:
        for n, line in enumerate(f, 1):
            line = line.rstrip('\n')
            if not line.strip() or line.startswith('#'):
                continue
            m = re.fullmatch(r'\[(\w+)\]', line.strip())
            if m:
                cur = m.group(1); sections[cur] = []; continue
            sections[cur].append((n, line.split('|')))
    out = {}
    ROLE = {'*': 'f', '^': 'e', '=': 'c', '~': 's', '-': 'p', '#': 'a', '@': 'n'}

    def toks(sentence, where):
        ts = []
        for t in sentence.split(' '):
            if t and t[0] in ROLE and len(t) > 1:
                ts.append([t[1:], ROLE[t[0]]])
            else:
                ts.append([t, ''])
        return ts

    def need(fields, k, where):
        if len(fields) != k:
            fail(f'drills.txt:{where}: want {k} fields, got {len(fields)}: {"|".join(fields)[:60]}')

    verbs = []
    for n, f in sections['verbs']:
        need(f, 4, n)
        u, s, en, hint = f
        t = toks(s, n)
        roles = [r for _, r in t]
        if roles.count('f') != 1:
            fail(f'drills.txt:{n}: a verbs item needs exactly one *finite verb')
        if roles.count('c') > 1 or roles.count('s') > 1:
            fail(f'drills.txt:{n}: at most one =opener and one ~verb')
        if roles.count('c') and not roles.count('s'):
            fail(f'drills.txt:{n}: an =opener needs a ~verb')
        verbs.append({'id': short_id('v', s), 'u': int(u), 't': t, 'en': en, 'hint': hint})
    out['verbs'] = verbs
    out['case'] = []
    for n, f in sections['case']:
        need(f, 6, n)
        u, s, q, a, b, why = f
        out['case'].append({'id': short_id('c', s, q), 'u': int(u), 's': s, 'q': q, 'a': a, 'b': b, 'why': why})
    out['ff'] = []
    for n, f in sections['ff']:
        need(f, 5, n)
        w, s, a, b, note = f
        stem = w.lower()[:max(4, len(w) - 3)]
        if stem not in s.lower():
            fail(f'drills.txt:{n}: sentence lacks {w}')
        out['ff'].append({'id': short_id('f', w, s), 'w': w, 's': s, 'a': a, 'b': b, 'note': note})
    out['shift'] = []
    rules = {'tz', 'ts', 'ppf', 'pf', 'kch', 'dt', 'thd', 'ghch'}
    for n, f in sections['shift']:
        need(f, 4, n)
        r, de, en, mean = f
        if r not in rules:
            fail(f'drills.txt:{n}: unknown rule {r}')
        out['shift'].append({'id': short_id('s', de), 'r': r, 'de': de, 'en': en, 'mean': mean})
    out['bracket'] = []
    for n, f in sections['bracket']:
        need(f, 5, n)
        u, s, a, b, c = f
        t = toks(s, n)
        roles = [r for _, r in t]
        if roles.count('a') != 1 or roles.count('n') != 1 or roles.index('a') > roles.index('n'):
            fail(f'drills.txt:{n}: a bracket item needs one #article before one @noun')
        out['bracket'].append({'id': short_id('b', s), 'u': int(u), 't': t, 'a': a, 'b': b, 'c': c})
    out['mc'] = []
    for n, f in sections['mc']:
        need(f, 8, n)
        u, topic, s, q, a, b, c, why = f
        if topic not in ('passiv', 'konj', 'da'):
            fail(f'drills.txt:{n}: unknown topic {topic}')
        out['mc'].append({'id': short_id('m', s, q), 'u': int(u), 'topic': topic, 's': s, 'q': q, 'a': a, 'b': b, 'c': c, 'why': why})
    out['particle'] = []
    for n, f in sections['particle']:
        need(f, 6, n)
        s, p, q, a, b, c = f
        out['particle'].append({'id': short_id('p', s), 's': s, 'p': p, 'q': q, 'a': a, 'b': b, 'c': c})
    out['precheck'] = []
    for n, f in sections['precheck']:
        need(f, 4, n)
        s, k, fix, why = f
        if k not in ('v2', 'end', 'subj', 'es'):
            fail(f'drills.txt:{n}: unknown check {k}')
        out['precheck'].append({'id': short_id('k', s), 's': s, 'k': k, 'fix': [x.strip() for x in fix.split(';')], 'why': why})
    out['compose'] = []
    for n, f in sections['compose']:
        need(f, 3, n)
        q, ans, k = f
        out['compose'].append({'id': short_id('w', q), 'q': q, 'ans': [x.strip() for x in ans.split(';')], 'k': k})
    return out


def main():
    cards = load_decks(ROOT)
    tags = load_ff_tags(ROOT)
    derived_path = os.path.join(ROOT, 'data', 'derived.json')
    if not os.path.exists(derived_path):
        fail('data/derived.json is missing: run tools/derive.py first')
    derived = json.load(open(derived_path, encoding='utf-8'))
    cov = derived['cov']
    # false-friend warnings on core cards
    used_tags = set()
    for c in cards:
        c['ff'] = ''
        if c['deck'] == 'ff':
            c['ff'] = c['note']
        elif (c['w'], c['pos']) in tags:
            c['ff'] = tags[(c['w'], c['pos'])]; used_tags.add((c['w'], c['pos']))
    missing = set(tags) - used_tags
    if missing:
        fail(f'ff_tags.txt names cards that do not exist: {sorted(missing)}')
    # order: core by frequency share (most common first), every other deck in file order
    core = [c for c in cards if c['deck'] == 'core']
    core.sort(key=lambda c: -cov.get(c['id'], 0))
    for r, c in enumerate(core, 1):
        c['rank'] = r
    others = [c for c in cards if c['deck'] != 'core']
    for c in others:
        c['rank'] = 0
    ordered = core + others
    idx = {c['id']: i for i, c in enumerate(ordered)}
    rows = [[c['id'], c['deck'], c['w'], c['pos'], c['g'], c['pl'], c['en'], c['ex'], c['exen'], c['note'], c['ff'],
             round(cov.get(c['id'], 0) * 1e6, 1), c['rank']] for c in ordered]
    ff_stream = [idx[f'core:{w}'] if f'core:{w}' in idx else idx[f'ff:{w}'] for w in FF_FIRST]
    ff_stream += [idx[c['id']] for c in ordered if c['ff'] and idx[c['id']] not in ff_stream]
    forms = {}
    for form, ids in derived['forms'].items():
        ii = [idx[i] for i in ids if i in idx]
        if ii:
            forms[form] = ii[0] if len(ii) == 1 else ii
    drills = parse_drills(os.path.join(ROOT, 'data', 'drills.txt'))
    texts = json.load(open(os.path.join(ROOT, 'data', 'texts.json'), encoding='utf-8'))
    content = ('/* Generated by build.py from data/. Decks and drills: CC BY-SA 4.0 (see LICENSE). */\n'
               f'const CARDS = {json.dumps(rows, ensure_ascii=False, separators=(",", ":"))};\n'
               f'const FF_STREAM = {json.dumps(ff_stream)};\n'
               f'const FORMS = {json.dumps(forms, ensure_ascii=False, separators=(",", ":"))};\n'
               f'const DRILLS = {json.dumps(drills, ensure_ascii=False, separators=(",", ":"))};\n'
               f'const TEXTS = {json.dumps(texts, ensure_ascii=False, separators=(",", ":"))};\n'
               f'const UNITS = {json.dumps(UNITS)};\n')
    with open(os.path.join(SRC, 'content.js'), 'w', encoding='utf-8') as f:
        f.write(content)

    def read(name):
        with open(os.path.join(SRC, name), encoding='utf-8') as f:
            return f.read()
    css = read('style.css')
    js = '\n;\n'.join(f'/* ==== {n} ==== */\n' + read(n) for n in JS)
    html = f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#15131f">
<meta name="description" content="Wortschatz: German for reading, media and texting, built from an evidence-based plan.">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png">
<link rel="apple-touch-icon" href="apple-touch-icon.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Wortschatz">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Press+Start+2P&display=swap" rel="stylesheet">
<title>Wortschatz</title>
<style>
{css}
</style>
</head>
<body>
<main id="app" aria-live="polite"></main>
<div id="toast" role="status"></div>
<script>
{js}
</script>
</body>
</html>
'''
    version = hashlib.sha1(html.encode()).hexdigest()[:10]
    with open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8') as f:
        f.write(html)
    manifest = {'name': 'Wortschatz', 'short_name': 'Wortschatz', 'start_url': './', 'scope': './', 'display': 'standalone',
                'background_color': '#15131f', 'theme_color': '#15131f',
                'description': 'German for reading, media and texting: spaced cards, reading-grammar drills and a glossed reader.',
                'icons': [{'src': 'icon-192.png', 'sizes': '192x192', 'type': 'image/png'},
                          {'src': 'icon-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any maskable'}]}
    with open(os.path.join(OUT, 'manifest.webmanifest'), 'w') as f:
        json.dump(manifest, f, indent=1)
    sw = f'''/* Wortschatz service worker: works offline; the page itself is fetched fresh when online. */
const VERSION = '{version}';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => {{ e.waitUntil(caches.open('wsz-' + VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); }});
self.addEventListener('activate', e => {{ e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('wsz-') && k !== 'wsz-' + VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); }});
self.addEventListener('fetch', e => {{
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {{
    e.respondWith(caches.open('wsz-fonts').then(c => c.match(req).then(hit => hit || fetch(req).then(res => {{ c.put(req, res.clone()); return res; }}))));
    return;
  }}
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {{
    e.respondWith(fetch(req).then(res => {{ const copy = res.clone(); caches.open('wsz-' + VERSION).then(c => c.put('index.html', copy)); return res; }})
      .catch(() => caches.match('index.html', {{ ignoreSearch: true }})));
    return;
  }}
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
}});
'''
    with open(os.path.join(OUT, 'sw.js'), 'w') as f:
        f.write(sw)
    make_icons()
    for name in ['icon-512.png', 'icon-192.png', 'apple-touch-icon.png']:
        shutil.copy(os.path.join(ROOT, 'icons', name), os.path.join(OUT, name))
    n = {d: sum(1 for c in ordered if c['deck'] == d) for d in ['core', 'ff', 'akad', 'philo', 'chat', 'abk']}
    print(f'built {len(html) // 1024} KB, version {version}; cards {n}; forms {len(forms)}; drills ' +
          ', '.join(f'{k} {len(v)}' for k, v in drills.items()))


def make_icons():
    """A pixel-art treasure chest full of gold, drawn on a 32x32 grid."""
    icon_dir = os.path.join(ROOT, 'icons')
    if os.path.exists(os.path.join(icon_dir, 'icon-512.png')):
        return
    from PIL import Image
    os.makedirs(icon_dir, exist_ok=True)
    art = [
        '................................',
        '................................',
        '................................',
        '..........y.....................',
        '.........yYy..........y.........',
        '..........y..........yYy........',
        '......................y.........',
        '................................',
        '...........ggggggggg............',
        '.........ggGGGgGGGggg...........',
        '.......gggGgggGggGggGgg.........',
        '......BBBBBBBBBBBBBBBBBBBB......',
        '......BbbbbbbbbbbbbbbbbbbB......',
        '......BbbbbbbbbbbbbbbbbbbB......',
        '......BBBBBBBBBBBBBBBBBBBB......',
        '......BwwwwwwwwwwwwwwwwwwB......',
        '......BwBBBBBBBBBBBBBBBBwB......',
        '......BwbbbbbbbYYbbbbbbbwB......',
        '......BwbbbbbbYyyYbbbbbbwB......',
        '......BwbbbbbbYyyYbbbbbbwB......',
        '......BwbbbbbbbYYbbbbbbbwB......',
        '......BwbbbbbbbbbbbbbbbbwB......',
        '......BwbbbbbbbbbbbbbbbbwB......',
        '......BwwwwwwwwwwwwwwwwwwB......',
        '......BBBBBBBBBBBBBBBBBBBB......',
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
        '................................',
    ]
    pal = {'.': (21, 19, 31), 'B': (52, 32, 24), 'b': (122, 72, 44), 'w': (150, 96, 58), 'g': (242, 193, 78),
           'G': (255, 228, 140), 'Y': (255, 236, 160), 'y': (242, 193, 78)}
    im = Image.new('RGB', (32, 32))
    for y, row in enumerate(art):
        for x, ch in enumerate(row):
            im.putpixel((x, y), pal[ch])
    for size, name in [(512, 'icon-512.png'), (192, 'icon-192.png'), (180, 'apple-touch-icon.png')]:
        im.resize((size, size), Image.NEAREST).save(os.path.join(icon_dir, name))


if __name__ == '__main__':
    main()
