'use strict';
/* Ceci's Fashion - estaciones: maquillaje, cabello, unas, vestuario */
const linerThumb = id => `<svg viewBox="104 200 84 50"><rect x="100" y="190" width="100" height="80" fill="#f0cdb2"/>${ART.eyes({ skin: 1, eye: 'cafe', lashes: 'clasicas', mk: { liner: id }, seed: 3 }, 'ln' + id, true)}</svg>`;
const lenThumb = l => { const y = 18 + l * 5; return `<svg viewBox="0 0 40 40"><path d="M9 17 C8 4 32 4 31 17 L${32 + l} ${y} C26 ${y + 2} 14 ${y + 2} ${8 - l} ${y} Z" fill="#7a4d32"/><ellipse cx="20" cy="17" rx="8" ry="10" fill="#f0cdb2"/><path d="M12 13 C14 6 26 6 28 13" fill="#7a4d32"/></svg>`; };
function styleThumb(p, id) {
  const pp = { seed: p.seed, skin: p.skin, hair: Object.assign({}, p.hair, { style: id, ombre: null }) }, s = ART.SKIN[p.skin] || ART.SKIN[1];
  return `<svg viewBox="40 10 320 330">${ART.hairBack(pp, 'hb' + id)}<path d="${ART.FACE}" fill="${s.b}"/>${ART.hairFront(pp, 'hf' + id)}</svg>`;
}
const nailThumb = (shape, len = 1, c = '#f08fb0') => `<svg viewBox="-17 -50 34 58"><path d="${ART.nailPath(shape, 22, 0, -26 - len * 8)}" fill="${c}" stroke="rgba(0,0,0,.2)"/><path d="M-5 -4 Q-7 -16 -3 -22" stroke="#fff" stroke-opacity=".6" stroke-width="2" fill="none" stroke-linecap="round"/></svg>`;
function decorThumb(id) {
  const b = nailThumb('almendra', 1, id === 'cromo' ? '#d7d2ec' : '#e0788f'), x = {
    none: '', frances: '<path d="M-11 -30 Q0 -26 11 -30 L11 -40 L-11 -40 Z" fill="#fff" clip-path="url(#nk)"/>',
    glitter: [[-4, -20], [3, -14], [-2, -8], [5, -27], [-6, -30], [2, -34]].map(([a, b]) => `<circle cx="${a}" cy="${b}" r="1.3" fill="#fff"/>`).join(''),
    corazones: '<path d="M0 -14 C-6 -19 -5 -25 0 -22 C5 -25 6 -19 0 -14 Z" fill="#fff"/>',
    puntos: '<circle cx="-3" cy="-26" r="2" fill="#fff"/><circle cx="3" cy="-18" r="2" fill="#fff"/><circle cx="-3" cy="-10" r="2" fill="#fff"/>',
    gemas: '<path d="M0 -16 l5 5 -5 5 -5 -5 Z" fill="#cfeefc" stroke="#7fb8d8" stroke-width=".6"/>',
    cromo: '<path d="M-6 -8 Q-8 -24 -2 -34" stroke="#fff" stroke-width="3" fill="none" opacity=".9"/>',
    flores: [0, 72, 144, 216, 288].map(r => `<ellipse cx="0" cy="-3.2" rx="2" ry="3.2" transform="translate(0 -20) rotate(${r})" fill="#fff"/>`).join('') + '<circle cy="-20" r="1.6" fill="#f2c45a"/>'
  }[id] || '';
  return b.replace('</svg>', `<clipPath id="nk"><path d="${ART.nailPath('almendra', 22, 0, -34)}"/></clipPath>${x}</svg>`);
}

STEPS.makeup = sv => {
  const p = sv.p, mk = p.mk, out = [];
  out.push({
    id: 'base', t: 'Base de maquillaje', view: 'face', tool: 'esponja', sndMap: { esponja: 'sponge' }, opt: 1, hint: 'Difumina la base por todo el rostro',
    setup() { this.Z = this.Z || [{ x: 200, y: 270, r: 120, k: 6, v: mk.found || 0 }]; },
    tray() { return [{ note: 'Unifica el tono de la piel. Este paso es opcional, pero suma puntos.' }]; },
    move(pt, last) { if (this.done || !rub(this.Z, pt, last)) return; mk.found = this.Z[0].v; ST.set('found', mk.found * .35); SND.brush(); prog(mk.found); if (mk.found >= 1) { SND.sparkle(); stepDone(); } }
  });
  out.push({
    id: 'shadow', t: 'Sombras de ojos', view: 'face', tool: 'brocha', hint: 'Elige un tono y difumínalo sobre cada párpado',
    setup() { this.Z = this.Z || [{ x: 146, y: 224, r: 28, k: 4, v: 0 }, { x: 254, y: 224, r: 28, k: 4, v: 0 }]; ST.setTool('brocha', mk.shadow ? mk.shadow.c : '#ead2da'); },
    tray() { return [{ label: 'Sombras', kit: 'makeup', items: DATA.SHADOWS.map(s => ({ id: s.id, n: s.n, sw: s.c, glit: s.glitter, t: s.t, wanted: wants('shadow', s.fam), on: mk.shadow && mk.shadow.id === s.id })), pick: it => { const s = DATA.SHADOWS.find(x => x.id === it.id); mk.shadow = { id: s.id, c: s.c, fam: s.fam, glitter: s.glitter, v: this.Z.map(z => z.v) }; ST.setTool('brocha', s.c); ST.part('eyes'); } }]; },
    move(pt, last) {
      if (this.done) return; if (!mk.shadow) return needPick(); if (!rub(this.Z, pt, last)) return;
      mk.shadow.v = this.Z.map(z => z.v); ST.set('sh0', mk.shadow.v[0]); ST.set('sh1', mk.shadow.v[1]); SND.brush(); prog((this.Z[0].v + this.Z[1].v) / 2);
      if (this.Z.every(z => z.v >= 1)) { ST.fx('sparkle', 151, 222, 5); ST.fx('sparkle', 249, 222, 5); SND.sparkle(); stepDone(); }
    }
  });
  out.push({
    id: 'liner', t: 'Delineado', view: 'face', opt: 1, hint: 'Elige un estilo de delineado (opcional)',
    tray() { return [{ label: 'Delineado', kit: 'makeup', items: DATA.LINERS.map(l => ({ id: l.id, n: l.n, html: linerThumb(l.id), t: l.t, on: (mk.liner || 'none') === l.id && this.done })), pick: it => { mk.liner = it.id; ST.part('eyes'); SND.tap(); if (it.id !== 'none') stepDone(); } }]; }
  });
  out.push({
    id: 'blush', t: 'Rubor e iluminador', view: 'face', tool: 'brocha', hint: 'Elige un rubor y aplícalo en las mejillas',
    setup() { this.Z = this.Z || [{ x: 132, y: 288, r: 36, k: 4, v: 0 }, { x: 268, y: 288, r: 36, k: 4, v: 0 }]; if (mk.blush) ST.setTool('brocha', mk.blush.c); },
    tray() {
      const tog = (key, id, to) => { const fr = mk[key] || 0, v = fr ? 0 : to; mk[key] = v; tween(500, t => ST.set(id, fr + (v - fr) * t)); SND.sparkle(); };
      return [{ label: 'Rubor', kit: 'makeup', items: DATA.BLUSHES.map(b => ({ id: b.id, n: b.n, sw: b.c, t: b.t, on: mk.blush && mk.blush.id === b.id })), pick: it => { const b = DATA.BLUSHES.find(x => x.id === it.id); mk.blush = { id: b.id, c: b.c, v: this.Z.map(z => z.v) }; ST.setTool('brocha', b.c); ST.part('mk'); } },
      { label: 'Toques de luz', kit: 'makeup', items: [{ id: 'hl', n: 'Iluminador', sw: 'radial-gradient(#fffaf0,#f3dcb0)', t: 2, on: mk.hl > 0 }, { id: 'ct', n: 'Contorno', sw: '#9a6a4e', t: 2, on: mk.contour > 0 }], pick: it => it.id === 'hl' ? tog('hl', 'hl', .85) : tog('contour', 'ct', .8) }];
    },
    move(pt, last) {
      if (this.done) return; if (!mk.blush) return needPick(); if (!rub(this.Z, pt, last)) return;
      mk.blush.v = this.Z.map(z => z.v); ST.set('bl0', mk.blush.v[0]); ST.set('bl1', mk.blush.v[1]); SND.brush(); prog((this.Z[0].v + this.Z[1].v) / 2);
      if (this.Z.every(z => z.v >= 1)) { ST.fx('sparkle', 137, 290, 5); ST.fx('sparkle', 263, 290, 5); SND.sparkle(); stepDone(); }
    }
  });
  out.push({
    id: 'lips', t: 'Labial', view: 'face', tool: 'labial', hint: 'Elige un labial y pinta los labios',
    setup() { this.Z = this.Z || [{ x: 200, y: 334, r: 36, k: 3, v: 0 }]; ST.setTool('labial', mk.lip ? mk.lip.c : '#e0788f'); },
    tray() {
      return [{ label: 'Labiales', kit: 'makeup', items: DATA.LIPSTICKS.map(l => ({ id: l.id, n: l.n, sw: l.c, t: l.t, wanted: wants('lip', l.fam), on: mk.lip && mk.lip.id === l.id })), pick: it => { const l = DATA.LIPSTICKS.find(x => x.id === it.id); mk.lip = { id: l.id, c: l.c, fam: l.fam, sheer: l.sheer, metal: l.metal, v: this.Z[0].v }; ST.setTool('labial', l.c); ST.part('lips'); } },
      { label: 'Acabado', items: [{ id: 'mate', n: 'Mate', sw: '#c98a7a', on: !mk.gloss }, { id: 'gloss', n: 'Gloss', sw: 'linear-gradient(135deg,#fff,#f0b9b4)', on: !!mk.gloss }], pick: it => { mk.gloss = it.id === 'gloss'; ST.part('lips'); SND.tap(); } }];
    },
    move(pt, last) {
      if (this.done) return; if (!mk.lip) return needPick(); if (!rub(this.Z, pt, last)) return;
      mk.lip.v = this.Z[0].v; ST.set('lipC', Math.min(1, mk.lip.v) * (mk.lip.sheer ? .45 : .96)); SND.brush(); prog(mk.lip.v);
      if (mk.lip.v >= 1) { ST.part('lips'); ST.fx('sparkle', 200, 334, 8); SND.sparkle(); stepDone(); }
    }
  });
  return out;
};

function growHair() {
  const g = ST.dyn.querySelector('[data-k="hair"]'), K = [{ transform: 'scaleY(.9)' }, { transform: 'scaleY(1)' }], O = { duration: 650, easing: 'cubic-bezier(.2,1.3,.4,1)' };
  [g, ST.back].forEach(e => { if (e && e.animate) { e.style.transformBox = 'view-box'; e.style.transformOrigin = '50% 8%'; e.animate(K, O); } });
}
STEPS.hair = sv => {
  const p = sv.p, h = p.hair, out = [];
  if (p.tangle) out.push(detangleStep(sv));
  out.push({
    id: 'dye', t: 'Tinte', view: 'open', tool: 'tinte', hint: 'Elige un color y pinta todo el cabello',
    setup() { ST.paintC.setup([{ d: ART.hairPaintPath(p), rule: p.art ? 'evenodd' : 'nonzero' }]); ST.paint.style.mixBlendMode = p.art ? 'color' : ''; if (this.sel) ST.setTool('tinte', ART.HAIRC[this.sel][1]); },
    tray() {
      const rows = [{ label: 'Color', kit: 'hair', items: DATA.HAIR_COLORS.map(c => ({ id: c.id, n: ART.HAIRC[c.id][0], sw: ART.HAIRC[c.id][1], t: c.t, wanted: wants('hairColor', c.id), on: this.sel === c.id })), pick: it => {
        if (this.done) { h.color = it.id; this.sel = it.id; ST.part('back', 'hair'); SND.sparkle(); return; }
        if (this.sel !== it.id) { this.sel = it.id; ST.paintC.clear(); ST.paintC.resetCov(); prog(0); } ST.setTool('tinte', ART.HAIRC[it.id][1]);
      } }];
      if (kitT('hair') >= 3) rows.push({ label: 'Puntas ombré', kit: 'hair', items: [{ id: 'none', n: 'Sin ombré', sw: '#fff', on: !this.om }, ...['rosa', 'lila', 'azul', 'menta', 'rubio', 'platino'].map(id => ({ id, n: ART.HAIRC[id][0], sw: `linear-gradient(180deg,${ART.HAIRC[h.color][1]},${ART.HAIRC[id][1]})`, on: this.om === id }))], pick: it => { this.om = it.id === 'none' ? null : it.id; if (this.done) { h.ombre = this.om; ST.part('back', 'hair'); SND.sparkle(); } } });
      return rows;
    },
    move(pt, last) {
      if (this.done) return; if (!this.sel) return needPick(); const PT = ST.paintC;
      PT.stroke(last, pt, { r: 26, color: ART.HAIRC[this.sel][1], alpha: .5, tex: 'dye' }); prog(PT.cov / .7);
      if (PT.cov >= .7) { h.color = this.sel; h.ombre = this.om; ST.part('back', 'hair'); PT.fadeOut(700); ST.fx('sparkle', 200, 110, 14); SND.sparkle(); stepDone(); }
    }
  });
  out.push({
    id: 'ext', t: 'Extensiones', view: 'open', opt: 1, hint: 'Elige el largo del cabello',
    tray() { return [{ label: 'Largo', kit: 'hair', items: DATA.HAIR_LENS.filter(l => !p.art || l.id > 0).map(l => ({ id: l.id, n: l.n, html: lenThumb(l.id), t: l.t, wanted: wants('hairLen', l.id), on: h.len === l.id })), pick: it => { h.len = it.id; ST.part('back', 'hair'); growHair(); SND.swish(); stepDone(); } }]; }
  });
  if (!p.art) out.push({
    id: 'hstyle', t: 'Peinado', view: 'open', opt: 1, hint: 'Elige el peinado final',
    tray() { return [{ label: 'Peinado', kit: 'hair', items: DATA.HAIR_STYLES.map(s => ({ id: s.id, n: s.n, html: styleThumb(p, s.id), t: s.t, wanted: wants('hairStyle', s.id), on: h.style === s.id })), pick: it => { h.style = it.id; ST.part('back', 'hair'); growHair(); ST.fx('sparkle', 200, 120, 10); SND.swish(); stepDone(); } }]; }
  });
  return out;
};

STEPS.nails = sv => {
  const p = sv.p, n = p.nails, out = [];
  n.painted = [0, 0, 0, 0, 0]; n.cleaned = [0, 0, 0, 0, 0]; n.decored = [0, 0, 0, 0, 0];
  const near = (pt, r = 36) => { let best = -1, bd = r; for (let i = 0; i < 5; i++) { const d = dist(pt, ART.nailCenter(i, n)); if (d < bd) { bd = d; best = i; } } return best; };
  if (n.old) out.push({
    id: 'nrem', t: 'Retirar esmalte', view: 'hand', tool: 'algodon', hint: 'Frota cada uña con el algodón para quitar el esmalte viejo',
    setup() { this.v = this.v || [0, 0, 0, 0, 0]; },
    tray() { return [{ note: `Quita el esmalte descarapelado. Limpias: ${n.cleaned.filter(Boolean).length} de 5.` }]; },
    move(pt, last) {
      if (this.done) return; const i = near(pt, 34); if (i < 0 || n.cleaned[i]) return;
      this.v[i] += Math.min(30, dist(pt, last)) / 55; SND.brush();
      if (this.v[i] >= 1) { n.cleaned[i] = 1; ST.renderHand(); ST.fx('puff', ...ART.nailCenter(i, n), 6); SND.pop(); redrawTray(); const c = n.cleaned.filter(Boolean).length; prog(c / 5); if (c === 5) { n.old = null; stepDone(); } }
    }
  });
  out.push({
    id: 'nshape', t: 'Forma y largo', view: 'hand', hint: 'Elige la forma y el largo de las uñas',
    tray() {
      return [{ label: 'Forma', kit: 'nails', items: DATA.NAIL_SHAPES.map(s => ({ id: s.id, n: s.n, html: nailThumb(s.id), t: s.t, wanted: wants('nailShape', s.id), on: n.shape === s.id })), pick: it => { n.shape = it.id; ST.renderHand(); SND.tap(); stepDone(); } },
      { label: 'Largo', kit: 'nails', items: DATA.NAIL_LENS.map(l => ({ id: l.id, n: l.n, html: nailThumb(n.shape, l.id), t: l.t, on: n.len === l.id })), pick: it => { n.len = it.id; ST.renderHand(); SND.tap(); stepDone(); } }];
    }
  });
  out.push({
    id: 'ncolor', t: 'Esmalte', view: 'hand', tool: 'esmalte', hint: 'Elige un esmalte y toca cada uña para pintarla',
    setup() { if (n.color) ST.setTool('esmalte', n.color); },
    tray() { return [{ label: 'Esmaltes', kit: 'nails', items: DATA.NAIL_COLORS.map(c => ({ id: c.id, n: c.id[0].toUpperCase() + c.id.slice(1), sw: c.c, t: c.t, wanted: wants('nail', c.fam), on: n.cid === c.id })), pick: it => { const c = DATA.NAIL_COLORS.find(x => x.id === it.id); n.cid = c.id; n.color = c.c; n.fam = c.fam; ST.setTool('esmalte', c.c); ST.renderHand(); } }]; },
    down(pt) {
      if (this.done && n.painted.every(x => x >= 1)) return; if (!n.color) return needPick(); if (this.busy) return;
      const i = near(pt); if (i < 0 || n.painted[i] >= 1) return; this.busy = 1; SND.brush();
      tween(380, t => { n.painted[i] = t; ST.renderHand(); }, () => {
        n.painted[i] = 1; ST.renderHand(); this.busy = 0; ST.fx('sparkle', ...ART.nailCenter(i, n), 4); SND.tap();
        const c = n.painted.filter(x => x >= 1).length; prog(c / 5); if (c === 5) { SND.sparkle(); stepDone(); }
      });
    }
  });
  out.push({
    id: 'ndecor', t: 'Decoración', view: 'hand', tool: 'pincel', opt: 1, hint: 'Elige un diseño y toca las uñas para decorarlas',
    tray() { return [{ label: 'Diseño', kit: 'nails', items: DATA.NAIL_DECOR.map(d => ({ id: d.id, n: d.n, html: decorThumb(d.id), t: d.t, on: (n.decor || 'none') === d.id })), pick: it => { n.decor = it.id === 'none' ? null : it.id; if (!n.decor) n.decored = [0, 0, 0, 0, 0]; ST.renderHand(); SND.tap(); } }]; },
    down(pt) {
      if (!n.decor) return needPick(); const i = near(pt); if (i < 0) return;
      if (!(n.painted[i] >= 1)) return toast('Primero pinta esa uña');
      n.decored[i] = 1; ST.renderHand(); ST.fx('sparkle', ...ART.nailCenter(i, n), 5); SND.sparkle(); stepDone();
    }
  });
  out.push({
    id: 'uv', t: 'Secado UV', view: 'hand', hint: 'Mantén presionado el botón para secar con luz UV',
    tray() { return [{ hold: 1500, label: this.done ? 'Uñas secas y brillantes' : 'Mantén presionado para secar', start: () => ST.renderHand(true), end: ok => { ST.renderHand(false); if (ok) { ST.fx('sparkle', 200, 230, 16); SND.success(); stepDone(); } } }]; }
  });
  return out;
};

STEPS.outfit = sv => {
  const p = sv.p;
  return [{
    id: 'outfit', t: 'Vestuario', view: 'look', tab: 'top', hint: 'Elige ropa y accesorios para la ocasión',
    tray() {
      const tabs = { tabs: [['top', 'Ropa'], ['color', 'Color'], ['ear', 'Aretes'], ['neck', 'Collar'], ['head', 'Cabeza'], ['face', 'Lentes']], cur: this.tab, set: t => { this.tab = t; } };
      let row;
      if (this.tab === 'top') row = { label: 'Prendas', items: DATA.CLOTHES.map(c => ({ id: c.id, n: c.n, html: `<img src="${clothThumb(c.id)}" alt="">`, owned: ownsCloth(c.id), price: c.price, wanted: wants('top', c.id), on: p.top.id === c.id })), pick: it => { p.top = { id: it.id, c: p.top.id === 'toalla' ? pick(DATA.CLOTH_COLORS) : p.top.c }; ST.part('cl'); ST.fx('sparkle', 200, ST.tall ? 580 : 470, 10); SND.swish(); stepDone(); } };
      else if (this.tab === 'color') row = { label: 'Color de la prenda', items: DATA.CLOTH_COLORS.map(c => ({ id: c, n: '', sw: c, on: p.top.c === c })), pick: it => { if (p.top.id === 'toalla') return toast('Primero elige una prenda'); p.top.c = it.id; ST.part('cl'); SND.tap(); } };
      else {
        const slot = this.tab;
        row = { label: DATA.SLOT_N[slot], items: [{ id: 'none', n: 'Ninguno', html: IC('x'), on: !p.acc[slot] }, ...DATA.ACCS.filter(a => a.slot === slot).map(a => ({ id: a.id, n: a.n, html: `<img src="${accThumb(a)}" alt="">`, owned: ownsAcc(a.key), price: a.price, wanted: wants('acc', slot + ':' + a.id), on: p.acc[slot] === a.id }))], pick: it => { if (it.id === 'none') delete p.acc[slot]; else p.acc[slot] = it.id; ST.part('acc'); SND.sparkle(); } };
      }
      return [tabs, row];
    }
  }];
};
