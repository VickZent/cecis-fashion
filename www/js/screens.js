'use strict';
/* Ceci's Fashion - portada, salon, tienda, decoracion, locales, mi estilo y ajustes */
const MODEL = { art: 'c1', seed: 11, skin: 1, eye: 'cafe', hair: { style: 'liso', len: 1, color: 'caramelo' }, brows: { shape: 'arqueada', color: 'castano', fill: .75 }, lashes: 'volumen',
  mk: { blush: { c: '#ef8ea4', v: [.95, .95] }, lip: { c: '#e0788f', v: 1 }, shadow: { c: '#e39bb0', v: [.6, .6] }, hl: .6, gloss: true }, glow: .25, top: { id: 'toalla' }, acc: { neck: 'choker' } };
const MANNEQ = { art: 'c1', seed: 5, skin: 1, eye: 'cafe', hair: { style: 'liso', len: 1, color: 'caramelo' }, brows: { shape: 'arqueada', color: 'oscuro', fill: .7 }, lashes: 'clasicas', mk: { lip: { c: '#d9707f', v: .9 }, blush: { c: '#ef8ea4', v: [.6, .6] } }, top: { id: 'tirantes', c: '#e8d6dc' }, acc: {} };
const TH = new Map();
function clothThumb(id) {
  const k = 'c' + id; if (TH.has(k)) return TH.get(k);
  const p = Object.assign(clone(MANNEQ), { top: { id, c: '#c93d6f', c2: '#f6efe9' } });
  // con las prendas pintadas se ve la prenda completa en el marco alto
  const tall = typeof AIA !== 'undefined' && AIA.canTall(p);
  const u = ART.toURL(ART.portrait(p, { eyes: 'open', tall }).replace(/viewBox="[^"]*"/, `viewBox="${tall ? '60 450 280 250' : '60 320 280 200'}"`)); TH.set(k, u); return u;
}
function accThumb(a) {
  const k = 'a' + a.slot + a.id; if (TH.has(k)) return TH.get(k);
  const p = Object.assign(clone(MANNEQ), { acc: { [a.slot]: a.id } });
  // los collares largos necesitan el marco alto para que se vea el dije
  const tall = a.slot === 'neck' && typeof AIA !== 'undefined' && AIA.canTall(p);
  const vb = { ear: '40 210 130 130', neck: tall ? '60 380 280 300' : '110 360 180 160', face: '80 150 240 150', head: '50 10 300 230' }[a.slot];
  const u = ART.toURL(ART.portrait(p, { eyes: 'open', tall }).replace(/viewBox="[^"]*"/, `viewBox="${vb}"`)); TH.set(k, u); return u;
}
// un SVG dentro de <img> no puede cargar las piezas pintadas: las miniaturas de datos usan siempre el dibujo vectorial
const roomURL = st => ART.toURL((ART.roomVector || ART.room)(st));
/* miniatura de una opcion de Decorar: la pieza pintada sola (null si es la opcion 'none') */
const pieceURL = (cat, id) => id === 'none' ? null : ((ROOMART[cat + '_' + id] || {}).src || null);
const roomInline = st => ART.room(st).replace('<svg ', '<svg preserveAspectRatio="xMidYMin slice" ');
// miniatura de Locales: mismo encuadre que tenia con <img> (desde la altura 70 de la escena)
// vista previa de Decorar: encuadre centrado en los muebles (y 50 a 370), no en el letrero
const roomPrev = st => ART.room(st).replace('<svg ', '<svg preserveAspectRatio="xMidYMid slice" ').replace('viewBox="0 0 400 440"', 'viewBox="0 50 400 320"');
const roomThumb = st => roomInline(st).replace('viewBox="0 0 400 440"', 'viewBox="0 70 400 370"');
const meURL = () => portraitURL(S.me, { eyes: 'open', bg: 'studio' }, 'me' + JSON.stringify(S.me));
const navHtml = on => `<nav class="bottomnav">${[['hub', 'home', 'Salón'], ['shop', 'bag', 'Tienda'], ['decor', 'sofa', 'Decorar'], ['locales', 'store', 'Locales'], ['creator', 'user', 'Mi estilo']].map(([id, ic, n]) => `<button data-nav="${id}" class="${on === id ? 'on' : ''}">${IC(ic)}${n}</button>`).join('')}</nav>`;
function bindNav(el) { $$('[data-nav]', el).forEach(b => b.onclick = () => { SND.tap(); ({ hub: goHub, shop: goShop, decor: goDecor, locales: goLocales, creator: () => goCreator(false) })[b.dataset.nav](); }); }
function spend(price) {
  if (S.coins < price) { SND.error(); toast(`Te faltan ${fmt(price - S.coins)} dafcoins`); return false; }
  S.coins -= price; save(); refreshCoins(); SND.buy(); return true;
}

/* ---------- portada ---------- */
function goTitle() {
  const el = showScreen('title', `<div class="title-art"><img src="${portraitURL(MODEL, { towel: true, eyes: 'closed', bg: 'pillow' }, 'model')}" alt="Clienta relajada con turbante rosa durante un facial"></div>
    <div class="title-copy"><p class="eyebrow">Salón de belleza</p><h1 class="logo">Ceci's Fashion</h1><p class="tag">Consiente a tus clientas, gana dafcoins y convierte tu cuartito en un palacio de la moda.</p>
    <button class="btn primary big" id="t-go">${S.created ? 'Continuar' : 'Comenzar'} ${IC('next')}</button>${showInstall() ? '<button class="btn ghost" id="t-inst" style="min-height:40px;font-size:13.5px">Instalar en mi celular</button>' : ''}</div>`);
  const ti = $('#t-inst', el); if (ti) ti.onclick = () => { SND.tap(); openInstall(); };
  $('#t-go', el).onclick = () => { SND.unlock(); SND.success(); S.created ? goHub() : goCreator(true); };
}

/* ---------- mi estilo ---------- */
function goCreator(first) {
  paintMe(S.me); const me = S.me; let tab = me.art ? 'face' : 'skin';
  const el = showScreen('page creator', `<div class="page-head"><h1>${first ? 'Crea a tu estilista' : 'Mi estilo'}</h1><button class="btn primary" id="cr-ok">${first ? 'Abrir mi salón' : 'Guardar'}</button></div>
    <div class="namefield"><input id="cr-name" maxlength="16" value="${esc(S.name)}" aria-label="Nombre de tu estilista" placeholder="Tu nombre"></div>
    <div class="prev"><img id="cr-img" alt="Vista previa de tu estilista"><div class="charm" id="cr-ch"></div></div>
    <div class="tray"><div id="cr-tr"></div></div>${first ? '' : navHtml('creator')}`);
  const upd = () => { const tall = typeof AIA !== 'undefined' && AIA.canTall(me), im = $('#cr-img'); im.classList.toggle('tall', tall); im.src = ART.toURL(ART.portrait(me, { eyes: 'open', bg: 'studio', tall })); $('#cr-ch').innerHTML = `${IC('sparkle')}Carisma +${charisma(me)}% propinas`; };
  const CASTON = typeof CAST !== 'undefined' && Object.keys(CAST).length > 0;
  const TABS = () => (me.art ? [['face', 'Rostro'], ['len', 'Largo'], ['hc', 'Color']] : [...(CASTON ? [['face', 'Rostro']] : []), ['skin', 'Piel'], ['eye', 'Ojos'], ['style', 'Peinado'], ['len', 'Largo'], ['hc', 'Color']])
    .concat([['lip', 'Labios'], ['sh', 'Sombra'], ['lash', 'Pestañas'], ['top', 'Ropa'], ['tc', 'Color ropa'], ['acc', 'Accesorios']]);
  if (tab === 'skin' && me.art) tab = 'face';
  const rows = () => {
    const R = [{ tabs: TABS(), cur: tab, set: t => { tab = t; } }];
    const row = (label, items, pickFn, kit) => R.push({ label, items, pick: pickFn, kit });
    if (tab === 'face') row('Rostro', Object.keys(CAST).map(id => ({ id, n: ART.SKIN[CAST[id].skin].n, html: `<img src="${CAST[id].open.img}" alt="" style="object-fit:cover;object-position:50% 38%">`, on: me.art === id })), it => {
      const c = CAST[it.id]; me.art = it.id; me.skin = c.skin; me.eye = c.eye; me.hair = { style: 'liso', len: c.long ? me.hair.len : 1, color: c.hair }; me.brows.color = c.brow; });
    if (tab === 'skin') row('Tono de piel', ART.SKIN.map((s, i) => ({ id: i, n: s.n, sw: s.b, on: me.skin === i })), it => { me.skin = it.id; });
    if (tab === 'eye') row('Color de ojos', Object.keys(ART.EYE).map(k => ({ id: k, n: ART.EYE[k][0], sw: `radial-gradient(#120c0b 30%,${ART.EYE[k][1]} 32%)`, on: me.eye === k })), it => { me.eye = it.id; });
    if (tab === 'style') row('Peinado', DATA.HAIR_STYLES.map(s => ({ id: s.id, n: s.n, html: styleThumb(me, s.id), on: me.hair.style === s.id })), it => { me.hair.style = it.id; });
    if (tab === 'len') row('Largo', DATA.HAIR_LENS.filter(l => !me.art || (l.id > 0 && (l.id < 2 || CAST[me.art].long))).map(l => ({ id: l.id, n: l.n, html: lenThumb(l.id), on: me.hair.len === l.id })), it => { me.hair.len = it.id; });
    if (tab === 'hc') row('Color de cabello', Object.keys(ART.HAIRC).map(k => ({ id: k, n: ART.HAIRC[k][0], sw: ART.HAIRC[k][1], on: me.hair.color === k })), it => { me.hair.color = it.id; });
    if (tab === 'lip') row('Labial', DATA.LIPSTICKS.map(l => ({ id: l.id, n: l.n, sw: l.c, t: l.t, on: me.mk.lip && me.mk.lip.c === l.c })), it => { const l = DATA.LIPSTICKS.find(x => x.id === it.id); me.mk.lip = { c: l.c, v: 1, sheer: l.sheer, metal: l.metal }; }, 'makeup');
    if (tab === 'sh') row('Sombra', [{ id: 'none', n: 'Sin sombra', html: IC('x'), on: !me.mk.shadow }, ...DATA.SHADOWS.map(s => ({ id: s.id, n: s.n, sw: s.c, t: s.t, on: me.mk.shadow && me.mk.shadow.c === s.c }))], it => { const s = DATA.SHADOWS.find(x => x.id === it.id); me.mk.shadow = s ? { c: s.c, glitter: s.glitter, v: [.85, .85] } : null; }, 'makeup');
    if (tab === 'lash') row('Pestañas', [{ id: 'none', n: 'Naturales', html: lashThumb('none'), on: me.lashes === 'none' }, ...DATA.LASHES.map(l => ({ id: l.id, n: l.n, html: lashThumb(l.id), t: l.t, on: me.lashes === l.id }))], it => { me.lashes = it.id; }, 'lashes');
    if (tab === 'top') row('Ropa', DATA.CLOTHES.map(c => ({ id: c.id, n: c.n, html: `<img src="${clothThumb(c.id)}" alt="">`, owned: ownsCloth(c.id), price: c.price, on: me.top.id === c.id })), it => { me.top = { id: it.id, c: me.top.c || '#c93d6f' }; });
    if (tab === 'tc') row('Color de la prenda', DATA.CLOTH_COLORS.map(c => ({ id: c, n: '', sw: c, on: me.top.c === c })), it => { me.top.c = it.id; });
    if (tab === 'acc') Object.keys(DATA.SLOT_N).forEach(slot => row(DATA.SLOT_N[slot], [{ id: 'none', n: 'Ninguno', html: IC('x'), on: !me.acc[slot] }, ...DATA.ACCS.filter(a => a.slot === slot).map(a => ({ id: a.id, n: a.n, html: `<img src="${accThumb(a)}" alt="">`, owned: ownsAcc(a.key), price: a.price, on: me.acc[slot] === a.id }))], it => { if (it.id === 'none') delete me.acc[slot]; else me.acc[slot] = it.id; }));
    return R;
  };
  renderRows($('#cr-tr'), rows, upd); upd(); if (!first) bindNav(el);
  $('#cr-ok').onclick = () => { S.name = ($('#cr-name').value || '').trim().slice(0, 16) || 'Ceci'; S.created = true; save(); SND.success(); if (first) { toast(`¡Bienvenida, ${S.name}! Tu primera clienta ya llegó.`); } goHub(); };
}

/* ---------- salon ---------- */
function clientCard(c) {
  const chips = c.svcs.map(s => `<span class="chip">${IC(DATA.SERVICES[s].icon)}${DATA.SERVICES[s].n}</span>`).join('');
  return `<div class="client-card" id="hb-cc"><div class="cp"><img src="${portraitURL(c.p, { eyes: 'open', bg: 'studio' }, 'c' + c.id)}" alt="Retrato de ${esc(c.name)}">${c.star ? '<span class="vipb">ESTRELLA</span>' : c.vip ? '<span class="vipb">VIP</span>' : ''}</div>
    <div><h3>${esc(c.name)}</h3><p>“Me preparo para ${esc(c.occ)}. ¿Me ayudas a verme increíble?”</p><div class="chips">${chips}</div></div>
    <div class="client-actions"><span class="pay">${COIN(16)}${fmt(c.pay)} + propina</span><button class="btn ghost" id="hb-other">Otra</button><button class="btn primary pulse" id="hb-go">Atender ${IC('next')}</button></div></div>`;
}
function goHub() {
  if (!CUR) CUR = makeClient();
  const L = LOC(), nx = DATA.LOCALES[S.locale], gift = S.lastDay !== today();
  const f0 = L.fame, f1 = nx ? nx.fame : Math.max(L.fame + 1, S.fame), pct = nx ? clamp((S.fame - f0) / (f1 - f0), 0, 1) : 1;
  const el = showScreen('hub', `<div class="topbar"><button class="me-chip" id="hb-me"><span class="av"><img src="${meURL()}" alt=""></span><span><b>${esc(S.name)}</b><small>${esc(L.n)}</small></span></button>${coinPill()}
      <button class="iconbtn ${gift ? 'dotnew' : ''}" id="hb-gift" aria-label="Regalo diario">${IC('gift')}</button><button class="iconbtn" id="hb-set" aria-label="Ajustes">${IC('gear')}</button></div>
    <div class="famebar">${IC('star')}Fama ${fmt(S.fame)}<div class="bar"><i style="width:${pct * 100}%"></i></div><span>${nx ? `${fmt(f1)} para ${esc(nx.n)}` : 'Fama máxima'}</span></div>
    <h1 class="sr-only">Tu salón, ${esc(L.n)}</h1><div class="room-wrap" id="hb-room">${roomInline(Object.assign({ locale: S.locale }, S.decor))}${clientCard(CUR)}</div>${navHtml('hub')}`);
  bindNav(el);
  ROOM.preload(Object.assign({ locale: S.locale }, S.decor));   // deja el cuarto en cache del navegador (volver al salon no parpadea)
  $('#hb-me', el).onclick = () => { SND.tap(); goCreator(false); };
  $('#hb-set', el).onclick = openSettings; $('#hb-gift', el).onclick = openGift;
  const bindCard = () => {
    $('#hb-go').onclick = () => startService(CUR);
    $('#hb-other').onclick = () => { SND.swish(); CUR = makeClient(); const cc = $('#hb-cc'); cc.outerHTML = clientCard(CUR); bindCard(); };
  };
  bindCard();
}
function openGift() {
  SND.tap();
  if (S.lastDay === today()) return modal(`<h2>Regalo diario</h2><p class="muted">Ya recogiste tu regalo de hoy. Vuelve mañana por ${fmt(DATA.DAILY)} dafcoins más.</p><button class="btn primary" data-close style="width:100%">Entendido</button>`);
  modal(`<h2>Regalo diario</h2><p class="muted">Gracias por volver a tu salón.</p><div style="display:flex;justify-content:center;align-items:center;gap:8px;font-size:30px;font-weight:900;margin:14px 0">${COIN(40)}+${fmt(DATA.DAILY)}</div><button class="btn gold big" id="gf-ok" style="width:100%">Recoger</button>`,
    (bg, close) => { $('#gf-ok', bg).onclick = () => { S.lastDay = today(); S.coins += DATA.DAILY; save(); SND.coin(); close(); goHub(); toast(`+${DATA.DAILY} dafcoins`); }; });
}

/* ---------- tienda ---------- */
let shopTab = 'kits';
function goShop() {
  const el = showScreen('page shop', `<div class="page-head"><h1>Tienda</h1>${coinPill()}</div>
    <div class="tabs">${[['kits', 'Herramientas'], ['clothes', 'Ropa'], ['acc', 'Accesorios']].map(([id, n]) => `<button class="tab ${shopTab === id ? 'on' : ''}" data-t="${id}">${n}</button>`).join('')}</div>
    <div class="scroll" id="sh-b"></div>${navHtml('shop')}`);
  bindNav(el); $$('[data-t]', el).forEach(b => b.onclick = () => { shopTab = b.dataset.t; SND.tap(); goShop(); });
  const body = $('#sh-b', el);
  if (shopTab === 'kits') {
    body.innerHTML = `<p class="muted" style="margin:0 0 10px;font-size:13px">Mejores herramientas desbloquean más tonos y estilos, y suben el pago de cada servicio.</p>` + Object.keys(DATA.KITS).map(k => {
      const K = DATA.KITS[k], t = S.kits[k] || 1, ic = DATA.SERVICES[k].icon;
      return `<div class="kit"><div class="kic">${IC(ic)}</div><div><h4>${K.n}</h4><div class="tiers">${[1, 2, 3].map(i => `<i class="${i <= t ? 'on' : ''}"></i>`).join('')}</div><p><b>Nivel ${t}:</b> ${K.d[t - 1]}${t < 3 ? `<br><b>Siguiente:</b> ${K.d[t]}` : ''}</p>
        ${t < 3 ? `<button class="btn gold" data-kit="${k}">Mejorar ${COIN(18)}${fmt(K.price[t])}</button>` : '<span class="badge">Nivel máximo</span>'}</div></div>`;
    }).join('');
    $$('[data-kit]', body).forEach(b => b.onclick = () => { const k = b.dataset.kit, t = S.kits[k] || 1; if (spend(DATA.KITS[k].price[t])) { S.kits[k] = t + 1; save(); toast(`${DATA.KITS[k].n} ahora es nivel ${t + 1}`); goShop(); } });
  } else if (shopTab === 'clothes') {
    body.innerHTML = `<div class="cards">${DATA.CLOTHES.map(c => { const own = S.owned.clothes.includes(c.id);
      return `<div class="card"><div class="thumb"><img src="${clothThumb(c.id)}" alt=""></div><h4>${esc(c.n)}</h4><div class="meta">${IC('sparkle')}Estilo +${c.style}</div>${own ? '<span class="badge">Tuya</span>' : `<button class="btn gold" data-cl="${c.id}">${COIN(16)}${fmt(c.price)}</button>`}</div>`; }).join('')}</div>`;
    $$('[data-cl]', body).forEach(b => b.onclick = () => { const c = DATA.CLOTHES.find(x => x.id === b.dataset.cl); if (spend(c.price)) { S.owned.clothes.push(c.id); save(); toast(`Compraste: ${c.n}`); goShop(); } });
  } else {
    body.innerHTML = Object.keys(DATA.SLOT_N).map(slot => `<div class="tray-label" style="padding:8px 2px">${DATA.SLOT_N[slot]}</div><div class="cards">${DATA.ACCS.filter(a => a.slot === slot).map(a => { const own = S.owned.acc.includes(a.key);
      return `<div class="card"><div class="thumb"><img src="${accThumb(a)}" alt=""></div><h4>${esc(a.n)}</h4><div class="meta">${IC('sparkle')}Estilo +${a.style}</div>${own ? '<span class="badge">Tuyo</span>' : `<button class="btn gold" data-ac="${a.key}">${COIN(16)}${fmt(a.price)}</button>`}</div>`; }).join('')}</div>`).join('');
    $$('[data-ac]', body).forEach(b => b.onclick = () => { const a = DATA.ACCS.find(x => x.key === b.dataset.ac); if (spend(a.price)) { S.owned.acc.push(a.key); save(); toast(`Compraste: ${a.n}`); goShop(); } });
  }
}

/* ---------- decorar ---------- */
let decTab = 'wall', decPrev = null;
function goDecor() {
  const cat = DATA.DECOR[decTab], st = Object.assign({ locale: S.locale }, S.decor, decPrev ? { [decTab]: decPrev } : {});
  const painted = ROOM.complete(Object.assign({ locale: S.locale }, S.decor));   // con arte pintado completo, cada miniatura es su pieza; si no, el cuarto vectorial de antes
  const el = showScreen('page decor', `<div class="page-head"><h1>Decorar</h1>${coinPill()}</div>
    <div class="room-prev">${roomPrev(st)}<span class="amb">Ambiente +${ambience()}% propinas</span></div>
    <div class="tabs" style="padding-top:10px">${Object.keys(DATA.DECOR).map(k => `<button class="tab ${decTab === k ? 'on' : ''}" data-t="${k}">${DATA.DECOR[k].n}</button>`).join('')}</div>
    <div class="scroll"><div class="cards">${cat.items.map(([id, n, price, a]) => { const own = S.owned.decor[decTab].includes(id), use = S.decor[decTab] === id;
      const thumb = painted ? (id === 'none' ? `<div class="thumb none" style="aspect-ratio:400/300"><span>${esc(n)}</span></div>`
          : `<div class="thumb ${decTab === 'wall' || decTab === 'floor' ? 'full' : 'piece'}" style="aspect-ratio:400/300"><img src="${pieceURL(decTab, id)}" alt="" decoding="async"></div>`)
        : `<div class="thumb" style="aspect-ratio:400/300"><img src="${roomURL(Object.assign({ locale: S.locale }, S.decor, { [decTab]: id }))}" alt="" style="object-fit:cover;object-position:50% 30%"></div>`;
      return `<div class="card ${use ? 'on' : ''}" data-pv="${id}">${thumb}<h4>${esc(n)}</h4><div class="meta">${IC('sparkle')}Ambiente +${a}</div>
        ${use ? '<span class="badge">En uso</span>' : own ? `<button class="btn ghost" data-use="${id}">Usar</button>` : `<button class="btn gold" data-buy="${id}">${COIN(16)}${fmt(price)}</button>`}</div>`; }).join('')}</div></div>${navHtml('decor')}`);
  bindNav(el);
  $$('[data-t]', el).forEach(b => b.onclick = () => { decTab = b.dataset.t; decPrev = null; SND.tap(); goDecor(); });
  $$('[data-pv]', el).forEach(c => c.onclick = e => { if (e.target.closest('button')) return; decPrev = c.dataset.pv; SND.tap(); const sc = $('.scroll', el).scrollTop; goDecor(); $('.scroll').scrollTop = sc; });
  $$('[data-use]', el).forEach(b => b.onclick = () => { S.decor[decTab] = b.dataset.use; decPrev = null; save(); SND.sparkle(); goDecor(); });
  $$('[data-buy]', el).forEach(b => b.onclick = () => { const it = cat.items.find(i => i[0] === b.dataset.buy); if (spend(it[2])) { S.owned.decor[decTab].push(it[0]); S.decor[decTab] = it[0]; decPrev = null; save(); toast(`Nuevo: ${it[1]}`); goDecor(); } });
}

/* ---------- locales ---------- */
function goLocales() {
  const el = showScreen('page locales', `<div class="page-head"><h1>Locales</h1>${coinPill()}</div><div class="scroll">${DATA.LOCALES.map(L => {
    const cur = L.id === S.locale, past = L.id < S.locale, nextOne = L.id === S.locale + 1, fameOk = S.fame >= L.fame || S.review;
    const svc = L.svc.length ? 'Nuevo: ' + L.svc.map(s => DATA.SERVICES[s].n).join(', ') : L.star ? 'Clientas VIP y estrellas' : 'Clientas VIP';
    let act;
    if (cur) act = '<span class="badge">Tu salón</span>'; else if (past) act = '<span class="badge" style="background:var(--muted)">Superado</span>';
    else if (nextOne && fameOk) act = `<button class="btn gold" data-mv="${L.id}">Mudarme ${COIN(16)}${fmt(L.price)}</button>`;
    else act = `<span class="chip">${IC('lock')}${nextOne ? `Necesitas ${fmt(L.fame)} de fama` : 'Bloqueado'}</span>`;
    return `<div class="loc"><div class="lthumb">${roomThumb(Object.assign({}, defaults().decor, { locale: L.id }))}</div><div class="lbody"><h3>${esc(L.n)}</h3><p>${esc(L.d)}</p><p><b>${esc(svc)}</b>, pago x${L.mult}</p><div class="lrow"><span class="chip">${IC('star')}Fama ${fmt(L.fame)}</span>${act}</div></div></div>`;
  }).join('')}</div>${navHtml('locales')}`);
  bindNav(el);
  $$('[data-mv]', el).forEach(b => b.onclick = () => {
    const L = DATA.LOCALES[+b.dataset.mv - 1]; if (!spend(L.price)) return;
    S.locale = L.id; save(); CUR = null; SND.success(); ROOM.preload(Object.assign({ locale: S.locale }, S.decor));
    modal(`<h2>¡Bienvenida a ${esc(L.n)}!</h2><p class="muted">${esc(L.d)}</p>${L.svc.length ? `<p><b>Nuevos servicios:</b> ${L.svc.map(s => DATA.SERVICES[s].n).join(', ')}</p>` : ''}<p class="muted">Tus clientas pagarán x${L.mult}.</p><button class="btn primary big" data-close style="width:100%">Ver mi nuevo salón</button>`, (bg) => { bg.addEventListener('click', e => { if (e.target.closest('[data-close]')) goHub(); }); });
  });
}

/* ---------- ajustes y codigo ---------- */
function openSettings() {
  SND.tap();
  modal(`<h2>Ajustes</h2>
    <div class="row"><span>Sonido</span><button class="switch ${S.sound ? 'on' : ''}" id="st-snd" aria-label="Sonido"></button></div>
    ${showInstall() ? '<div class="row"><span>Instalar en tu celular<br><small class="muted">Juega como app, sin navegador</small></span><button class="btn ghost" id="st-inst">Instalar</button></div>' : ''}
    <div class="row"><span>Código de regalo<br><small class="muted">Canjea códigos por dafcoins</small></span><button class="btn ghost" id="st-code">Canjear</button></div>
    <div class="row"><span>Modo revisión<br><small class="muted">Desbloquea todo para probar el juego</small></span><button class="switch ${S.review ? 'on' : ''}" id="st-rev" aria-label="Modo revisión"></button></div>
    <div class="row"><span>Clientas atendidas<br><small class="muted">${fmt(S.served)} atendidas, ${fmt(S.stars5)} con 5 estrellas, ${fmt(S.earned)} dafcoins ganados</small></span></div>
    <div class="row" style="border:0"><span>Reiniciar partida</span><button class="btn ghost" id="st-reset">Reiniciar</button></div>
    <button class="btn primary" data-close style="width:100%;margin-top:8px">Listo</button>`, (bg, close) => {
    $('#st-snd', bg).onclick = e => { S.sound = !S.sound; save(); e.currentTarget.classList.toggle('on', S.sound); SND.unlock(); SND.tap(); };
    $('#st-rev', bg).onclick = e => { S.review = !S.review; save(); e.currentTarget.classList.toggle('on', S.review); CUR = null; SND.tap(); toast(S.review ? 'Modo revisión activado' : 'Modo revisión desactivado'); };
    $('#st-code', bg).onclick = () => { close(); openCode(); };
    const si = $('#st-inst', bg); if (si) si.onclick = () => { close(); openInstall(); };
    $('#st-reset', bg).onclick = e => {
      const b = e.currentTarget; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '¿Seguro? Toca otra vez'; b.className = 'btn primary'; SND.error(); return; }
      try { localStorage.removeItem(SAVE_KEY); } catch (_) { } load(); CUR = null; close(); goTitle();
    };
    bg.addEventListener('click', ev => { if (ev.target.closest('[data-close]') && $('.hub')) goHub(); });
  });
}
function openCode() {
  modal(`<h2>Canjear código</h2><p class="muted">Escribe tu código de regalo.</p><input type="text" id="cd-in" inputmode="numeric" maxlength="12" autocomplete="off" aria-label="Código"><p id="cd-msg" class="muted" style="min-height:20px;text-align:center"></p><button class="btn gold big" id="cd-ok" style="width:100%">Canjear</button><button class="btn ghost" data-close style="width:100%;margin-top:8px">Cerrar</button>`, (bg, close) => {
    const inp = $('#cd-in', bg), msg = $('#cd-msg', bg); setTimeout(() => inp.focus(), 100);
    const go = () => {
      const v = inp.value.trim();
      if (v !== DATA.CODE) { msg.textContent = 'Código no válido. Revisa e intenta de nuevo.'; SND.error(); return; }
      if (S.codeUsed) { msg.textContent = 'Este código ya fue canjeado en esta partida.'; SND.error(); return; }
      S.codeUsed = true; S.coins += DATA.CODE_COINS; save(); refreshCoins(); SND.success(); close();
      modal(`<h2>¡Código canjeado!</h2><div style="display:flex;justify-content:center;align-items:center;gap:8px;font-size:30px;font-weight:900;margin:14px 0">${COIN(40)}+${fmt(DATA.CODE_COINS)}</div><button class="btn primary big" data-close style="width:100%">Genial</button>`);
    };
    $('#cd-ok', bg).onclick = go; inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  });
}

/* ---------- instalar ---------- */
const showInstall = () => typeof PWA !== 'undefined' && PWA.web && !PWA.app && !PWA.standalone;
function openInstall() {
  const apk = `<a class="btn gold big" href="${PWA.APK}" target="_blank" rel="noopener" style="width:100%;text-decoration:none">Descargar APK para Android</a><p class="muted" style="font-size:12.5px;margin:6px 0 0">Si tu teléfono lo pide, permite instalar apps de esta fuente. El APK se actualiza solo cuando publicamos cambios.</p>`;
  const iosSteps = `<ol class="inst-steps"><li>Abre esta página en <b>Safari</b>.</li><li>Toca el botón <b>Compartir</b> (el cuadro con la flecha hacia arriba).</li><li>Elige <b>Agregar a inicio</b> y confirma.</li></ol>`;
  let body;
  if (PWA.ios) body = `<p class="muted">En iPhone se instala desde Safari:</p>${iosSteps}`;
  else if (PWA.android) body = (PWA.canPrompt() ? `<button class="btn primary big" id="in-go" style="width:100%;margin-bottom:10px">Instalar ahora</button>` : '') + apk;
  else body = (PWA.canPrompt() ? `<button class="btn primary big" id="in-go" style="width:100%;margin-bottom:10px">Instalar en esta computadora</button>` : '') + `<p class="muted"><b>Android:</b> abre esta página en tu celular y descarga el APK.</p><p class="muted"><b>iPhone:</b> ábrela en Safari, toca Compartir y luego Agregar a inicio.</p>`;
  modal(`<h2>Instalar Ceci's Fashion</h2>${body}<button class="btn ghost" data-close style="width:100%;margin-top:10px">Cerrar</button>`, (bg, close) => {
    const g = $('#in-go', bg); if (g) g.onclick = () => PWA.install().then(ok => { if (ok) { close(); toast('¡Listo! Búscala en tu pantalla de inicio.'); } });
  });
}
