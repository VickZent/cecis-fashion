// Pinta la cara de la persona (ojos, cejas, nariz, boca, rubor) en la textura del material `face`.
//
// La UV de la cara es una proyeccion frontal que llena la textura (ver `face_projection` en build_character.py), asi que
// las formas se dibujan en un sistema local en decimetros desde cada centro de c1.face_uv.json:
//   - x hacia la IZQUIERDA del personaje (la izquierda de quien lo mira de frente es +x del ojo derecho) y y hacia arriba;
//   - "arriba" es el vector `up` del JSON y la escala es `uv_per_dm_up` / `uv_per_dm_side`;
//   - la convencion es glTF (v hacia abajo), igual que el lienzo, y la textura se usa con flipY = false.
// Todo se hace con degradados y trazos del contexto 2D (nada de ctx.filter, que no existe en todos los celulares).

const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbToHex = (c) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => rgbToHex(hexToRgb(a).map((v, i) => v + (hexToRgb(b)[i] - v) * t));
const rgba = (hex, a) => `rgba(${hexToRgb(hex).join(",")},${a})`;

const EYE_FALLBACK = "#6e4428";
const BROW_FALLBACK = "#5a3a24";
const LASH = "#241616";

/** Matriz afin (a, b, c, d, e, f de setTransform) del sistema local de un punto de la cara. */
export function faceFrame(uv, size, centre) {
  const len = (v) => Math.hypot(v[0], v[1]) || 1;
  const up = [uv.up[0] / len(uv.up), uv.up[1] / len(uv.up)];
  const d = [uv.eye_l[0] - uv.eye_r[0], uv.eye_l[1] - uv.eye_r[1]];
  const left = [d[0] / len(d), d[1] / len(d)];
  const k = size;
  return [
    k * uv.uv_per_dm_side * left[0], k * uv.uv_per_dm_side * left[1],
    k * uv.uv_per_dm_up * up[0], k * uv.uv_per_dm_up * up[1],
    centre[0] * k, centre[1] * k,
  ];
}

/** Pixel del lienzo donde cae un punto [u, v] de la UV. */
export const uvToPixel = (uvPoint, size) => [Math.round(uvPoint[0] * size), Math.round(uvPoint[1] * size)];

function inFrame(ctx, uv, size, centre, draw) {
  ctx.save();
  ctx.setTransform(...faceFrame(uv, size, centre));
  draw();
  ctx.restore();
}

const bez = (p0, p1, p2, p3, t) => {
  const u = 1 - t;
  return [0, 1].map((k) => u * u * u * p0[k] + 3 * u * u * t * p1[k] + 3 * u * t * t * p2[k] + t * t * t * p3[k]);
};

function radial(ctx, x, y, rx, ry, colour, alpha) {
  // Mancha suave: un degradado radial de `colour` a transparente, estirado a un elipse.
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, rgba(colour, alpha));
  g.addColorStop(0.55, rgba(colour, alpha * 0.45));
  g.addColorStop(1, rgba(colour, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Ojo: la esquina interna queda hacia la nariz (-side) y la externa hacia la sien (+side).
const IN = -0.22, OUT = 0.33;

function eyeCurves(side) {
  const s = side;
  return {
    inner: [IN * s, -0.015], outer: [OUT * s, 0.04],
    up: [[IN * s, -0.015], [-0.12 * s, 0.26], [0.14 * s, 0.28], [OUT * s, 0.04]],
    low: [[OUT * s, 0.04], [0.2 * s, -0.15], [-0.08 * s, -0.17], [IN * s, -0.015]],
  };
}

function eyeShape(ctx, c) {
  ctx.beginPath();
  ctx.moveTo(...c.up[0]);
  ctx.bezierCurveTo(...c.up[1], ...c.up[2], ...c.up[3]);
  ctx.bezierCurveTo(...c.low[1], ...c.low[2], ...c.low[3]);
  ctx.closePath();
}

function eyeShadow(ctx, side, tone) {
  radial(ctx, 0.06 * side, 0.2, 0.42, 0.24, tone, 0.26);
}

function eye(ctx, side, iris, skin) {
  const c = eyeCurves(side);
  eyeShape(ctx, c);
  const sclera = ctx.createLinearGradient(0, 0.28, 0, -0.14);
  sclera.addColorStop(0, "#d9cfca");
  sclera.addColorStop(0.35, "#f8f3ef");
  sclera.addColorStop(1, "#efe6e1");
  ctx.fillStyle = sclera;
  ctx.fill();
  ctx.save();
  ctx.clip();
  const ix = 0.055 * side, iy = 0.05, ir = 0.17;
  const g = ctx.createRadialGradient(ix, iy - 0.02, 0.01, ix, iy, ir);
  g.addColorStop(0, mix(iris, "#ffffff", 0.28));
  g.addColorStop(0.55, iris);
  g.addColorStop(1, mix(iris, "#0c0707", 0.55));
  ctx.beginPath();
  ctx.arc(ix, iy, ir, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 0.014;
  ctx.strokeStyle = rgba(mix(iris, "#0c0707", 0.7), 0.8);
  ctx.stroke();
  // Luz del iris en la parte de abajo (el reflejo que da el aspecto humedo) y pupila.
  const glow = ctx.createRadialGradient(ix, iy - 0.13, 0, ix, iy - 0.1, 0.15);
  glow.addColorStop(0, rgba(mix(iris, "#ffffff", 0.55), 0.55));
  glow.addColorStop(1, rgba(mix(iris, "#ffffff", 0.55), 0));
  ctx.beginPath();
  ctx.arc(ix, iy, ir - 0.008, 0, Math.PI * 2);
  ctx.fillStyle = glow;
  ctx.fill();
  // Estrias del iris: rayitas claras y oscuras que salen de la pupila.
  ctx.lineWidth = 0.007;
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2 + 0.2;
    ctx.strokeStyle = i % 2 ? rgba(mix(iris, "#ffffff", 0.45), 0.22) : rgba(mix(iris, "#0c0707", 0.6), 0.25);
    ctx.beginPath();
    ctx.moveTo(ix + Math.cos(a) * 0.08, iy + Math.sin(a) * 0.08);
    ctx.lineTo(ix + Math.cos(a) * 0.16, iy + Math.sin(a) * 0.16);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(ix, iy, 0.075, 0, Math.PI * 2);
  ctx.fillStyle = "#150c0d";
  ctx.fill();
  // Brillos: uno grande arriba a la izquierda de quien mira y uno chico opuesto.
  ctx.beginPath();
  ctx.arc(ix - 0.06, iy + 0.085, 0.05, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,.95)";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(ix + 0.06, iy - 0.07, 0.025, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,.6)";
  ctx.fill();
  // Sombra del parpado superior sobre el ojo.
  const lid = ctx.createLinearGradient(0, 0.3, 0, 0.08);
  lid.addColorStop(0, "rgba(40,20,20,.38)");
  lid.addColorStop(1, "rgba(40,20,20,0)");
  ctx.fillStyle = lid;
  ctx.fillRect(-0.5, -0.2, 1, 0.6);
  ctx.restore();
  // Lagrimal.
  radial(ctx, c.inner[0] + 0.03 * side, c.inner[1] + 0.005, 0.05, 0.03, "#d9877f", 0.55);
  // Linea de pestanas arriba (gruesa), con remate hacia afuera, y borde inferior fino.
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(...c.up[0]);
  ctx.bezierCurveTo(...c.up[1], ...c.up[2], ...c.up[3]);
  ctx.lineWidth = 0.045;
  ctx.strokeStyle = LASH;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(...c.up[3]);
  ctx.quadraticCurveTo(c.up[3][0] + 0.03 * side, c.up[3][1] + 0.02, c.up[3][0] + 0.06 * side, c.up[3][1] + 0.05);
  ctx.lineWidth = 0.028;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(...c.low[0]);
  ctx.bezierCurveTo(...c.low[1], ...c.low[2], ...c.low[3]);
  ctx.lineWidth = 0.014;
  ctx.strokeStyle = rgba("#4a2a26", 0.55);
  ctx.stroke();
  // Pestanas sueltas: nacen dentro de la linea gruesa (no flotan encima), crecen hacia el extremo externo y se abren
  // en abanico hacia afuera y arriba.
  ctx.lineWidth = 0.016;
  ctx.strokeStyle = LASH;
  for (let i = 0; i < 6; i++) {
    const t = 0.34 + i * 0.12;
    const p = bez(c.up[0], c.up[1], c.up[2], c.up[3], t);
    const q = bez(c.up[0], c.up[1], c.up[2], c.up[3], t + 0.02);
    const tx = q[0] - p[0], ty = q[1] - p[1], tn = Math.hypot(tx, ty) || 1;
    let nx = -ty / tn, ny = tx / tn;
    if (ny < 0) { nx = -nx; ny = -ny; }                              // la normal apunta hacia arriba
    const len = 0.05 + 0.03 * (i / 5);
    const bx = p[0] - nx * 0.012, by = p[1] - ny * 0.012;            // base dentro de la linea gruesa
    const ex = p[0] + nx * len + (tx / tn) * 0.03, ey = p[1] + ny * len + (ty / tn) * 0.03;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(p[0] + nx * len * 0.55, p[1] + ny * len * 0.55 + 0.004, ex, ey);
    ctx.stroke();
  }
  // Sombra de ojos suave entre la linea de pestanas y el pliegue (el tono del labio mezclado con la sombra de la piel).
  radial(ctx, 0.06 * side, 0.2, 0.3, 0.075, mix(skin.lip, "#7a3d4a", 0.35), 0.34);
  // Pliegue del parpado.
  ctx.beginPath();
  ctx.moveTo(IN * side * 0.6, 0.15);
  ctx.bezierCurveTo(-0.08 * side, 0.3, 0.16 * side, 0.32, OUT * side * 0.9, 0.15);
  ctx.lineWidth = 0.011;
  ctx.strokeStyle = rgba(mix(skin.shade, "#2a1410", 0.35), 0.16);
  ctx.stroke();
}

/** Camino cerrado de la ceja (`grow` la engrosa) en el marco de la ceja; lo comparten la pintura y el mapa de relieve. */
function browPath(ctx, side, grow) {
  // Curva de la ceja (quadratica) del extremo interno (hacia la nariz) a la cola, mas gruesa adentro y afinada afuera.
  const at = browAt(side);
  const top = [], bot = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18, p = at(t), q = at(Math.min(1, t + 0.02)), r = at(Math.max(0, t - 0.02));
    const dx = q[0] - r[0], dy = q[1] - r[1], n = Math.hypot(dx, dy) || 1;
    const half = 0.75 * (0.02 + 0.022 * Math.sin(Math.PI * Math.min(1, t * 1.25 + 0.05)) * (1 - 0.55 * t * t)) * grow * (1 - Math.pow(t, 3.2));
    top.push([p[0] - (dy / n) * half, p[1] + (dx / n) * half]);
    bot.push([p[0] + (dy / n) * half, p[1] - (dx / n) * half]);
  }
  ctx.beginPath();
  top.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
  bot.reverse().forEach((p) => ctx.lineTo(...p));
  ctx.closePath();
}

function browAt(side) {
  const a = [-0.27 * side, -0.015], c = [0.06 * side, 0.12], b = [0.38 * side, -0.07];
  return (t) => {
    const u = 1 - t;
    return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
  };
}

function brow(ctx, side, colour) {
  const at = browAt(side);
  const outline = (grow) => browPath(ctx, side, grow);
  outline(1.7);
  ctx.fillStyle = rgba(colour, 0.22);
  ctx.fill();
  outline(1);
  ctx.fillStyle = rgba(colour, 0.85);
  ctx.fill();
  // Pelitos en el sentido de la ceja.
  ctx.lineWidth = 0.008;
  ctx.lineCap = "round";
  for (let i = 0; i < 20; i++) {
    const t = 0.03 + (i / 19) * 0.9, p = at(t), q = at(Math.min(1, t + 0.05));
    const dx = q[0] - p[0], dy = q[1] - p[1], n = Math.hypot(dx, dy) || 1;
    const off = (((i * 37) % 7) - 3) * 0.006;
    ctx.strokeStyle = i % 2 ? rgba(mix(colour, "#000000", 0.35), 0.5) : rgba(mix(colour, "#ffffff", 0.25), 0.45);
    ctx.beginPath();
    ctx.moveTo(p[0] - (dy / n) * off, p[1] + (dx / n) * off);
    ctx.lineTo(p[0] + dx / n * 0.07 - (dy / n) * off, p[1] + dy / n * 0.07 + (dx / n) * off + 0.004);
    ctx.stroke();
  }
}

function nose(ctx, skin) {
  const dark = mix(skin.shade, "#2a1410", 0.25);
  // Puente: luz angosta al centro y dos sombras laterales suaves (manchas, no rectangulos, para que no se vean bordes).
  radial(ctx, 0, 0.3, 0.06, 0.38, mix(skin.light, "#ffffff", 0.55), 0.5);
  for (const s of [-1, 1]) {
    radial(ctx, s * 0.155, 0.2, 0.085, 0.4, skin.shade, 0.34);
    radial(ctx, s * 0.14, -0.06, 0.1, 0.1, skin.shade, 0.3);                           // ala de la nariz
  }
  radial(ctx, 0, 0.0, 0.17, 0.13, mix(skin.light, "#ffffff", 0.35), 0.55);             // brillo de la punta
  radial(ctx, 0, -0.17, 0.2, 0.05, skin.shade, 0.22);                                  // sombra bajo la nariz
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(s * 0.085, -0.095, 0.05, 0.028, s * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = rgba(dark, 0.55);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * 0.13, 0.02);
    ctx.quadraticCurveTo(s * 0.19, -0.06, s * 0.15, -0.11);
    ctx.lineWidth = 0.014;
    ctx.strokeStyle = rgba(dark, 0.28);
    ctx.lineCap = "round";
    ctx.stroke();
  }
}

const LIP_W = 0.3, LIP_Y = 0.026;                                                       // comisuras arriba: gesto neutro con un asomo de sonrisa

function lowerLipPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-LIP_W, LIP_Y);
  ctx.bezierCurveTo(-0.15, -0.012, 0.15, -0.012, LIP_W, LIP_Y);
  ctx.bezierCurveTo(0.2, -0.15, -0.2, -0.15, -LIP_W, LIP_Y);
}

function upperLipPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(-LIP_W, LIP_Y);
  ctx.bezierCurveTo(-0.2, 0.085, -0.1, 0.14, -0.04, 0.13);           // arco de cupido
  ctx.quadraticCurveTo(0, 0.105, 0.04, 0.13);
  ctx.bezierCurveTo(0.1, 0.14, 0.2, 0.085, LIP_W, LIP_Y);
  ctx.bezierCurveTo(0.15, -0.012, -0.15, -0.012, -LIP_W, LIP_Y);
}

function mouth(ctx, lip) {
  const w = LIP_W, cy = LIP_Y;
  const deep = mix(lip, "#3a1418", 0.14), light = mix(lip, "#ffffff", 0.2), line = mix(lip, "#3a1418", 0.5);
  radial(ctx, 0, -0.16, 0.3, 0.06, mix(lip, "#3a1418", 0.4), 0.14);                    // sombra bajo el labio
  lowerLipPath(ctx);
  const lo = ctx.createLinearGradient(0, 0, 0, -0.11);
  lo.addColorStop(0, lip);
  lo.addColorStop(1, light);
  ctx.fillStyle = lo;
  ctx.fill();
  upperLipPath(ctx);
  ctx.fillStyle = deep;
  ctx.fill();
  radial(ctx, 0, -0.06, 0.13, 0.03, "#ffffff", 0.42);                                    // brillo del labio inferior
  // Punto de luz nitido (reflejo de la ventana): casi blanco, un poco a la derecha del centro, con un halo suave alrededor para
  // que no se vea como una mancha; otro mas chico del otro lado y un destello en el arco de cupido.
  radial(ctx, 0.06, -0.052, 0.12, 0.03, "#ffffff", 0.35);
  ctx.fillStyle = "rgba(255,255,255,.9)";
  ctx.beginPath();
  ctx.ellipse(0.07, -0.055, 0.055, 0.012, -0.06, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.55)";
  ctx.beginPath();
  ctx.ellipse(-0.1, -0.05, 0.022, 0.006, 0.1, 0, Math.PI * 2);
  ctx.fill();
  radial(ctx, 0.09, 0.098, 0.06, 0.016, "#ffffff", 0.35);
  ctx.beginPath();
  ctx.moveTo(-w, cy);
  ctx.bezierCurveTo(-0.15, -0.012, 0.15, -0.012, w, cy);
  ctx.lineWidth = 0.016;
  ctx.lineCap = "round";
  ctx.strokeStyle = rgba(line, 0.75);
  ctx.stroke();
}

/** Vineta: la piel se oscurece hacia el borde de la cara (mandibula, sienes), lo que redondea la cabeza bajo la luz plana. */
function contourShade(ctx, skin) {
  ctx.save();
  ctx.translate(0, -0.25);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1.4);
  g.addColorStop(0, rgba(skin.shade, 0));
  g.addColorStop(0.45, rgba(skin.shade, 0));
  g.addColorStop(0.88, rgba(skin.shade, 0.5));
  g.addColorStop(1, rgba(skin.shade, 0.6));
  ctx.fillStyle = g;
  ctx.fillRect(-1.6, -1.6, 3.2, 3.2);
  ctx.restore();
}

/** Borde de la textura: vuelve al color base de la piel (el resto del cuerpo es de un solo color y la cara no debe verse recortada). */
function featherEdges(ctx, size, skin) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const w = size * 0.07;
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [
    [0, 0, w, 0, 0, 0, w, size], [size, 0, size - w, 0, size - w, 0, w, size],
    [0, 0, 0, w, 0, 0, size, w], [0, size, 0, size - w, 0, size - w, size, w],
  ]) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, rgba(skin.base, 1));
    g.addColorStop(1, rgba(skin.base, 0));
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  }
  ctx.restore();
}

/** Luces suaves del rostro: pomulos y menton (la frente ya tiene la suya). */
function contourLight(ctx, skin) {
  const light = mix(skin.light, "#ffffff", 0.3);
  for (const s of [-1, 1]) radial(ctx, s * 0.62, -0.1, 0.34, 0.18, light, 0.3);
  radial(ctx, 0, -1.07, 0.3, 0.12, light, 0.32);
}

/** Pecas: puntitos suaves sobre el puente de la nariz y los pomulos, en el marco comun entre los ojos. */
function freckles(ctx, skin) {
  const tone = mix(skin.shade, "#a8643c", 0.4);
  const spots = [[-0.1, -0.12], [0.08, -0.18], [-0.04, -0.27], [0.12, -0.3], [-0.2, -0.2], [0.22, -0.14]];
  for (const s of [-1, 1]) {
    for (const [x, y] of [[0.42, -0.3], [0.55, -0.2], [0.66, -0.34], [0.5, -0.42], [0.78, -0.26], [0.62, -0.5], [0.36, -0.46], [0.84, -0.42]]) spots.push([s * x, y]);
  }
  spots.forEach(([x, y], i) => radial(ctx, x, y, 0.016 + 0.006 * (i % 3), 0.014 + 0.005 * (i % 2), tone, 0.24));
}

/**
 * paintFace(ctx, size, uv, layers, p): rellena la textura con el color de piel y dibuja la cara de la persona `p`.
 * `layers` es el resultado de personToLayers; `uv` es c1.face_uv.json.
 */
export function paintFace(ctx, size, uv, layers, p) {
  const art = (typeof ART !== "undefined" && ART) || {};
  const irisColour = (art.EYE && p && art.EYE[p.eye] && art.EYE[p.eye][1]) || EYE_FALLBACK;
  const browKey = p && p.brows && p.brows.color;
  const browColour = (art.BROWC && art.BROWC[browKey] && art.BROWC[browKey][1]) || BROW_FALLBACK;
  const skin = layers.skin;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = skin.base;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  const mid = [(uv.eye_l[0] + uv.eye_r[0]) / 2, (uv.eye_l[1] + uv.eye_r[1]) / 2];
  // Vineta de contorno (mandibula y sienes mas oscuras que el centro), luego rubor, luz de la frente y sombra suave bajo los
  // pomulos, todo en un marco comun centrado entre los ojos.
  inFrame(ctx, uv, size, mid, () => {
    contourShade(ctx, skin);
    radial(ctx, 0, 0.62, 0.85, 0.5, skin.light, 0.4);
    const blush = mix(skin.lip, "#ff8a80", 0.3);
    for (const s of [-1, 1]) radial(ctx, s * 0.68, -0.4, 0.55, 0.36, blush, 0.42);
    freckles(ctx, skin);
    contourLight(ctx, skin);
  });

  for (const [centre, side] of [[uv.eye_l, 1], [uv.eye_r, -1]]) {
    inFrame(ctx, uv, size, centre, () => eyeShadow(ctx, side, mix(skin.lip, skin.shade, 0.4)));
  }
  inFrame(ctx, uv, size, uv.nose, () => nose(ctx, skin));
  inFrame(ctx, uv, size, uv.mouth, () => mouth(ctx, skin.lip));
  inFrame(ctx, uv, size, uv.eye_l, () => eye(ctx, 1, irisColour, skin));
  inFrame(ctx, uv, size, uv.eye_r, () => eye(ctx, -1, irisColour, skin));
  inFrame(ctx, uv, size, uv.brow_l, () => brow(ctx, 1, browColour));
  inFrame(ctx, uv, size, uv.brow_r, () => brow(ctx, -1, browColour));
  featherEdges(ctx, size, skin);
}


const grey = (k) => `rgb(${Math.round(k * 255)},${Math.round(k * 255)},${Math.round(k * 255)})`;

/**
 * paintFaceRoughness(ctx, size, uv): mapa de rugosidad de la cara (three.js lee el canal verde). La piel es mate; el ojo es casi un
 * espejo (el brillo humedo de las referencias), los labios brillan a medias, la punta de la nariz un poco y las cejas son mate.
 */
export function paintFaceRoughness(ctx, size, uv) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = grey(0.7);
  ctx.fillRect(0, 0, size, size);
  ctx.restore();
  for (const [centre, side] of [[uv.eye_l, 1], [uv.eye_r, -1]]) {
    inFrame(ctx, uv, size, centre, () => {
      eyeShape(ctx, eyeCurves(side));
      ctx.fillStyle = grey(0.1);
      ctx.fill();
    });
  }
  inFrame(ctx, uv, size, uv.mouth, () => {
    lowerLipPath(ctx);
    ctx.fillStyle = grey(0.4);
    ctx.fill();
    upperLipPath(ctx);
    ctx.fillStyle = grey(0.5);
    ctx.fill();
  });
  inFrame(ctx, uv, size, uv.nose, () => radial(ctx, 0, 0, 0.14, 0.1, "#000000", 0.2));
  for (const [centre, side] of [[uv.brow_l, 1], [uv.brow_r, -1]]) {
    inFrame(ctx, uv, size, centre, () => radial(ctx, 0.05 * side, 0.02, 0.36, 0.08, "#ffffff", 0.3));
  }
}


/**
 * paintFaceHeight(ctx, size, uv): mapa de relieve de la cara (se usa como bumpMap de three.js). Gris medio = plano; claro sobresale
 * y oscuro se hunde: labios y punta de la nariz suben, fosas nasales, pliegue del parpado y comisura se hunden, las cejas suben
 * un poco. No depende de la persona, pero comparte los caminos de la pintura para que el relieve caiga justo bajo cada rasgo.
 */
export function paintFaceHeight(ctx, size, uv) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = grey(0.5);
  ctx.fillRect(0, 0, size, size);
  ctx.restore();
  const mid = [(uv.eye_l[0] + uv.eye_r[0]) / 2, (uv.eye_l[1] + uv.eye_r[1]) / 2];
  inFrame(ctx, uv, size, mid, () => {
    for (const s of [-1, 1]) radial(ctx, s * 0.62, -0.12, 0.36, 0.22, "#ffffff", 0.1);             // pomulos
    radial(ctx, 0, -1.0, 0.26, 0.14, "#ffffff", 0.12);                                              // menton
  });
  for (const [centre, side] of [[uv.eye_l, 1], [uv.eye_r, -1]]) {
    inFrame(ctx, uv, size, centre, () => {
      radial(ctx, 0.05 * side, 0.27, 0.36, 0.11, "#000000", 0.2);                                    // hueco sobre el parpado
      ctx.beginPath();
      ctx.moveTo(IN * side * 0.6, 0.15);
      ctx.bezierCurveTo(-0.08 * side, 0.3, 0.16 * side, 0.32, OUT * side * 0.9, 0.15);              // pliegue del parpado
      ctx.lineWidth = 0.03;
      ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(0,0,0,.4)";
      ctx.stroke();
    });
  }
  inFrame(ctx, uv, size, uv.nose, () => {
    radial(ctx, 0, 0.0, 0.13, 0.11, "#ffffff", 0.35);                                                // punta
    for (const s of [-1, 1]) {
      radial(ctx, s * 0.14, -0.06, 0.09, 0.09, "#ffffff", 0.18);                                     // alas
      ctx.beginPath();
      ctx.ellipse(s * 0.085, -0.095, 0.05, 0.028, s * 0.35, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(0,0,0,.72)";
      ctx.fill();
    }
  });
  inFrame(ctx, uv, size, uv.mouth, () => {
    lowerLipPath(ctx);
    ctx.fillStyle = grey(0.68);
    ctx.fill();
    upperLipPath(ctx);
    ctx.fillStyle = grey(0.62);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-LIP_W, LIP_Y);
    ctx.bezierCurveTo(-0.15, -0.012, 0.15, -0.012, LIP_W, LIP_Y);
    ctx.lineWidth = 0.02;
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(0,0,0,.55)";                                                             // la linea entre los labios
    ctx.stroke();
  });
  for (const [centre, side] of [[uv.brow_l, 1], [uv.brow_r, -1]]) {
    inFrame(ctx, uv, size, centre, () => {
      browPath(ctx, side, 1);
      ctx.fillStyle = grey(0.6);
      ctx.fill();
    });
  }
}
