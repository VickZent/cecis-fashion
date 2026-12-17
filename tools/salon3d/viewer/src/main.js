/* Visor de prueba de la fase 0: una clienta en 3D con capas de ropa y cabello, cara pintada, tres animaciones y clones.
   Herramienta de desarrollo (no forma parte del juego). ART, DATA y CAST salen de www/js/ y se cargan como scripts normales. */
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { personToLayers } from "./person_layers.js";
import { paintFace, paintFaceRoughness, paintFaceHeight, faceFrame } from "./face_paint.js";
import { paintHair } from "./hair_paint.js";

const $ = (s) => document.querySelector(s);
const MSG_ASSET = "No se pudo cargar a la clienta";
const MSG_WEBGL = "No se pudo iniciar el 3D en este navegador.";
const FACE_SIZE = 1024;
const BUMP_SCALE = 2;                          // fuerza del relieve de la cara (se ajusta a ojo en el tablero)
const HAIR_SIZE = 512;
const FOV = 35;
const CHAIR_Z = -0.55;
const STAND_CLIPS = ["idle", "walk"];
const HAIR_LAYERS = ["hair_long", "hair_short"];
const TOP_LAYERS = ["top_tirantes", "top_cuello"];
// Ruta B: la clienta generada con IA (TRELLIS), rigeada con el mismo esqueleto. Se abre con ?model=trellis; sin capas ni pintura propia.
const MODEL = new URLSearchParams(location.search).get("model") === "trellis" ? "trellis" : "c1";
const GLB = MODEL === "trellis" ? "c1_trellis" : "c1";
document.body.dataset.model = MODEL;          // el CSS esconde los controles de persona que la ruta B no usa
for (const b of document.querySelectorAll("#models button")) {
  b.setAttribute("aria-pressed", String(b.dataset.model === MODEL));
  b.addEventListener("click", () => { if (b.dataset.model !== MODEL) location.search = b.dataset.model === "trellis" ? "?model=trellis" : ""; });
}

/* ---------- contrato publico para las pruebas ---------- */
const api = (window.__salon3d = {
  ready: false, error: null, model: MODEL, clips: [], layers: [],
  drawCalls: () => 0, triangles: () => 0, play() {}, view() {}, setPerson() {}, clones() {},
  screenBox: () => ({ x0: 0, y0: 0, x1: 0, y1: 0 }), hipsPose: () => [], facePixel: () => [0, 0, 0],
});

function fail(text) {
  api.ready = false;
  api.error = text;
  const el = $("#msg");
  el.textContent = text;
  el.style.display = "block";
}

function webglAvailable() {
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return false;
    const lose = gl.getExtension("WEBGL_lose_context");
    if (lose) lose.loseContext();
    return true;
  } catch (_) {
    return false;
  }
}

async function main() {
  if (!webglAvailable()) return fail(MSG_WEBGL);
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: $("#c"), antialias: true, powerPreference: "high-performance" });
  } catch (_) {
    return fail(MSG_WEBGL);
  }

  /* ---------- escena ---------- */
  const SKY = 0xf3dfe4;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY);
  scene.fog = new THREE.Fog(SKY, 16, 34);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xf0d2d6, 2.2));
  const sun = new THREE.DirectionalLight(0xfff1e4, 2.4);
  sun.position.set(-3, 7, 5);
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: 1, far: 24 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight(0xffd9e8, 0.7);      // luz de borde desde atras: marca el contorno del cabello y los hombros
  rim.position.set(3, 4, -5);
  scene.add(rim);
  renderer.shadowMap.enabled = true;

  const stdMat = (color, roughness = 0.9) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), stdMat(0xe9d2c0, 1));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const wood = stdMat(0xb98a63), pinkSeat = stdMat(0xe38aa6), white = stdMat(0xffffff, 0.6), gold = stdMat(0xd6ae55, 0.5);
  // Silla de la estacion: el personaje se sienta en ella (su posicion final sale de la animacion `sit`).
  const chair = new THREE.Group();
  const chairBox = (w, h, d, mat, x, y, z) => { const m = box(w, h, d, mat, x, y, z); scene.remove(m); chair.add(m); };
  chairBox(0.46, 0.05, 0.46, pinkSeat, 0, 0.425, 0);
  chairBox(0.46, 0.46, 0.05, pinkSeat, 0, 0.72, -0.2);
  for (const [x, z] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) chairBox(0.04, 0.4, 0.04, wood, x, 0.2, z);
  chair.position.set(0, 0, CHAIR_Z);
  scene.add(chair);
  // Banca de espera y mostrador sencillos.
  box(0.5, 0.06, 1.5, pinkSeat, 4.2, 0.43, -0.4); box(0.06, 0.5, 1.5, pinkSeat, 4.45, 0.7, -0.4);
  for (const z of [-1.05, 0.25]) box(0.05, 0.4, 0.05, wood, 4.2, 0.2, z);
  box(2.6, 1.0, 0.6, white, 0, 0.5, -5.2); box(2.7, 0.06, 0.7, gold, 0, 1.03, -5.2);

  /* ---------- carga ---------- */
  // Primero con el decodificador WebAssembly; si el servidor no lo entrega (tipo de archivo), con el de JavaScript.
  // El servidor de artefactos no sirve .glb: ahi la clienta viaja como c1.glb.txt (base64) y se decodifica aqui.
  async function fetchGlb() {
    try {
      const r = await fetch(GLB + ".glb");
      if (r.ok) {
        const b = await r.arrayBuffer();
        if (b.byteLength > 4 && new DataView(b).getUint32(0, true) === 0x46546c67) return b; // "glTF"
      }
    } catch (_) { /* cae al respaldo */ }
    const r = await fetch(GLB + ".glb.txt");
    if (!r.ok) throw new Error("glb " + r.status);
    const bin = atob((await r.text()).trim());
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out.buffer;
  }
  async function loadAssets(decoderType) {
    const draco = new DRACOLoader();
    draco.setDecoderPath("draco/");
    draco.setDecoderConfig({ type: decoderType });
    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);
    try {
      return await Promise.all([
        fetchGlb().then((buf) => loader.parseAsync(buf, "")),
        MODEL === "trellis" ? Promise.resolve({}) : fetch("c1.face_uv.json").then((r) => { if (!r.ok) throw new Error("face_uv " + r.status); return r.json(); }),
      ]);
    } finally {
      draco.dispose();
    }
  }
  let gltf, faceUv;
  try {
    try {
      [gltf, faceUv] = await loadAssets("wasm");
    } catch (_) {
      [gltf, faceUv] = await loadAssets("js");
    }
  } catch (_) {
    return fail(MSG_ASSET);
  }

  const base = (o) => o.name.replace(/_\d+$/, "");
  const parts = {};      // nombre de capa -> objetos de ese nombre (el nodo y sus mallas)
  const mats = {};       // nombre de material -> material
  gltf.scene.traverse((o) => {
    if (o.isMesh || o.isGroup || o.isSkinnedMesh) (parts[base(o)] = parts[base(o)] || []).push(o);
    if (o.isMesh) {
      o.castShadow = true;
      o.frustumCulled = true;
      for (const m of [].concat(o.material)) mats[m.name] = m;
    }
  });
  api.layers = Object.keys(parts).filter((n) => !/^(Scene|Armature)/.test(n)).sort();
  api.clips = gltf.animations.map((c) => c.name);
  const clipByName = Object.fromEntries(gltf.animations.map((c) => [c.name, c]));
  if (MODEL === "trellis") {                    // un solo material con todo pintado: se crean dos de relleno para que las comprobaciones de la ruta A pasen
    mats.face = mats.face || new THREE.MeshStandardMaterial();
    mats.skin = mats.skin || new THREE.MeshStandardMaterial();
  }
  if (!clipByName.idle || !clipByName.walk || !clipByName.sit || !mats.face || !mats.skin) return fail(MSG_ASSET);

  /* ---------- la persona y su aspecto ---------- */
  const c1 = (typeof CAST !== "undefined" && CAST.c1) || { skin: 1, eye: "cafe", hair: "caramelo", brow: "castano" };
  const clothColours = (typeof DATA !== "undefined" && DATA.CLOTH_COLORS) || ["#f2a7c0"];
  let person = {
    art: "c1", skin: c1.skin, eye: c1.eye,
    hair: { style: "liso", len: 1, color: c1.hair },
    brows: { shape: "natural", color: c1.brow },
    top: { id: "tirantes", c: clothColours[1] || clothColours[0] },
  };

  const faceCanvas = document.createElement("canvas");
  faceCanvas.width = faceCanvas.height = FACE_SIZE;
  const faceCtx = faceCanvas.getContext("2d", { willReadFrequently: true });
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.flipY = false;                       // la UV viene en convencion glTF (v hacia abajo), igual que el lienzo
  faceTex.colorSpace = THREE.SRGBColorSpace;
  faceTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  // Entorno de estudio suave (solo para los materiales del personaje): da reflejos humedos a los ojos, brillo al cabello y a los zapatos.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  for (const [k, k_int] of [["skin", 0.08], ["face", 0.1], ["hair", 0.22], ["top", 0.06], ["bottom", 0.06], ["shoes", 0.3]]) {
    if (!mats[k]) continue;
    mats[k].envMap = envTex;
    mats[k].envMapIntensity = k_int;
    mats[k].needsUpdate = true;
  }
  if (MODEL === "trellis") {
    // Brillo suave de estudio y, en la capa de la cara (si el modelo la trae), sin escribir en el z-buffer ni pelear con la piel de abajo.
    for (const m of Object.values(mats)) { m.envMap = envTex; m.envMapIntensity = 0.12; m.needsUpdate = true; }
    const overlay = mats.face_overlay;
    if (overlay) Object.assign(overlay, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
  }
  mats.face.map = faceTex;
  mats.face.color.set(0xffffff);
  // Rugosidad pintada: ojos casi espejo, labios con brillo, piel mate (el material la multiplica por 1).
  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = roughCanvas.height = FACE_SIZE;
  const roughCtx = roughCanvas.getContext("2d", { willReadFrequently: true });
  const roughTex = new THREE.CanvasTexture(roughCanvas);
  roughTex.flipY = false;
  mats.face.roughnessMap = roughTex;
  mats.face.roughness = 1;
  // Relieve pintado (labios, parpados, nariz, cejas) como bumpMap: sin triangulos ni tangentes; una sola muestra mas por pixel de cara.
  const heightCanvas = document.createElement("canvas");
  heightCanvas.width = heightCanvas.height = FACE_SIZE;
  const heightCtx = heightCanvas.getContext("2d", { willReadFrequently: true });
  const heightTex = new THREE.CanvasTexture(heightCanvas);
  heightTex.flipY = false;
  mats.face.bumpMap = heightTex;
  mats.face.bumpScale = BUMP_SCALE;
  mats.face.needsUpdate = true;

  // El cabello lleva su textura de mechones (el color de la persona va pintado, no como color del material).
  const hairCanvas = document.createElement("canvas");
  hairCanvas.width = hairCanvas.height = HAIR_SIZE;
  const hairCtx = hairCanvas.getContext("2d");
  const hairTex = new THREE.CanvasTexture(hairCanvas);
  hairTex.flipY = false;
  hairTex.colorSpace = THREE.SRGBColorSpace;
  hairTex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  if (mats.hair) {
    mats.hair.map = hairTex;
    mats.hair.color.set(0xffffff);
    mats.hair.alphaTest = 0.5;
    mats.hair.roughness = 0.5;                                  // con brillo propio: el reflejo lo da tambien la luz, no solo la pintura
    mats.hair.transparent = false;
    mats.hair.side = THREE.DoubleSide;
    mats.hair.needsUpdate = true;
  }

  const show = (names, chosen) => { for (const n of names) for (const o of parts[n] || []) o.visible = n === chosen; };
  function applyPerson() {
    if (MODEL === "trellis") return;            // la clienta de la ruta B es una sola pieza pintada: no hay capas que cambiar
    const L = personToLayers(person, ART);
    show(HAIR_LAYERS, L.hair.mesh);
    show(TOP_LAYERS, L.top.mesh);
    mats.skin.color.set(L.skin.base);
    paintHair(hairCtx, HAIR_SIZE, L.hair.color);
    hairTex.needsUpdate = true;
    if (mats.top) mats.top.color.set(L.top.color);
    if (mats.bottom) mats.bottom.color.set(L.bottom.color);
    if (mats.shoes) mats.shoes.color.set(L.shoes.color);
    paintFace(faceCtx, FACE_SIZE, faceUv, L, person);
    faceTex.needsUpdate = true;
    paintFaceRoughness(roughCtx, FACE_SIZE, faceUv);
    roughTex.needsUpdate = true;
    paintFaceHeight(heightCtx, FACE_SIZE, faceUv);
    heightTex.needsUpdate = true;
  }
  applyPerson();

  /* ---------- personajes: el principal y sus clones ---------- */
  const chars = [];
  function makeChar(source, index) {
    const holder = new THREE.Group();
    const root = index === 0 ? source : SkeletonUtils.clone(source);
    holder.add(root);
    scene.add(holder);
    const mixer = new THREE.AnimationMixer(root);
    const actions = Object.fromEntries(Object.entries(clipByName).map(([n, c]) => [n, mixer.clipAction(c)]));
    let hips = null, head = null;
    root.traverse((o) => {
      if (o.isBone && /Hips$/.test(o.name)) hips = o;
      if (o.isBone && /Head$/.test(o.name)) head = o;
    });
    return { holder, root, mixer, actions, hips, head, current: null, z: 0 };
  }
  function playOn(ch, name, fade = 0.2) {
    const next = ch.actions[name];
    if (!next || ch.current === next) return;
    next.reset().play();
    if (ch.current) ch.current.crossFadeTo(next, fade, false);
    ch.current = next;
    ch.name = name;
  }
  const main_ = makeChar(gltf.scene, 0);
  chars.push(main_);
  const hipsBone = main_.hips;
  if (!hipsBone) return fail(MSG_ASSET);

  // Donde queda la cadera en la animacion `sit`, para poner al personaje encima de la silla.
  const sitAction = main_.actions.sit;
  sitAction.reset().play();
  sitAction.time = clipByName.sit.duration / 2;
  main_.mixer.update(0);
  main_.holder.updateMatrixWorld(true);
  const sitHips = new THREE.Vector3();
  hipsBone.getWorldPosition(sitHips);
  main_.mixer.stopAllAction();
  const SIT_Z = CHAIR_Z - sitHips.z;
  playOn(main_, "idle");

  // Posiciones de los clones: detras del principal, en filas hacia el fondo.
  // En pantalla vertical el grupo se arma mas angosto y profundo; en horizontal, mas ancho.
  const SLOTS = [];
  for (let iz = 0; iz >= -7; iz--) for (let ix = -3; ix <= 3; ix++) SLOTS.push([ix * 0.9, iz * 1.0]);
  let slotsFor = "";
  function sortSlots() {
    const portrait = window.innerHeight > window.innerWidth;
    if (slotsFor === String(portrait)) return false;
    const wx = portrait ? 1.8 : 1;
    SLOTS.sort((a, b) => Math.hypot(a[0] * wx, a[1] * 0.9) - Math.hypot(b[0] * wx, b[1] * 0.9) || b[1] - a[1] || a[0] - b[0]);
    slotsFor = String(portrait);
    return true;
  }
  let count = 1;
  const frameBox = { minx: 0, maxx: 0, minz: 0, maxz: 0 };
  function setClones(n) {
    n = Math.max(1, Math.min(SLOTS.length, Math.round(Number(n)) || 1));
    while (chars.length > n) {
      const ch = chars.pop();
      ch.mixer.stopAllAction();
      scene.remove(ch.holder);
    }
    while (chars.length < n) {
      const i = chars.length;
      sortSlots();
      const ch = makeChar(gltf.scene, i);
      ch.holder.position.set(SLOTS[i][0], 0, SLOTS[i][1]);
      playOn(ch, STAND_CLIPS[i % STAND_CLIPS.length], 0);
      ch.current.time = (i * 0.37) % ch.current.getClip().duration;   // desfasados entre si
      ch.mixer.timeScale = 0.9 + ((i * 7) % 5) * 0.05;
      chars.push(ch);
    }
    count = n;
    layout();
  }
  function placeSlots() {
    sortSlots();
    chars.forEach((ch, i) => { if (i > 0) ch.holder.position.set(SLOTS[i][0], 0, SLOTS[i][1]); });
    const xs = SLOTS.slice(0, count).map((s) => s[0]), zs = SLOTS.slice(0, count).map((s) => s[1]);
    Object.assign(frameBox, { minx: Math.min(...xs), maxx: Math.max(...xs), minz: Math.min(...zs), maxz: Math.max(...zs) });
  }

  /* ---------- camara orbital y encuadre ---------- */
  const view = { az: 0.35, el: 0.1, zoom: 1, dist: 4, mode: "body", target: new THREE.Vector3(0, 0.85, 0) };
  const panel = $("#panel");
  function usableRect() {
    const W = window.innerWidth, H = window.innerHeight, p = panel.getBoundingClientRect();
    if (p.width === 0 || p.height === 0) return { x: 0, y: 0, w: W, h: H };                  // panel oculto (capturas del tablero)
    if (p.width >= W * 0.9) return { x: 0, y: 0, w: W, h: Math.max(H * 0.35, p.top) };   // panel abajo (vertical)
    return { x: 0, y: 0, w: Math.max(W * 0.35, p.left), h: H };                              // panel al lado (horizontal)
  }
  function layout() {
    const W = window.innerWidth, H = window.innerHeight;
    placeSlots();
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    const u = usableRect();
    const face = view.mode === "face";
    // Ancho que ocupa el grupo en pantalla: su ancho de frente mas su fondo visto de lado (por el giro de la camara).
    const spanX = frameBox.maxx - frameBox.minx + 0.9, spanZ = frameBox.maxz - frameBox.minz + 0.9;
    const widthM = face ? 0.42 : spanX * Math.cos(view.az) + spanZ * Math.abs(Math.sin(view.az)), heightM = face ? 0.42 : 1.85;
    const half = Math.tan((FOV * Math.PI) / 360);
    const fit = (1.12 * H) / (2 * half) * Math.max(heightM / u.h, widthM / u.w);
    view.dist = face ? fit : fit + (frameBox.maxz - (frameBox.minz + frameBox.maxz) / 2);
    if (!face) view.target.set((frameBox.minx + frameBox.maxx) / 2, 0.85, (frameBox.minz + frameBox.maxz) / 2);
    camera.setViewOffset(W, H, -(u.x + u.w / 2 - W / 2), -(u.y + u.h / 2 - H / 2), W, H);
    scene.fog.near = view.dist * 2.5;       // la niebla solo esconde el borde del piso, no a las clientas
    scene.fog.far = view.dist * 6;
    camera.far = Math.max(60, view.dist * 8);
    camera.updateProjectionMatrix();
    placeCamera();
  }
  function placeCamera() {
    const d = view.dist * view.zoom, c = Math.cos(view.el);
    camera.position.set(view.target.x + d * Math.sin(view.az) * c, view.target.y + d * Math.sin(view.el), view.target.z + d * Math.cos(view.az) * c);
    camera.lookAt(view.target);
    camera.updateMatrixWorld(true);
  }
  window.addEventListener("resize", layout);
  if (window.ResizeObserver) new ResizeObserver(layout).observe(panel);

  const canvas = $("#c");
  let drag = null;
  canvas.addEventListener("pointerdown", (e) => { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    view.az -= (e.clientX - drag.x) * 0.007;
    view.el = Math.max(-0.15, Math.min(1.2, view.el + (e.clientY - drag.y) * 0.005));
    drag.x = e.clientX; drag.y = e.clientY;
    placeCamera();
  });
  const endDrag = (e) => { if (drag && e.pointerId === drag.id) drag = null; };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("wheel", (e) => { e.preventDefault(); view.zoom = Math.max(0.35, Math.min(2, view.zoom * Math.exp(e.deltaY * 0.001))); placeCamera(); }, { passive: false });

  /* ---------- calidad ---------- */
  function setQuality(high) {
    renderer.setPixelRatio(high ? Math.min(window.devicePixelRatio || 1, 2) : 1);
    sun.castShadow = high;
    layout();
  }

  /* ---------- controles ---------- */
  const pressed = (group, match) => group.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(match(b))));
  const fill = (sel, items) => { const el = $(sel); el.innerHTML = ""; items.forEach(([v, t]) => el.add(new Option(t, v))); return el; };
  fill("#skin", ART.SKIN.map((s, i) => [i, s.n])).value = String(person.skin);
  fill("#hairc", Object.entries(ART.HAIRC).map(([k, v]) => [k, v[0]])).value = person.hair.color;
  fill("#style", (DATA.HAIR_STYLES || []).map((s) => [s.id, s.n])).value = person.hair.style;
  fill("#top", [["tirantes", "Tirantes"], ["cuello", "Cuello alto"], ["hombros", "Hombros descubiertos"], ["strapless", "Strapless"]]).value = person.top.id;
  const sw = $("#swatches");
  clothColours.forEach((c) => {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.c = c; b.style.background = c; b.setAttribute("aria-label", "Color " + c);
    b.setAttribute("aria-pressed", String(c === person.top.c));
    sw.appendChild(b);
  });
  const setPerson = (partial) => {
    const p = partial || {};
    person = { ...person, ...p, hair: { ...person.hair, ...(p.hair || {}) }, top: { ...person.top, ...(p.top || {}) }, brows: { ...person.brows, ...(p.brows || {}) } };
    applyPerson();
    $("#skin").value = String(Math.max(0, Math.min(ART.SKIN.length - 1, Number(person.skin) || 0)));
    if (person.hair.color in ART.HAIRC) $("#hairc").value = person.hair.color;
    if (person.hair.style) $("#style").value = person.hair.style;
    if (person.top.id) $("#top").value = person.top.id;
    pressed(sw, (b) => b.dataset.c === person.top.c);
  };
  $("#skin").addEventListener("change", (e) => setPerson({ skin: Number(e.target.value) }));
  $("#hairc").addEventListener("change", (e) => setPerson({ hair: { color: e.target.value } }));
  $("#style").addEventListener("change", (e) => setPerson({ hair: { style: e.target.value } }));
  $("#top").addEventListener("change", (e) => setPerson({ top: { id: e.target.value } }));
  sw.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setPerson({ top: { c: b.dataset.c } }); });

  let sitting = false;
  const setView = (mode) => {
    if (mode !== "body" && mode !== "face") return;
    view.mode = mode;
    view.zoom = 1;
    view.az = mode === "face" ? 0.12 : 0.35;
    view.el = mode === "face" ? 0.03 : 0.1;
    pressed($("#views"), (b) => b.dataset.view === mode);
    layout();
  };
  $("#views").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setView(b.dataset.view); });
  const play = (name) => {
    if (!clipByName[name]) return;
    playOn(main_, name);
    sitting = name === "sit";
    pressed($("#clips"), (b) => b.dataset.clip === name);
  };
  $("#clips").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) play(b.dataset.clip); });
  $("#clones").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { setClones(Number(b.dataset.n)); pressed($("#clones"), (x) => x === b); } });
  $("#quality").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { setQuality(b.dataset.q === "high"); pressed($("#quality"), (x) => x === b); } });

  /* ---------- contrato publico ---------- */
  api.drawCalls = () => renderer.info.render.calls;
  api.triangles = () => renderer.info.render.triangles;
  api.play = play;
  api.orbit = (az, el) => { view.az = az; view.el = el; placeCamera(); };      // para las pruebas y el tablero: gira la camara
  // Para las pruebas: detiene el reloj y deja al personaje principal en la fraccion `frac` (0 a 1) de la animacion `name`,
  // asi una pose de la caminata se mide siempre igual, sin depender de cuanto tardo la captura.
  api.seek = (name, frac) => {
    play(name);
    frozen = true;
    const a = main_.actions[name];
    main_.mixer.stopAllAction();
    a.reset().play();
    a.time = a.getClip().duration * frac;
    main_.mixer.update(0);
    main_.current = a;
    main_.holder.updateMatrixWorld(true);
  };
  api.view = setView;
  api.setPerson = setPerson;
  api.clones = (n) => { setClones(n); pressed($("#clones"), (b) => Number(b.dataset.n) === count); };
  api.hipsPose = () => { const p = hipsBone.position, q = hipsBone.quaternion; return [p.x, p.y, p.z, q.x, q.y, q.z, q.w]; };
  // Pixel de la textura de la cara: en el centro de un rasgo, o desplazado (dx hacia la izquierda del personaje, dy hacia
  // arriba, en decimetros). facePixelRaw lee un pixel por coordenadas del lienzo.
  api.faceImage = () => faceCtx.canvas.toDataURL("image/png");
  api.hairPixel = (u, v) => { const d = hairCtx.getImageData(Math.round(u * (HAIR_SIZE - 1)), Math.round(v * (HAIR_SIZE - 1)), 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
  api.facePixelRaw = (x, y) => {
    const d = faceCtx.getImageData(Math.round(x), Math.round(y), 1, 1).data;
    return [d[0], d[1], d[2]];
  };
  api.faceRough = (name, dx = 0, dy = 0) => {
    const [a, b, c, d, e, f] = faceFrame(faceUv, FACE_SIZE, faceUv[name]);
    const px = roughCtx.getImageData(Math.round(a * dx + c * dy + e), Math.round(b * dx + d * dy + f), 1, 1).data;
    return [px[0], px[1], px[2]];
  };
  api.faceHeight = (name, dx = 0, dy = 0) => {
    const [a, b, c, d, e, f] = faceFrame(faceUv, FACE_SIZE, faceUv[name]);
    const px = heightCtx.getImageData(Math.round(a * dx + c * dy + e), Math.round(b * dx + d * dy + f), 1, 1).data;
    return [px[0], px[1], px[2]];
  };
  api.facePixel = (name, dx = 0, dy = 0) => {
    const [a, b, c, d, e, f] = faceFrame(faceUv, FACE_SIZE, faceUv[name]);
    return api.facePixelRaw(a * dx + c * dy + e, b * dx + d * dy + f);
  };
  // Rayos desde fuera hacia el centro del craneo: lo primero que tocan en el cuero cabelludo debe ser cabello. Devuelve
  // los que tocaron otra cosa ([polar, azimut, material]); la cara (azimut 0 = frente) queda fuera.
  api.scalpMisses = () => {
    main_.holder.updateMatrixWorld(true);
    const centre = new THREE.Vector3();
    main_.head.getWorldPosition(centre);
    centre.y += 0.11;
    const meshes = [];
    main_.root.traverseVisible((o) => { if (o.isMesh) meshes.push(o); });
    const rc = new THREE.Raycaster(), misses = [];
    for (const polar of [25, 55, 80, 90]) {
      for (let az = -180; az < 180; az += 20) {
        if (polar >= 80 && Math.abs(az) < 70) continue;
        if (polar === 55 && Math.abs(az) < 40) continue;
        const p = (polar * Math.PI) / 180, a = (az * Math.PI) / 180;
        const dir = new THREE.Vector3(Math.sin(p) * Math.sin(a), Math.cos(p), Math.sin(p) * Math.cos(a));
        rc.set(centre.clone().addScaledVector(dir, 0.6), dir.clone().negate());
        const hit = rc.intersectObjects(meshes, false)[0];
        const name = hit ? [].concat(hit.object.material)[0].name : "nada";
        if (name !== "hair") misses.push([polar, az, name]);
      }
    }
    return misses;
  };
  // Para las pruebas: primer objeto que toca un rayo (origen y direccion en el mundo) y posicion de un hueso.
  api.cast = (o, d) => {
    main_.holder.updateMatrixWorld(true);
    const meshes = [];
    main_.root.traverseVisible((m) => { if (m.isMesh) meshes.push(m); });
    const rc = new THREE.Raycaster(new THREE.Vector3(...o), new THREE.Vector3(...d).normalize());
    const hit = rc.intersectObjects(meshes, false)[0];
    return hit ? { mat: [].concat(hit.object.material)[0].name, p: hit.point.toArray() } : null;
  };
  api.castMany = (rays) => rays.map(([o, d]) => api.cast(o, d));
  // Posicion mundial de un rasgo de la cara (ojo, ceja, nariz, boca) en la pose actual: el vertice de la cara cuya UV queda mas
  // cerca del centro del rasgo, ya movido por el esqueleto.
  api.landmark = (name) => {
    const target = faceUv[name];
    if (!target) return null;
    main_.holder.updateMatrixWorld(true);
    let best = null, bd = Infinity;
    const v = new THREE.Vector3();
    main_.root.traverse((o) => {
      if (!o.isSkinnedMesh || !o.geometry.attributes.uv || ![].concat(o.material).some((m) => m.name === "face")) return;
      const uv = o.geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        const d = (uv.getX(i) - target[0]) ** 2 + (uv.getY(i) - target[1]) ** 2;
        if (d < bd) { bd = d; best = [o, i]; }
      }
    });
    if (!best) return null;
    best[0].getVertexPosition(best[1], v);
    best[0].applyBoneTransform(best[1], v);
    return v.applyMatrix4(best[0].matrixWorld).toArray();
  };
  api.bonePos = (name) => {
    main_.holder.updateMatrixWorld(true);
    let found = null;
    main_.root.traverse((o) => { if (o.isBone && o.name.endsWith(name) && !found) found = o; });
    return found ? found.getWorldPosition(new THREE.Vector3()).toArray() : null;
  };
  api.screenBox = () => {
    main_.holder.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    const b = new THREE.Box3().setFromObject(main_.holder, true), v = new THREE.Vector3();
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0;
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) {
      v.set(x, y, z).project(camera);
      x0 = Math.min(x0, (v.x + 1) / 2); x1 = Math.max(x1, (v.x + 1) / 2);
      y0 = Math.min(y0, (1 - v.y) / 2); y1 = Math.max(y1, (1 - v.y) / 2);
    }
    return { x0, y0, x1, y1 };
  };

  /* ---------- bucle ---------- */
  const hud = $("#hud");
  let last = performance.now(), frames = 0, acc = 0, fps = 0, frozen = false;
  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!frozen) for (const ch of chars) ch.mixer.update(dt);
    const targetZ = sitting ? SIT_Z : 0;       // el principal camina hacia la silla para sentarse
    main_.z += (targetZ - main_.z) * (1 - Math.exp(-8 * dt));
    main_.holder.position.z = main_.z;
    if (view.mode === "face" && main_.head) {      // la vista de cara sigue a la cabeza (cambia al sentarse)
      main_.holder.updateMatrixWorld(true);
      main_.head.getWorldPosition(view.target);
      view.target.y += 0.06;
      placeCamera();
    }
    renderer.render(scene, camera);
    if (!api.ready) api.ready = true;
    frames++; acc += dt;
    if (acc > 0.5) {
      fps = frames / acc; frames = 0; acc = 0;
      const i = renderer.info.render;
      hud.textContent = `${fps.toFixed(0)} FPS\n${i.calls} llamadas de dibujo\n${(i.triangles / 1000).toFixed(1)} mil triángulos`;
    }
    requestAnimationFrame(frame);
  }
  setQuality(true);
  setClones(1);
  requestAnimationFrame(frame);
}

main().catch(() => fail(MSG_ASSET));
