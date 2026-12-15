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


@test('cut_script')
def _():
    import shutil, subprocess, tempfile, json
    from PIL import Image, ImageDraw
    tmp = tempfile.mkdtemp(prefix='cut_')
    try:
        www = os.path.join(tmp, 'www')
        shutil.copytree(WWW, www)
        ids = [f'prueba_{i}' for i in range(9)]
        sheet = Image.new('RGB', (900, 900), (0x20, 0xb2, 0xc4))
        d = ImageDraw.Draw(sheet)
        cols = [(200, 30, 30), (240, 160, 20), (230, 230, 40), (60, 60, 200), (160, 40, 180), (40, 40, 40), (250, 250, 250), (150, 90, 40), (250, 100, 170)]
        for i, c in enumerate(cols):
            cx, cy = (i % 3) * 300 + 150, (i // 3) * 300 + 150
            d.ellipse([cx - 100, cy - 100, cx + 100, cy + 100], fill=c)
        sheet_path = os.path.join(tmp, 'hoja.png')
        sheet.save(sheet_path)
        gj = os.path.join(tmp, 'grupos.json')
        json.dump({'prueba': {'grid': [3, 3], 'ids': ids}}, open(gj, 'w'))
        script = os.path.join(ROOT, 'tools', 'recortar_muebles.py')

        def run(*a):
            r = subprocess.run([sys.executable, '-I', script, *a], capture_output=True, text=True, timeout=180)
            assert r.returncode == 0, (r.stderr or r.stdout)[-300:]

        run(sheet_path, 'prueba', '--www', www, '--grupos-json', gj)
        for i in ids:
            im = Image.open(os.path.join(www, 'img', 'room', i + '.webp'))
            assert max(im.size) <= 512, f'{i}: lado mayor {max(im.size)}'
            assert im.mode == 'RGBA' and im.getpixel((0, 0))[3] == 0, f'{i}: el fondo turquesa no quedo transparente'
        art = open(os.path.join(www, 'js', 'roomart.js'), encoding='utf-8').read()
        assert art.startswith('/*') and 'const ROOMART = ' in art, 'roomart.js no declara ROOMART'
        assert all(f'"{i}"' in art for i in ids), 'faltan ids en roomart.js'
        sw1 = open(os.path.join(www, 'sw.js'), encoding='utf-8').read()
        assert all(f'img/room/{i}.webp' in sw1 for i in ids), 'faltan imagenes en ROOMIMG de sw.js'
        run(sheet_path, 'prueba', '--www', www, '--grupos-json', gj)
        assert open(os.path.join(www, 'js', 'roomart.js'), encoding='utf-8').read() == art, 'roomart.js cambia al repetir'
        assert open(os.path.join(www, 'sw.js'), encoding='utf-8').read() == sw1, 'sw.js cambia al repetir'
        full = Image.new('RGB', (400, 300), (230, 200, 210))
        ImageDraw.Draw(full).rectangle([40, 40, 360, 260], fill=(180, 90, 120))
        fp = os.path.join(tmp, 'papel.png')
        full.save(fp)
        run('--completa', 'wall_prueba', fp, '--www', www)
        w = Image.open(os.path.join(www, 'img', 'room', 'wall_prueba.webp'))
        assert w.size[0] == 800, f'ancho {w.size[0]}'
        assert w.mode == 'RGB' or w.getchannel('A').getextrema()[0] == 255, 'la imagen completa no debe tener transparencia'
        # las pruebas no deben ensuciar el repositorio
        meta = os.path.join(ROOT, 'tools', 'room_meta.json')
        assert not os.path.exists(meta) or 'prueba' not in open(meta, encoding='utf-8').read(), 'la prueba escribio en tools/room_meta.json'
        assert 'prueba' not in open(os.path.join(WWW, 'sw.js'), encoding='utf-8').read(), 'la prueba escribio en www/sw.js'
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


@test('cut_removes_teal_shadow')
def _():
    # Gemini pinta una sombra turquesa oscura bajo cada objeto aunque se le pida que no: el recorte debe tratarla como fondo
    import shutil, subprocess, tempfile, json
    from PIL import Image, ImageDraw, ImageFilter
    tmp = tempfile.mkdtemp(prefix='cutsh_')
    try:
        www = os.path.join(tmp, 'www')
        shutil.copytree(WWW, www)
        sh = Image.new('RGB', (400, 400), (0x20, 0xb2, 0xc4))
        shadow = Image.new('RGB', (400, 400), (0x20, 0xb2, 0xc4))
        ImageDraw.Draw(shadow).ellipse([110, 267, 290, 303], fill=(0x14, 0x7c, 0x8c))
        shadow = shadow.filter(ImageFilter.GaussianBlur(4))
        sh.paste(shadow)
        ImageDraw.Draw(sh).ellipse([100, 70, 300, 270], fill=(250, 100, 170))
        sp = os.path.join(tmp, 'hoja.png')
        sh.save(sp)
        gj = os.path.join(tmp, 'grupos.json')
        json.dump({'sombra': {'grid': [1, 1], 'ids': ['sombra_0']}}, open(gj, 'w'))
        r = subprocess.run([sys.executable, '-I', os.path.join(ROOT, 'tools', 'recortar_muebles.py'), sp, 'sombra', '--www', www, '--grupos-json', gj], capture_output=True, text=True, timeout=180)
        assert r.returncode == 0, (r.stderr or r.stdout)[-300:]
        im = Image.open(os.path.join(www, 'img', 'room', 'sombra_0.webp'))
        assert im.size[1] <= 212, f'la sombra turquesa quedo en la pieza: alto {im.size[1]} (el objeto mide 201)'
        # el objeto sigue entero y opaco en el centro
        assert im.getpixel((im.size[0] // 2, im.size[1] // 2))[3] >= 250, 'el centro del objeto perdio opacidad'
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


@test('cut_removes_teal_glow')
def _():
    # el resplandor de un foco pintado sobre turquesa queda como un aro verdoso: el recorte no debe dejarlo visible
    import shutil, subprocess, tempfile, json
    import numpy as np
    from PIL import Image
    tmp = tempfile.mkdtemp(prefix='cutgl_')
    try:
        www = os.path.join(tmp, 'www')
        shutil.copytree(WWW, www)
        yy, xx = np.mgrid[0:400, 0:400]
        r = np.hypot(xx - 200, yy - 200)
        bg = np.array([0x20, 0xb2, 0xc4], np.float32)
        cream = np.array([250, 240, 200], np.float32)
        t = np.clip((110 - r) / 50, 0, 1)[..., None]           # 1 en el centro, 0 a 110 px: resplandor que se funde con el fondo
        core = (r < 60)[..., None]
        img = np.where(core, cream, bg + (cream - bg) * t * .8)
        sp = os.path.join(tmp, 'hoja.png')
        Image.fromarray(img.astype(np.uint8)).save(sp)
        gj = os.path.join(tmp, 'grupos.json')
        json.dump({'brillo': {'grid': [1, 1], 'ids': ['lamp_brillo']}}, open(gj, 'w'))
        r_ = subprocess.run([sys.executable, '-I', os.path.join(ROOT, 'tools', 'recortar_muebles.py'), sp, 'brillo', '--www', www, '--grupos-json', gj], capture_output=True, text=True, timeout=180)
        assert r_.returncode == 0, (r_.stderr or r_.stdout)[-300:]
        px = np.asarray(Image.open(os.path.join(www, 'img', 'room', 'lamp_brillo.webp')).convert('RGBA')).astype(int)
        vis = px[..., 3] >= 40
        teal = np.minimum(px[..., 1], px[..., 2]) - px[..., 0]
        bad = int((vis & (teal > 30)).sum())
        assert bad == 0, f'{bad} pixeles visibles con tinte turquesa en el resplandor'
        assert (px[..., 3] >= 250).sum() > 8000, 'el nucleo del foco perdio opacidad'
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


@test('cut_neutralizes_sheer_blue')
def _():
    # una cortina transparente pintada sobre turquesa queda azulada al quitar el fondo: en las piezas "sheer" debe salir blanca;
    # y esa correccion no puede tocar las piezas que son azules de verdad (la ventana nocturna)
    import shutil, subprocess, tempfile, json
    import numpy as np
    from PIL import Image
    tmp = tempfile.mkdtemp(prefix='cutsh_')
    try:
        bg = np.array([0x20, 0xb2, 0xc4], np.float32)
        cream = np.array([250, 240, 200], np.float32)
        navy = np.array([0x26, 0x32, 0x4f], np.float32)

        def hoja(path, bloque, centro):
            img = np.tile(bg, (400, 400, 1))
            img[60:340, 60:340] = centro
            img[100:300, 100:140] = bloque
            Image.fromarray(img.astype(np.uint8)).save(path)

        def corta(id_, bloque, centro):
            www = os.path.join(tmp, 'www_' + id_)
            shutil.copytree(WWW, www)
            sp = os.path.join(tmp, id_ + '.png')
            hoja(sp, bloque, centro)
            gj = os.path.join(tmp, id_ + '.json')
            json.dump({'g': {'grid': [1, 1], 'ids': [id_]}}, open(gj, 'w'))
            r_ = subprocess.run([sys.executable, '-I', os.path.join(ROOT, 'tools', 'recortar_muebles.py'), sp, 'g', '--www', www, '--grupos-json', gj], capture_output=True, text=True, timeout=180)
            assert r_.returncode == 0, (r_.stderr or r_.stdout)[-300:]
            return np.asarray(Image.open(os.path.join(www, 'img', 'room', id_ + '.webp')).convert('RGBA')).astype(int)

        # cortina: 70 % blanco sobre turquesa = celeste palido (el recorte la deja opaca y azulada), dentro de un marco crema
        sheer = bg * .3 + np.array([250, 250, 250], np.float32) * .7
        px = corta('arq2_ventana', sheer, cream)
        vis = px[..., 3] >= 40
        azul = int((vis & (px[..., 2] - px[..., 0] > 25)).sum())
        assert azul == 0, f'{azul} pixeles visibles azulados en la cortina transparente'
        assert (px[..., 3] >= 250).sum() > 20000, 'el marco crema perdio opacidad'
        # una pieza azul de verdad conserva su color
        px = corta('arq5_ventanal', navy, cream)
        vis = px[..., 3] >= 250
        azul = int((vis & (px[..., 2] - px[..., 0] > 20)).sum())
        assert azul > 4000, f'la correccion de la cortina destiño una pieza azul ({azul} pixeles azules)'
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


# datos falsos para probar el compositor de cuartos sin depender del arte real (ROOMART y ROOM se mutan, no se reasignan)
FAKE_ROOM = """(() => {
  Object.keys(ROOMART).forEach(k => delete ROOMART[k]);
  const put = k => { ROOMART[k] = { w: 100, h: 100, src: 'img/room/' + k + '.webp' }; };
  Object.keys(DATA.DECOR).forEach(cat => DATA.DECOR[cat].items.forEach(it => { if (it[0] !== 'none') put(cat + '_' + it[0]); }));
  const SL = { x: 0, y: 0, w: 100, h: 100 };
  ROOM.SLOTS = { wall: SL, floor: SL, rug: SL, mirror: SL, lamp: SL, chair: SL, sofa: SL, plant: SL };
  ROOM.ARCH = {}; ROOM.ARCHPOS = {};
  for (let l = 1; l <= 5; l++) { ROOM.ARCH[l] = ['arq' + l + '_a', 'arq' + l + '_b']; ROOM.ARCH[l].forEach(k => { put(k); ROOM.ARCHPOS[k] = SL; }); }
})()"""
FULL_ST = "{ locale: 3, wall: 'rayas', floor: 'madera', rug: 'redonda', mirror: 'redondo', lamp: 'globo', chair: 'tapizada', sofa: 'sofa', plant: 'olivo' }"


@test('room_layers_order')
def _():
    with browser(390, 844) as (page, _e):
        page.evaluate(FAKE_ROOM)
        layers = page.evaluate(f'ROOM.layers({FULL_ST})')
    keys = [l['key'] for l in layers]
    want = ['wall_rayas', 'arq3_a', 'arq3_b', 'floor_madera', 'rug_redonda', 'mirror_redondo', 'lamp_globo', 'chair_tapizada', 'sofa_sofa', 'plant_olivo']
    assert keys == want, f'orden de capas: {keys}'
    assert all(all(isinstance(l.get(p), (int, float)) for p in 'xywh') for l in layers), 'cada capa lleva x, y, w, h'


@test('room_none_has_no_layer')
def _():
    with browser(390, 844) as (page, _e):
        page.evaluate(FAKE_ROOM)
        none_keys = [l['key'] for l in page.evaluate("ROOM.layers({ locale: 1, wall: 'liso', floor: 'cemento', rug: 'none', plant: 'none', mirror: 'simple', lamp: 'foco', chair: 'basica', sofa: 'banca' })")]
        absent = [l['key'] for l in page.evaluate('ROOM.layers({ locale: 2 })')]
    assert not [k for k in none_keys if k.startswith(('rug_', 'plant_'))], f'las opciones none no deben dibujar capa: {none_keys}'
    want = ['wall_liso', 'arq2_a', 'arq2_b', 'floor_cemento', 'mirror_simple', 'lamp_foco', 'chair_basica', 'sofa_banca']
    assert absent == want, f'los valores ausentes usan los de defaults().decor: {absent}'


@test('slice_renders')
def _():
    # rebanada vertical: el local 1 con lo basico se compone con el arte pintado de verdad, sin recurrir al vectorial
    for vw, vh in ((390, 844), (320, 568)):
        with browser(vw, vh) as (page, errors):
            st = '{ locale: 1 }'
            assert page.evaluate(f'ROOM.complete({st})'), f'{vw}x{vh}: falta una pieza o su posicion para el local 1 con lo basico: {page.evaluate(f"ROOM.layers({st}).filter(l => !(ROOMART[l.key] && l.w > 0 && l.h > 0)).map(l => l.key)")}'
            n = page.evaluate(f'ROOM.layers({st}).length')
            page.evaluate('S.locale = 1; goHub()')
            page.wait_for_timeout(500)
            hrefs = page.evaluate("[...document.querySelectorAll('#hb-room svg image')].map(i => i.getAttribute('href'))")
            assert len(hrefs) == n, f'{vw}x{vh}: {len(hrefs)} <image> en el hub y {n} capas'
            sizes = page.evaluate("hs => Promise.all(hs.map(h => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth); i.onerror = () => r(0); i.src = h; })))", hrefs)
            assert all(s > 0 for s in sizes), f'{vw}x{vh}: imagenes que no cargan: {[h for h, s in zip(hrefs, sizes) if not s]}'
            over = page.evaluate('document.documentElement.scrollWidth - window.innerWidth')
            assert over <= 0, f'{vw}x{vh}: desborde horizontal de {over}px'
            assert not errors, errors


@test('hub_card_not_covering_chair')
def _():
    # la tarjeta del cliente no debe tapar la silla del salon (<= 25 % de su caja), con cada silla que ya tenga arte
    for vw, vh in ((390, 844), (360, 640)):
        with browser(vw, vh) as (page, errors):
            chairs = page.evaluate("Object.keys(ROOMART).filter(k => k.startsWith('chair_')).map(k => k.slice(6))")
            assert chairs, 'no hay ninguna silla pintada que probar'
            for ch in chairs:
                page.evaluate(f"() => {{ S.locale = 1; S.decor = Object.assign({{}}, S.decor, {{ chair: '{ch}' }}); goHub(); }}")
                page.wait_for_timeout(900)
                f = page.evaluate("""() => {
                  const c = document.querySelector('#hb-room .client-card').getBoundingClientRect();
                  const im = document.querySelector('#hb-room svg image[href*="chair_"]').getBoundingClientRect();
                  const w = Math.max(0, Math.min(c.right, im.right) - Math.max(c.left, im.left)), h = Math.max(0, Math.min(c.bottom, im.bottom) - Math.max(c.top, im.top));
                  return (w * h) / (im.width * im.height);
                }""")
                assert f <= .25, f'{vw}x{vh}: la tarjeta tapa {f:.0%} de la silla {ch}'


@test('decor_preview_shows_furniture')
def _():
    # la vista previa de Decorar es donde se juzga el mueble: la silla y la banca deben verse enteras (>= 90 % de su caja)
    for vw, vh in ((390, 844), (360, 640)):
        with browser(vw, vh) as (page, errors):
            page.evaluate('S.locale = 1')
            show(page, 'decor')
            page.wait_for_timeout(400)
            r = page.evaluate("""() => {
              const box = document.querySelector('.room-prev').getBoundingClientRect(), out = {};
              document.querySelectorAll('.room-prev svg image').forEach(im => {
                const k = (im.getAttribute('href').match(/(chair|sofa)_[a-z]+/) || [])[0];
                if (!k) return;
                const b = im.getBoundingClientRect();
                const w = Math.max(0, Math.min(b.right, box.right) - Math.max(b.left, box.left)), h = Math.max(0, Math.min(b.bottom, box.bottom) - Math.max(b.top, box.top));
                out[k] = (w * h) / (b.width * b.height);
              });
              return out;
            }""")
            assert len(r) == 2, f'{vw}x{vh}: no estan la silla y la banca en la vista previa: {r}'
            assert all(v >= .9 for v in r.values()), f'{vw}x{vh}: parte visible de los muebles en la vista previa {r}'


@test('room_falls_back_to_vector')
def _():
    with browser(390, 844) as (page, _e):
        page.evaluate(FAKE_ROOM)
        full = page.evaluate(f"(() => {{ const st = {FULL_ST}; return [ROOM.complete(st), ART.room(st)]; }})()")
        page.evaluate("delete ROOMART['chair_tapizada']")
        part = page.evaluate(f"(() => {{ const st = {FULL_ST}; return [ROOM.complete(st), ART.room(st)]; }})()")
    assert full[0] is True and '<image' in full[1] and '<pattern' not in full[1], 'con todas las piezas se compone con imagenes'
    assert part[0] is False and '<pattern' in part[1] and '<image' not in part[1], 'si falta una pieza vuelve al dibujo vectorial'


@test('room_all_locales_all_states')
def _():
    js = """(() => {
      const bad = [];
      for (let l = 1; l <= 5; l++) {
        const states = [{}];
        Object.keys(DATA.DECOR).forEach(cat => DATA.DECOR[cat].items.forEach(it => states.push({ [cat]: it[0] })));
        for (const o of states) {
          const st = Object.assign({ locale: l }, defaults().decor, o);
          let svg = ART.room(st);
          if (typeof svg !== 'string' || !svg.startsWith('<svg')) bad.push('svg ' + JSON.stringify(st));
          S.locale = l; S.decor = Object.assign(defaults().decor, o);
          try { goHub(); } catch (e) { bad.push('goHub ' + JSON.stringify(st) + ' ' + e.message); }
        }
      }
      return bad;
    })()"""
    with browser(390, 844) as (page, errs):
        page.set_default_timeout(180000)
        bad = page.evaluate(js)                       # estado real del juego (ROOMART tal como esta en el repo)
        page.evaluate(FAKE_ROOM)
        bad += page.evaluate(js)
        page.evaluate("Object.keys(ROOMART).forEach(k => delete ROOMART[k])")
        bad += page.evaluate(js)                      # sin piezas (dibujo vectorial)
        page.wait_for_timeout(300)
    assert not bad, bad[:3]
    assert not errs, errs[:3]


@test('locales_thumbs_inline')
def _():
    # un SVG dentro de <img src="data:..."> no carga imagenes externas: con el cuarto pintado las miniaturas deben ir en linea
    with browser(390, 844) as (page, _e):
        page.evaluate(FAKE_ROOM)
        show(page, 'locales')
        info = page.evaluate("""(() => ({
          inline: document.querySelectorAll('.lthumb svg image').length,
          broken: [...document.querySelectorAll('.lthumb img')].filter(i => decodeURIComponent(i.src).includes('<image')).length,
          thumbs: document.querySelectorAll('.lthumb').length }))()""")
    assert info['thumbs'] == 5, info
    assert info['broken'] == 0, f"{info['broken']} miniaturas de Locales llevan <image> dentro de un <img> de datos y se veran vacias"
    assert info['inline'] >= 5, f"las miniaturas pintadas deben ir en linea: {info}"


@test('all_pieces_present')
def _():
    # cada opcion de decoracion (salvo "none") tiene su pieza pintada, y cada local compone completo con cualquier opcion y su arquitectura
    with browser(390, 844) as (page, errors):
        faltan = page.evaluate("""() => {
          const miss = [];
          Object.keys(DATA.DECOR).forEach(cat => DATA.DECOR[cat].items.forEach(it => {
            const id = it[0]; if (id === 'none') return;
            if (!ROOMART[cat + '_' + id]) miss.push('pieza ' + cat + '_' + id);
            for (let l = 1; l <= 5; l++) if (!ROOM.complete({ locale: l, [cat]: id })) miss.push('local ' + l + ' con ' + cat + '_' + id);
          }));
          for (let l = 1; l <= 5; l++) ROOM.layers({ locale: l }).forEach(x => { if (!ROOMART[x.key.split('@')[0]]) miss.push('arquitectura ' + x.key); });
          return [...new Set(miss)];
        }""")
        assert not faltan, f'{len(faltan)} faltantes: {faltan[:8]}'
        assert not errors, errors


@test('locales_look_different')
def _():
    # los cinco locales se distinguen por su arquitectura: capas distintas, y de los locales 2 a 5 al menos dos piezas propias
    with browser(390, 844) as (page, errors):
        keys = page.evaluate("[1, 2, 3, 4, 5].map(l => ROOM.layers({ locale: l }).map(x => x.key).filter(k => k.startsWith('arq')))")
    assert len({','.join(k) for k in keys}) == 5, f'dos locales comparten la misma arquitectura: {keys}'
    assert all(len(k) >= 2 for k in keys), f'un local tiene menos de dos piezas de arquitectura: {keys}'
    assert len(set(keys[2]) - set(keys[1])) >= 1 and len(set(keys[3]) - set(keys[2])) >= 1 and len(set(keys[4]) - set(keys[3])) >= 1, f'cada local sube de nivel con piezas nuevas: {keys}'


@test('hub_pieces_inside_band')
def _():
    # el hub recorta los lados del cuarto en telefonos altos (banda visible ~ x 78 a 322): ningun mueble pintado, con ninguna opcion, puede quedar fuera
    for vw, vh in ((430, 932), (390, 844)):
        with browser(vw, vh) as (page, errors):
            page.evaluate('S.locale = 1; goHub()')
            page.wait_for_timeout(600)
            fuera = page.evaluate("""() => {
              const out = [], W = innerWidth;
              Object.keys(DATA.DECOR).filter(c => c !== 'wall' && c !== 'floor').forEach(cat => DATA.DECOR[cat].items.forEach(it => {
                if (it[0] === 'none') return;
                document.querySelector('#hb-room svg').outerHTML = roomInline(Object.assign({ locale: 1 }, defaults().decor, { [cat]: it[0] }));
                const im = document.querySelector('#hb-room svg image[href*="' + cat + '_' + it[0] + '.webp"]'); if (!im) { out.push(cat + '_' + it[0] + ' sin capa'); return; }
                const r = im.getBoundingClientRect();
                if (r.left < -.5 || r.right > W + .5) out.push(cat + '_' + it[0] + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
              }));
              return out;
            }""")
            assert not fuera, f'{vw}x{vh}: piezas fuera de la banda visible: {fuera}'


@test('neon_fits_band')
def _():
    # el rotulo de neon no puede quedar cortado en ningun local
    for vw, vh in ((430, 932), (390, 844), (360, 640)):
        with browser(vw, vh) as (page, errors):
            for lv in range(1, 6):
                page.evaluate(f'S.locale = {lv}; goHub()')
                page.wait_for_timeout(500)
                r = page.evaluate("""() => [...document.querySelectorAll('#hb-room svg .neon text')].map(t => { const b = t.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right)]; })""")
                assert r, f'local {lv}: sin rotulo de neon'
                assert all(a >= 0 and b <= vw for a, b in r), f'{vw}x{vh} local {lv}: rotulo cortado {r}'


@test('neon_readable_on_walls')
def _():
    # el rotulo se lee sobre cada papel tapiz: contraste >= 3:1 (texto grande) entre su color y el papel donde cae
    from PIL import Image
    with browser(390, 844) as (page, errors):
        paredes = page.evaluate("DATA.DECOR.wall.items.map(i => i[0])")
        colores = {w: page.evaluate(f"ROOM.neon('{w}').core") for w in paredes}
    bajos = []
    for w in paredes:
        im = Image.open(os.path.join(WWW, 'img', 'room', f'wall_{w}.webp')).convert('RGB')
        # el rotulo cae (locales 2 a 5) en x 138..318, y 18..42 de la escena; el papel de 800x533 se escala a 400 de ancho
        box = im.crop((276, 44, 636, 92)).resize((1, 1), Image.BOX).getpixel((0, 0))
        r = ratio(hex_rgb(colores[w]), box)
        if r < 3:
            bajos.append(f'{w} {r:.2f}:1')
    assert not bajos, f'rotulo ilegible sobre: {bajos}'


@test('neon_behind_lamp')
def _():
    # el rotulo es parte de la pared: la lampara, el espejo y los muebles se dibujan encima de el (no al reves)
    with browser(390, 844) as (page, errors):
        pos = page.evaluate("""() => {
          const d = document.createElement('div'); d.innerHTML = ART.room(Object.assign({ locale: 2 }, defaults().decor));
          const kids = [...d.querySelector('svg').children];
          const neon = kids.findIndex(k => k.classList && k.classList.contains('neon'));
          const first = pref => kids.findIndex(k => k.tagName === 'image' && (k.getAttribute('href') || '').includes(pref));
          return { neon, wall: first('wall_'), floor: first('floor_'), lamp: first('lamp_'), mirror: first('mirror_'), chair: first('chair_') };
        }""")
    assert pos['wall'] >= 0 and pos['neon'] > pos['wall'], f'el rotulo va sobre la pared: {pos}'
    assert all(pos['neon'] < pos[k] for k in ('floor', 'lamp', 'mirror', 'chair')), f'la lampara, el espejo y la silla deben quedar encima del rotulo: {pos}'


@test('decor_thumbs_distinct')
def _():
    # en Decorar cada opcion muestra su propia pieza pintada (no el cuarto entero); las opciones "Sin ..." llevan un recuadro con texto
    with browser(390, 844) as (page, errors):
        show(page, 'decor')
        for tab, pref in (('floor', 'floor_'), ('wall', 'wall_'), ('chair', 'chair_'), ('lamp', 'lamp_'), ('mirror', 'mirror_'), ('sofa', 'sofa_')):
            page.click(f'.tab[data-t="{tab}"]')
            page.wait_for_timeout(500)
            srcs = page.evaluate("[...document.querySelectorAll('.card .thumb img')].map(i => i.getAttribute('src'))")
            n = page.evaluate("document.querySelectorAll('.card[data-pv]').length")
            assert len(srcs) == n and len(set(srcs)) == n, f'{tab}: las miniaturas deben ser {n} imagenes distintas: {srcs}'
            assert all(re.search(rf'img/room/{pref}[a-z]+\.webp$', x or '') for x in srcs), f'{tab}: no apuntan a su pieza pintada: {srcs}'
            ok = page.evaluate("Promise.all([...document.querySelectorAll('.card .thumb img')].map(i => i.decode().then(() => i.naturalWidth > 0, () => false)))")
            assert all(ok), f'{tab}: miniaturas que no cargan'
            fuera = page.evaluate("""() => [...document.querySelectorAll('.card .thumb')].filter(t => { const i = t.querySelector('img'); if (!i) return false; const a = t.getBoundingClientRect(), b = i.getBoundingClientRect(); return b.height > a.height + 1 || b.width > a.width + 1; }).length""")
            assert fuera == 0, f'{tab}: {fuera} miniaturas se salen de su recuadro (la pieza queda recortada por el medio)'
        page.click('.tab[data-t="plant"]')
        page.wait_for_timeout(500)
        none = page.evaluate("""() => { const c = document.querySelector('.card[data-pv="none"] .thumb'); return c ? { img: !!c.querySelector('img'), svg: !!c.querySelector('svg'), text: c.textContent.trim() } : null; }""")
        assert none, 'falta la opcion "Sin planta"'
        assert not none['img'] and not none['svg'] and none['text'] == 'Sin planta', f'"Sin planta" lleva un recuadro con texto, no una imagen: {none}'
        assert not errors, errors


@test('room_weight_budget')
def _():
    # todo el arte pintado del cuarto (webp) debe pesar menos de 3 MB para que el juego cargue rapido en el telefono
    d = os.path.join(ROOT, 'www', 'img', 'room')
    total = sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d))
    assert total < 3 * 1024 * 1024, f'www/img/room pesa {total / 1048576:.2f} MB (presupuesto 3 MB)'


@test('room_ambient_motion')
def _():
    # el hub tiene luz de ambiente animada (solo opacity/transform) y con movimiento reducido queda quieta
    probe = """() => {
        const els = [...document.querySelectorAll('#hb-room .amb-light')].filter(e => { const n = getComputedStyle(e).animationName; return n && n !== 'none'; });
        const names = [...new Set(els.map(e => getComputedStyle(e).animationName))];
        const props = new Set();
        for (const sh of document.styleSheets) for (const r of sh.cssRules) {
            if (r.type === CSSRule.KEYFRAMES_RULE && names.includes(r.name)) for (const k of r.cssRules) for (let i = 0; i < k.style.length; i++) props.add(k.style[i]);
        }
        const amb = [...document.querySelectorAll('#hb-room .amb-light')].map(e => getComputedStyle(e).animationName);
        return { n: els.length, names, props: [...props], amb };
    }"""
    with browser(390, 844) as (page, errors):
        show(page, 'hub')
        r = page.evaluate(probe)
        assert r['amb'] and all(n != 'none' for n in r['amb']), f'las capas de luz (.amb-light) deben animarse: {r}'
        extra = [x for x in r['props'] if x not in ('opacity', 'transform')]
        assert not extra, f'la luz de ambiente solo puede animar opacity/transform, anima {extra}'
        assert not errors, errors
    with browser(390, 844, reduced=True) as (page, errors):
        show(page, 'hub')
        r = page.evaluate(probe)
        assert r['amb'], 'con movimiento reducido las capas de luz siguen en el cuarto (solo quietas)'
        assert all(n == 'none' for n in r['amb']), f'con movimiento reducido la luz debe quedar quieta: {r["amb"]}'


@test('room_ambient_every_lamp_and_locale')
def _():
    # cada lampara tiene su halo y cada local su haz de ventana; ninguna capa de luz agrega <image> ni sale de la escena 400x440
    with browser(390, 844) as (page, errors):
        r = page.evaluate("""() => {
            const out = [];
            for (const lv of [1, 2, 3, 4, 5]) for (const lamp of DATA.DECOR.lamp.items.map(i => i[0])) {
                const svg = ART.room(Object.assign({ locale: lv }, defaults().decor, { lamp }));
                const d = new DOMParser().parseFromString(svg, 'image/svg+xml');
                const halo = [...d.querySelectorAll('circle.amb-light')], beam = [...d.querySelectorAll('polygon.amb-light')];
                const bad = halo.filter(c => +c.getAttribute('cx') - +c.getAttribute('r') < 0 || +c.getAttribute('cx') + +c.getAttribute('r') > 400 || +c.getAttribute('cy') + +c.getAttribute('r') > 440).length;
                out.push({ lv, lamp, halo: halo.length, beam: beam.length, bad, imgs: d.querySelectorAll('image').length, layers: ROOM.layers(Object.assign({ locale: lv }, defaults().decor, { lamp })).length });
            }
            return out;
        }""")
        for x in r:
            assert x['halo'] == 1 and x['beam'] == 1, f'local {x["lv"]} lampara {x["lamp"]}: halo {x["halo"]}, haz {x["beam"]} (esperaba 1 y 1)'
            assert x['bad'] == 0, f'local {x["lv"]} lampara {x["lamp"]}: el halo se sale de la escena'
            assert x['imgs'] == x['layers'], f'local {x["lv"]} lampara {x["lamp"]}: la luz no debe agregar <image> ({x["imgs"]} vs {x["layers"]} capas)'
        assert not errors, errors


@test('room_preload')
def _():
    # ROOM.preload(st) crea una Image por cada capa del cuarto y resuelve cuando todas cargaron
    with browser(390, 844) as (page, errors):
        r = page.evaluate("""async () => {
            const st = Object.assign({ locale: 3 }, defaults().decor), n0 = ROOM.layers(st).length, made = [];
            const Orig = window.Image;
            window.Image = function () { const i = new Orig(); made.push(i); return i; };
            const out = ROOM.preload(st);
            window.Image = Orig;
            const ok = out && typeof out.then === 'function';
            if (ok) await out;
            return { n0, made: made.length, ok, loaded: made.every(i => i.complete && i.naturalWidth > 0) };
        }""")
        assert r['ok'], 'ROOM.preload debe devolver una promesa'
        assert r['made'] == r['n0'] and r['n0'] >= 5, f'una Image por capa: capas {r["n0"]}, Image creadas {r["made"]}'
        assert r['loaded'], 'al resolver, todas las imagenes deben estar cargadas'
        assert not errors, errors


@test('smoke_full_flow')
def _():
    """Criterio de cierre del diseno: recorre todos los servicios, cambia una opcion de cada
    categoria de Decorar, se muda de local y mejora un kit, con clics reales, comprobando que las
    monedas (estado y encabezado) y el ambiente (porcentaje y capas del cuarto) se actualizan."""
    bad = []

    def coins_consistent(page, tag):
        page.wait_for_timeout(900)   # el contador del encabezado sube contando (600 ms)
        r = page.evaluate("() => ({ want: fmt(S.coins), shown: [...document.querySelectorAll('[data-coins]')].map(e => e.textContent.trim()) })")
        if not r['shown'] or any(s != r['want'] for s in r['shown']):
            bad.append(f'{tag}: monedas del encabezado {r["shown"]} != estado {r["want"]}')

    def room_hrefs(page):
        return page.evaluate("() => [...document.querySelectorAll('#hb-room image')].map(i => i.getAttribute('href') || i.getAttribute('xlink:href'))")

    def ambient(page):
        return page.evaluate("() => ({ halo: document.querySelectorAll('#hb-room .amb-light.bulb').length, beam: document.querySelectorAll('#hb-room .amb-light.beam').length })")

    with browser(390, 844) as (page, errors):
        page.evaluate('S.coins = 5000000; save(); goHub()')
        page.wait_for_timeout(600)

        # 1. cada servicio: todos sus pasos con el boton de abajo, hasta la pantalla de resultado
        for sid in page.evaluate('DATA.ORDER'):
            before = page.evaluate('({ coins: S.coins, served: S.served })')
            # un cliente real que ya trae los datos del servicio (p. ej. la cera): show() usa un cliente cualquiera
            page.evaluate("""(sid) => { goHub(); let c = makeClient(), t = 0; while (!c.svcs.includes(sid) && t++ < 300) c = makeClient();
                if (!c.svcs.includes(sid)) throw new Error('sin cliente con ' + sid); c.svcs = [sid]; startService(c) }""", sid)
            page.wait_for_timeout(1200)
            n = page.evaluate('SV.steps.length')
            if n < 1 or 'paso 1 de' not in page.inner_text('#sv-s'):
                bad.append(f'{sid}: no abre en el paso 1 ({n} pasos)'); continue
            for i in range(n):
                page.click('#sv-next')
                page.wait_for_timeout(250)
            try:
                page.wait_for_selector('#rv-next', timeout=4000)
            except Exception:
                bad.append(f'{sid}: no llega a la pantalla de resultado tras {n} pasos'); continue
            after = page.evaluate('({ coins: S.coins, served: S.served })')
            if after['served'] != before['served'] + 1 or after['coins'] < before['coins']:
                bad.append(f'{sid}: servicio no registrado {before} -> {after}')
            page.click('#rv-next')
            page.wait_for_selector('.hub', timeout=3000)
            coins_consistent(page, f'tras servicio {sid}')

        # 2. Decorar: comprar la opcion de mas ambiente de cada categoria
        page.click('[data-nav=decor]')
        for cat in page.evaluate('Object.keys(DATA.DECOR)'):
            page.click(f'[data-t={cat}]')
            page.wait_for_timeout(250)
            it = page.evaluate(f"(() => {{ const items = DATA.DECOR['{cat}'].items.filter(i => i[0] !== S.decor['{cat}'] && i[0] !== 'none'); items.sort((a, b) => b[3] - a[3]); return items[0] }})()")
            if not it:
                bad.append(f'{cat}: no hay opcion distinta para comprar'); continue
            pre = page.evaluate('({ coins: S.coins, amb: ambience() })')
            if page.locator(f'[data-buy="{it[0]}"]').count():
                page.click(f'[data-buy="{it[0]}"]')
                expect_coins = pre['coins'] - it[2]
            else:
                page.click(f'[data-use="{it[0]}"]')
                expect_coins = pre['coins']
            page.wait_for_timeout(300)
            post = page.evaluate(f"({{ coins: S.coins, amb: ambience(), use: S.decor['{cat}'], label: document.querySelector('.room-prev .amb').textContent }})")
            if post['use'] != it[0]:
                bad.append(f'{cat}: la opcion {it[0]} no quedo en uso ({post["use"]})')
            if post['coins'] != expect_coins:
                bad.append(f'{cat}/{it[0]}: monedas {post["coins"]} != esperadas {expect_coins}')
            if post['amb'] < pre['amb'] or f'+{post["amb"]}%' not in post['label']:
                bad.append(f'{cat}/{it[0]}: ambiente {pre["amb"]} -> {post["amb"]}, etiqueta "{post["label"]}"')
        coins_consistent(page, 'tras Decorar')
        page.click('[data-nav=hub]')
        page.wait_for_selector('.hub', timeout=3000)
        hrefs = ' '.join(h or '' for h in room_hrefs(page))
        for cat in page.evaluate('Object.keys(DATA.DECOR)'):
            use = page.evaluate(f"S.decor['{cat}']")
            if use != 'none' and f'img/room/{cat}_{use}.webp' not in hrefs:
                bad.append(f'cuarto del salon no dibuja {cat}_{use}')
        if ambient(page) != {'halo': 1, 'beam': 1}:
            bad.append(f'luz ambiental tras Decorar: {ambient(page)}')

        # 3. mudarse de local (cada paso cuesta monedas y cambia la arquitectura del cuarto)
        page.click('[data-nav=locales]')
        for loc in range(2, 6):
            pre = page.evaluate('({ coins: S.coins, amb: ambience() })')
            price = page.evaluate(f'DATA.LOCALES[{loc - 1}].price')
            hrefs_before = set(room_hrefs(page)) if page.locator('#hb-room').count() else None
            page.click(f'[data-mv="{loc}"]')
            page.wait_for_selector('.modal-bg [data-close]', timeout=3000)
            if page.evaluate('S.locale') != loc or page.evaluate('S.coins') != pre['coins'] - price:
                bad.append(f'local {loc}: estado {page.evaluate("({ l: S.locale, c: S.coins })")}, esperado monedas {pre["coins"] - price}')
            coins_consistent(page, f'pantalla Locales tras pagar el local {loc}')   # con el aviso abierto el encabezado de atras ya debe mostrar las monedas nuevas
            page.click('.modal-bg [data-close]')
            page.wait_for_selector('.hub', timeout=3000)
            coins_consistent(page, f'tras mudarse al local {loc}')
            now = set(room_hrefs(page))
            if hrefs_before is not None and now == hrefs_before:
                bad.append(f'local {loc}: el cuarto no cambio de capas')
            if len(now) < 5 or ambient(page) != {'halo': 1, 'beam': 1}:
                bad.append(f'local {loc}: {len(now)} capas, luz ambiental {ambient(page)}')
            if page.evaluate('ambience()') < pre['amb']:
                bad.append(f'local {loc}: el ambiente bajo de {pre["amb"]} a {page.evaluate("ambience()")}')
            if loc < 5:
                page.click('[data-nav=locales]')

        # 4. un kit de herramientas
        page.click('[data-nav=shop]')
        page.wait_for_selector('[data-kit]', timeout=3000)
        k = page.get_attribute('[data-kit]', 'data-kit')
        pre = page.evaluate(f"({{ coins: S.coins, tier: S.kits['{k}'] || 1, price: DATA.KITS['{k}'].price[S.kits['{k}'] || 1] }})")
        page.click(f'[data-kit="{k}"]')
        page.wait_for_timeout(300)
        post = page.evaluate(f"({{ coins: S.coins, tier: S.kits['{k}'] }})")
        if post['tier'] != pre['tier'] + 1 or post['coins'] != pre['coins'] - pre['price']:
            bad.append(f'kit {k}: {pre} -> {post}')
        if f'Nivel {pre["tier"] + 1}' not in page.inner_text('.kit'):
            bad.append(f'kit {k}: la tienda no muestra el nivel nuevo')
        coins_consistent(page, 'tras comprar el kit')
        if errors:
            bad.append(f'errores JS: {errors[:2]}')
    assert not bad, bad[:6]


@test('title_copy_clear_of_face')
def _():
    """En la portada el texto empieza debajo del menton de la retratada (74 % de la altura de la imagen
    medida en el dibujo) y el nombre del juego cabe en una linea, en celulares de 320 a 412 px."""
    CHIN = 0.74
    bad = []
    for vw, vh in [(320, 568), (360, 640), (375, 667), (390, 844), (412, 915)]:
        with browser(vw, vh) as (page, errors):
            show(page, 'title')
            r = page.evaluate("""() => { const i = document.querySelector('.title-art img'), a = document.querySelector('.title-art').getBoundingClientRect(),
                f = [...document.querySelector('.title-copy').children].find(e => getComputedStyle(e).display !== 'none'), first = f.getBoundingClientRect(), h = document.querySelector('.logo');
                const s = Math.max(a.width / i.naturalWidth, a.height / i.naturalHeight), dh = i.naturalHeight * s, off = Math.max(0, dh - a.height) * 0.2;
                return { chin: a.top + CHIN_ * dh - off, neckTop: a.top + 0.77 * dh - off, neckBot: a.top + 0.86 * dh - off, artBot: a.bottom, first: f.className, firstTop: first.top, firstBot: first.bottom,
                  lines: Math.round(h.getBoundingClientRect().height / parseFloat(getComputedStyle(h).fontSize)) } }""".replace('CHIN_', str(CHIN)))
            if r['firstTop'] < r['chin'] - 1:
                bad.append(f'{vw}x{vh}: el texto empieza en y={r["firstTop"]:.0f} y el menton esta en y={r["chin"]:.0f}')
            if r['neckTop'] < r['artBot'] and r['firstTop'] < r['neckBot'] and r['firstBot'] > r['neckTop']:   # el collar queda a la vista: el texto no va encima
                bad.append(f'{vw}x{vh}: "{r["first"]}" (y {r["firstTop"]:.0f}-{r["firstBot"]:.0f}) se encima con el collar (y {r["neckTop"]:.0f}-{r["neckBot"]:.0f})')
            if r['lines'] != 1:
                bad.append(f'{vw}x{vh}: el nombre del juego ocupa {r["lines"]} lineas')
    assert not bad, bad


@test('hub_header_names_not_truncated')
def _():
    """El nombre del local (p. ej. Cuartito de barrio) se lee completo en el encabezado del salon, en 320 y 360 px."""
    bad = []
    for vw, vh in [(320, 568), (360, 640), (390, 844)]:
        with browser(vw, vh) as (page, errors):
            for loc in range(1, 6):
                page.evaluate(f'S.locale = {loc}; CUR = null; goHub()')
                page.wait_for_timeout(150)
                r = page.evaluate("""() => { const b = document.querySelector('.me-chip b'), s = document.querySelector('.me-chip small');
                    return { name: b.textContent, nw: [b.scrollWidth, b.clientWidth], loc: s.textContent, lw: [s.scrollWidth, s.clientWidth],
                      right: Math.max(b.getBoundingClientRect().right, s.getBoundingClientRect().right), coins: document.querySelector('.topbar .pill').getBoundingClientRect().left } }""")
                if r['nw'][0] > r['nw'][1] + 1 or r['lw'][0] > r['lw'][1] + 1:
                    bad.append(f'{vw}x{vh} local {loc}: "{r["name"]}" / "{r["loc"]}" cortado {r["nw"]} {r["lw"]}')
                if r['right'] > r['coins'] + 1:
                    bad.append(f'{vw}x{vh} local {loc}: el texto llega a x={r["right"]:.0f} y las monedas empiezan en x={r["coins"]:.0f}')
    assert not bad, bad[:5]


@test('primary_button_gradient_contrast')
def _():
    """El texto blanco del boton principal (Atender, Comenzar...) cumple 4.5:1 sobre cada tono de su degradado, tambien el del borde de arriba."""
    bad = []
    with browser(390, 844) as (page, _e):
        for scr in ['hub', 'title']:
            show(page, scr)
            stops = page.evaluate("""() => { const b = document.querySelector('.btn.primary'), bg = getComputedStyle(b).backgroundImage;
                return { txt: getComputedStyle(b).color, stops: [...bg.matchAll(/rgb\\((\\d+), (\\d+), (\\d+)\\)/g)].map(m => [+m[1], +m[2], +m[3]]) } }""")
            assert stops['stops'], f'{scr}: sin degradado: {stops}'
            for rgb in stops['stops']:
                r = ratio((255, 255, 255), tuple(rgb))
                if r < 4.5:
                    bad.append(f'{scr}: blanco sobre rgb{tuple(rgb)} = {r:.2f}:1')
    assert not bad, bad


@test('landmarks_main_and_h1')
def _():
    """Cada pantalla tiene una zona principal (role=main) y las pantallas con contenido propio un unico h1,
    para que un lector de pantalla pueda saltar al contenido y sepa donde esta."""
    bad = []
    with browser(390, 844) as (page, _e):
        for scr in ['title', 'hub', 'shop', 'decor', 'locales', 'service:makeup']:
            show(page, scr)
            r = page.evaluate("""() => ({ main: document.querySelectorAll('main, [role=main]').length, h1: [...document.querySelectorAll('h1')].map(h => h.textContent.trim()),
                modalOpen: !!document.querySelector('.modal-bg') })""")
            if r['main'] != 1:
                bad.append(f'{scr}: {r["main"]} zonas principales')
            if scr != 'service:makeup' and len(r['h1']) != 1:
                bad.append(f'{scr}: h1 = {r["h1"]}')
        page.evaluate('goCreator(false)'); page.wait_for_timeout(400)
        r = page.evaluate("({ main: document.querySelectorAll('main, [role=main]').length, h1: [...document.querySelectorAll('h1')].map(h => h.textContent.trim()) })")
        if r['main'] != 1 or len(r['h1']) != 1:
            bad.append(f'creator: {r}')
    assert not bad, bad


@test('sw_removes_old_caches')
def _():
    """Al activarse una version nueva del service worker se borran las caches de versiones anteriores
    (incluida la 'cecis-fonts' de cuando las fuentes iban en su propia cache) y queda solo la actual."""
    with browser(390, 844) as (page, errors):
        r = page.evaluate("""async () => {
            await caches.open('cecis-fonts'); await caches.open('cecis-vieja-123');
            const reg = await navigator.serviceWorker.getRegistration(); if (reg) await reg.unregister();
            await navigator.serviceWorker.register('/sw.js');
            await navigator.serviceWorker.ready;
            for (let i = 0; i < 40; i++) { const k = await caches.keys(); if (!k.includes('cecis-fonts') && !k.includes('cecis-vieja-123')) break; await new Promise(r => setTimeout(r, 250)); }
            return await caches.keys() }""")
        assert 'cecis-fonts' not in r and 'cecis-vieja-123' not in r, f'caches viejas siguen ahi: {r}'
        assert any(k.startswith('cecis-') for k in r), f'falta la cache actual: {r}'
        assert not errors, errors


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
