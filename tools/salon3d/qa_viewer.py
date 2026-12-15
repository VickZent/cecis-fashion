"""Pruebas de navegador del visor 3D de la fase 0 (Playwright + Chrome del sistema, sin red externa).

Uso: cd tools/salon3d && node build.mjs && python3 qa_viewer.py
Sirve `dist/` en un puerto libre de 127.0.0.1 y abre cada prueba en una pagina nueva.
Necesita: pip install playwright pytest  y Chrome en /usr/bin/google-chrome (o QA_CHROME).
"""
import base64
import contextlib
import functools
import http.server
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
def open_viewer(chrome, vw=390, vh=844, init_script=None, block=None, wait_ready=True, setup=None):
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
        page.goto("http://127.0.0.1:%d/index.html" % _port())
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


if __name__ == "__main__":
    sys.exit(pytest.main([__file__, "-q", "-p", "no:cacheprovider"]))
