#!/usr/bin/env python3
"""End-to-end run on a phone viewport: setup, a full card session, a round at every drill station,
the reader (gloss sheet, sentence mining), every page, a backup round trip and the minimum day.
Fails on any console error or page error.

Usage: python3 -m http.server 8765 (from the repo root), then
       python3 test/ui_flow.py [base_url] [shots_dir]
"""
import asyncio, json, os, random, sys
from playwright.async_api import async_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8765/wortschatz/'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else '/tmp/ws_shots'
os.makedirs(SHOTS, exist_ok=True)
random.seed(4)
errors = []


async def shot(pg, name):
    await pg.screenshot(path=os.path.join(SHOTS, name + '.png'), full_page=False)


async def play_drill(pg, key, shot_name=None):
    await pg.goto(BASE + '#/station/' + key)
    await pg.click('#go')
    async def tryclick(loc):
        try:
            await loc.click(timeout=1500)
            return True
        except Exception:
            return False  # the runner re-rendered under us; look again
    for step in range(300):
        if await pg.locator('text=Round done').count():
            return True
        if shot_name and step == 0:
            await shot(pg, shot_name)
        nxt = pg.locator('#next')
        if await nxt.count():
            await tryclick(nxt); continue
        typed = False
        for sel in ['#fixin', '#cin']:
            inp = pg.locator(sel)
            if await inp.count() and await inp.is_enabled():
                try:
                    await inp.fill('Ich weiß nicht, ob ich kommen kann.', timeout=1500)
                    await inp.press('Enter', timeout=1500)
                except Exception:
                    pass
                typed = True
                break
        if typed:
            continue
        opts = pg.locator('.opt:not([disabled])')
        n = await opts.count()
        if n:
            await tryclick(opts.nth(random.randrange(n))); continue
        none = pg.locator('#none')
        if await none.count() and random.random() < .3:
            await tryclick(none); continue
        toks = pg.locator('.tok:not([disabled])')
        n = await toks.count()
        if n:
            await tryclick(toks.nth(random.randrange(n)))
            await pg.wait_for_timeout(120); continue
        await pg.wait_for_timeout(100)
    raise AssertionError(f'drill {key} did not finish')


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, accept_downloads=True)
        await ctx.route('**/fonts.googleapis.com/**', lambda r: r.abort())
        await ctx.route('**/fonts.gstatic.com/**', lambda r: r.abort())
        pg = await ctx.new_page()
        pg.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' and 'net::ERR' not in m.text else None)
        pg.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))

        # setup
        await pg.goto(BASE)
        await pg.wait_for_selector('text=Willkommen')
        await shot(pg, '01_setup')
        await pg.fill('#sp', 'After my morning coffee, I do my reviews, then the course.')
        await pg.click('#go')
        await pg.wait_for_selector('.logo')
        await pg.wait_for_timeout(300)
        await shot(pg, '02_hub')
        assert await pg.locator('text=Heute').count(), 'no Today panel'

        # cards: a whole session
        await pg.click('a[href="#/karten"] >> nth=0')
        await pg.wait_for_selector('.face.front')
        await shot(pg, '03_card_front')
        answers = 0
        for i in range(120):
            if await pg.locator('text=Today\'s cards are done').count() or await pg.locator('text=Nothing due right now').count():
                break
            await pg.click('#show')
            if i == 0:
                await shot(pg, '04_card_back')
            g = random.choices(['again', 'good', 'easy'], [2, 7, 1])[0]
            await pg.click(f'[data-g="{g}"]')
            answers += 1
        assert await pg.locator('text=Today\'s cards are done').count(), 'session did not finish'
        await shot(pg, '05_cards_done')
        print('card answers:', answers)
        await pg.click('#more5')
        await pg.wait_for_selector('.face.front')
        await pg.keyboard.press('Space'); await pg.keyboard.press('2')
        await pg.goto(BASE + '#/')
        await pg.wait_for_timeout(200)
        known = await pg.locator('.tile .v >> nth=0').inner_text()
        print('words known after session:', known)
        assert int(known.replace(',', '')) >= 8, 'too few words known'

        # werkstatt
        await pg.goto(BASE + '#/werkstatt')
        await shot(pg, '06_werkstatt')
        for k in ['verbs', 'case', 'ff', 'shift', 'chat']:
            await play_drill(pg, k, f'07_drill_{k}')
        await shot(pg, '08_drill_done')
        # unlock everything and do the Akademie
        await pg.goto(BASE + '#/werkstatt')
        await pg.click('#unlockall')
        await play_drill(pg, 'akad', '07_drill_akad')
        await pg.goto(BASE + '#/station/chat')
        await shot(pg, '09_station_chat')

        # reader
        await pg.goto(BASE + '#/lesesaal')
        await shot(pg, '10_lesesaal')
        await pg.click('a[href="#/lesen/kafka"]')
        await pg.wait_for_selector('#rd')
        await shot(pg, '11_reader')
        await pg.click('#rd .w >> text=Ungeziefer')
        await pg.wait_for_selector('.sheet')
        await shot(pg, '12_reader_sheet')
        await pg.click('#mk')
        await pg.wait_for_selector('#aen')
        assert await pg.input_value('#aen') == 'vermin', 'gloss not prefilled'
        await pg.click('#asave')
        await pg.wait_for_selector('#rd')
        # separable verb: "fängt … an" offers an·fangen
        await pg.goto(BASE + '#/lesesaal')
        await pg.fill('#pt', 'Test')
        await pg.fill('#pd', 'Der Film fängt um acht Uhr an. Er hat das Buch gelesen.')
        await pg.click('#psave')
        await pg.wait_for_selector('#rd')
        await pg.click('#rd .w >> text=fängt')
        await pg.wait_for_selector('.sheet')
        first = await pg.locator('.sheet .gl >> nth=0').inner_text()
        assert 'anfangen' in first.replace('·', ''), 'separable look-ahead failed: ' + first
        await shot(pg, '13_separable')
        await pg.click('.sheet-x')
        await pg.click('#done')

        # pages
        for route, name in [('#/woerter', '14_woerter'), ('#/log', '15_log'), ('#/plan', '16_plan'), ('#/settings', '17_settings'), ('#/about', '18_about')]:
            await pg.goto(BASE + route)
            await pg.wait_for_timeout(250)
            await shot(pg, name)
        await pg.goto(BASE + '#/woerter')
        await pg.fill('#wq', 'Haus')
        await pg.wait_for_timeout(500)
        await pg.click('.wrow >> nth=0')
        await pg.wait_for_selector('.sheet')
        await shot(pg, '19_word_sheet')
        await pg.click('.sheet-x')

        # backup round trip
        await pg.goto(BASE + '#/settings')
        async with pg.expect_download() as dl:
            await pg.click('#exp')
        path = await (await dl.value).path()
        data = json.load(open(path))
        assert data['app'] == 'wortschatz' and len(data['cards']) >= 10, 'bad backup'
        n_cards = len(data['cards'])
        await pg.evaluate('wipeAll()')
        await pg.set_input_files('#imp', path)
        await pg.wait_for_timeout(600)
        restored = await pg.evaluate('Object.keys(MEM.cards).length')
        assert restored == n_cards, f'restore lost cards: {restored} vs {n_cards}'
        async with pg.expect_download() as dl2:
            await pg.goto(BASE + '#/settings')
            await pg.click('#anki')
        anki = open(await (await dl2.value).path(), encoding='utf-8').read().splitlines()
        assert anki[0] == '#separator:tab' and len(anki) > 10, 'bad anki export'

        # minimum day
        await pg.goto(BASE + '#/')
        await pg.click('[data-crunch]')
        await pg.wait_for_selector('text=minimum day')
        await shot(pg, '20_crunch')
        await pg.click('[data-uncrunch]')
        await pg.wait_for_selector('text=Busy day?')

        # a second day: reviews come due and the queue starts with them
        await pg.evaluate("""() => { const t = today(); for (const c of Object.values(MEM.cards)) { if (c.state === 'review' && !c.susp) { c.due = t; c.last -= 3 * DAY; saveCard(c); } } kvSet('sess:cards', null); }""")
        await pg.goto(BASE + '#/karten')
        await pg.wait_for_selector('.face.front')
        tag = await pg.locator('.face.front .tag').inner_text()
        assert tag == 'REVIEW', 'reviews should come first, got ' + tag
        await shot(pg, '21_review_card')

        await b.close()
    if errors:
        print('\n'.join(errors[:30]))
        raise SystemExit(f'{len(errors)} errors')
    print('UI flow OK; screenshots in', SHOTS)


asyncio.run(main())
