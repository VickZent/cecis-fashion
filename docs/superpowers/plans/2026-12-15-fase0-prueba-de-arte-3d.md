# Fase 0: prueba de arte del salón 3D, plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una clienta (c1) modelada por capas sobre un esqueleto, con reposo, caminar y sentarse, que Vick ve moverse en un salón de prueba en su celular, para decidir si el look y el costo sirven antes de construir la fase 1.

**Architecture:** Todo vive en `tools/salon3d/`, fuera de `www/`: el juego publicado no cambia. Blender sin interfaz (módulo `bpy` en un entorno aparte) arma cuerpo, capas y animaciones y exporta un `.glb`. Un visor de prueba con Three.js, empaquetado con esbuild, pinta ese `.glb` con colores y capas tomados del mismo objeto de persona `p` que usa el juego. Tres comprobaciones automáticas: un verificador de presupuesto de activos (Python), una función pura que traduce `p` a capas (`node:test`) y una prueba Playwright del visor.

**Tech Stack:** Python 3.11 con `bpy 5.0.1` en `/home/claude/work/blender/venv` (fuera del repo), pytest, Three.js y esbuild (npm), Playwright con Chrome del sistema (como `tools/qa/qa.py`), datos de MPFB2 (activos CC0; su código es GPL-3 y no se copia a este repositorio).

**Spec:** `docs/superpowers/specs/2026-12-15-salon-3d-tipo-tienda-design.md` (secciones 4, 6.8, 7 fase 0, 8 y 9).

## Global Constraints

- "Vick inicia sesión él mismo en cualquier servicio (Adobe para Mixamo, Meshy o Tripo si se usan, Gemini). Yo no escribo contraseñas ni códigos." Tampoco se escriben contraseñas, claves ni tokens en archivos del repo.
- "El juego no tiene paso de compilación hoy": nada de esta fase toca `www/`; el paquete del visor queda en `tools/salon3d/dist/` (ignorado por git) y no se publica en Render.
- "el juego actual debe seguir por debajo de 3 MB al arrancar."
- "Celular primero: controles táctiles, vertical y horizontal."
- Look semirrealista pintado, personajes originales, sin caras con acabado fotográfico, sin emojis en la interfaz. No se crean clientas nuevas hasta que Vick lo pida: la fase usa c1 (c2 y c3 solo como entradas de prueba del mapeo).
- El código de MPFB2 es GPL-3: no se copia al repositorio. Solo se usan sus datos CC0.
- La carpeta Descargas de Vick tiene archivos personales: no se lista ni se lee. Los archivos que Vick quiera dar se reciben por ruta exacta o desde una carpeta que él conecte.
- Commits locales, por ruta, con mensajes en español sin acentos; nada se sube a `main` sin que Vick lo autorice (un push a `main` publica en Render).
- Presupuesto inicial de una clienta completa (mi propuesta, la fase 0 la mide y la ajusta): hasta 12000 triángulos, 65 huesos, 6 materiales y 900000 bytes por `.glb`.

## Review Focus

1. Una persona con campos faltantes o fuera de lista (peinado sin modelo 3D como `trenza`, `acc` vacío, `top.id` desconocido, color de cabello desconocido): el visor muestra la prenda de reserva y no lanza error. Prueba en la Tarea 5.
2. Pieles en los extremos (Porcelana y Ébano), y un índice de piel fuera de rango: se usa el color más cercano de la paleta y la cara no queda quemada ni negra. Prueba en la Tarea 5 y revisión a ojo en el tablero de la Tarea 7.
3. El `.glb` no carga o el navegador no tiene WebGL: mensaje claro en español, sin pantalla en blanco ni errores sin capturar. Prueba en la Tarea 6.
4. Celular en vertical y cambio de orientación: el lienzo se reajusta y la clienta sigue entera en cuadro. Prueba en la Tarea 6.
5. Un `.glb` que se pasa del presupuesto entra al repositorio sin que nadie lo note. Prueba en la Tarea 2. La ropa que atraviesa el cuerpo al caminar o sentarse no tiene prueba automática: se revisa a ojo en el tablero de la Tarea 7.

---

### Task 1: Verificador de presupuesto de activos

**Files:**
- Create: `tools/salon3d/budget.py`
- Test: `tools/salon3d/test_budget.py`

**Interfaces:**
- Produces: `inspect_glb(path: str) -> dict` con las llaves `triangles: int`, `bones: int`, `bone_names: list[str]` (ordenada), `materials: int`, `meshes: list[str]` (nombres, ordenada), `animations: list[str]` (ordenada), `bytes: int`. `DEFAULT_BUDGET: dict` con `triangles=12000, bones=65, materials=6, bytes=900000`. `check_budget(report: dict, budget: dict) -> list[str]`, una frase en español por cada límite superado (contienen las palabras `triangulos`, `huesos`, `materiales` o `bytes`). Línea de comandos: `python3 budget.py ARCHIVO.glb` imprime el reporte y sale con código 1 si hay violaciones.

- [ ] **Step 1: Escribir las pruebas que fallan.** En `test_budget.py`, un ayudante `make_glb(path, gltf: dict, bin_bytes=b"")` que escribe un GLB mínimo (cabecera, fragmento JSON, fragmento BIN opcional), y estas pruebas con sus aserciones: `test_counts_triangles_from_indexed_primitive` (una malla `body`, un primitivo con accesor de índices de 36 → `triangles == 12`), `test_counts_triangles_without_indices` (accesor de posición con 9 vértices y sin índices → 3), `test_bones_and_animations` (una piel con dos articulaciones `mixamorig:Hips` y `mixamorig:Spine` y una animación `walk` → `bones == 2`, `bone_names == ["mixamorig:Hips", "mixamorig:Spine"]`, `animations == ["walk"]`, `meshes == ["body"]`), `test_check_budget_lists_each_violation` (reporte con 20000 triángulos y 70 huesos → dos frases, una con `triangulos` y otra con `huesos`; reporte dentro del presupuesto → `[]`), `test_cli_exit_code` (el programa sale con 1 y escribe `triangulos` ante un archivo que se pasa; sale con 0 ante uno que cumple).
- [ ] **Step 2: Correr y ver el fallo.** Run: `cd tools/salon3d && python3 -m pytest test_budget.py -q`. Expected: falla con `ModuleNotFoundError: No module named 'budget'`.
- [ ] **Step 3: Implementar `budget.py`.** Lee el fragmento JSON del GLB con `struct` y `json` (sin dependencias). Triángulos: por cada primitivo en modo 4 o sin modo, `count` del accesor de índices dividido entre 3, o `count` del accesor `POSITION` dividido entre 3 si no hay índices. Los accesores de un `.glb` con Draco conservan su `count`, así que el conteo sirve comprimido.
- [ ] **Step 4: Correr y ver que pasa.** Run: `cd tools/salon3d && python3 -m pytest test_budget.py -q`. Expected: `5 passed`.
- [ ] **Step 5: Commit.** `git add -- tools/salon3d/budget.py tools/salon3d/test_budget.py && git commit -m "Fase 0: verificador de presupuesto de activos 3D" -- tools/salon3d/budget.py tools/salon3d/test_budget.py`

### Task 2: Cuerpo base con esqueleto de Mixamo

**Files:**
- Create: `tools/salon3d/blender/build_character.py`, `tools/salon3d/README.md`, `tools/salon3d/assets/c1.glb`, `tools/salon3d/assets/c1.face_uv.json`
- Test: `tools/salon3d/test_assets.py`

**Interfaces:**
- Consumes: `inspect_glb`, `check_budget`, `DEFAULT_BUDGET` de la Tarea 1.
- Produces: `python build_character.py --until body|layers|anim --out RUTA.glb` (se corre con `/home/claude/work/blender/venv/bin/python`; una sola ejecución arma todo lo pedido en `--until`, porque el estado de `bpy` no persiste entre procesos). Cuerpo femenino adulto, malla `body`, esqueleto con los 52 huesos `mixamorig:*` de `rig.mixamo.json` y pesos de `weights.mixamo.json`. `c1.face_uv.json`: centros UV (`[0..1]`) de `eye_l`, `eye_r`, `brow_l`, `brow_r` y `mouth`, cada uno como `[u, v]`.

**Compuerta con Vick antes del paso 3.** El modo automático bloqueó la ejecución del complemento MPFB2 en Blender sin interfaz, porque es código de GitHub sin revisar. Vick elige entre: (A) correr ese complemento en el entorno aislado de `/home/claude/work/blender`, o (B) usar solo sus archivos de datos CC0 (`base.obj`, objetivos de forma, `rig.mixamo.json`, `weights.mixamo.json`) con código propio que aplica las formas, crea el esqueleto y asigna los pesos, sin ejecutar nada de MPFB2. Sin respuesta de Vick no se avanza. Con la ruta B hay más código propio pero no corre código de terceros; anotar la ruta elegida en `README.md`.

- [ ] **Step 1: Escribir las pruebas que fallan** en `test_assets.py`: `test_each_glb_within_budget` (para cada `assets/*.glb`, `check_budget(inspect_glb(f), DEFAULT_BUDGET) == []`; cubre Review Focus 5), `test_c1_exists`, `test_c1_has_mixamo_skeleton` (`bones >= 50`, `"mixamorig:Hips"` en `bone_names`, `"body"` en `meshes`), `test_face_uv_centers_in_unit_square` (las cinco llaves existen y sus valores están en `[0, 1]`).
- [ ] **Step 2: Correr y ver el fallo.** Run: `cd tools/salon3d && python3 -m pytest test_assets.py -q`. Expected: falla en `test_c1_exists` y `test_c1_has_mixamo_skeleton`.
- [ ] **Step 3: Implementar la etapa `body` de `build_character.py`** según la ruta elegida. Después de armar el cuerpo se reduce con un modificador Decimate hasta que el cuerpo solo ocupe cerca de la mitad del presupuesto de triángulos (para dejar lugar a cabello, ropa y zapatos), se asigna una piel de color liso (un material `skin` sin textura) y otro `face` aparte para la zona de la cara, y se exporta con el exportador glTF de Blender con compresión Draco. Cada centro de `face_uv.json` es el promedio de las UV de los vértices del grupo de ayuda de esa zona; si el cuerpo base no trae esos grupos, anotar un `Ruling:` y ubicarlos a mano. `README.md` explica cómo recrear el entorno (`uv venv --python 3.11` y `pip install bpy==5.0.1`) y la ruta elegida.
- [ ] **Step 4: Correr y ver que pasa.** Run: `/home/claude/work/blender/venv/bin/python tools/salon3d/blender/build_character.py --until body --out tools/salon3d/assets/c1.glb && cd tools/salon3d && python3 -m pytest test_assets.py -q`. Expected: `4 passed`. Si el archivo se pasa de peso, bajar la reducción o la resolución de textura antes de seguir.
- [ ] **Step 5: Commit.** `git add -- tools/salon3d/blender tools/salon3d/README.md tools/salon3d/assets tools/salon3d/test_assets.py && git commit -m "Fase 0: cuerpo base con esqueleto Mixamo y prueba de presupuesto" -- tools/salon3d/blender tools/salon3d/README.md tools/salon3d/assets tools/salon3d/test_assets.py`

### Task 3: Capas sobre el mismo esqueleto

**Files:**
- Modify: `tools/salon3d/blender/build_character.py`, `tools/salon3d/assets/c1.glb`, `tools/salon3d/test_assets.py`

**Interfaces:**
- Consumes: la etapa `body` de la Tarea 2.
- Produces: `--until layers` agrega, sobre el esqueleto del cuerpo, estas mallas con peso a los mismos huesos y con estos nombres exactos: `hair_long`, `hair_short`, `top_tirantes`, `top_cuello`, `bottom_falda`, `shoes`. Cada capa tiene su propio material (`hair`, `top`, `bottom`, `shoes`) de color liso para que el visor lo cambie.

- [ ] **Step 1: Escribir la prueba que falla.** En `test_assets.py`: `test_c1_has_all_layers` (`meshes` contiene los siete nombres: `body` más los seis de arriba) y `test_c1_layer_materials` (`materials` entre 5 y 6).
- [ ] **Step 2: Correr y ver el fallo.** Run: `cd tools/salon3d && python3 -m pytest test_assets.py -q`. Expected: falla en `test_c1_has_all_layers`.
- [ ] **Step 3: Implementar la etapa `layers`.** Cada capa se modela a partir de la malla del cuerpo (duplicar las caras de la zona, inflar unos milímetros sobre la normal y modelar el borde) y hereda los pesos del cuerpo mediante "transferencia de pesos" a los mismos grupos de vértices; el cabello se hace con tiras o masas simples a partir de la cabeza. Los dos cabellos y las dos blusas existen para probar el cambio de capa, no para tener variedad final. Cuidar que el total siga bajo `DEFAULT_BUDGET`.
- [ ] **Step 4: Correr y ver que pasa.** Run: `/home/claude/work/blender/venv/bin/python tools/salon3d/blender/build_character.py --until layers --out tools/salon3d/assets/c1.glb && cd tools/salon3d && python3 -m pytest test_assets.py -q`. Expected: todas las pruebas pasan, incluida la de presupuesto.
- [ ] **Step 5: Commit.** `git add -- tools/salon3d/blender tools/salon3d/assets tools/salon3d/test_assets.py && git commit -m "Fase 0: capas de cabello, ropa y zapatos sobre el mismo esqueleto" -- tools/salon3d/blender tools/salon3d/assets tools/salon3d/test_assets.py`

### Task 4: Animaciones de reposo, caminar y sentarse, y licencias

**Files:**
- Modify: `tools/salon3d/blender/build_character.py`, `tools/salon3d/assets/c1.glb`, `tools/salon3d/test_assets.py`
- Create: `tools/salon3d/LICENSES.md`

**Interfaces:**
- Consumes: la etapa `layers`.
- Produces: `--until anim` agrega tres acciones con estos nombres exactos: `idle` (reposo de pie, en bucle), `walk` (caminar en el lugar, en bucle) y `sit` (sentada en reposo, en bucle). `LICENSES.md`: una tabla con herramienta o activo, licencia, fuente verificada y fecha de verificación (MPFB2 y sus datos, Blender, Three.js, Mixamo).

- [ ] **Step 1: Escribir la prueba que falla.** En `test_assets.py`: `test_c1_has_three_animations` (`animations == ["idle", "sit", "walk"]`).
- [ ] **Step 2: Correr y ver el fallo.** Run: `cd tools/salon3d && python3 -m pytest test_assets.py -q`. Expected: falla en `test_c1_has_three_animations`.
- [ ] **Step 3: Conseguir las animaciones.** Ruta preferida: Mixamo, porque su esqueleto tiene los mismos nombres `mixamorig:*`. Vick inicia sesión con su cuenta de Adobe en el navegador integrado; yo opero la página, elijo reposo, caminar en el lugar y sentada en reposo (sin piel), y Vick responde los cuadros de descarga y me da el nombre exacto de la carpeta donde quedan los FBX (no se lista Descargas). En Blender se importa cada FBX y se copian sus curvas a la acción con el nombre pedido, y se mira que no deforme el cuerpo ni las capas. Verificar en la página oficial de Mixamo los términos de uso comercial y anotarlos en `LICENSES.md` con fecha. Respaldo si Vick no puede iniciar sesión o la animación deforma: acciones hechas con claves en Blender (respiración, ciclo de caminar con movimiento senoidal en piernas y brazos, pose sentada); más toscas pero sin dependencias. En ambos casos anotar en `LICENSES.md` y en `README.md` cuál ruta se usó.
- [ ] **Step 4: Correr y ver que pasa.** Run: `/home/claude/work/blender/venv/bin/python tools/salon3d/blender/build_character.py --until anim --out tools/salon3d/assets/c1.glb && cd tools/salon3d && python3 -m pytest test_assets.py -q`. Expected: todas las pruebas pasan.
- [ ] **Step 5: Commit.** `git add -- tools/salon3d/blender tools/salon3d/assets tools/salon3d/test_assets.py tools/salon3d/LICENSES.md tools/salon3d/README.md && git commit -m "Fase 0: animaciones de reposo, caminar y sentarse; licencias" -- tools/salon3d/blender tools/salon3d/assets tools/salon3d/test_assets.py tools/salon3d/LICENSES.md tools/salon3d/README.md`

### Task 5: De la persona del juego a las capas 3D

**Files:**
- Create: `tools/salon3d/viewer/src/person_layers.js`, `tools/salon3d/viewer/src/person_layers.test.mjs`, `tools/salon3d/package.json` (con `"type": "module"` y las dependencias `three` y `esbuild`)
- Modify: `.gitignore` (agregar `tools/salon3d/dist/`)

**Interfaces:**
- Produces: `personToLayers(p: object, art: {SKIN: object[], HAIRC: object}): Layers`, donde `art` son las mismas paletas que `ART.SKIN` (`{n, b, s, l, lip}`, índice 0 a 7) y `ART.HAIRC` (`nombre → [etiqueta, hex]`) de `www/js/art.js`, y `Layers = { skin: {base, shade, light, lip}, hair: {mesh: "hair_long"|"hair_short", color}, top: {mesh: "top_tirantes"|"top_cuello", color}, bottom: {mesh: "bottom_falda", color}, shoes: {color}, problems: {tangle: boolean, dirtyFace: boolean, pimples: boolean} }`. `skin` toma `base`, `shade`, `light` y `lip` de `b`, `s`, `l` y `lip` de la entrada de `ART.SKIN`. Reglas: peinado `bob` o `p.hair.len === 0` → `hair_short`, cualquier otro o ausente → `hair_long`; `top.id` en `tirantes`, `strapless` o `hombros` → `top_tirantes`, cualquier otro o ausente → `top_cuello`; color de cabello ausente o desconocido → el de `castano`; color de blusa ausente → `#f6f1ea`; el índice de piel se acota entre 0 y `art.SKIN.length - 1`.

- [ ] **Step 1: Escribir las pruebas que fallan** con `node:test` y `assert/strict`, con una paleta de prueba que copia las 8 entradas de `ART.SKIN` y las de `ART.HAIRC` que usan las pruebas: `c1 con cabello caramelo largo` (`hair.mesh === "hair_long"` y `hair.color === "#9a6535"`), `bob y cabello corto usan hair_short`, `peinado trenza usa hair_long` (Review Focus 1), `persona vacia no lanza error y devuelve prendas de reserva` (`personToLayers({}, art)` con `hair_long`, `top_cuello`, `bottom_falda`), `color de cabello desconocido cae en castano` (Review Focus 1), `top desconocido cae en top_cuello`, `piel fuera de rango se acota` (con `skin: 9`, `skin.base` es `SKIN[7].b`, y con `skin: -1` es `SKIN[0].b`; Review Focus 2) y `problemas visibles` (`tangle` verdadero solo si `p.tangle` lo es).
- [ ] **Step 2: Correr y ver el fallo.** Run: `cd tools/salon3d/viewer/src && node --test person_layers.test.mjs`. Expected: falla por no existir `person_layers.js`.
- [ ] **Step 3: Implementar `personToLayers`** como función pura exportada (módulo ES, sin tocar `window` ni `ART`; las paletas llegan por parámetro).
- [ ] **Step 4: Correr y ver que pasa.** Run: `cd tools/salon3d/viewer/src && node --test person_layers.test.mjs`. Expected: `8 pass`.
- [ ] **Step 5: Commit.** `git add -- tools/salon3d/viewer/src/person_layers.js tools/salon3d/viewer/src/person_layers.test.mjs tools/salon3d/package.json .gitignore && git commit -m "Fase 0: de la persona del juego a las capas 3D" -- tools/salon3d/viewer/src/person_layers.js tools/salon3d/viewer/src/person_layers.test.mjs tools/salon3d/package.json .gitignore`

### Task 6: Visor de prueba y su prueba en navegador

**Files:**
- Create: `tools/salon3d/viewer/index.html`, `tools/salon3d/viewer/src/main.js`, `tools/salon3d/viewer/src/face_paint.js`, `tools/salon3d/build.mjs`, `tools/salon3d/qa_viewer.py`

**Interfaces:**
- Consumes: `personToLayers` (Tarea 5), `assets/c1.glb` y `c1.face_uv.json` (Tareas 2 a 4).
- Produces: `node tools/salon3d/build.mjs` empaqueta con esbuild a `tools/salon3d/dist/` (`index.html`, `app.js`, el `.glb`, el JSON de la cara, el decodificador Draco de Three.js copiado de sus ejemplos, y `art.js` y `cast.js` de `www/js/` para tener `ART` y `CAST`). `face_paint.js` exporta `paintFace(ctx: CanvasRenderingContext2D, size: number, uv: object, layers: Layers, p: object): void`, que dibuja ojos (color de `ART.EYE[p.eye][1]`), cejas (`ART.BROWC[p.brows.color][1]`) y boca (`layers.skin.lip`) en la textura del material `face` en los centros de `face_uv.json`. En la fase 0 la cara se pinta con los colores de las paletas, no con las capas pintadas del minijuego; si el tablero de la Tarea 7 muestra que no alcanza, usar esas capas se decide en la fase 1. La página expone `window.__salon3d = { ready: boolean, error: string|null, drawCalls(): number, triangles(): number, clips: string[], layers: string[], play(name): void, setPerson(partial): void, clones(n): void, screenBox(): {x0,y0,x1,y1}, hipsPose(): number[] }`. Controles visibles: reposo, caminar, sentarse, piel (Porcelana a Ébano), color de cabello, peinado, blusa, clones (1, 6, 17), calidad alta o baja, y un HUD con FPS, llamadas de dibujo y triángulos. Escena: piso, una silla, una banca de espera y un mostrador sencillos; cámara orbital con arrastre.

- [ ] **Step 1: Escribir las pruebas que fallan** en `qa_viewer.py` (Playwright con Chrome del sistema, sirviendo `dist/` con `python3 -m http.server` en un puerto libre, como `tools/qa/qa.py`): `test_loads_without_errors` (`ready` verdadero en 30 s, sin errores de consola, `clips` contiene `idle`, `walk`, `sit`), `test_walk_moves_the_skeleton` (tras `play("walk")` y 500 ms, `hipsPose()` difiere de su valor en `idle`), `test_missing_asset_shows_message` (con la petición del `.glb` abortada, el elemento `#msg` dice `No se pudo cargar a la clienta` y no hay errores sin capturar; Review Focus 3), `test_no_webgl_shows_message` (con `getContext` forzado a `null` mediante un script de inicio, `#msg` dice `No se pudo iniciar el 3D en este navegador.`; Review Focus 3), `test_orientation_keeps_character_in_frame` (a 390 por 844 y luego a 844 por 390, el ancho y alto del lienzo siguen al de la ventana y `screenBox()` queda dentro de 0 a 1; Review Focus 4), `test_face_paint_hits_mouth_center` (tras `setPerson({skin: 0})`, leer la textura de la cara en el centro de `mouth` y comprobar que el color está a menos de 12 por canal de `ART.SKIN[0].lip`).
- [ ] **Step 2: Correr y ver el fallo.** Run: `python3 tools/salon3d/qa_viewer.py`. Expected: falla porque no existe `dist/`.
- [ ] **Step 3: Implementar** `build.mjs`, `index.html`, `main.js` y `face_paint.js` con los contratos de arriba. Three.js con `GLTFLoader` y `DRACOLoader`; las capas no elegidas se ocultan por nombre de malla y los materiales cambian de color por nombre (`skin`, `hair`, `top`, `bottom`, `shoes`); los clones usan `SkeletonUtils.clone` y animaciones desfasadas. Mensajes de error en español sobre el lienzo, nunca una pantalla en blanco. Tomar del banco de pruebas desechable `/home/claude/work/spike3d/src/main.js` solo el HUD y el reajuste de tamaño.
- [ ] **Step 4: Correr y ver que pasa.** Run: `cd tools/salon3d && npm install && node build.mjs && python3 qa_viewer.py`. Expected: `6 passed`.
- [ ] **Step 5: Commit.** `git add -- tools/salon3d/viewer tools/salon3d/build.mjs tools/salon3d/qa_viewer.py tools/salon3d/package.json tools/salon3d/package-lock.json && git commit -m "Fase 0: visor de prueba con Three.js y su prueba en navegador" -- tools/salon3d/viewer tools/salon3d/build.mjs tools/salon3d/qa_viewer.py tools/salon3d/package.json tools/salon3d/package-lock.json`

### Task 7: Medición en el celular, tablero comparativo y resultados

**Files:**
- Modify: `docs/superpowers/specs/2026-12-15-salon-3d-tipo-tienda-design.md` (secciones 7, 8 y 9), `tools/salon3d/LICENSES.md`, `tools/salon3d/README.md`

**Interfaces:**
- Consumes: `tools/salon3d/dist/` de la Tarea 6.
- Produces: un artefacto privado con el visor (para el celular de Vick), `tools/salon3d/board/tablero.png` (no se versiona; se envía a Vick) con el retrato pintado `www/img/cast/c1_open.webp` junto a la clienta 3D en reposo, caminando y sentada, y con Porcelana y Ébano, y el resultado de la fase 0 escrito en el documento de diseño.

- [ ] **Step 1: Correr toda la verificación.** Run: `cd tools/salon3d && python3 -m pytest -q && (cd viewer/src && node --test) && python3 qa_viewer.py`. Expected: todo en verde. Un rojo se arregla antes de seguir.
- [ ] **Step 2: Armar el tablero** con capturas del visor (Playwright, tamaño fijo, un solo cuadro por pose) pegadas con Pillow junto al retrato pintado, y revisarlo yo antes: se busca a ojo ropa que atraviese el cuerpo, caras quemadas o negras y proporciones raras (Review Focus 2 y 5). Enviarlo a Vick con `SendUserFile`.
- [ ] **Step 3: Publicar el visor como artefacto privado** (`publish_files` con los archivos de `dist/`, tras leer la guía del servidor de artefactos) y dar el enlace a Vick.
- [ ] **Step 4: Pedir a Vick las mediciones** en su celular: capturas del HUD en vertical y en horizontal con 1, 6 y 17 clones, con calidad alta y baja. Con ellas se escribe en la sección 8 del documento de diseño el costo real por clienta (triángulos, llamadas de dibujo, FPS, peso descargado) y se ajusta el presupuesto de `DEFAULT_BUDGET` si hace falta.
- [ ] **Step 5: Actualizar el documento de diseño y las licencias** con lo que se verificó (ruta de MPFB2 elegida, de dónde salieron las animaciones, términos de Mixamo con fecha, peso del `.glb`), cerrar o reescribir los riesgos de la sección 9 que la fase resolvió, y poner el resultado de la compuerta: el visto bueno o no de Vick al look. Si es no, anotar qué cambia (más pintura en la textura, otra proporción, otro enfoque) antes de la fase 1.
- [ ] **Step 6: Commit.** `git add -- docs/superpowers/specs/2026-12-15-salon-3d-tipo-tienda-design.md tools/salon3d/LICENSES.md tools/salon3d/README.md && git commit -m "Fase 0: resultados de la prueba de arte y decision de look" -- docs/superpowers/specs/2026-12-15-salon-3d-tipo-tienda-design.md tools/salon3d/LICENSES.md tools/salon3d/README.md`

### Task 8: Cara y cabello mejorados (añadida el 2026-12-15 por el veredicto de Vick: "antes mejora la cara y el cabello y me lo vuelves a mostrar")

Causa encontrada en el tablero: la UV de la cara de MakeHuman ocupa solo un cuarto de la textura (los ojos salen de unos 18 px) y el cabello es un casquete recortado del cuerpo grueso, sin UV ni textura (flequillo dentado y un parche de piel en la sien).

**Files:**
- Modify: `tools/salon3d/blender/build_character.py` (UV frontal de la cara que llena la textura; cabello como cascarón propio con UV), `tools/salon3d/assets/c1.glb`, `tools/salon3d/assets/c1.face_uv.json`
- Modify: `tools/salon3d/viewer/src/face_paint.js` (cara pintada con más detalle), `tools/salon3d/viewer/src/main.js`
- Create: `tools/salon3d/viewer/src/hair_paint.js` (textura de mechones por código)
- Test: `tools/salon3d/test_assets.py`, `tools/salon3d/qa_viewer.py`

**Interfaces:**
- Consumes: `personToLayers(p, art)` (tarea 5): `layers.hair.color`, `layers.hair.mesh`, `layers.skin.{base,lip}`.
- Produces: `c1.face_uv.json` con las mismas claves (`eye_l`, `eye_r`, `brow_l`, `brow_r`, `mouth`, `up`, `uv_per_dm_up`, `uv_per_dm_side`) más `nose`; la UV de la cara es una proyección frontal, así que `up` = [0, -1] y las dos escalas son iguales. `hair_long` y `hair_short`: una sola primitiva con `TEXCOORD_0` (u = vuelta alrededor de la cabeza, v = 0 en la coronilla y 1 en la punta). `paintHair(ctx, size, colour)` dibuja mechones con transparencia en las puntas.

- [ ] **Step 1: Pruebas primero (deben fallar).** En `test_assets.py`: (a) los rasgos de `c1.face_uv.json` caen entre 0.05 y 0.95 de la textura y `uv_per_dm_side` >= 0.35 (la cara llena la textura); (b) `hair_long` y `hair_short` tienen una sola primitiva con `TEXCOORD_0` y material `hair`. En `qa_viewer.py`: (c) en la vista de cara, los dos lados de la cabeza tienen la misma cantidad de píxeles de cabello (±20 %: sin parche de piel en una sien); (d) el centro del ojo es el iris y 0.17 dm hacia afuera hay blanco (los ojos miden lo que deben).
- [ ] **Step 2: UV frontal y cabello propio** en `build_character.py`; reconstruir `assets/c1.glb` con `--until anim`; `budget.py` debe seguir pasando (12000 triángulos).
- [ ] **Step 3: Pintura de la cara y del cabello** en el visor (ojos grandes con pestañas y brillo, párpado, nariz, rubor, labios, cejas con degradado; mechones con puntas transparentes). Sin emojis ni caras fotográficas; colores de `ART`.
- [ ] **Step 4: Todo en verde** (`python3 -m pytest -q`, `node --test`, `node build.mjs`, `python3 qa_viewer.py`), regenerar el tablero, revisarlo a ojo contra el retrato y mandarlo a Vick; publicar el visor de nuevo (mismo artefacto).
- [ ] **Step 5: Commit** por rutas y anotar en el ledger `Task 8: complete` con `task-done`.

### Task 9: Pulido del modelo 3D (añadida el 2026-12-15 por el pedido de Vick: "Sigue puliendo el modelo 3d")

Defectos vistos en el tablero de la tarea 8: zapatos con dedos marcados, la falda deja ver los muslos de pie, caminando y sobre todo sentada, la blusa de cuello y sus mangas con borde dentado, pestañas que flotan sobre la línea del párpado, un trazo oscuro del rabillo del ojo que cruza la sien (los triángulos del borde de la cara estiraban la textura) y la boca algo triste.

**Files:**
- Modify: `tools/salon3d/blender/build_character.py` (zapatos como envolvente convexa del pie; falda con el frente siguiendo a los muslos; blusa de cuello geométrica con planos de corte en mangas y cuello; UV de la nuca que se desliza al borde en vez de saltar a una esquina), `tools/salon3d/assets/c1.glb`, `tools/salon3d/assets/c1.face_uv.json`
- Modify: `tools/salon3d/viewer/src/face_paint.js` (pestañas pegadas a la línea, rabillo corto, pliegue suave, comisuras de la boca arriba), `tools/salon3d/viewer/src/main.js` (APIs de prueba `cast`, `castMany`, `bonePos`, `faceImage`, `seek`)
- Test: `tools/salon3d/qa_viewer.py`

**Interfaces:**
- Consumes: `api.play(name)`, `api.view(name)`, `api.setPerson(p)` (tarea 6).
- Produces: `api.cast(origin, dir)` → `{mat, p}` del primer objeto visible; `api.castMany(rays)` → lista de lo mismo; `api.bonePos(suffix)` → posición mundial del hueso cuyo nombre termina en `suffix`; `api.faceImage()` → data URL de la textura pintada de la cara; `api.seek(clip, frac)` detiene el reloj y deja al personaje en la fracción `frac` de la animación.

- [ ] **Step 1: Pruebas primero (deben fallar con el modelo de la tarea 8).** En `qa_viewer.py`: (a) `test_shoes_have_a_smooth_toe_outline`: a 1.2, 2 y 3 cm del suelo, rayos cada 5 mm sobre la punta del pie izquierdo no tienen hundimientos de más de 2 mm; (b) `test_standing_and_walking_skirt_wraps_the_thighs`: de pie y en ocho poses de la caminata, rayos horizontales desde el frente sobre cada muslo tocan la falda y no la piel; (c) `test_seated_skirt_covers_the_thighs`: sentada, rayos verticales sobre cada muslo (de 15 a 27 cm de la cadera) tocan la falda primero; (d) `test_short_sleeve_ends_in_a_clean_ring`: las mangas de la blusa de cuello terminan en un anillo limpio (el borde varía menos de 4 % del largo del brazo).
- [ ] **Step 2: Modelo.** Zapatos: envolvente convexa de los vértices del pie por debajo de 9.5 cm, inflada 8 mm. Falda: el frente sigue a los muslos desde 10 cm bajo la cadera (peso 0.97), seis anillos, 36 segmentos. Blusa de cuello: selección geométrica del brazo (tubo de radio 8.5 cm), mangas cortadas con un plano normal al brazo al 40 % y cuello con un plano horizontal a 1.43 m. UV de la nuca: la `u` se desliza al borde de piel lisa de su lado entre `mid_y + 0.015` y `mid_y + 0.065` (no salta a una esquina). Reconstruir `assets/c1.glb`; `budget.py` pasa (12000 triángulos).
- [ ] **Step 3: Pintura de la cara.** Pestañas sueltas que nacen dentro de la línea gruesa y se abren hacia afuera; rabillo de 6 cm de UV; pliegue del párpado a 26 % de opacidad; comisuras de la boca 0.026 dm arriba.
- [ ] **Step 4: Todo en verde** (`python3 -m pytest -q`, `node --test`, `node build.mjs`, `python3 qa_viewer.py`), regenerar el tablero, revisarlo a ojo y mandarlo a Vick; publicar el visor de nuevo (mismo artefacto).
- [ ] **Step 5: Commit** por rutas y anotar en el ledger `Task 9: complete` con `task-done`.

### Task 10: Acercar el modelo al estilo de las imágenes de referencia de Vick (añadida el 2026-12-15 por su pedido: "Sigue puliendo todo los defectos que vayan saliendo y que quede como las imagenes que te adjunto")

Las referencias muestran jóvenes esbeltas de cabeza redonda y ojos grandes y brillantes, cabello largo con volumen, flequillo y reflejos, ropa con textura (tank acanalado, falda plisada) y accesorios. Se imita el ESTILO con personajes originales (no se copia ningún personaje); el presupuesto móvil (12000 triángulos por clienta, 17 clones) acota el detalle.

**Files:**
- Create: `tools/salon3d/blender/body_shape.py` (forma del cuerpo a partir de los datos CC0 de MPFB2: macros de edad, género, peso, altura y proporciones, más una lista de objetivos de estilo para cara joven; `fit_height` deja el cuerpo exactamente a 1.666 m), `tools/salon3d/test_body_shape.py`
- Modify: `tools/salon3d/blender/build_character.py` (usa `body_shape` con los ganchos `CECI_SHAPE` y `CECI_SHAPE_SPEC`; `Spine1` en el anillo del torso; cabello con volumen, flequillo en cortina, ondas y puntas afinadas; falda plisada; textura acanalada en la blusa de tirantes), `tools/salon3d/assets/c1.glb`, `tools/salon3d/assets/c1.face_uv.json`
- Modify: `tools/salon3d/viewer/src/hair_paint.js` (reflejo en anillo y mechones brillantes), `tools/salon3d/viewer/src/face_paint.js` (ojos más grandes y brillantes, rubor, pecas, sombreado), `tools/salon3d/viewer/src/main.js` (mapa de rugosidad de la cara, `api.orbit`, luz de relleno)
- Test: `tools/salon3d/test_body_shape.py`, `tools/salon3d/qa_viewer.py`

**Interfaces:**
- Consumes: `read_obj`, `build_body` (tarea 2); `api.cast`, `api.castMany`, `api.seek` (tarea 9).
- Produces: `body_shape.shape_vertices(V, data_dir, spec=None)`, `body_shape.fit_height(V, n_body, height_dm)`; `api.orbit(az, el)` gira la cámara del visor.

- [ ] **Step 1: Pruebas primero.** `test_body_shape.py`: pesos de macros suman 1, el cuerpo por defecto es de mujer joven (sin objetivos de hombre, bebé, niña ni anciana), `fit_height` deja 1.666 m, cada objetivo de estilo existe y mueve vértices, la cabeza queda más ancha que alta. `qa_viewer.py`: (a) `test_hair_has_volume` (el cabello rebasa la cabeza en el perfil por al menos 2 cm a la altura de la coronilla), (b) `test_hair_has_curtain_bangs` (de frente, la mayoría de los rayos entre la ceja y la línea del cabello tocan cabello salvo en la raya), (c) `test_face_material_is_glossy_in_the_eyes` (la rugosidad pintada es menor en el ojo que en la mejilla), (d) `test_skirt_has_pleats` (el radio del dobladillo varía en al menos 8 ondas).
- [ ] **Step 2: Modelo.** `body_shape` como en la interfaz; objetivos de estilo moderados (cabeza redonda, barbilla y nariz pequeñas, ojos grandes). Cabello: volumen en la coronilla y los lados, flequillo en cortina con la raya al centro, ondas suaves y puntas afinadas en la geometría. Falda con pliegues; blusa con costillas. Reconstruir `assets/c1.glb`; `budget.py` pasa.
- [ ] **Step 3: Pintura y luz.** Reflejo en anillo del cabello; ojos con brillo grande y pestañas; rubor y pecas suaves; rugosidad por zonas; luz de relleno cálida.
- [ ] **Step 4: Todo en verde**, regenerar el tablero, compararlo a ojo con las referencias, mandarlo a Vick y publicar el visor de nuevo.
- [ ] **Step 5: Commit** por rutas y `task-done` con el comando completo.

### Task 11: Calidad pintada de cara y cabello, ruta A (añadida el 2026-12-15 por la decisión de Vick: "empecemos con A y si no funciona vamos con B")

Vick mostró como meta un modelo de Tripo (cara suave pintada, labios con volumen, párpados sombreados, mechones finos, gargantilla). Ese modelo tiene 4.8 millones de caras; aquí el detalle sale de la TEXTURA y de un mapa de relieve (cero triángulos), no de geometría. Si el resultado no alcanza, sigue la ruta B (clientas de Tripo, spec sección 9).

**Files:**
- Create: `tools/salon3d/viewer/src/normal_map.js` (`heightToNormal(height, size, strength)` pura, sin DOM), `tools/salon3d/viewer/src/normal_map.test.js`
- Modify: `tools/salon3d/viewer/src/face_paint.js` (`paintFaceHeight(ctx, size, uv)`; sombreado de contorno y luz en la piel; brillo en los labios), `tools/salon3d/viewer/src/main.js` (`mats.face.normalMap`, `api.faceNormal(name, dx, dy)`), `tools/salon3d/blender/build_character.py` (gargantilla `choker` con el material de los zapatos; mechones sueltos junto a la cara; objetivos de rasgos: mandíbula más angosta, labios más llenos), `tools/salon3d/assets/c1.glb`, `tools/salon3d/qa_viewer.py`
- Test: `tools/salon3d/viewer/src/normal_map.test.js`, `tools/salon3d/qa_viewer.py`

**Interfaces:**
- Consumes: `FACE_UV` y `api.landmark`, `api.faceRough`, `api.facePixelRaw`, `api.seek` (tareas 9 y 10).
- Produces: `heightToNormal(height: Uint8ClampedArray de un canal, size: number, strength: number) -> Uint8ClampedArray RGBA`; `api.faceNormal(name, dx, dy)` devuelve `[r, g, b]` del mapa de relieve junto a un rasgo.

- [ ] **Step 1: Pruebas primero (rojas).** `normal_map.test.js`: altura plana da (128,128,255) en todo el mapa; una rampa en x inclina el rojo de forma simétrica; mayor `strength` inclina más. `qa_viewer.py`: `test_face_has_relief` (el relieve en el borde del labio superior y en el párpado se aparta de plano por más de 20 niveles; en la mejilla queda a ±6 de plano), `test_face_has_contour_shading` (el lado de la nariz es más oscuro que la mejilla en al menos 4 niveles de luminancia y la frente brilla más que la sien), `test_lips_have_a_gloss_spot` (un punto del labio inferior supera en 15 niveles a su borde), `test_neck_has_a_choker` (la malla `choker` existe y rodea el cuello a la altura del hueso `Neck`).
- [ ] **Step 2: Implementar** `normal_map.js` y el relieve/sombreado pintados; ver las pruebas del visor en verde; `choker` y objetivos de rasgos en el build; `budget.py` ≤ 12000 triángulos (si no cabe, bajar los segmentos de la falda antes que quitar cara o cabello).
- [ ] **Step 3: Todo en verde**, regenerar el tablero, compararlo con las capturas de Tripo de Vick, mandárselo y publicar el visor de nuevo.
- [ ] **Step 4: Commit** por rutas y `task-done` con el comando completo.

### Task 12: Ruta B, clienta generada con IA y rigeada (añadida el 2026-12-16 por el pedido de Vick: "yo quiero que tú hagas el modelo 3D de la imagen que comparto... de cuerpo completo", y su veredicto de que la ruta A no lo convencía)

Vick dio su propia imagen de la clienta (turbante rosa, gargantilla con dije). El cuerpo completo se generó con Gemini (Vick inició sesión), TRELLIS (Hugging Face, cuenta gratis de Vick) lo convirtió en una malla con textura de 2048 px y aquí se rigea con el mismo esqueleto de Mixamo que la ruta A. La cara se rehace aparte con un primer plano nítido porque la textura única deja la cara en unos 100 px. Tripo no exporta en el plan gratis y yo no opero pagos.

**Files:**
- Create: `tools/salon3d/blender/trellis_joints.py` (`BONES`, `PREFIX`), `trellis_weights.py` (`weld`, `normalize`, `skin_weights`, `arm_body_bridges`), `trellis_face.py` (`MESH_LANDMARKS`, `fit_affine`, `apply_affine`, `crop_landmarks`, `prepare_photo`, `vertex_normals`, `overlay_alpha`, `overlay_triangles`), `rig_trellis.py` (entrada de Blender), `face_prepare.py` (PIL, recorta y ajusta el tono); `tools/salon3d/assets/c1_trellis.glb` y su fuente `assets/source/clienta1_trellis_source.glb`; `assets/source/clienta1_face_closeup.jpg`, `clienta1_face_landmarks.json`, `clienta1_face_ready.jpg` y `.landmarks.json`
- Modify: `tools/salon3d/blender/build_character.py` (`build_animations` acepta `arm_k` y `sit_drop` en `ctx`, con los valores de la ruta A por omisión), `viewer/src/main.js` y `viewer/index.html` (`?model=trellis`, chips "Modelo A/B"), `build.mjs`, `qa_viewer.py`
- Test: `tools/salon3d/test_trellis_rig.py`, `test_trellis_face.py`, `qa_viewer.py`

**Interfaces:**
- Consumes: `build_character.build_animations(bpy, ctx)` con `ctx["armature"]`, `ctx["arm_k"]`, `ctx["sit_drop"]`; presupuesto de `budget.py`.
- Produces: `trellis_weights.skin_weights(P: ndarray n x 3, Tw: ndarray m x 3) -> (W: n x 22, bones, grp, names)`; `trellis_face.overlay_alpha(P, vn) -> ndarray n` (0 a 1) y `overlay_triangles(P, Tw, vn) -> máscara m`; `window.__salon3d.model` (`"c1"` o `"trellis"`); `python blender/rig_trellis.py -- --src ... --out ... [--face ... --face-landmarks ...]`.

- [x] **Step 1: Pruebas primero (rojas).** `test_trellis_rig.py` (esqueleto Mixamo de 22 huesos y simétrico, pesos que suman 1 con 4 huesos como máximo, las manos siguen a los brazos aunque toquen la cadera, cada lado usa solo sus huesos, brazos y piernas no comparten vértices, el corte de triángulos solo une brazo y cuerpo bajo la manga; el `.glb` exportado tiene capa de cara con `alphaMode` BLEND, un solo esqueleto y materiales mates) y `test_trellis_face.py` (afín por puntos de referencia, triángulos de la capa solo de frente en cabeza y cuello, transparencia 1 en cara, collar y dije y 0 hacia la cabellera y la camiseta, recorte y tono de la foto). `qa_viewer.py`: `?model=trellis` abre, apoya los pies, camina y se sienta sin errores; los chips A/B cambian de modelo.
- [x] **Step 2: Implementar** el esqueleto y los pesos (distancia sobre la malla soldada desde semillas por miembro y mezcla por altura en las articulaciones), el corte de 54 triángulos mano-cadera, normales suaves, material mate (TRELLIS no trae `metallicFactor` y glTF lo toma como 1), textura a 1024 con JPEG 85 y Draco, la capa de cara (proyección de frente con afín por ojos, boca y barbilla, 0.5 mm sobre la piel, transparencia por vértice en `COLOR_0` y `alphaMode` marcado a mano) y los chips A/B del visor.
- [x] **Step 3: Todo en verde**, `budget.py` dentro del presupuesto (11,017 triángulos, 338,172 bytes, 22 huesos, 2 materiales), publicar el visor de nuevo y mandar a Vick el antes y después de la cara.
- [x] **Step 4: Commit** por rutas y `task-done` con el comando completo.
