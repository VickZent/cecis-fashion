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

/** paintHair(ctx, size, colour): `colour` es el hex del cabello de la persona. Misma semilla, mismo dibujo. */
export function paintHair(ctx, size, colour) {
  const rnd = rng(20260101);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, size, size);

  // Color base: raiz oscura, cuerpo del color, puntas apenas mas claras.
  const base = ctx.createLinearGradient(0, 0, 0, size);
  base.addColorStop(0, shade(colour, -0.38));
  base.addColorStop(0.08, shade(colour, -0.2));
  base.addColorStop(0.3, colour);
  base.addColorStop(0.8, shade(colour, 0.06));
  base.addColorStop(1, shade(colour, 0.22));

  const cols = Math.max(90, Math.round(size / 3));
  const w = size / cols;
  const ends = [];
  for (let c = 0; c < cols; c++) {
    // Largo de cada mechon: casi completo, con puntas que se escalonan (algunas mas cortas).
    const tip = 0.012 + 0.05 * rnd() * rnd() + (rnd() < 0.12 ? 0.05 * rnd() : 0);
    ends.push(1 - tip);
    ctx.fillStyle = base;
    ctx.fillRect(c * w, 0, w + 0.75, ends[c] * size);
  }

  // Lo que sigue solo se dibuja donde ya hay cabello.
  ctx.globalCompositeOperation = "source-atop";
  for (let c = 0; c < cols; c++) {
    const roll = rnd();
    if (roll < 0.28) {
      ctx.fillStyle = rgba(shade(colour, 0.1 + 0.2 * rnd()), 0.16 + 0.12 * rnd());
      ctx.fillRect(c * w, 0, w * (1 + Math.floor(rnd() * 2)), size);
    } else if (roll < 0.5) {
      ctx.fillStyle = rgba(shade(colour, -0.15 - 0.2 * rnd()), 0.16 + 0.12 * rnd());
      ctx.fillRect(c * w, 0, w * (1 + Math.floor(rnd() * 2)), size);
    }
  }
  // Mechones finos y claros que ondulan un poco, de la raiz hacia la punta.
  ctx.lineCap = "round";
  for (let i = 0; i < size / 2.2; i++) {
    const x = rnd() * size, y0 = rnd() * size * 0.35, len = size * (0.25 + 0.55 * rnd());
    const sway = (rnd() - 0.5) * w * 6;
    ctx.beginPath();
    ctx.moveTo(x, y0);
    ctx.quadraticCurveTo(x + sway, y0 + len * 0.5, x + sway * 0.4, y0 + len);
    ctx.lineWidth = w * (0.25 + 0.5 * rnd());
    ctx.strokeStyle = rgba(shade(colour, 0.25 + 0.3 * rnd()), 0.22 + 0.22 * rnd());
    ctx.stroke();
  }
  // Raya: una linea oscura al frente (u = 0.5) que se pierde hacia abajo.
  const part = ctx.createLinearGradient(0, 0, 0, size * 0.55);
  part.addColorStop(0, rgba(shade(colour, -0.65), 0.85));
  part.addColorStop(1, rgba(shade(colour, -0.65), 0));
  ctx.fillStyle = part;
  ctx.fillRect(size * 0.5 - w * 0.8, 0, w * 1.6, size * 0.55);
  ctx.restore();
}
