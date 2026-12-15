"""Pruebas de navegador de Ceci's Fashion (Playwright + Chrome del sistema, sin red externa).

Uso: python3 -I tools/qa/qa.py [nombre ...]      (sin argumentos corre todas)
Cada prueba imprime PASS nombre o FAIL nombre: motivo. Sale con codigo 1 si alguna falla.
Necesita: pip install playwright pillow  y Chrome en /usr/bin/google-chrome."""
import sys, os, re, threading, contextlib, http.server, functools
from playwright.sync_api import sync_playwright

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
WWW = os.path.join(ROOT, 'www')
CHROME = os.environ.get('QA_CHROME', '/usr/bin/google-chrome')
TESTS = {}
SEED = "(()=>{let a=42;Math.random=()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})()"
SIMPLE = ['title', 'hub', 'shop', 'decor', 'locales', 'settings']
SCREEN_JS = {
    'title': 'goTitle()', 'hub': 'goHub()', 'shop': 'goShop()', 'decor': 'goDecor()',
    'locales': 'goLocales()', 'settings': 'goHub(); openSettings()',
}
_state = {}


def test(name):
    def deco(fn):
        TESTS[name] = fn
        return fn
    return deco


def serve():
    """Sirve www/ en un puerto libre de 127.0.0.1 y devuelve el puerto."""
    if 'port' not in _state:
        class Quiet(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *a): pass
        h = functools.partial(Quiet, directory=WWW)
        srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), h)
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        _state['port'] = srv.server_address[1]
    return _state['port']


def _pw():
    if 'pw' not in _state:
        _state['pw'] = sync_playwright().start()
        _state['br'] = _state['pw'].chromium.launch(executable_path=CHROME, headless=True, args=['--no-sandbox'])
    return _state['br']


@contextlib.contextmanager
def browser(vw=390, vh=844, reduced=False, requests=None):
    """Entrega (page, errors). Solo 127.0.0.1 tiene red; Math.random con semilla; S.review activado."""
    port = serve()
    ctx = _pw().new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=1,
                            reduced_motion='reduce' if reduced else 'no-preference')
    page = ctx.new_page()
    errors = []
    page.add_init_script(SEED)
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    page.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and errors.append('console: ' + m.text))
    if requests is not None:
        page.on('request', lambda r: requests.append(r.url))

    def route(r):
        (r.continue_() if re.match(r'^(http://127\.0\.0\.1[:/]|data:|blob:)', r.request.url) else r.abort())
    ctx.route('**/*', route)
    try:
        page.goto(f'http://127.0.0.1:{port}/', wait_until='load')
        page.wait_for_timeout(2200)
        page.evaluate('S.review = true')
        yield page, errors
    finally:
        ctx.close()


def show(page, screen):
    """screen: title|hub|shop|decor|locales|settings|service:<id>"""
    if screen.startswith('service:'):
        sid = screen.split(':', 1)[1]
        js = f"goHub(); const c = makeClient(); c.svcs = ['{sid}']; startService(c)"
    else:
        js = SCREEN_JS[screen]
    page.evaluate(js)
    page.wait_for_timeout(1200)


def ratio(fg, bg):
    """Contraste WCAG entre dos tuplas RGB (0-255)."""
    def lum(c):
        v = [x / 255 for x in c]
        v = [x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4 for x in v]
        return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]
    a, b = sorted((lum(fg), lum(bg)), reverse=True)
    return (a + 0.05) / (b + 0.05)


def hex_rgb(h):
    h = h.strip().lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


# ---------------------------------------------------------------- pruebas

@test('no_js_errors')
def _():
    with browser(390, 844) as (page, errors):
        for s in SIMPLE + ['service:makeup']:
            show(page, s)
    assert errors == [], errors[:3]


@test('no_horizontal_overflow')
def _():
    bad = []
    for vw, vh in [(320, 568), (360, 640), (390, 844), (768, 1024), (1280, 800)]:
        with browser(vw, vh) as (page, _e):
            for s in ['title', 'hub', 'shop', 'decor', 'locales', 'service:makeup']:
                show(page, s)
                over = page.evaluate('document.documentElement.scrollWidth - innerWidth')
                if over > 0:
                    bad.append(f'{s}@{vw}x{vh}: +{over}px')
    assert not bad, bad


@test('fonts_load_offline')
def _():
    reqs = []
    with browser(390, 844, requests=reqs) as (page, _e):
        page.evaluate("document.fonts.load('italic 700 20px \"Bodoni Moda\"')")
        for spec in ['italic 700 20px "Bodoni Moda"', 'normal 700 20px "Bodoni Moda"', 'normal 500 16px Nunito',
                     'normal 600 16px Nunito', 'normal 700 16px Nunito', 'normal 800 16px Nunito']:
            page.evaluate(f"document.fonts.load('{spec}')")
        page.evaluate('document.fonts.ready')
        page.wait_for_timeout(500)
        missing = [spec for spec in ['italic 700 20px "Bodoni Moda"', 'normal 700 20px "Bodoni Moda"', 'normal 500 16px Nunito',
                                     'normal 600 16px Nunito', 'normal 700 16px Nunito', 'normal 800 16px Nunito']
                   if not page.evaluate(f"document.fonts.check('{spec}')")]
        # check() es verdadero si la fuente no existe; contar caras realmente cargadas
        loaded = page.evaluate("[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family+' '+f.weight+' '+f.style)")
    ext = [u for u in reqs if 'fonts.googleapis.com' in u or 'fonts.gstatic.com' in u]
    assert not ext, ext[:2]
    assert len(loaded) >= 6, f'caras cargadas: {loaded}'
    assert not missing, missing


@test('sw_precaches_fonts')
def _():
    html = open(os.path.join(WWW, 'index.html'), encoding='utf-8').read()
    sw = open(os.path.join(WWW, 'sw.js'), encoding='utf-8').read()
    urls = re.findall(r"url\((fonts/[^)]+)\)", html)
    assert len(urls) >= 8, f'@font-face locales: {len(urls)}'
    absent = [u for u in urls if u not in sw]
    assert not absent, absent
    assert not [u for u in urls if not os.path.exists(os.path.join(WWW, u))], 'archivo de fuente inexistente'


@test('contrast_tokens')
def _():
    with browser(390, 844) as (page, _e):
        tok = page.evaluate("Object.fromEntries(['--muted','--gold-text','--mint','--berry','--pearl'].map(k=>[k,getComputedStyle(document.documentElement).getPropertyValue(k).trim()]))")
        assert all(tok.values()), f'tokens faltantes: {tok}'
        pearl = hex_rgb(tok['--pearl'])
        r = {'muted': ratio(hex_rgb(tok['--muted']), pearl), 'gold-text': ratio(hex_rgb(tok['--gold-text']), pearl),
             'mint': ratio(hex_rgb(tok['--mint']), (255, 255, 255)), 'berry': ratio(hex_rgb(tok['--berry']), pearl)}
        low = {k: round(v, 2) for k, v in r.items() if v < (3 if k == 'berry' else 4.5)}
        assert not low, f'contraste insuficiente: {low}'
        show(page, 'hub')
        page.keyboard.press('Tab')
        oc = page.evaluate('getComputedStyle(document.activeElement).outlineColor')
        assert oc == 'rgb(163, 41, 95)', f'anillo de foco: {oc}'


@test('no_gold_text')
def _():
    js = """() => [...document.querySelectorAll('body *')].filter(e => {
        const r = e.getBoundingClientRect(); if (!r.width || !r.height || getComputedStyle(e).visibility === 'hidden') return false;
        return [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && getComputedStyle(e).color === 'rgb(201, 161, 90)';
      }).map(e => e.tagName + '.' + e.className + ': ' + e.textContent.trim().slice(0, 30))"""
    bad = []
    with browser(390, 844) as (page, _e):
        for s in SIMPLE + ['service:makeup']:
            show(page, s)
            bad += [f'{s}: {x}' for x in page.evaluate(js)]
    assert not bad, bad[:5]


@test('labels_sentence_case')
def _():
    js = """(sels) => sels.flatMap(sel => [...document.querySelectorAll(sel)].filter(e => e.getBoundingClientRect().width).map(e => {
        const c = getComputedStyle(e); return {sel, t: c.textTransform, ls: c.letterSpacing, txt: e.textContent.trim().slice(0, 30)}}))"""
    sels = ['.eyebrow', '.svc-top .t small', '.tray-label', '.badge', '.sample']
    bad, seen = [], 0
    with browser(390, 844) as (page, _e):
        for s in ['title', 'decor', 'locales', 'service:makeup']:
            show(page, s)
            for r in page.evaluate(js, sels):
                seen += 1
                if r['t'] == 'uppercase' or r['ls'] not in ('normal', '0px'):
                    bad.append(f"{s} {r['sel']} '{r['txt']}' {r['t']} {r['ls']}")
        lab = page.evaluate("document.querySelector('#sv-s').textContent")
    assert seen >= 4, f'pocas etiquetas encontradas: {seen}'
    assert not bad, bad[:6]
    assert re.match(r'^\S.*, paso \d+ de \d+$', lab), f'etiqueta de progreso: {lab!r}'


@test('no_middle_dot')
def _():
    bad = []
    with browser(390, 844) as (page, _e):
        for s in ['title', 'hub', 'settings', 'locales', 'service:makeup']:
            show(page, s)
            if ' \u00b7 ' in page.evaluate('document.body.innerText'):
                bad.append(s)
        show(page, 'service:makeup')
        page.evaluate("SV.c.vip = true; renderReq()")
        if ' \u00b7 ' in page.evaluate("document.querySelector('#sv-r').innerText"):
            bad.append('chip de la clienta')
    assert not bad, bad


@test('dots_grouped_by_service')
def _():
    with browser(390, 844) as (page, _e):
        page.evaluate("goHub(); const c = makeClient(); c.svcs = ['skincare', 'makeup']; startService(c)")
        page.wait_for_timeout(1200)
        gaps = page.evaluate("document.querySelectorAll('.dots i.gap').length")
        total = page.evaluate("document.querySelectorAll('.dots i').length")
    assert total > 2 and gaps == 1, f'gaps={gaps} total={total}'


@test('service_stage_big_on_small_phone')
def _():
    with browser(320, 568) as (page, _e):
        show(page, 'service:makeup')
        h = page.evaluate("document.querySelector('#sv-w').clientHeight")
    assert h >= 300, f'#sv-w mide {h}px de alto (se pide >= 300)'


@test('service_hint_not_over_face')
def _():
    bad = []
    for vw, vh in [(390, 844), (320, 568)]:
        with browser(vw, vh) as (page, _e):
            show(page, 'service:makeup')
            r = page.evaluate("""() => { const q = s => document.querySelector(s).getBoundingClientRect(), st = q('#sv-st'), h = q('#sv-h');
                const face = {l: st.left + st.width * .22, r: st.left + st.width * .78, t: st.top + st.height * .05, b: st.top + st.height * .62};
                return {ov: h.left < face.r && h.right > face.l && h.top < face.b && h.bottom > face.t, h: [h.top, h.bottom], face: [face.t, face.b]} }""")
            if r['ov']:
                bad.append(f'{vw}x{vh}: aviso {r["h"]} sobre cara {r["face"]}')
    assert not bad, bad


@test('service_title_not_truncated')
def _():
    with browser(320, 568) as (page, _e):
        show(page, 'service:makeup')
        r = page.evaluate("""() => { const t = document.querySelector('#sv-t'), c = getComputedStyle(t);
            return {txt: t.textContent, sw: t.scrollWidth, cw: t.clientWidth, sh: t.scrollHeight, ch: t.clientHeight, ov: c.textOverflow} }""")
    assert r['txt'] == 'Base de maquillaje', r
    assert r['sw'] <= r['cw'] + 1 and r['sh'] <= r['ch'] + 1, f'titulo cortado: {r}'


@test('all_services_open_without_cutoff')
def _():
    bad = []
    for vw, vh in [(360, 640), (320, 568)]:
        with browser(vw, vh) as (page, errors):
            ids = page.evaluate('DATA.ORDER')
            assert len(ids) == 9, ids
            for sid in ids:
                show(page, 'service:' + sid)
                r = page.evaluate("""() => { const n = document.querySelector('#sv-next').getBoundingClientRect(), t = document.querySelector('.tray');
                    return {nb: n.bottom, ih: innerHeight, sc: t.scrollHeight, cl: t.clientHeight} }""")
                if r['nb'] > r['ih'] + 0.5 or r['sc'] > r['cl'] + 1:
                    bad.append(f'{sid}@{vw}x{vh}: {r}')
            if errors:
                bad.append(f'errores JS @{vw}x{vh}: {errors[:2]}')
    assert not bad, bad[:4]


@test('tap_targets_44')
def _():
    js = """() => [...document.querySelectorAll('button')].filter(b => { const r = b.getBoundingClientRect(); return r.width && r.height && getComputedStyle(b).visibility !== 'hidden' && (r.width < 43.5 || r.height < 43.5) })
        .map(b => { const r = b.getBoundingClientRect(); return (b.id ? '#' + b.id : '.' + String(b.className).split(' ')[0]) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height) })"""
    bad = []
    with browser(390, 844) as (page, _e):
        for s in ['hub', 'shop', 'decor', 'locales', 'service:makeup']:
            show(page, s)
            bad += [f'{s}: {x}' for x in page.evaluate(js)]
    assert not bad, f'{len(bad)} botones < 44px: ' + '; '.join(bad[:8])


@test('press_feedback')
def _():
    probes = [('hub', '#hb-go'), ('hub', '#hb-gift'), ('hub', '.bottomnav button:not(.on)'), ('shop', '.tab:not(.on)'), ('service:brows', '.opt')]
    bad, tested = [], 0
    with browser(390, 844) as (page, _e):
        for scr, sel in probes:
            show(page, scr)
            loc = page.locator(sel).first
            if not loc.count():
                continue
            tested += 1
            box = loc.bounding_box()
            page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
            page.mouse.down()
            page.wait_for_timeout(250)
            tf = loc.evaluate('e => getComputedStyle(e).transform')
            page.mouse.up()
            if tf == 'none':
                bad.append(f'{scr} {sel}')
    assert tested >= 5, f'solo se probaron {tested} controles'
    assert not bad, f'sin respuesta al pulsar: {bad}'


def _coins_num(page):
    return page.evaluate("parseInt(document.querySelector('[data-coins]').textContent.replace(/\\D/g, ''), 10)")


@test('coins_count_up')
def _():
    with browser(390, 844) as (page, _e):
        show(page, 'hub')
        before = _coins_num(page)
        page.evaluate('S.coins += 500; refreshCoins()')
        target = page.evaluate('S.coins')
        page.wait_for_timeout(150)
        mid = _coins_num(page)
        assert before < mid < target, f'a los 150 ms el contador debia ir de {before} hacia {target}, pero muestra {mid}'
        page.wait_for_timeout(750)
        final = page.evaluate("document.querySelector('[data-coins]').textContent === fmt(S.coins)")
        assert final, f'a los 900 ms el contador debia mostrar {target} y muestra {_coins_num(page)}'


@test('coins_reduced_motion')
def _():
    with browser(390, 844, reduced=True) as (page, _e):
        show(page, 'hub')
        page.evaluate('S.coins += 500')
        ok = page.evaluate("(refreshCoins(), document.querySelector('[data-coins]').textContent === fmt(S.coins))")
        assert ok, 'con movimiento reducido el saldo debe quedar al instante'


@test('icons_spec')
def _():
    from PIL import Image
    want = [('www/icons/icon-512.png', 512, 'RGBA'), ('www/icons/icon-192.png', 192, 'RGBA'),
            ('www/icons/maskable-512.png', 512, 'RGBA'), ('www/icons/apple-touch-icon.png', 180, 'RGB'),
            ('www/icons/favicon-64.png', 64, 'RGBA')]
    for d, px, fg in [('mdpi', 48, 108), ('hdpi', 72, 162), ('xhdpi', 96, 216), ('xxhdpi', 144, 324), ('xxxhdpi', 192, 432)]:
        want += [(f'android-res/mipmap-{d}/ic_launcher.png', px, 'RGBA'), (f'android-res/mipmap-{d}/ic_launcher_round.png', px, 'RGBA'),
                 (f'android-res/mipmap-{d}/ic_launcher_foreground.png', fg, 'RGBA')]
    bad = []
    for rel, px, mode in want:
        im = Image.open(os.path.join(ROOT, rel))
        if im.size != (px, px) or im.mode != mode:
            bad.append(f'{rel}: {im.size} {im.mode}, esperaba {px}x{px} {mode}')
        elif rel.endswith('_foreground.png'):
            # los foreground viejos medían 66.7% (la plantilla llena de Android); los nuevos 64.1-64.8% (dibujo visible 62% + borde suave)
            x0, y0, x1, y1 = im.getchannel('A').getbbox()
            ancho = max(x1 - x0, y1 - y0) / px
            if ancho > 0.65:
                bad.append(f'{rel}: el dibujo ocupa {ancho:.1%} del lienzo, maximo 65%')
    assert not bad, '; '.join(bad)


def main(argv):
    names = argv or list(TESTS)
    unknown = [n for n in names if n not in TESTS]
    if unknown:
        print('Pruebas desconocidas:', ', '.join(unknown)); return 2
    failed = 0
    for n in names:
        try:
            TESTS[n]()
            print('PASS', n)
        except Exception as e:
            failed += 1
            print(f'FAIL {n}: {str(e)[:400]}')
    if 'pw' in _state:
        _state['br'].close(); _state['pw'].stop()
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
