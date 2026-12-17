"""Pruebas de navegador del visor 3D de la fase 0 (Playwright + Chrome del sistema, sin red externa).

Uso: cd tools/salon3d && node build.mjs && python3 qa_viewer.py
Sirve `dist/` en un puerto libre de 127.0.0.1 y abre cada prueba en una pagina nueva.
Necesita: pip install playwright pytest  y Chrome en /usr/bin/google-chrome (o QA_CHROME).
"""
import base64
import contextlib
import functools
import http.server
import json
import math
import os
import re
import sys
import threading

import pytest
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(HERE, "dist")
CHROME = os.environ.get("QA_CHROME", "/usr/bin/google-chrome")
# Sin GPU, el 3D corre por software (SwiftShader).
CHROME_ARGS = ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
_state = {}
FACE_UV = json.load(open(os.path.join(HERE, "assets", "c1.face_uv.json"), encoding="utf-8"))


def _port():
    if "port" not in _state:
        class Quiet(http.server.SimpleHTTPRequestHandler):
            def log_message(self, *a):
                pass

        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=DIST))
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        _state["port"] = srv.server_address[1]
    return _state["port"]


@pytest.fixture(scope="session")
def chrome():
    pw = sync_playwright().start()
    browser = pw.chromium.launch(executable_path=CHROME, headless=True, args=CHROME_ARGS)
    yield browser
    browser.close()
    pw.stop()


@contextlib.contextmanager
def open_viewer(chrome, vw=390, vh=844, init_script=None, block=None, wait_ready=True, setup=None, query=""):
    """Entrega (page, errors). `errors` junta errores no capturados y de consola (menos fallos de carga de red)."""
    assert os.path.isdir(DIST), "falta tools/salon3d/dist: corre `node build.mjs` primero"
    ctx = chrome.new_context(viewport={"width": vw, "height": vh}, device_scale_factor=1)
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and errors.append("console: " + m.text))
    if init_script:
        page.add_init_script(init_script)
    if block:
        page.route(block, lambda route: route.abort())
    if setup:
        setup(page)
    try:
        page.goto("http://127.0.0.1:%d/index.html%s" % (_port(), query))
        if wait_ready:
            page.wait_for_function("window.__salon3d && window.__salon3d.ready === true", timeout=30000)
        yield page, errors
    finally:
        ctx.close()


def test_loads_without_errors(chrome):
    with open_viewer(chrome) as (page, errors):
        clips = page.evaluate("window.__salon3d.clips")
        assert {"idle", "walk", "sit"} <= set(clips), clips
        page.wait_for_timeout(500)
        assert errors == []


def test_walk_moves_the_skeleton(chrome):
    with open_viewer(chrome) as (page, errors):
        page.evaluate("window.__salon3d.play('idle')")
        page.wait_for_timeout(300)
        at_rest = page.evaluate("window.__salon3d.hipsPose()")
        page.evaluate("window.__salon3d.play('walk')")
        page.wait_for_timeout(500)
        walking = page.evaluate("window.__salon3d.hipsPose()")
        assert len(at_rest) == len(walking) and len(walking) >= 7
        assert max(abs(a - b) for a, b in zip(at_rest, walking)) > 1e-3, (at_rest, walking)
        assert errors == []


def test_missing_asset_shows_message(chrome):
    with open_viewer(chrome, block="**/c1.glb*", wait_ready=False) as (page, errors):
        page.wait_for_function("document.querySelector('#msg') && document.querySelector('#msg').textContent.trim() !== ''", timeout=15000)
        assert page.inner_text("#msg").strip() == "No se pudo cargar a la clienta"
        assert page.evaluate("window.__salon3d.ready") is False
        assert errors == []


def test_loads_when_wasm_decoder_is_blocked(chrome):
    # Si el servidor no entrega el decodificador WebAssembly, el visor usa el de JavaScript y la clienta aparece igual.
    with open_viewer(chrome, block="**/*.wasm") as (page, errors):
        assert {"idle", "walk", "sit"} <= set(page.evaluate("window.__salon3d.clips"))
        assert page.evaluate("window.__salon3d.error") is None
        assert errors == []


def test_loads_from_base64_when_glb_is_not_served(chrome):
    # El servidor de artefactos no sirve .glb: ahi la clienta viaja como c1.glb.txt (base64) y el visor la decodifica.
    with open(os.path.join(HERE, "assets", "c1.glb"), "rb") as f:
        b64 = base64.b64encode(f.read())

    def setup(page):
        page.route("**/c1.glb", lambda r: r.fulfill(status=404, body="no"))
        page.route("**/c1.glb.txt", lambda r: r.fulfill(status=200, content_type="text/plain", body=b64))

    with open_viewer(chrome, setup=setup) as (page, errors):
        assert {"idle", "walk", "sit"} <= set(page.evaluate("window.__salon3d.clips"))
        assert page.evaluate("window.__salon3d.error") is None
        assert errors == []


def test_no_webgl_shows_message(chrome):
    no_gl = "HTMLCanvasElement.prototype.getContext = function () { return null; };"
    with open_viewer(chrome, init_script=no_gl, wait_ready=False) as (page, errors):
        page.wait_for_function("document.querySelector('#msg') && document.querySelector('#msg').textContent.trim() !== ''", timeout=15000)
        assert page.inner_text("#msg").strip() == "No se pudo iniciar el 3D en este navegador."
        assert errors == []


def test_orientation_keeps_character_in_frame(chrome):
    with open_viewer(chrome, vw=390, vh=844) as (page, errors):
        for w, h in ((390, 844), (844, 390), (390, 844)):
            page.set_viewport_size({"width": w, "height": h})
            page.wait_for_timeout(400)
            size = page.evaluate("(() => { const c = document.querySelector('#c'); return [c.clientWidth, c.clientHeight, innerWidth, innerHeight]; })()")
            assert size == [w, h, w, h], size
            box = page.evaluate("window.__salon3d.screenBox()")
            assert 0 <= box["x0"] < box["x1"] <= 1 and 0 <= box["y0"] < box["y1"] <= 1, (w, h, box)
        assert errors == []


def test_face_paint_hits_mouth_center(chrome):
    with open_viewer(chrome) as (page, errors):
        page.evaluate("window.__salon3d.setPerson({skin: 0})")
        page.wait_for_timeout(300)
        got = page.evaluate("window.__salon3d.facePixel('mouth', 0.12, 0.04)")     # labio superior, lado izquierdo del arco
        lip = page.evaluate("ART.SKIN[0].lip")
        lip_rgb = [int(lip[i:i + 2], 16) for i in (1, 3, 5)]
        want = [c + (d - c) * 0.14 for c, d in zip(lip_rgb, (0x3a, 0x14, 0x18))]       # el labio superior va 14 % hacia el tono oscuro
        assert all(abs(g - w) <= 12 for g, w in zip(got, want)), (got, want)
        assert errors == []


def test_eyes_are_big_enough(chrome):
    # Los ojos pintados miden al menos 0.45 dm de ancho (el retrato pintado los tiene grandes; antes eran 0.32 dm y de 18 px).
    with open_viewer(chrome) as (page, errors):
        page.evaluate("window.__salon3d.setPerson({skin: 1})")
        page.wait_for_timeout(300)
        width = page.evaluate("""() => {
          const api = window.__salon3d, base = api.facePixelRaw(3, 3);
          const far = (p) => Math.abs(p[0] - base[0]) + Math.abs(p[1] - base[1]) + Math.abs(p[2] - base[2]) > 60;
          let total = 0;
          for (const dir of [1, -1]) { let x = 0; while (x < 0.8 && far(api.facePixel('eye_l', dir * x, 0.02))) x += 0.005; total += x; }
          return total;
        }""")
        assert width >= 0.45, width
        assert errors == []


def test_hair_covers_the_whole_scalp(chrome):
    # Rayos desde 4 alturas y todos los lados (menos la cara) hacia el centro del craneo: el primer objeto que tocan es
    # siempre cabello. Con el casquete recortado del cuerpo quedaban parches de piel en las sienes.
    for style in ("liso", "bob"):
        with open_viewer(chrome) as (page, errors):
            page.evaluate("window.__salon3d.setPerson({hair: {style: '%s', len: %d}})" % (style, 0 if style == "bob" else 1))
            page.wait_for_timeout(300)
            assert page.evaluate("window.__salon3d.scalpMisses()") == [], style
            assert errors == []


def _play(page, clip, ms=1500):
    page.evaluate("window.__salon3d.play('%s')" % clip)
    page.wait_for_timeout(ms)


def test_shoes_have_a_smooth_toe_outline(chrome):
    # Los zapatos son una forma lisa, no el pie con cada dedo marcado: a 1.2, 2 y 3 cm del suelo, el perfil de la punta (rayos
    # hacia atras desde delante, uno cada 5 mm a lo ancho) no tiene hundimientos de mas de 2 mm entre vecinos.
    with open_viewer(chrome) as (page, errors):
        _play(page, "idle")
        toe_x = page.evaluate("window.__salon3d.bonePos('LeftToeBase')")[0]
        for y in (0.012, 0.02, 0.03):
            rays = [[[toe_x + i * 0.005, y, 0.6], [0, 0, -1]] for i in range(-9, 10)]
            hits = page.evaluate("window.__salon3d.castMany(%s)" % json.dumps(rays))
            zs = [h["p"][2] for h in hits if h and h["mat"] == "shoes"]
            assert len(zs) >= 12, (y, zs)
            for a, b, c in zip(zs, zs[1:], zs[2:]):
                assert b - (a + c) / 2 >= -0.002, (y, [round(z * 1000) for z in zs])
        assert errors == []


def test_standing_and_walking_skirt_wraps_the_thighs(chrome):
    # De pie, y en ocho poses del ciclo de la caminata, un rayo horizontal desde el frente, en una cuadricula sobre cada muslo (a +-6 cm
    # de su eje), toca la falda y no la piel: con el frente de la falda mas corto que el muslo salian aberturas en forma de lente.
    # De pie se mide de 10 a 26 cm de la cadera; caminando, de 10 a 20: al adelantar la pierna el dobladillo del frente sube unos
    # 10 cm junto con el muslo (la falda gira con la pierna) y deja ver el muslo mas abajo, que es la falda corta, no una abertura.
    with open_viewer(chrome) as (page, errors):
        # de pie y ocho poses repartidas del ciclo de la caminata (el reloj se detiene en cada una: asi la medicion es siempre igual)
        for clip, frac in [("idle", 0.0)] + [("walk", i / 8) for i in range(8)]:
            page.evaluate("window.__salon3d.seek('%s', %s)" % (clip, frac))
            for leg, knee in (("LeftUpLeg", "LeftLeg"), ("RightUpLeg", "RightLeg")):
                h = page.evaluate("window.__salon3d.bonePos('%s')" % leg)
                k = page.evaluate("window.__salon3d.bonePos('%s')" % knee)
                rays = []
                span = sum((b - a) ** 2 for a, b in zip(h, k)) ** 0.5
                for d in [0.10 + 0.02 * i for i in range(9 if clip == 'idle' else 6)]:   # hacia la rodilla (la falda llega a ~35 cm)
                    p = [h[i] + (k[i] - h[i]) * d / span for i in range(3)]
                    for dx in (-0.06, -0.03, 0, 0.03, 0.06):
                        rays.append([[p[0] + dx, p[1], p[2] + 0.6], [0, 0, -1]])
                hits = page.evaluate("window.__salon3d.castMany(%s)" % json.dumps(rays))
                bad = [(round(r[0][1], 2), round(r[0][0], 2), x and x["mat"]) for r, x in zip(rays, hits) if not x or x["mat"] != "bottom"]
                assert bad == [], (clip, frac, leg, bad[:6])
        assert errors == []


def test_seated_skirt_covers_the_thighs(chrome):
    # Sentada, el primer objeto que toca un rayo vertical sobre cada muslo (de 15 a 27 cm de la cadera hacia la rodilla) es la
    # falda: antes la falda colgaba recta desde la cintura y el muslo asomaba por delante.
    with open_viewer(chrome) as (page, errors):
        _play(page, "sit")
        hip = page.evaluate("window.__salon3d.bonePos('LeftUpLeg')")
        rays = [[[sx * abs(hip[0]), 2.0, hip[2] + d], [0, -1, 0]] for sx in (1, -1) for d in (0.15, 0.19, 0.23, 0.27)]
        hits = page.evaluate("window.__salon3d.castMany(%s)" % json.dumps(rays))
        assert [h and h["mat"] for h in hits] == ["bottom"] * 8, [h and h["mat"] for h in hits]
        assert errors == []


def _unit(v):
    n = sum(c * c for c in v) ** 0.5
    return [c / n for c in v]


def test_short_sleeve_ends_in_a_clean_ring(chrome):
    # La manga de la blusa de cuello es un tubo completo (sin huecos en el hombro) que termina en un anillo limpio: a lo largo del
    # brazo, donde la tela deja paso a la piel es casi la misma distancia en todo el contorno exterior (antes quedaban huecos y
    # dientes de varios centimetros). Los rayos van hacia el eje del brazo desde 13 direcciones del lado de afuera, con cabello corto.
    with open_viewer(chrome) as (page, errors):
        page.evaluate("window.__salon3d.setPerson({top: {id: 'cuello'}, hair: {style: 'bob', len: 0}})")
        _play(page, "idle")
        a0 = page.evaluate("window.__salon3d.bonePos('LeftArm')")
        a1 = page.evaluate("window.__salon3d.bonePos('LeftForeArm')")
        axis = _unit([b - a for a, b in zip(a0, a1)])
        length = sum((b - a) ** 2 for a, b in zip(a0, a1)) ** 0.5
        out = [1, 0, 0]                                       # hacia afuera del cuerpo (la izquierda del personaje es +x)
        dot = sum(o * x for o, x in zip(out, axis))
        u = _unit([o - dot * x for o, x in zip(out, axis)])
        w = [axis[1] * u[2] - axis[2] * u[1], axis[2] * u[0] - axis[0] * u[2], axis[0] * u[1] - axis[1] * u[0]]
        ts = [0.20 + 0.01 * i for i in range(0, 36)]           # de 20 % a 55 % del brazo, cada 1 % (~2.3 mm)
        angles = [math.radians(d) for d in range(-90, 91, 15)]
        rays, index = [], []
        for ai, th in enumerate(angles):
            radial = [math.cos(th) * u[i] + math.sin(th) * w[i] for i in range(3)]
            for t in ts:
                centre = [a0[i] + axis[i] * length * t for i in range(3)]
                rays.append([[centre[i] + radial[i] * 0.2 for i in range(3)], [-radial[i] for i in range(3)]])
                index.append((ai, t, centre, radial))
        hits = page.evaluate("window.__salon3d.castMany(%s)" % json.dumps(rays))
        ends, first = {}, {}
        for (ai, t, centre, radial), h in zip(index, hits):
            if h and h["mat"] == "top" and sum((h["p"][i] - centre[i]) * radial[i] for i in range(3)) <= 0.09:     # tela pegada al brazo, no el torso
                ends[ai] = max(ends.get(ai, 0), t)
                first.setdefault(ai, t)
        assert len(ends) == len(angles) and max(first.values()) <= 0.21, (ends, first)     # la tela cubre todo el contorno desde el hombro
        spread = max(ends.values()) - min(ends.values())
        assert spread <= 0.04, {round(math.degrees(a)): round(ends[i], 2) for i, a in enumerate(angles)}
        assert errors == []


if __name__ == "__main__":
    sys.exit(pytest.main([__file__, "-q", "-p", "no:cacheprovider"]))


def _eye_mid(page):
    l, r = page.evaluate("[window.__salon3d.landmark('eye_l'), window.__salon3d.landmark('eye_r')]")
    return [(a + b) / 2 for a, b in zip(l, r)]


def test_hair_has_curtain_bangs(chrome):
    # Flequillo en cortina (como en las referencias). Medido desde el centro entre los ojos en el primer cuadro de la animacion de
    # reposo (la cabeza casi de frente): a 7.5 cm sobre ese centro y de 3 a 4.5 cm a los lados, y a 5.5 cm y 6.5 cm del centro
    # (hacia la sien, donde baja hasta la ceja), el primer objeto es cabello; en la raya (x = 0) a 7.5 cm la frente queda a la
    # vista (piel, no cabello).
    with open_viewer(chrome) as (page, errors):
        page.evaluate("window.__salon3d.seek('idle', 0)")
        mx, my, _ = _eye_mid(page)
        rays = [[[mx + sx * dx, my + 0.075, 0.8], [0, 0, -1]] for sx in (1, -1) for dx in (0.03, 0.045)]
        rays += [[[mx + sx * 0.065, my + 0.055, 0.8], [0, 0, -1]] for sx in (1, -1)]
        rays += [[[mx + dx, my + 0.075, 0.8], [0, 0, -1]] for dx in (-0.004, 0, 0.004)]
        hits = page.evaluate("window.__salon3d.castMany(%s)" % json.dumps(rays))
        mats = [h and h["mat"] for h in hits]
        assert mats[:6] == ["hair"] * 6, mats
        assert all(m in ("face", "skin") for m in mats[6:]), mats
        assert errors == []


def test_eyes_are_glossier_than_skin(chrome):
    # Mapa de rugosidad pintado (canal verde, como lo lee three.js): el ojo es casi un espejo, el labio medio brilla y la piel es mate.
    with open_viewer(chrome) as (page, errors):
        rough = lambda name, dx, dy: page.evaluate("window.__salon3d.faceRough('%s', %s, %s)" % (name, dx, dy))[1]
        eye, lip, cheek = rough("eye_l", 0.05, 0.03), rough("mouth", 0, -0.05), rough("eye_l", 0.0, -0.4)
        assert eye <= 60 and 80 <= lip <= 130 and cheek >= 150, (eye, lip, cheek)
        assert errors == []


def test_skirt_has_pleats(chrome):
    # Falda plisada: a 22 cm bajo la cadera, un anillo de 120 rayos hacia el eje toca la falda; quitando la forma general (promedio
    # movil de 31 muestras) el radio sube y baja en al menos 10 pliegues de mas de 3 mm.
    with open_viewer(chrome) as (page, errors):
        page.evaluate("window.__salon3d.seek('idle', 0.0)")
        hip = page.evaluate("window.__salon3d.bonePos('Hips')")
        y, cx, cz = hip[1] - 0.22 - 0.1, hip[0], hip[2]
        n = 120
        rays = [[[cx + 0.8 * math.cos(2 * math.pi * i / n), y, cz + 0.8 * math.sin(2 * math.pi * i / n)],
                 [-math.cos(2 * math.pi * i / n), 0, -math.sin(2 * math.pi * i / n)]] for i in range(n)]
        hits = page.evaluate("window.__salon3d.castMany(%s)" % json.dumps(rays))
        assert all(h and h["mat"] == "bottom" for h in hits), [h and h["mat"] for h in hits]
        r = [math.hypot(h["p"][0] - cx, h["p"][2] - cz) for h in hits]
        w = 15
        dev = [r[i] - sum(r[(i + k) % n] for k in range(-w, w + 1)) / (2 * w + 1) for i in range(n)]
        peaks = [i for i in range(n) if dev[i] > 0.003 and dev[i] >= dev[(i - 1) % n] and dev[i] > dev[(i + 1) % n]]
        assert len(peaks) >= 10, (len(peaks), [round(d * 1000, 1) for d in dev])
        assert errors == []


def test_hair_has_a_highlight_ring(chrome):
    # El cabello pintado lleva un reflejo en anillo cerca de la coronilla: la franja a 18-26 % del largo es al menos 15 % mas clara
    # que la raiz (8-14 %) y que el cuerpo del cabello (40-50 %), promediando todos los mechones.
    with open_viewer(chrome) as (page, errors):
        lum = page.evaluate("""(rows) => rows.map(([a, b]) => {
          let sum = 0, n = 0;
          for (let v = a; v <= b; v += 0.01) for (let u = 0.02; u < 0.98; u += 0.02) { const p = window.__salon3d.hairPixel(u, v); sum += 0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]; n++; }
          return sum / n;
        })""", [[0.08, 0.14], [0.18, 0.26], [0.40, 0.50]])
        root, band, body = lum
        assert band >= 1.15 * root and band >= 1.15 * body, lum
        assert errors == []


def _lum(px):
    return 0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]


def test_face_has_relief(chrome):
    # Mapa de relieve pintado (gris 128 = plano, claro = sobresale, oscuro = hundido; lo lee three.js como bumpMap): los labios
    # sobresalen, las fosas nasales y el pliegue del parpado se hunden, la ceja sube un poco y la mejilla queda casi plana.
    with open_viewer(chrome) as (page, errors):
        h = lambda name, dx, dy: page.evaluate("window.__salon3d.faceHeight('%s', %s, %s)" % (name, dx, dy))[1]
        lip_low, lip_up, cheek = h("mouth", 0, -0.05), h("mouth", 0.12, 0.06), h("eye_l", 0.0, -0.45)
        nostrils = [h("nose", s * 0.085, -0.095) for s in (-1, 1)]
        crease, brow = h("eye_l", 0.05, 0.27), h("brow_l", 0.06, 0.04)
        assert lip_low >= 165 and lip_up >= 150, (lip_low, lip_up)
        assert max(nostrils) <= 90 and crease <= 112, (nostrils, crease)
        assert brow >= 140 and abs(cheek - 128) <= 10, (brow, cheek)
        assert errors == []


def test_face_has_contour_shading(chrome):
    # Sombreado de contorno pintado (como las referencias): el lado de la nariz es mas oscuro que el puente, y el borde de la
    # mandibula mas oscuro que el menton.
    with open_viewer(chrome) as (page, errors):
        px = lambda name, dx, dy: _lum(page.evaluate("window.__salon3d.facePixel('%s', %s, %s)" % (name, dx, dy)))
        bridge, side = px("nose", 0, 0.45), min(px("nose", 0.17, 0.05), px("nose", -0.17, 0.05))
        chin, jaw = px("mouth", 0, -0.45), min(px("mouth", 0.9, -0.5), px("mouth", -0.9, -0.5))
        assert side <= bridge - 10, (side, bridge)
        assert jaw <= chin - 8, (jaw, chin)
        assert errors == []


def test_lips_have_a_gloss_spot(chrome):
    # Un punto de brillo claro y nitido en el labio inferior (casi blanco), muy por encima del color del labio.
    with open_viewer(chrome) as (page, errors):
        px = lambda name, dx, dy: _lum(page.evaluate("window.__salon3d.facePixel('%s', %s, %s)" % (name, dx, dy)))
        spot, lip = px("mouth", 0.07, -0.06), px("mouth", 0.2, -0.04)
        assert spot >= 225 and spot >= lip + 50, (spot, lip)
        assert errors == []


def test_neck_has_a_choker(chrome):
    # Gargantilla (como la de la referencia): una banda angosta alrededor del cuello, con el material de los zapatos. De frente,
    # a 20 % del cuello hacia la cabeza el primer objeto es la banda; a 70 % sigue siendo piel.
    with open_viewer(chrome) as (page, errors):
        page.evaluate("window.__salon3d.seek('idle', 0)")
        n, h = page.evaluate("[window.__salon3d.bonePos('Neck'), window.__salon3d.bonePos('Head')]")
        rays = [[[n[0], n[1] + f * (h[1] - n[1]), 0.8], [0, 0, -1]] for f in (0.2, 0.7)]
        hits = page.evaluate("window.__salon3d.castMany(%s)" % json.dumps(rays))
        assert [x and x["mat"] for x in hits] == ["shoes", "skin"], hits
        assert errors == []


def test_trellis_model_loads_stands_on_the_floor_and_animates(chrome):
    # Ruta B: la clienta generada con IA (TRELLIS), rigeada con el mismo esqueleto, se abre con ?model=trellis.
    with open_viewer(chrome, query="?model=trellis") as (page, errors):
        assert page.evaluate("window.__salon3d.model") == "trellis"
        assert {"idle", "walk", "sit"} <= set(page.evaluate("window.__salon3d.clips"))
        page.evaluate("window.__salon3d.seek('idle', 0)")
        foot, head = page.evaluate("window.__salon3d.bonePos('LeftFoot')"), page.evaluate("window.__salon3d.bonePos('Head')")
        assert 0.05 < foot[1] < 0.25, foot          # el tobillo queda a ras del piso (el alto total es 1.666 m)
        assert 1.3 < head[1] < 1.6, head
        page.evaluate("window.__salon3d.seek('walk', 0.1)")
        a = page.evaluate("window.__salon3d.hipsPose()")
        page.evaluate("window.__salon3d.seek('walk', 0.35)")
        b = page.evaluate("window.__salon3d.hipsPose()")
        assert max(abs(x - y) for x, y in zip(a, b)) > 1e-3, (a, b)
        box = page.evaluate("window.__salon3d.screenBox()")
        assert 0 <= box["x0"] < box["x1"] <= 1 and 0 <= box["y0"] < box["y1"] <= 1, box
        page.wait_for_timeout(300)
        assert errors == []


def test_model_chips_switch_between_the_painted_and_the_ai_clienta(chrome):
    # Desde el celular no se puede escribir ?model=trellis: la comparacion A/B tiene que estar en el panel.
    with open_viewer(chrome) as (page, errors):
        pressed = lambda m: page.get_attribute(f'#models button[data-model="{m}"]', "aria-pressed")
        assert (pressed("c1"), pressed("trellis")) == ("true", "false")
        assert page.is_visible("#skin")                                  # la ruta A tiene sus controles de persona
        page.click('#models button[data-model="trellis"]')
        page.wait_for_function("window.__salon3d && window.__salon3d.ready === true && window.__salon3d.model === 'trellis'", timeout=30000)
        assert (pressed("c1"), pressed("trellis")) == ("false", "true")
        assert not page.is_visible("#skin")                              # la clienta de IA es de un solo look: sin piel, cabello ni blusa
        assert errors == []
