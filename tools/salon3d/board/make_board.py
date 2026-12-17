"""Arma el tablero comparativo de la fase 0: el retrato pintado de c1 junto a la clienta 3D del visor.

Uso: cd tools/salon3d && node build.mjs && python3 board/make_board.py
Escribe board/tablero.png (no se versiona). Necesita playwright, pillow y Chrome del sistema (QA_CHROME).
Un solo cuadro por pose, tamano fijo, con el panel y el HUD ocultos; el 3D corre por software (SwiftShader), asi que
el tablero sirve para juzgar forma y color, no rendimiento."""
import os
import sys

from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import qa_viewer as q  # noqa: E402  (reusa el servidor de dist/ y las banderas de Chrome)

REPO = os.path.normpath(os.path.join(HERE, "..", "..", ".."))
PORTRAIT = os.path.join(REPO, "www", "img", "cast", "c1_open.webp")
OUT = os.path.join(HERE, "tablero.png")
W, H = 360, 640
HIDE = "#panel,#hud{display:none!important}"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


def shot(browser, steps, face=False):
    """Una captura del visor despues de correr `steps` (expresiones JS)."""
    ctx = browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=1)
    page = ctx.new_page()
    page.goto("http://127.0.0.1:%d/index.html" % q._port())
    page.add_style_tag(content=HIDE)
    page.wait_for_function("window.__salon3d && window.__salon3d.ready === true", timeout=60000)
    for s in steps:
        page.evaluate(s)
    page.wait_for_timeout(900)
    path = os.path.join(HERE, "_tmp.png")
    page.screenshot(path=path)
    img = Image.open(path).convert("RGB")
    ctx.close()
    if face:  # recorte cuadrado del centro, para ver la cara
        top = (H - W) // 2
        img = img.crop((0, top, W, top + W))
    return img


def walk_shot(browser):
    """Camina y se queda con el cuadro de zancada mas abierta (mayor ancho del personaje en pantalla)."""
    ctx = browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=1)
    page = ctx.new_page()
    page.goto("http://127.0.0.1:%d/index.html" % q._port())
    page.add_style_tag(content=HIDE)
    page.wait_for_function("window.__salon3d && window.__salon3d.ready === true", timeout=60000)
    page.evaluate("__salon3d.play('walk')")
    page.wait_for_timeout(700)
    best, best_w = None, -1
    for i in range(8):
        page.wait_for_timeout(130)
        box = page.evaluate("__salon3d.screenBox()")
        path = os.path.join(HERE, "_tmp.png")
        page.screenshot(path=path)
        if box["x1"] - box["x0"] > best_w:
            best_w = box["x1"] - box["x0"]
            best = Image.open(path).convert("RGB").copy()
    ctx.close()
    return best


def labelled(img, text, size):
    cell = Image.new("RGB", (size[0], size[1] + 34), "white")
    img = img.copy()
    img.thumbnail(size)
    cell.paste(img, ((size[0] - img.width) // 2, 34 + (size[1] - img.height) // 2))
    ImageDraw.Draw(cell).text((10, 8), text, fill=(58, 34, 48), font=ImageFont.truetype(FONT, 17))
    return cell


def main():
    portrait = Image.open(PORTRAIT).convert("RGB")
    face_crop = portrait.crop((140, 230, 660, 750))      # la cara del retrato (800 x 1040)
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=q.CHROME, headless=True, args=q.CHROME_ARGS)
        body = [
            ("Retrato pintado del juego", portrait),
            ("3D: reposo", shot(b, [])),
            ("3D: caminando", walk_shot(b)),
            ("3D: sentada", shot(b, ["__salon3d.play('sit')"])),
            ("3D: piel Porcelana", shot(b, ["__salon3d.setPerson({skin: 0})"])),
            ("3D: piel Ebano", shot(b, ["__salon3d.setPerson({skin: 7})"])),
        ]
        faces = [
            ("Cara pintada del juego", face_crop),
            ("3D: cara Marfil", shot(b, ["__salon3d.view('face')"], face=True)),
            ("3D: cara Porcelana", shot(b, ["__salon3d.view('face')", "__salon3d.setPerson({skin: 0})"], face=True)),
            ("3D: cara Ebano", shot(b, ["__salon3d.view('face')", "__salon3d.setPerson({skin: 7})"], face=True)),
            ("3D: cara, ojos verdes y cabello negro",
             shot(b, ["__salon3d.view('face')", "__salon3d.setPerson({skin: 3, eye: 'verde', hair: {color: 'negro', style: 'bob'}, brows: {color: 'negro'}})"], face=True)),
            ("3D: cara sentada", shot(b, ["__salon3d.view('face')", "__salon3d.play('sit')"], face=True)),
        ]
        b.close()
    cw, ch = W, H
    sheet = Image.new("RGB", (cw * 6, (ch + 34) + (cw + 34)), "white")
    for i, (t, im) in enumerate(body):
        sheet.paste(labelled(im, t, (cw, ch)), (i * cw, 0))
    for i, (t, im) in enumerate(faces):
        sheet.paste(labelled(im, t, (cw, cw)), (i * cw, ch + 34))
    sheet.save(OUT)
    os.remove(os.path.join(HERE, "_tmp.png"))
    print(OUT, sheet.size)


if __name__ == "__main__":
    main()
