"""Recorta herramientas/productos de una hoja pintada por Gemini (fondo turquesa plano #20b2c4).
Uso: python3 tools/recortar_hojas.py <hoja.png> <A|B|C>
Hojas A y B: cuadrícula de 4x3. Hoja C: 3x3. Para una hoja nueva, añade su lista en SHEETS y su tamaño en GRID.
Escribe www/img/tools/<n>_b.webp (cuerpo), <n>_t.webp (zona recoloreable en gris, la que en la hoja es verde #00c800)
y actualiza www/js/toolart.js y la lista TOOLIMG de www/sw.js.
tool_meta.json (junto a este script) acumula los datos de todas las piezas: súbelo al repo después de cada corrida.
Necesita: pip install opencv-python-headless numpy"""
import sys, json, re, os
import cv2, numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, '..', 'www'))
OUT = f'{REPO}/img/tools'
META = os.path.join(HERE, 'tool_meta.json')
# nombre, rotar (grados antihorario), ancla ('tip' = punta arriba-izq, 'c' = centro)
SHEETS = {
    'A': [('esponja', 45, 'tip'), ('algodon', 0, 'c'), ('brocha', 45, 'tip'), ('pincel', 45, 'tip'),
          ('pinzas', 45, 'tip'), ('extractor', 45, 'tip'), ('laser', 45, 'tip'), ('crema', 45, 'tip'),
          ('esmalte', 45, 'tip'), ('tinte', 45, 'tip'), ('pegamento', 45, 'tip'), ('delineador', 45, 'tip')],
    'B': [('labial', 45, 'tip'), ('p_esmalte', 0, 'c'), ('p_sombra', 0, 'c'), ('p_rubor', 0, 'c'),
          ('p_tarro', 0, 'c'), ('p_tazon', 0, 'c'), ('p_lapiz', 45, 'c'), ('peine', 45, 'tip'),
          ('p_parches', 0, 'c'), ('p_tira', 0, 'c'), ('p_pepino', 0, 'c'), ('p_crema', 0, 'c')],
}
NOTINT = {'p_pepino', 'p_parches', 'p_tira', 'p_crema', 'p_banda', 'p_aloe', 'p_aceite', 'p_scrunchie'}
SHEETS['C'] = [('espatula', 45, 'tip'), ('p_banda', 0, 'c'), ('p_calentador', 0, 'c'),
               ('p_aloe', 0, 'c'), ('spray', 45, 'tip'), ('cepillo', 45, 'tip'),
               ('p_aceite', 0, 'c'), ('p_cera', 0, 'c'), ('p_scrunchie', 0, 'c')]
GRID = {'A': (4, 3), 'B': (4, 3), 'C': (3, 3)}
# el labial también se usa como producto en la bandeja (sin girar)
EXTRA = {'B': [(0, 'p_labial', 0, 'c')]}


def sstep(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def cut(cell):
    h, w = cell.shape[:2]
    bd = np.concatenate([cell[:6].reshape(-1, 3), cell[-6:].reshape(-1, 3), cell[:, :6].reshape(-1, 3), cell[:, -6:].reshape(-1, 3)])
    bg = np.median(bd, 0).astype(np.float32)
    lab = cv2.cvtColor(cell, cv2.COLOR_BGR2LAB).astype(np.float32)
    blab = cv2.cvtColor(bg.reshape(1, 1, 3).astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)[0, 0]
    d = np.linalg.norm(lab - blab, axis=2)
    a = sstep(d, 9, 27)
    # componentes pequeños fuera
    n, lb, st, _ = cv2.connectedComponentsWithStats((a > .4).astype(np.uint8), 8)
    keep = np.zeros_like(a)
    big = max([st[i, 4] for i in range(1, n)] + [1])
    for i in range(1, n):
        if st[i, 4] > max(150, big * .04):
            keep[lb == i] = 1
    keep = cv2.dilate(keep, np.ones((7, 7), np.uint8))
    # huecos encerrados (p. ej. el aro del extractor deja ver el fondo: esos sí se quedan transparentes)
    a = a * keep
    # quitar el turquesa de los bordes
    af = np.maximum(a, 1e-3)[..., None]
    col = (cell.astype(np.float32) - (1 - a[..., None]) * bg) / af
    col = np.clip(col, 0, 255)
    # despill del turquesa: en el borde (y un poco dentro) G y B no pueden quedar por encima de R
    dist = cv2.distanceTransform((a > .5).astype(np.uint8), cv2.DIST_L2, 5)
    k = np.clip(1 - dist / 7, .25, 1)
    spill = np.maximum(0, np.minimum(col[..., 0], col[..., 1]) - col[..., 2] - 4) * k
    col[..., 0] -= spill; col[..., 1] -= spill
    return np.clip(col, 0, 255), a


def green_mask(col, a):
    hsv = cv2.cvtColor(col.astype(np.uint8), cv2.COLOR_BGR2HSV).astype(np.float32)
    H, S, V = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    hue = sstep(H, 33, 42) * (1 - sstep(H, 80, 88))
    g = hue * sstep(S, 22, 70) * sstep(V, 25, 60)
    g = cv2.morphologyEx(g, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7)))
    # brillos casi blancos dentro de la zona verde
    g = cv2.GaussianBlur(g, (0, 0), 1.0)
    return np.clip(g, 0, 1) * (a > .02)


def rotate(img, ang):
    if not ang:
        return img
    h, w = img.shape[:2]
    M = cv2.getRotationMatrix2D((w / 2, h / 2), ang, 1)
    c, s = abs(M[0, 0]), abs(M[0, 1])
    nw, nh = int(h * s + w * c) + 2, int(h * c + w * s) + 2
    M[0, 2] += nw / 2 - w / 2
    M[1, 2] += nh / 2 - h / 2
    return cv2.warpAffine(img, M, (nw, nh), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=0)


def process(cell, name, ang, anchor, meta, part=None):
    col, a = cut(cell)
    if part is not None:
        a = a * part
    g = green_mask(col, a)
    tint = g.sum() > (25 if name == 'p_lapiz' else 200) and not name.startswith(tuple(NOTINT))
    if name.startswith(tuple(NOTINT)): g = g * 0
    Y = (.114 * col[..., 0] + .587 * col[..., 1] + .299 * col[..., 2])
    body = col.copy()
    if tint:
        gy = np.repeat(Y[..., None], 3, 2)
        body = body * (1 - g[..., None]) + gy * g[..., None]
    # restos verdosos fuera de la zona (brillos, mezcla con las cerdas) pasan a gris
    hsv = cv2.cvtColor(col.astype(np.uint8), cv2.COLOR_BGR2HSV).astype(np.float32)
    gr = sstep(hsv[..., 0], 30, 40) * (1 - sstep(hsv[..., 0], 82, 90)) * sstep(hsv[..., 1], 12, 35)
    gy = np.repeat(Y[..., None], 3, 2)
    if not name.startswith(tuple(NOTINT)):
        body = body * (1 - gr[..., None]) + gy * gr[..., None]
    up = 2  # se escala antes de girar para no perder nitidez
    big = lambda im: cv2.resize(im, None, fx=up, fy=up, interpolation=cv2.INTER_CUBIC)
    B = np.dstack([big(body), big(a)[..., None] * 255]).astype(np.float32)
    B = rotate(B, ang)
    al = B[..., 3] / 255
    ys, xs = np.where(al > .1)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    B = B[y0:y1, x0:x1]
    h, w = B.shape[:2]
    s = min(1, 256 / max(h, w))
    Bs = cv2.resize(np.clip(B, 0, 255).astype(np.uint8), (max(1, round(w * s)), max(1, round(h * s))), interpolation=cv2.INTER_AREA)
    cv2.imwrite(f'{OUT}/{name}_b.webp', Bs, [cv2.IMWRITE_WEBP_QUALITY, 92])
    al = Bs[..., 3] / 255.
    if anchor == 'tip':
        ys, xs = np.where(al > .5)
        k = np.argmin(xs + ys)
        tx, ty = xs[k] / Bs.shape[1], ys[k] / Bs.shape[0]
    else:
        tx, ty = .5, .5
    e = {'w': Bs.shape[1], 'h': Bs.shape[0], 'tx': round(float(tx), 4), 'ty': round(float(ty), 4), 'b': f'img/tools/{name}_b.webp'}
    if tint:
        T = np.dstack([np.repeat(big(Y)[..., None], 3, 2), (big(a * g) * 255)[..., None]]).astype(np.float32)
        T = rotate(T, ang)[y0:y1, x0:x1]
        Ts = cv2.resize(np.clip(T, 0, 255).astype(np.uint8), (Bs.shape[1], Bs.shape[0]), interpolation=cv2.INTER_AREA)
        cv2.imwrite(f'{OUT}/{name}_t.webp', Ts, [cv2.IMWRITE_WEBP_QUALITY, 92])
        e['t'] = f'img/tools/{name}_t.webp'
        e['m'] = round(float(np.median(Y[g > .6]) / 255), 3)
    meta[name] = e
    return Bs


def main():
    path, sheet = sys.argv[1], sys.argv[2]
    os.makedirs(OUT, exist_ok=True)
    img = cv2.imread(path)
    H, W = img.shape[:2]
    cols, rows = GRID[sheet]
    cw, ch = W / cols, H / rows
    meta = json.load(open(META)) if os.path.exists(META) else {}
    cells = [img[int(r * ch):int((r + 1) * ch), int(c * cw):int((c + 1) * cw)] for r in range(rows) for c in range(cols)]
    prev = []
    for i, (name, ang, anc) in enumerate(SHEETS[sheet]):
        if name == 'p_pepino':
            # la rodaja izquierda va completa por encima de la otra: se ajusta su círculo y se guarda sola
            col, a = cut(cells[i])
            ys, xs = np.where(a > .4)
            Z = np.float32(np.c_[xs, ys])
            _, lab, cen = cv2.kmeans(Z, 2, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 50, .1), 5, cv2.KMEANS_PP_CENTERS)
            kk = int(np.argmin(cen[:, 0]))
            m = np.zeros(a.shape, np.uint8); m[ys[lab[:, 0] == kk], xs[lab[:, 0] == kk]] = 1
            cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            P = max(cs, key=len)[:, 0, :].astype(np.float64)
            P = P[P[:, 0] < P[:, 0].max() - .45 * (P[:, 0].max() - P[:, 0].min())]
            A = np.c_[2 * P[:, 0], 2 * P[:, 1], np.ones(len(P))]
            cx, cy, c0 = np.linalg.lstsq(A, (P ** 2).sum(1), rcond=None)[0]
            r = np.sqrt(c0 + cx * cx + cy * cy)
            yy, xx = np.mgrid[:a.shape[0], :a.shape[1]]
            circ = np.clip((r - 1.5 - np.hypot(xx - cx, yy - cy)) / 2 + .5, 0, 1).astype(np.float32)
            prev.append((name, process(cells[i], name, ang, anc, meta, circ)))
            continue
        if name == 'p_parches':
            # dos piezas en la misma celda: se separan por k-means de las coordenadas y se guardan por separado
            col, a = cut(cells[i])
            ys, xs = np.where(a > .4)
            Z = np.float32(np.c_[xs, ys])
            _, lab, cen = cv2.kmeans(Z, 2, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 50, .1), 5, cv2.KMEANS_PP_CENTERS)
            order = np.argsort(cen[:, 0])
            for j, kk in enumerate(order):
                m = np.zeros(a.shape, np.float32); m[ys[lab[:, 0] == kk], xs[lab[:, 0] == kk]] = 1
                m = cv2.GaussianBlur(cv2.dilate(m, np.ones((5, 5), np.uint8)), (0, 0), 1.0)
                prev.append((f'{name}{j + 1}', process(cells[i], f'{name}{j + 1}', ang, anc, meta, m)))
            continue
        prev.append((name, process(cells[i], name, ang, anc, meta)))
    for i, name, ang, anc in EXTRA.get(sheet, []):
        prev.append((name, process(cells[i], name, ang, anc, meta)))
    json.dump(meta, open(META, 'w'), indent=1)
    js = 'const TOOLART = ' + json.dumps(meta, separators=(',', ':')) + ';\n'
    open(f'{REPO}/js/toolart.js', 'w').write('/* herramientas y productos pintados (generado por tools/recortar_hojas.py) */\n' + js)
    imgs = [v for e in meta.values() for v in (e['b'], e.get('t')) if v]
    sw = open(f'{REPO}/sw.js').read()
    sw = re.sub(r'const TOOLIMG = \[.*?\];', 'const TOOLIMG = [/*TOOLS*/' + ', '.join(repr(i) for i in imgs) + '];', sw)
    open(f'{REPO}/sw.js', 'w').write(sw)
    # hoja de revisión sobre gris y sobre oscuro
    tiles = []
    for name, im in prev:
        t = np.full((280, 280, 3), 200, np.uint8)
        t[140:] = 60
        a = im[..., 3:4] / 255.
        h, w = im.shape[:2]
        s = min(260 / w, 260 / h)
        imr = cv2.resize(im, (int(w * s), int(h * s)))
        a = imr[..., 3:4] / 255.
        y, x = (280 - imr.shape[0]) // 2, (280 - imr.shape[1]) // 2
        roi = t[y:y + imr.shape[0], x:x + imr.shape[1]].astype(np.float32)
        t[y:y + imr.shape[0], x:x + imr.shape[1]] = (roi * (1 - a) + imr[..., :3] * a).astype(np.uint8)
        cv2.putText(t, name, (6, 20), cv2.FONT_HERSHEY_SIMPLEX, .55, (0, 0, 0), 2)
        tiles.append(t)
    while len(tiles) % 4:
        tiles.append(np.full((280, 280, 3), 255, np.uint8))
    rows = [np.hstack(tiles[i:i + 4]) for i in range(0, len(tiles), 4)]
    cv2.imwrite(f'/tmp/tools_{sheet}.png', np.vstack(rows))
    print('ok', [n for n, _ in prev])


main()
