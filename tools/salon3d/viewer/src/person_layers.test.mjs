import test from "node:test";
import assert from "node:assert/strict";
import { personToLayers } from "./person_layers.js";

// Paletas de prueba: copia de las 8 entradas de ART.SKIN y de las de ART.HAIRC que usan estas pruebas (www/js/art.js).
const art = {
  SKIN: [
    { n: "Porcelana", b: "#f6dccb", s: "#d9a991", l: "#fff3ea", lip: "#e0918d" },
    { n: "Marfil", b: "#f0cdb2", s: "#d09b7d", l: "#fbe7d8", lip: "#d78983" },
    { n: "Durazno", b: "#e6b893", s: "#c18762", l: "#f5d2b6", lip: "#c9796d" },
    { n: "Miel", b: "#d39d72", s: "#a86d47", l: "#e8bc95", lip: "#b4695b" },
    { n: "Canela", b: "#b98053", s: "#8c5a36", l: "#d29f75", lip: "#9b5548" },
    { n: "Bronce", b: "#97623f", s: "#6c4228", l: "#b37d57", lip: "#7e4437" },
    { n: "Cacao", b: "#73462c", s: "#4d2d1a", l: "#8e5d3e", lip: "#5f3128" },
    { n: "Ébano", b: "#553222", s: "#361f13", l: "#6d4530", lip: "#4a2620" },
  ],
  HAIRC: { castano: ["Castaño", "#6b4428"], caramelo: ["Caramelo", "#9a6535"] },
};

const c1 = {
  art: "c1", skin: 1, eye: "cafe",
  hair: { style: "liso", len: 1, color: "caramelo" },
  top: { id: "tirantes", c: "#e8d6dc" },
};

test("c1 con cabello caramelo largo", () => {
  const l = personToLayers(c1, art);
  assert.equal(l.hair.mesh, "hair_long");
  assert.equal(l.hair.color, "#9a6535");
  assert.equal(l.top.mesh, "top_tirantes");
  assert.equal(l.top.color, "#e8d6dc");
  assert.deepEqual(l.skin, { base: "#f0cdb2", shade: "#d09b7d", light: "#fbe7d8", lip: "#d78983" });
});

test("bob y cabello corto usan hair_short", () => {
  assert.equal(personToLayers({ hair: { style: "bob", len: 1, color: "castano" } }, art).hair.mesh, "hair_short");
  assert.equal(personToLayers({ hair: { style: "liso", len: 0, color: "castano" } }, art).hair.mesh, "hair_short");
});

test("peinado trenza usa hair_long", () => {
  assert.equal(personToLayers({ hair: { style: "trenza", len: 1, color: "castano" } }, art).hair.mesh, "hair_long");
});

test("persona vacia no lanza error y devuelve prendas de reserva", () => {
  const l = personToLayers({}, art);
  assert.equal(l.hair.mesh, "hair_long");
  assert.equal(l.top.mesh, "top_cuello");
  assert.equal(l.bottom.mesh, "bottom_falda");
  assert.equal(l.top.color, "#f6f1ea");
  assert.equal(l.hair.color, "#6b4428");
  assert.deepEqual(l.problems, { tangle: false, dirtyFace: false, pimples: false });
});

test("color de cabello desconocido cae en castano", () => {
  assert.equal(personToLayers({ hair: { style: "liso", len: 1, color: "verde-limon" } }, art).hair.color, "#6b4428");
});

test("top desconocido cae en top_cuello", () => {
  assert.equal(personToLayers({ top: { id: "armadura", c: "#111111" } }, art).top.mesh, "top_cuello");
  assert.equal(personToLayers({ top: { id: "cuello", c: "#111111" } }, art).top.mesh, "top_cuello");
  for (const id of ["tirantes", "strapless", "hombros"]) {
    assert.equal(personToLayers({ top: { id } }, art).top.mesh, "top_tirantes", id);
  }
});

test("piel fuera de rango se acota", () => {
  assert.equal(personToLayers({ skin: 9 }, art).skin.base, art.SKIN[7].b);
  assert.equal(personToLayers({ skin: -1 }, art).skin.base, art.SKIN[0].b);
  assert.equal(personToLayers({ skin: 7 }, art).skin.base, art.SKIN[7].b);
  assert.equal(personToLayers({ skin: 0 }, art).skin.base, art.SKIN[0].b);
  assert.equal(personToLayers({ skin: "x" }, art).skin.base, art.SKIN[1].b);
});

test("problemas visibles", () => {
  assert.equal(personToLayers({ tangle: { knots: [] } }, art).problems.tangle, true);
  assert.equal(personToLayers({ tangle: null }, art).problems.tangle, false);
  assert.equal(personToLayers({}, art).problems.tangle, false);
  assert.equal(personToLayers({ imp: [{ t: "pimple", x: 1, y: 2 }] }, art).problems.pimples, true);
  assert.equal(personToLayers({ imp: [{ t: "pimple", x: 1, y: 2, state: "gone" }, { t: "black" }] }, art).problems.pimples, false);
});
