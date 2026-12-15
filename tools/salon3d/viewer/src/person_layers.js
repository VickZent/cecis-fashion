// Traduce a la persona del juego (el objeto `p` de www/js/clients.js) a lo que el visor 3D necesita:
// que capas mostrar y con que colores. Funcion pura: no toca `window` ni `ART`; las paletas llegan por parametro
// (`art.SKIN` y `art.HAIRC` son las mismas de www/js/art.js).
//
// Nunca lanza error: lo que falte o no se reconozca cae en una prenda o color de reserva.

const DEFAULT_SKIN_INDEX = 1;                      // Marfil, igual que `SKIN[p.skin] || SKIN[1]` en art.js
const FALLBACK_SKIN = { b: "#f0cdb2", s: "#d09b7d", l: "#fbe7d8", lip: "#d78983" };
const FALLBACK_HAIR = "#6b4428";                   // castano
const FALLBACK_TOP = "#f6f1ea";
const FALLBACK_BOTTOM = "#4a5a8c";
const FALLBACK_SHOES = "#3a2a2a";
const STRAP_TOPS = new Set(["tirantes", "strapless", "hombros"]);
const HEX = /^#[0-9a-f]{6}$/i;

const hex = (v, fallback) => (typeof v === "string" && HEX.test(v) ? v : fallback);

function skinEntry(p, skins) {
  if (!Array.isArray(skins) || skins.length === 0) return FALLBACK_SKIN;
  const raw = typeof p.skin === "number" && Number.isFinite(p.skin) ? Math.round(p.skin) : DEFAULT_SKIN_INDEX;
  const i = Math.min(Math.max(raw, 0), skins.length - 1);
  return skins[i] || FALLBACK_SKIN;
}

function hairColor(p, palette) {
  const key = p.hair && p.hair.color;
  const own = (k) => (palette && typeof k === "string" && Object.hasOwn(palette, k) ? hex(palette[k][1], null) : null);
  return own(key) || own("castano") || FALLBACK_HAIR;
}

export function personToLayers(p, art) {
  p = p && typeof p === "object" ? p : {};
  art = art || {};
  const skin = skinEntry(p, art.SKIN);
  const hair = p.hair && typeof p.hair === "object" ? p.hair : {};
  const top = p.top && typeof p.top === "object" ? p.top : {};
  const shortHair = hair.style === "bob" || hair.len === 0;
  return {
    skin: {
      base: hex(skin.b, FALLBACK_SKIN.b),
      shade: hex(skin.s, FALLBACK_SKIN.s),
      light: hex(skin.l, FALLBACK_SKIN.l),
      lip: hex(skin.lip, FALLBACK_SKIN.lip),
    },
    hair: { mesh: shortHair ? "hair_short" : "hair_long", color: hairColor(p, art.HAIRC) },
    top: { mesh: STRAP_TOPS.has(top.id) ? "top_tirantes" : "top_cuello", color: hex(top.c, FALLBACK_TOP) },
    bottom: { mesh: "bottom_falda", color: hex(p.bottom && p.bottom.c, FALLBACK_BOTTOM) },
    shoes: { color: hex(p.shoes && p.shoes.c, FALLBACK_SHOES) },
    problems: {
      tangle: !!p.tangle,
      dirtyFace: !!p.dirtyFace,
      pimples: Array.isArray(p.imp) && p.imp.some((m) => m && m.t === "pimple" && !m.state),
    },
  };
}
