# Cuartos pintados por capas: plan de implementación (parte 2 del camino B)

> **Para quien ejecute:** SUB-HABILIDAD REQUERIDA: usar superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans para implementar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`).

**Meta:** Que cada local se vea como un cuarto pintado propio, formado por piezas pintadas que se combinan con lo que el jugador compra en Decorar, sin cambiar ninguna función ni los archivos de pantalla más allá de lo indicado.

**Arquitectura:** `ART.room(st)` mantiene su firma y devuelve el mismo tipo de SVG (`viewBox 0 0 400 440`), pero compone imágenes pintadas `<image>` en orden de capas. Si falta alguna pieza que el estado necesita, usa el dibujo vectorial actual, así que el juego funciona en cada punto intermedio. El arte se recorta de hojas de Gemini con una copia del script de herramientas.

**Tecnología:** JavaScript sin compilación, Python 3 (`opencv-python-headless`, `numpy`, Pillow), Playwright con Chrome del sistema para las pruebas, Gemini en el navegador integrado para el arte (respaldo Leonardo AI).

**Diseño:** `docs/superpowers/specs/2026-12-11-rediseno-visual-b-design.md` (sección 1). Antes de empezar debe estar hecha la parte 1 (`2026-12-11-interfaz-y-fuentes.md`), porque este plan usa `tools/qa/qa.py`.

## Restricciones globales

- Arte semirrealista 2D pintado, sin caras fotográficas, sin texto ni marcas dentro de las imágenes, personajes originales, sin emojis en la interfaz (CLAUDE.md). Todo el arte nuevo sale de Gemini; si llega al límite (unas 10 imágenes por ventana), Leonardo AI.
- Reglas de seguridad de CLAUDE.md: Gemini entrega por descarga y Vick debe aceptarla; solo se traen a la sesión las imágenes `cf_*.png` recién generadas, por ruta exacta; no listar ni leer Descargas; no tocar claves de otros proyectos.
- Cámara fija y frontal, luz desde arriba a la izquierda, paleta ancla `--pearl #fff7f9`, `--blush #f9dfe7`, `--rose #e8839f`, `--berry #a3295f`, `--gold #c9a15a`. Escena de 400x440 unidades; salón y miniaturas la recortan, así que lo importante va al centro.
- Carácter de cada local (de `www/js/data.js`): 1 ladrillo y cemento de barrio; 2 rosa coqueto; 3 boutique con mármol y dorado; 4 columnas y cortinas de terciopelo; 5 vista nocturna a la ciudad y molduras doradas.
- Todo archivo nuevo que la app cargue va en `www/sw.js`; las imágenes se exportan a webp con lado mayor de 512 px (muebles) u 800 px (papel tapiz y piso).
- Peso: `www/` hoy mide 4.0 MB; este plan no debe sumar más de 3 MB.
- Sin commit ni push salvo que Vick lo pida; entregable: parche y ZIP.

## Enfoque de las fallas probables

1. Una pieza falta o no carga: el cuarto cae al dibujo vectorial en vez de quedar con huecos. Prueba en la tarea 2.
2. Una opción "sin planta" o "sin tapete" no debe dibujar capa. Prueba en la tarea 2.
3. Las miniaturas de Decorar deben mostrar la pieza que cambia y no el cuarto entero repetido. Prueba en la tarea 5.
4. Un jugador con el juego guardado con opciones de Decorar (por ejemplo `wall: 'marmol'`, `chair: 'trono'`) y cualquier local de 1 a 5 abre el salón sin errores. Prueba en la tarea 2.
5. Peso: el total de imágenes del cuarto no pasa el presupuesto de 3 MB. Prueba en la tarea 6 (`room_weight_budget`).
6. La tarjeta de la clienta en el salón no tapa el sillón pintado. Prueba en la tarea 4 (`hub_card_not_covering_chair`).

## Estructura de archivos

- Crear `tools/recortar_muebles.py` (copia adaptada de `tools/recortar_hojas.py`, que no se toca) y `tools/room_meta.json` (acumula los datos de cada pieza).
- Crear `www/js/roomart.js` (generado, no se edita a mano) y `www/js/roomscene.js` (compositor).
- Crear `www/img/room/*.webp`.
- Modificar `www/index.html` (dos `<script>` tras `aiart.js`), `www/sw.js` (marcador `/*ROOM*/` y lista), `www/js/screens.js` (miniaturas de Decorar, tarea 5).
- Pruebas en `tools/qa/qa.py` (de la parte 1).

---

### Tarea 1: Script de recorte `tools/recortar_muebles.py`

**Archivos:**
- Crear: `tools/recortar_muebles.py`, `tools/room_meta.json`
- Modificar: `www/sw.js` (añadir el marcador `/*ROOM*/ ` con `const ROOMIMG = [ ]` y concatenarlo a `FILES`)

**Interfaces:**
- Produce: `python3 tools/recortar_muebles.py <hoja.png> <grupo> [--www DIR]` recorta cada pieza de una hoja de cuadrícula sobre turquesa `#20b2c4`, sin girar ni separar capa tintable, con lado mayor 512 px, y escribe `<DIR>/img/room/<id>.webp`; `python3 tools/recortar_muebles.py --completa <id> <imagen.png> [--www DIR]` guarda una imagen entera (papel tapiz o piso) con ancho 800 px, sin quitar fondo. `GRUPOS` (diccionario dentro del script) define por grupo la cuadrícula `(columnas, filas)` y la lista ordenada de ids. Ambos actualizan `tools/room_meta.json`, regeneran `<DIR>/js/roomart.js` como `const ROOMART = {"<id>": {"w": int, "h": int, "src": "img/room/<id>.webp"}, ...};` y reescriben la lista `ROOMIMG` de `<DIR>/sw.js`. `--www` por defecto es la carpeta `www/` del repo; las pruebas usan una copia temporal. `--grupos-json ARCHIVO` sustituye `GRUPOS` por el contenido del archivo (`{"<grupo>": {"grid": [cols, filas], "ids": [...]}}`) para que las pruebas usen un grupo propio.
- Grupos y ids (los define el script): `rebanada` (3x2: `mirror_simple`, `chair_basica`, `sofa_banca`, `lamp_foco`, `plant_suculenta`, `rug_redonda`; sirve para la tarea 3 y sus piezas las reemplazan después las hojas por tipo), `espejos` (2x2: `mirror_simple`, `mirror_redondo`, `mirror_hollywood`, `mirror_barroco`), `sillones` (2x2: `chair_basica`, `chair_tapizada`, `chair_terciopelo`, `chair_trono`), `espera` (2x2: `sofa_banca`, `sofa_sofa`, `sofa_chaise`, `sofa_chester`), `lamparas` (2x2: `lamp_foco`, `lamp_moderna`, `lamp_globo`, `lamp_candelabro`), `plantas` (2x2: `plant_suculenta`, `plant_orquidea`, `plant_monstera`, `plant_olivo`), `tapetes` (3x1: `rug_redonda`, `rug_pelo`, `rug_persa`), y `arq1` a `arq5` (cada uno con las piezas de arquitectura de ese local; la cuadrícula y los ids se fijan en la tarea 3 con el primero y se completan en la tarea 4).

- [ ] **Paso 1: Escribir la prueba `cut_script`** en `qa.py` (sin navegador): crea con Pillow una hoja sintética de 3x3 con fondo `#20b2c4` y un rectángulo de color distinto por celda; copia `www/` a una carpeta temporal; corre el script con `--www` y `--grupos-json` sobre un grupo de prueba de 9 ids (cuadrícula 3x3); afirma 9 archivos webp con lado mayor <= 512, que el fondo turquesa quedó transparente (esquina `(0,0)` con alfa 0), que `roomart.js` contiene los 9 ids y que correr el script dos veces deja `roomart.js` y `sw.js` byte a byte iguales. Afirma también que `--completa wall_prueba` guarda un webp de ancho 800 sin canal alfa transparente.
- [ ] **Paso 2: Verla fallar.** `python3 -I tools/qa/qa.py cut_script`. Esperado: `FAIL` (el script no existe).
- [ ] **Paso 3: Implementar** copiando la lógica de recorte, quitado de fondo y regeneración de `sw.js` de `tools/recortar_hojas.py`, quitando rotación, capa tintable y anclas, y cambiando las rutas de salida. Dejar el original intacto.
- [ ] **Paso 4: Verificar.** `PASS`. Correr también `python3 -I tools/qa/qa.py no_js_errors` (el nuevo marcador de `sw.js` no debe romper el registro).

---

### Tarea 2: Compositor `www/js/roomscene.js`

**Archivos:**
- Crear: `www/js/roomscene.js`
- Modificar: `www/index.html` (cargar `js/roomart.js` y `js/roomscene.js` justo después de `js/aiart.js`), `www/sw.js` (añadir ambos a `FILES`)

**Interfaces:**
- Consume: `ART.room(st, opt)` (dibujo vectorial actual), `ART.svgDoc(s, viewBox)`, `ART.toURL`, `ROOMART`, `DATA.DECOR`.
- Produce: objeto global `ROOM` con:
  - `ROOM.SLOTS`: `{wall, floor, rug, mirror, lamp, chair, sofa, plant}`, cada uno `{x, y, w, h}` en unidades de escena. Se llenan en la tarea 3.
  - `ROOM.ARCH`: `{1: [ids], 2: [ids], 3: [ids], 4: [ids], 5: [ids]}` con las piezas de arquitectura de cada local en orden; cada id tiene su propio `{x,y,w,h}` en `ROOM.ARCHPOS[id]`.
  - `ROOM.layers(st) -> Array<{key, x, y, w, h}>`: de atrás a delante: `wall_<wall>`, piezas de `ROOM.ARCH[st.locale || 1]`, `floor_<floor>`, `rug_<rug>`, `mirror_<mirror>`, `lamp_<lamp>`, `chair_<chair>`, `sofa_<sofa>`, `plant_<plant>`. Las opciones `none` y los valores ausentes en `st` usan el valor por defecto de `defaults().decor` y, si es `none`, no producen capa.
  - `ROOM.complete(st) -> boolean`: verdadero si todas las capas de `ROOM.layers(st)` tienen su clave en `ROOMART`.
  - `ROOM.svg(st) -> string`: SVG con `viewBox="0 0 400 440"`, una `<image href=... x y width height>` por capa, y el texto `class="neon"` de "Ceci's Fashion" en la misma posición que el dibujo vectorial (`x` 262 si el local es 4 o más y 240 si no; `y` 32 en el local 1 y 40 en los demás).
  - Al cargar, `ART.room` se reemplaza por `(st, opt) => ROOM.complete(st) ? ROOM.svg(st) : vectorRoom(st, opt)`, donde `vectorRoom` es la función original.

- [ ] **Paso 1: Escribir las pruebas** (navegador, 390x844, con `ROOMART`, `ROOM.SLOTS` y `ROOM.ARCH` sustituidos por datos falsos inyectados con `page.evaluate`). `room_layers_order`: con un estado completo, `ROOM.layers(st).map(l => l.key)` empieza por `wall_...`, termina por `plant_...` o `sofa_...` y mantiene el orden `wall < floor < rug < mirror < lamp < chair < sofa < plant`. `room_none_has_no_layer`: con `rug: 'none'` y `plant: 'none'` no aparecen claves `rug_` ni `plant_`. `room_falls_back_to_vector`: borrar una clave de `ROOMART` hace que `ART.room(st)` contenga `<pattern` (dibujo vectorial) y no `<image`. `room_all_locales_all_states`: para locales 1 a 5 y por cada categoría de `DATA.DECOR` con cada opción, `ART.room({locale, ...})` devuelve una cadena que empieza con `<svg` y `goHub()` con ese estado guardado en `S.decor` no produce errores de JavaScript.
- [ ] **Paso 2: Verlas fallar.** `python3 -I tools/qa/qa.py room_layers_order room_none_has_no_layer room_falls_back_to_vector room_all_locales_all_states`.
- [ ] **Paso 3: Implementar** `ROOM` como se describe. Con `ROOMART` vacío (hoy) `ROOM.complete` siempre es falso, así que el juego sigue idéntico.
- [ ] **Paso 4: Verificar.** `PASS` en las cuatro, y `no_js_errors` y `no_horizontal_overflow` siguen en `PASS`.

---

### Tarea 3: Rebanada vertical (punto de revisión de Vick)

Meta: un cuarto completo del local 1 con todas sus opciones por defecto, y una pieza de cada tipo, para que Vick juzgue el estilo antes de generar el resto.

**Archivos:**
- Crear: `/home/claude/work/arte/prompts.md` (indicaciones; fuera del repo), `www/img/room/*.webp` de la rebanada
- Modificar: `www/js/roomscene.js` (`ROOM.SLOTS`, `ROOM.ARCH[1]`, `ROOM.ARCHPOS`), `tools/recortar_muebles.py` (cuadrícula e ids de `arq1`)

- [ ] **Paso 1: Redactar las indicaciones** con la habilidad image-generation: una común (estilo pintado semirrealista, cámara frontal, luz arriba a la izquierda, paleta ancla, sin texto, sin marcas, sin personas) y las de cada pedido. Pedidos de la rebanada: papel tapiz `liso` (imagen completa), piso `cemento` (imagen completa, en perspectiva suave), una hoja `arq1` (ventana con rejas, ladrillo expuesto, foco colgante; cuadrícula sobre turquesa `#20b2c4`), una hoja de mobiliario (grupo `rebanada`: `mirror_simple`, `chair_basica`, `sofa_banca`, `lamp_foco`, `plant_suculenta`, `rug_redonda`) sobre turquesa, sin texto. Mostrar a Vick las indicaciones antes de usarlas.
- [ ] **Paso 2: Generar en Gemini** desde el navegador integrado (cargar la habilidad `anthropic-skills:built-in-browser` antes). Vick acepta cada descarga. Traer a la sesión solo los `cf_*.png` recién generados, por ruta exacta, con `mcp__remote-devices__device_stage_files`. Si faltan permisos de carpeta, pedirlos una vez con `device_request_folder_access` solo para la carpeta de descargas de Gemini que Vick indique.
- [ ] **Paso 3: Cortar.** `python3 tools/recortar_muebles.py --completa wall_liso <png>`, `--completa floor_cemento <png>`, y los grupos `rebanada` y `arq1`. Revisar la hoja de contacto en `/tmp` y repetir la generación de las piezas que salgan mal.
- [ ] **Paso 4: Fijar las posiciones.** Con el cuarto de la rebanada abierto en Playwright, ajustar `ROOM.SLOTS`, `ROOM.ARCH[1]` y `ROOM.ARCHPOS` hasta que espejo, sillón y banca queden en el tercio central y nada importante caiga en las franjas que recortan el salón (`xMidYMin slice`) ni las miniaturas (relación 400x300).
- [ ] **Paso 5: Prueba `slice_renders`.** Para `st` por defecto y local 1 afirma `ROOM.complete(st) === true`, que `ART.room(st)` contiene exactamente tantos `<image` como capas, que todas las imágenes cargan (`naturalWidth > 0` tras `goHub()`) y que no hay desborde horizontal a 390x844 y 320x568. Esperado: `PASS`.
- [ ] **Paso 6: Punto de revisión.** Enviar a Vick capturas del salón y de Decorar a 390x844 con el cuarto pintado junto al vectorial. No seguir con la tarea 4 sin su visto bueno del estilo; si pide cambios, volver al paso 1 con sus palabras.

---

### Tarea 4: El resto del arte

**Archivos:**
- Crear: `www/img/room/*.webp` restantes (7 papeles tapiz, 6 pisos, 4 espejos, 4 sillones, 4 salas de espera, 4 lámparas, 4 plantas, 3 tapetes, arquitectura de los locales 2 a 5)
- Modificar: `tools/recortar_muebles.py` (`arq2` a `arq5`), `www/js/roomscene.js` (`ROOM.ARCH[2..5]`, `ROOM.ARCHPOS`)

- [ ] **Paso 1: Pedidos en orden**, uno por ventana de Gemini cuando se llegue al límite: (a) papeles tapiz restantes (`rayas`, `lila`, `floral`, `damasco`, `marmol`, `deco`), una imagen cada uno; (b) pisos (`madera`, `rosa`, `ajedrez`, `marmol`, `dorado`), una imagen cada uno; (c) hojas de espejos, sillones, salas de espera, lámparas, plantas y tapetes; (d) una hoja de arquitectura por local 2 a 5. Cada pedido usa la indicación común y una imagen de referencia de la rebanada aprobada.
- [ ] **Paso 2: Cortar cada entrega** con el script y revisar la hoja de contacto antes de seguir con la siguiente.
- [ ] **Paso 3: Prueba `all_pieces_present`.** Para los 5 locales y todas las opciones de `DATA.DECOR`, `ROOM.complete(st) === true`, y cada clave de `ROOMART` existe como archivo y está en `FILES` de `sw.js`. Esperado: `PASS`.
- [ ] **Paso 4: Prueba `locales_look_different`.** Renderizar el cuarto por defecto de cada local 1 a 5 y afirmar que las 5 listas de claves de `ROOM.layers` son distintas entre sí y que las 5 capturas tienen hash distinto.
- [ ] **Paso 5: Prueba `hub_card_not_covering_chair`.** En `hub` a 390x844 y 360x640, con cada una de las 4 opciones de sillón guardadas en `S.decor.chair`, el área de cruce entre `#hb-cc` y la `<image>` del sillón dentro de `#hb-room` es como máximo 25% del área de esa imagen. Si falla, ajustar el recorte del cuarto en el salón (alineación vertical de `#hb-room`) o la altura de la tarjeta en `clientCard`, sin quitar ninguno de sus datos ni botones.
- [ ] **Paso 6: Verificar** con `python3 -I tools/qa/qa.py` completo. Esperado: todo en `PASS`.

---

### Tarea 5: Miniaturas de Decorar con la pieza sola

**Archivos:**
- Modificar: `www/js/screens.js:140` (`goDecor`) y reglas de `.thumb` en `www/index.html`

**Interfaces:**
- Consume: `ROOMART[key]` y `ROOM.layers(st)`.
- Produce: `pieceURL(cat, id) -> string | null`: URL de la imagen de esa opción (`ROOMART['<cat>_<id>'].src`) o `null` si la categoría es `none`; las miniaturas usan `pieceURL` y, si es `null`, un recuadro con el texto "Sin <categoría>".

- [ ] **Paso 1: Escribir la prueba `decor_thumbs_distinct`.** En `decor` con la pestaña `Piso` activa, las `img` de las miniaturas tienen `src` distintos entre sí y apuntan a `img/room/floor_*.webp`; con la pestaña `Plantas`, la opción "Sin planta" no tiene `img`.
- [ ] **Paso 2: Verla fallar.** `python3 -I tools/qa/qa.py decor_thumbs_distinct`.
- [ ] **Paso 3: Implementar** `pieceURL` y usarla en `goDecor` solo cuando `ROOM.complete` sea verdadero para el local actual; si no, conservar el comportamiento actual (miniatura del cuarto vectorial).
- [ ] **Paso 4: Verificar.** `PASS`.

---

### Tarea 6: Ambiente, peso y auditoría final

**Archivos:**
- Modificar: `www/index.html` (animaciones de ambiente), `www/js/roomscene.js` (precarga)

**Interfaces:**
- Produce: `ROOM.preload(st) -> Promise<void>`: crea `Image` para cada capa de `ROOM.layers(st)`; se llama al abrir el salón y al cambiar de local.

- [ ] **Paso 1: Escribir las pruebas.** `room_weight_budget`: la suma de bytes de `www/img/room/` es menor que 3 MB. `room_ambient_motion`: en `hub` existe un elemento con `animation-name` distinto de `none` dentro de `#hb-room` (brillo de lámpara o haz de luz), usando solo `opacity` o `transform`; con `emulate_media(reduced_motion='reduce')` su `animation-name` es `none`.
- [ ] **Paso 2: Verlas fallar.** `python3 -I tools/qa/qa.py room_weight_budget room_ambient_motion`. La primera ya debe pasar si el arte cumple el presupuesto; si falla, reexportar con menor calidad webp antes de seguir.
- [ ] **Paso 3: Implementar** un halo suave sobre la lámpara (`opacity` entre .75 y 1, ya existe el patrón `@keyframes bulb`) y un haz de luz de la ventana (`opacity`), como capas SVG nuevas dentro de `ROOM.svg`; y `ROOM.preload`.
- [ ] **Paso 4: Auditoría final.** `python3 -I tools/qa/qa.py` completo y repetir las sondas de ux-ui-audit de la tarea 9 de la parte 1 en `hub`, `decor`, `locales` a 390x844 y 320x568. Esperado: todo en `PASS`, cero fallos de contraste, cero desborde.
- [ ] **Paso 5: Entrega.** Capturas de antes y después de los 5 locales, parche (`git add -N . && git diff > parche-cuartos.diff`), ZIP de `www/img/room/` y aviso a Vick del paso pendiente de publicación (GitHub no vinculado).
