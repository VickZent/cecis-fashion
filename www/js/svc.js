'use strict';
/* Ceci's Fashion - interfaz comun, flujo de servicio y revelacion */
let SV = null, ST = null, CUR = null, hintT = 0, lastNeed = 0;

/* ---------- interfaz comun ---------- */
function toast(msg) { $$('.toast').forEach(t => t.remove()); const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; $('#app').appendChild(t); setTimeout(() => t.remove(), 2800); }
function modal(html, onMount) {
  const bg = document.createElement('div'); bg.className = 'modal-bg'; bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  $('#app').appendChild(bg); const close = () => bg.remove();
  bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-close]')) { SND.tap(); close(); } });
  onMount && onMount(bg, close); return close;
}
function showScreen(cls, html) {
  const a = $('#app'); $$('.screen,.modal-bg,.toast', a).forEach(e => e.remove());
  const d = document.createElement('div'); d.className = 'screen ' + cls; d.setAttribute('role', 'main'); d.innerHTML = html; a.appendChild(d); return d;
}
function refreshCoins() {
  const reduce = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), to = S.coins;
  $$('[data-coins]').forEach(e => {
    const ver = e._cv = (e._cv || 0) + 1, from = parseInt(e.textContent.replace(/\D/g, ''), 10);
    if (reduce || !isFinite(from) || from === to) { e.textContent = fmt(to); return; }
    tween(600, t => { if (e._cv === ver) e.textContent = fmt(from + (to - from) * t); }, () => { if (e._cv === ver) e.textContent = fmt(to); });
  });
}
const coinPill = () => `<span class="pill">${COIN(22)}<b data-coins>${fmt(S.coins)}</b></span>`;
function needPick() {
  const n = performance.now(); if (n - lastNeed < 1800) return; lastNeed = n; toast('Primero elige una opción abajo'); SND.error();
  const tr = $('#sv-tr'); if (tr && tr.animate) tr.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(7px)' }, { transform: 'translateX(0)' }], { duration: 320 });
}

/* ---------- filas de opciones (bandeja) ---------- */
const isLocked = (it, r) => it.owned === false || !!(it.t && r.kit && it.t > kitT(r.kit));
// productos pintados que sustituyen al punto de color en algunas bandejas
const PRODROW = { Mascarillas: 'p_tarro', Sombras: 'p_sombra', Rubor: 'p_rubor', Labiales: 'p_labial', Esmaltes: 'p_esmalte', Tono: 'p_lapiz', Color: 'p_tazon', Cera: 'p_cera' };
function optHtml(it, r, i) {
  const pk = PRODROW[r.label], pr = pk && (r.label !== 'Color' || r.kit === 'hair') && /^#[0-9a-f]{6}$/i.test(it.sw || '') && AIA.product(pk, it.sw);
  const inner = pr ? pr + (it.glit ? '<i class="glit"></i>' : '') : it.sw ? `<div class="dot${it.glit ? ' glit' : ''}" style="background:${it.sw}"></div>` : (it.html || '');
  return `<button class="opt ${it.on ? 'on' : ''} ${isLocked(it, r) ? 'locked' : ''}" data-i="${i}" aria-label="${esc(it.n || it.id)}">${it.wanted ? '<em class="wanted">PIDIÓ</em>' : ''}<div class="sq">${inner}</div>${it.n ? `<span>${esc(it.n)}</span>` : ''}</button>`;
}
function lockedMsg(it, r) {
  SND.error();
  if (it.owned === false) toast(`Cómprala en la Tienda por ${fmt(it.price)} dafcoins`);
  else toast(`Necesitas ${DATA.KITS[r.kit].n} nivel ${it.t}. Mejóralo en la Tienda.`);
}
function renderRows(tr, getRows, after) {
  const keep = $$('.tray-row', tr).map(r => r.scrollLeft), rows = getRows();
  tr.innerHTML = rows.map((r, ri) => {
    if (r.note) return `<p class="tray-note">${esc(r.note)}</p>`;
    if (r.tabs) return `<div class="tabs mini">${r.tabs.map(([id, n]) => `<button class="tab ${r.cur === id ? 'on' : ''}" data-tab="${id}">${n}</button>`).join('')}</div>`;
    if (r.hold) return `<div class="tray-foot"><button class="btn gold big holdbtn" data-hold="${ri}"><i></i>${IC('sparkle')}<span>${esc(r.label)}</span></button></div>`;
    return (r.label ? `<div class="tray-label">${esc(r.label)}</div>` : '') + `<div class="tray-row" data-row="${ri}">${r.items.map((it, i) => optHtml(it, r, i)).join('')}</div>`;
  }).join('');
  $$('.tray-row', tr).forEach((e, i) => { e.scrollLeft = keep[i] || 0; });
  tr.onclick = e => {
    const tb = e.target.closest('[data-tab]');
    if (tb) { rows.find(x => x.tabs).set(tb.dataset.tab); SND.tap(); renderRows(tr, getRows, after); return; }
    const o = e.target.closest('.opt'); if (!o || !o.parentNode.dataset.row) return;
    const r = rows[+o.parentNode.dataset.row], it = r.items[+o.dataset.i];
    if (isLocked(it, r)) return lockedMsg(it, r);
    SND.tap(); r.pick(it); renderRows(tr, getRows, after); after && after();
  };
  const hb = $('[data-hold]', tr); if (hb) setupHold(hb, rows[+hb.dataset.hold]);
}
function setupHold(b, r) {
  const bar = $('i', b); let t0 = 0, raf = 0, ok = false, tk = 0;
  const stop = () => { if (!t0) return; cancelAnimationFrame(raf); t0 = 0; bar.style.width = ok ? '100%' : '0'; r.end(ok); };
  b.addEventListener('pointerdown', e => {
    e.preventDefault(); SND.unlock(); if (SV && SV.steps[SV.i].done) return; t0 = performance.now(); ok = false; tk = 0; r.start();
    const loop = now => { const k = (now - t0) / r.hold; bar.style.width = Math.min(1, k) * 100 + '%'; if (Math.floor(k * 8) > tk) { tk = Math.floor(k * 8); SND.tick(); } if (k >= 1) { ok = true; stop(); return; } raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => b.addEventListener(ev, stop));
}

/* ---------- servicio ---------- */
function startService(c) {
  SND.unlock(); const p = c.p;
  SV = { c, p, before: clone(p), steps: [], i: -1, flags: {}, view: null };
  c.orig = { top: p.top, acc: p.acc }; p.top = { id: 'toalla' }; p.acc = {}; p.extras = {};
  c.svcs.forEach(s => STEPS[s](SV).forEach(st => { st.svc = s; SV.steps.push(st); }));
  const el = showScreen('svc', `
    <div class="svc-top"><button class="iconbtn" id="sv-x" aria-label="Cancelar servicio">${IC('x')}</button><div class="t"><small id="sv-s"></small><b id="sv-t"></b></div>${coinPill()}</div>
    <div class="dots" id="sv-d"></div><div class="req" id="sv-r"></div>
    <div class="stage-wrap" id="sv-w"><div class="stage" id="sv-st"></div><div class="hint" id="sv-h"></div><div class="prog" id="sv-p"><i></i></div></div>
    <div class="tray"><div id="sv-tr"></div><div class="tray-foot"><button class="btn ghost" id="sv-next">Omitir</button></div></div>`);
  ST = new Stage($('#sv-st', el));
  $('#sv-x').onclick = quitService; $('#sv-next').onclick = nextStep;
  fitStage(); requestAnimationFrame(fitStage); renderReq(); nextStep(true);
}
function fitStage() {
  const w = $('#sv-w'), st = $('#sv-st'); if (!w || !st) return;
  const H = (ST && ST.H) || 520, s = Math.min((w.clientWidth - 16) / 400, (w.clientHeight - 6) / H); st.style.width = Math.floor(400 * s) + 'px'; st.style.height = Math.floor(H * s) + 'px';
}
function renderReq() {
  if (!SV) return; const c = SV.c;
  $('#sv-r').innerHTML = `<span class="chip who">${IC('user')}${esc(c.name)}${c.star ? ' (Estrella)' : c.vip ? ' (VIP)' : ''}</span>` +
    c.prefs.map(pr => `<span class="chip ${prefMet(pr, SV.p) ? 'ok' : ''}">${prefMet(pr, SV.p) ? IC('check') : pr.sw ? `<i class="sw" style="background:${pr.sw}"></i>` : IC('heart')}${esc(pr.label)}</span>`).join('');
}
function hint(t) { const h = $('#sv-h'); if (!h) return; h.textContent = t; h.style.opacity = 1; clearTimeout(hintT); hintT = setTimeout(() => { h.style.opacity = 0; }, 4500); }
function prog(v) { const i = $('#sv-p i'); if (i) i.style.width = clamp(v, 0, 1) * 100 + '%'; }
function redrawTray() { const st = SV && SV.steps[SV.i], tr = $('#sv-tr'); if (st && tr) { renderRows(tr, () => st.tray ? st.tray() : [], renderReq); fitStage(); } }
function stepDone() { const st = SV && SV.steps[SV.i]; if (!st) return; if (!st.done) { st.done = true; vibrate(12); } prog(1); updateNext(); renderReq(); redrawTray(); }
function updateNext() {
  const st = SV.steps[SV.i], b = $('#sv-next'), last = SV.i === SV.steps.length - 1;
  if (st.done) { b.className = 'btn primary pulse'; b.innerHTML = (last ? 'Terminar' : 'Siguiente') + IC('next'); }
  else { b.className = 'btn ghost'; b.textContent = st.opt ? 'Saltar este paso' : 'Omitir (baja la calificación)'; }
}
function nextStep(first) {
  if (!SV || ST.lock) return; if (first !== true) SND.tap();
  const cur = SV.steps[SV.i]; if (cur) { cur.leave && cur.leave(); ST.clearRings(); ST.overlay(''); }
  SV.i++; if (SV.i >= SV.steps.length) return finishService();
  const st = SV.steps[SV.i];
  if (SV.view !== st.view) { SV.view = st.view; ST.show(SV.p, VIEWS[st.view]); } else if (cur && cur.svc !== st.svc) ST.part('ex');
  ST.paint.style.filter = st.pfx || ''; if (!st.keep) ST.paintC.clear(); if (st.clips) ST.paintC.setup(st.clips);
  ST.sndMap = st.sndMap || null; ST.setTool(st.tool || null, st.color); ST.h = {}; ['down', 'move', 'up', 'hold'].forEach(k => { if (st[k]) ST.h[k] = st[k].bind(st); });
  $('#sv-p').style.display = st.move || st.hold || st.down ? '' : 'none'; prog(0);
  st.setup && st.setup(); hint(st.hint);
  const same = SV.steps.filter(x => x.svc === st.svc);
  $('#sv-s').textContent = `${DATA.SERVICES[st.svc].n}, paso ${same.indexOf(st) + 1} de ${same.length}`; $('#sv-t').textContent = st.t;
  $('#sv-d').innerHTML = SV.steps.map((x, i) => `<i class="${i < SV.i ? 'done' : i === SV.i ? 'cur' : ''}${i && x.svc !== SV.steps[i - 1].svc ? ' gap' : ''}"></i>`).join('');
  redrawTray(); updateNext();
}
function quitService() {
  modal(`<h2>¿Cancelar el servicio?</h2><p class="muted">${esc(SV.c.name)} se irá sin pagar y no ganarás fama.</p><div class="row" style="border:0;gap:10px"><button class="btn ghost" data-close style="flex:1">Seguir</button><button class="btn primary" id="q-ok" style="flex:1">Cancelar</button></div>`,
    (bg, close) => { $('#q-ok', bg).onclick = () => { close(); SV = null; CUR = null; goHub(); }; });
}
function finishService() {
  const c = SV.c, p = SV.p;
  if (!c.svcs.includes('outfit') || p.top.id === 'toalla') { p.top = c.orig.top; if (!c.svcs.includes('outfit')) p.acc = c.orig.acc; }
  p.extras = {};
  const R = scoreService(SV), prevFame = S.fame;
  const tall = typeof AIA !== 'undefined' && AIA.canTall(p) && AIA.canTall(SV.before);
  const after = ART.toURL(ART.portrait(p, { eyes: 'open', bg: 'mirror', tall })), before = ART.toURL(ART.portrait(SV.before, { eyes: 'open', bg: 'studio', tall }));
  S.coins += R.total; S.fame += R.fame; S.served++; S.earned += R.total; if (R.stars === 5) S.stars5++; save();
  SV = null; CUR = null; showReveal(c, R, before, after, prevFame, tall);
}

/* ---------- revelacion antes / despues ---------- */
function showReveal(c, R, before, after, prevFame, tall) {
  const star = i => IC('star', i < R.stars ? 'on' : '').replace('<svg ', `<svg style="animation-delay:${.9 + i * .18}s" `);
  const el = showScreen('reveal', `
    <div class="rv-stage"><div class="frame${tall ? ' tall' : ''}" id="rv-f"><img src="${after}" alt="Después"><img class="before" src="${before}" alt="Antes"><span class="lbl" style="left:10px">Antes</span><span class="lbl" style="right:10px">Después</span><div class="handle"></div></div><div class="confetti" id="rv-cf"></div></div>
    <div class="rv-card">
      <div class="stars">${[0, 1, 2, 3, 4].map(star).join('')}</div>
      <div class="bubble"><b>${esc(c.name)}:</b> ${esc(R.comment)}</div>
      <div class="earn"><span>Servicio</span><b>${COIN(16)}${fmt(R.base)}</b><span>Propina</span><b>${COIN(16)}${fmt(R.tip)}</b><span>Fama</span><b>${IC('star')}+${R.fame}</b><span class="tot">Total</span><b class="tot">${COIN(20)}<span id="rv-tot">0</span></b></div>
      <button class="btn primary big" id="rv-next">Siguiente clienta ${IC('next')}</button>
    </div>`);
  const f = $('#rv-f', el), bf = $('.before', f), hd = $('.handle', f);
  const setX = x => { x = clamp(x, 0, 100); bf.style.clipPath = `inset(0 ${100 - x}% 0 0)`; hd.style.left = x + '%'; };
  setX(100); setTimeout(() => { SND.swish(); tween(1100, t => setX(100 - t * 100), () => tween(500, t => setX(t * 50))); }, 350);
  const mv = e => { const r = f.getBoundingClientRect(); setX((e.clientX - r.left) / r.width * 100); };
  f.addEventListener('pointerdown', e => { f.setPointerCapture(e.pointerId); mv(e); f.onpointermove = mv; });
  f.addEventListener('pointerup', () => { f.onpointermove = null; });
  setTimeout(() => { for (let i = 0; i < R.stars; i++) setTimeout(() => SND.sparkle(), i * 180); }, 900);
  setTimeout(() => { const tot = $('#rv-tot'); let last = 0; tween(900, t => { const v = Math.round(R.total * t); if (tot) tot.textContent = fmt(v); if (v - last > R.total / 8) { last = v; SND.coin(); } }); }, 1900);
  if (R.stars >= 4) setTimeout(() => {
    const cf = $('#rv-cf'), C = ['#f3c84f', '#e8839f', '#a3295f', '#ffffff', '#9fe0cc', '#b89be0'];
    if (cf) for (let i = 0; i < 46; i++) { const e = document.createElement('i'); e.style.left = rnd(0, 100) + '%'; e.style.background = pick(C); e.style.animationDelay = rnd(0, .8) + 's'; e.style.animationDuration = rnd(2, 3.2) + 's'; cf.appendChild(e); }
    SND.success();
  }, 1500);
  const nx = DATA.LOCALES[S.locale];
  if (nx && prevFame < nx.fame && S.fame >= nx.fame) setTimeout(() => toast(`¡Tu fama creció! Ya puedes mudarte a ${nx.n}`), 3200);
  $('#rv-next', el).onclick = () => { SND.tap(); goHub(); };
}
window.addEventListener('resize', () => { if (SV) fitStage(); });
