// Pinta ojos, cejas y boca en la textura del material `face`, en los centros que da c1.face_uv.json.
//
// La UV de la cara esta girada y no es cuadrada, asi que las formas se dibujan en un sistema local en decimetros
// (x hacia la izquierda del personaje, y hacia arriba) y una matriz afin las lleva a la textura:
//   - "arriba" es el vector `up` del JSON y su escala es `uv_per_dm_up`;
//   - "izquierda" se saca de los dos ojos (eye_l - eye_r), asi no depende de como quedo el espejo de la UV;
//   - la convencion es glTF (v hacia abajo), igual que el lienzo, y la textura se usa con flipY = false.
// Funcion sin dependencias del navegador salvo el contexto 2D que recibe.

const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbToHex = (c) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
const mix = (a, b, t) => rgbToHex(hexToRgb(a).map((v, i) => v + (hexToRgb(b)[i] - v) * t));

const EYE_FALLBACK = "#6e4428";
const BROW_FALLBACK = "#5a3a24";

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

function eye(ctx, side, iris) {
  // x hacia la izquierda del personaje: la esquina externa del ojo izquierdo esta en +x y la del derecho en -x.
  const w = 0.19, h = 0.1;
  ctx.beginPath();
  ctx.ellipse(0, 0, w, h, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#fbf7f2";
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.beginPath();
  ctx.arc(-side * 0.012, 0.004, 0.098, 0, Math.PI * 2);
  ctx.fillStyle = iris;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-side * 0.012, 0.004, 0.05, 0, Math.PI * 2);
  ctx.fillStyle = "#1b1112";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-side * 0.012 + 0.028, 0.034, 0.014, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,.9)";
  ctx.fill();
  ctx.restore();
  // Linea de pestanas arriba, con un pequeno remate hacia fuera.
  ctx.beginPath();
  ctx.moveTo(-w, -0.002);
  ctx.quadraticCurveTo(0, h * 2.1, w, -0.002);
  ctx.lineWidth = 0.032;
  ctx.lineCap = "round";
  ctx.strokeStyle = "#2a1a1c";
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(side * w, -0.002);
  ctx.lineTo(side * (w + 0.045), 0.03);
  ctx.lineWidth = 0.022;
  ctx.stroke();
}

function brow(ctx, side, colour) {
  // Arco suave: el extremo interno (hacia la nariz, -side) queda un poco mas bajo.
  const w = 0.21;
  ctx.beginPath();
  ctx.moveTo(-side * w + side * 0.03, -0.012);
  ctx.quadraticCurveTo(side * 0.05, 0.06, side * w + side * 0.03, -0.03);
  ctx.lineWidth = 0.05;
  ctx.lineCap = "round";
  ctx.strokeStyle = colour;
  ctx.stroke();
}

function mouth(ctx, lip) {
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.26, 0.08, 0, 0, Math.PI * 2);
  ctx.fillStyle = lip;
  ctx.fill();
  ctx.lineWidth = 0.012;
  ctx.strokeStyle = mix(lip, "#3a1418", 0.28);
  ctx.stroke();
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

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = layers.skin.base;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();

  inFrame(ctx, uv, size, uv.brow_l, () => brow(ctx, 1, browColour));
  inFrame(ctx, uv, size, uv.brow_r, () => brow(ctx, -1, browColour));
  inFrame(ctx, uv, size, uv.eye_l, () => eye(ctx, 1, irisColour));
  inFrame(ctx, uv, size, uv.eye_r, () => eye(ctx, -1, irisColour));
  inFrame(ctx, uv, size, uv.mouth, () => mouth(ctx, layers.skin.lip));
}
