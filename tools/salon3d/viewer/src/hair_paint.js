// Pinta la textura de mechones del cabello (material `hair`).
//
// UV del cascaron de cabello (ver `hair_shell` en build_character.py): u da la vuelta a la cabeza empezando por atras
// (0.5 = el frente) y v va de la coronilla (0) a la punta (1) en cada columna. Los mechones son columnas verticales de
// distinto largo: la transparencia del final de cada una da las puntas irregulares (el material usa alphaTest).

const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgbToHex = (c) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
/** amount > 0 aclara hacia blanco, < 0 oscurece hacia negro. */
export const shade = (hex, amount) => rgbToHex(hexToRgb(hex).map((v) => (amount >= 0 ? v + (255 - v) * amount : v * (1 + amount))));
const rgba = (hex, a) => `rgba(${hexToRgb(hex).join(",")},${a})`;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mechones grandes por vuelta a la cabeza (cada uno termina en punta). */
const LOCKS = 22;

/** paintHair(ctx, size, colour): `colour` es el hex del cabello de la persona. Misma semilla, mismo dibujo. */
export function paintHair(ctx, size, colour) {
  const rnd = rng(20260101);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.globalAlpha = 1;
  ctx.clearRect(0, 0, size, size);

  // Color base: raiz oscura, cuerpo del color, puntas apenas mas claras.
  const base = ctx.createLinearGradient(0, 0, 0, size);
  base.addColorStop(0, shade(colour, -0.38));
  base.addColorStop(0.08, shade(colour, -0.2));
  base.addColorStop(0.3, colour);
  base.addColorStop(0.8, shade(colour, 0.06));
  base.addColorStop(1, shade(colour, 0.22));

  // Puntas: cada mechon grande termina en una punta (la columna central es la mas larga) y cada uno llega un poco distinto.
  const cols = Math.max(90, Math.round(size / 3));
  const w = size / cols;
  const lockOffset = Array.from({ length: LOCKS }, () => 0.035 * rnd());
  for (let c = 0; c < cols; c++) {
    const lock = Math.floor((c / cols) * LOCKS), inLock = ((c / cols) * LOCKS) % 1;
    const point = 1 - Math.abs(2 * inLock - 1);                        // 0 en el borde del mechon, 1 en su centro
    const tip = 0.012 + lockOffset[lock] + 0.07 * (1 - point) * (1 - point) + 0.008 * rnd();
    ctx.fillStyle = base;
    ctx.fillRect(c * w, 0, w + 0.75, (1 - tip) * size);
  }

  // Lo que sigue solo se dibuja donde ya hay cabello.
  ctx.globalCompositeOperation = "source-atop";
  // Mechones grandes: cada uno un poco mas claro u oscuro, con los bordes suaves.
  const lockW = size / LOCKS;
  for (let l = 0; l < LOCKS; l++) {
    const tone = (rnd() - 0.5) * 0.24;
    const g = ctx.createLinearGradient(l * lockW, 0, (l + 1) * lockW, 0);
    g.addColorStop(0, rgba(colour, 0));
    g.addColorStop(0.5, rgba(shade(colour, tone > 0 ? 0.35 : -0.35), Math.abs(tone) * 1.6));
    g.addColorStop(1, rgba(colour, 0));
    ctx.fillStyle = g;
    ctx.fillRect(l * lockW, 0, lockW, size);
  }
  // Separacion entre mechones: una rendija oscura en el borde de cada uno que nace a 15 % del largo (la raiz sigue unida), lo que
  // da capas y profundidad; y mechas claras (reflejos de peluqueria) hacia las puntas en algunos mechones.
  for (let l = 0; l < LOCKS; l++) {
    const gap = ctx.createLinearGradient(0, size * 0.1, 0, size * 0.5);
    gap.addColorStop(0, rgba(shade(colour, -0.6), 0));
    gap.addColorStop(1, rgba(shade(colour, -0.6), 0.3));
    ctx.fillStyle = gap;
    ctx.fillRect(l * lockW - w * 0.5, size * 0.1, w, size);
  }
  for (let l = 0; l < LOCKS; l++) {
    if (rnd() < 0.45) continue;
    const x0 = l * lockW + lockW * (0.2 + 0.3 * rnd()), bw = lockW * (0.18 + 0.2 * rnd());
    const streak = ctx.createLinearGradient(0, size * 0.3, 0, size);
    streak.addColorStop(0, rgba(shade(colour, 0.42), 0));
    streak.addColorStop(0.45, rgba(shade(colour, 0.42), 0.34));
    streak.addColorStop(1, rgba(shade(colour, 0.42), 0.18));
    ctx.fillStyle = streak;
    ctx.fillRect(x0, size * 0.3, bw, size * 0.7);
  }
  // Hebras finas, de la raiz hacia la punta: muchas y delgadas (como la melena de las referencias), con contraste medio.
  ctx.lineCap = "round";
  for (let i = 0; i < size * 1.4; i++) {
    const x = rnd() * size, y0 = rnd() * size * 0.5, len = size * (0.25 + 0.55 * rnd());
    const sway = (rnd() - 0.5) * w * 5;
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.quadraticCurveTo(x + sway, y0 + len * 0.5, x + sway * 0.4, y0 + len);
    ctx.lineWidth = w * (0.15 + 0.3 * rnd());
    ctx.strokeStyle = rgba(shade(colour, rnd() < 0.5 ? 0.34 : -0.34), 0.12 + 0.16 * rnd());
    ctx.stroke();
  }
  // Reflejo en anillo cerca de la coronilla (el "halo" brillante del cabello liso) y otro mas suave en el largo.
  const gloss = shade(colour, 0.55);
  for (const [a, b, peak] of [[0.1, 0.36, 0.85], [0.5, 0.7, 0.3]]) {
    const band = ctx.createLinearGradient(0, size * a, 0, size * b);
    band.addColorStop(0, rgba(gloss, 0));
    band.addColorStop(0.45, rgba(gloss, 1));
    band.addColorStop(1, rgba(gloss, 0));
    ctx.fillStyle = band;
    for (let c = 0; c < cols; c++) {
      ctx.globalAlpha = peak * (0.55 + 0.45 * rnd());
      ctx.fillRect(c * w, 0, w + 0.75, size);
    }
  }
  ctx.globalAlpha = 1;
  // Raya: una linea oscura al frente (u = 0.5) que se pierde hacia abajo.
  const part = ctx.createLinearGradient(0, 0, 0, size * 0.55);
  part.addColorStop(0, rgba(shade(colour, -0.65), 0.85));
  part.addColorStop(1, rgba(shade(colour, -0.65), 0));
  ctx.fillStyle = part;
  ctx.fillRect(size * 0.5 - w * 0.8, 0, w * 1.6, size * 0.55);
  ctx.restore();
}
