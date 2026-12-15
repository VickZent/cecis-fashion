# Interfaz, fuentes y ícono: plan de implementación (parte 1 del camino B)

> **Para quien ejecute:** SUB-HABILIDAD REQUERIDA: usar superpowers:subagent-driven-development (recomendado) o superpowers:executing-plans para implementar este plan tarea por tarea. Los pasos usan casillas (`- [ ]`).

**Meta:** Dejar la interfaz sin fallos de contraste medidos, con tipografías propias que funcionan sin conexión, una pantalla de servicio que aproveche el espacio, respuesta al pulsar, contador de monedas animado y el ícono nuevo, sin cambiar ninguna función.

**Arquitectura:** Solo CSS, textos y dos funciones pequeñas en JavaScript. Una prueba de navegador (`tools/qa/qa.py`, Playwright con Chrome del sistema) escribe primero cada comprobación y la tarea la hace pasar. No se toca la lógica de servicios, tienda, locales ni clientas.

**Tecnología:** JavaScript sin compilación (`www/`), Python 3 con Playwright y Pillow para las pruebas, `http.server` para servir `www/`.

**Diseño:** `docs/superpowers/specs/2026-12-11-rediseno-visual-b-design.md` (secciones 2, 3, 5 y 6). La parte 2 (cuartos pintados) tiene su propio plan.

## Restricciones globales

- Hablar en español; sin emojis en la interfaz del juego (CLAUDE.md).
- Todo archivo nuevo que la app cargue se agrega a `FILES` en `www/sw.js`.
- Reglas de seguridad de CLAUDE.md: no escribir contraseñas ni tokens en el repo; no listar ni leer la carpeta Descargas de Vick.
- Contraste mínimo: texto normal 4.5:1 (WCAG 1.4.3), foco y elementos gráficos 3:1 (WCAG 1.4.11). Referencias medidas: `--muted` `#7d5d6d` 5.45:1, `--gold-text` `#8a6420` 5.08:1, `--mint` `#287a5f` 5.20:1 (sobre blanco), berry `#a3295f` 6.55:1, todo sobre `--pearl` `#fff7f9` salvo el verde.
- Cero desborde horizontal de 320 a 1280 px de ancho; cero errores de JavaScript.
- Efectos de movimiento: solo `transform` y `opacity`, y respetan `prefers-reduced-motion` también en JavaScript.
- No se hace commit ni push salvo que Vick lo pida; el entregable es el parche (`git diff`) y un ZIP (hoy no hay conexión con GitHub).
- Zoom bloqueado: no se cambia el meta `viewport`.

## Enfoque de las fallas probables

1. Primera carga sin conexión: las fuentes deben salir de `www/fonts/` aunque todo lo externo falle. Prueba en la tarea 2.
2. Reducción de movimiento: el contador de monedas salta directo al valor final. Prueba en la tarea 7.
3. Teléfono de 320x568: el botón "Siguiente/Omitir" queda dentro de la pantalla en los 9 servicios. Prueba en la tarea 5.
4. Instalaciones existentes (PWA y APK): los archivos nuevos están en `FILES` de `sw.js`, o la versión sin conexión rompe. Prueba en la tarea 2.
5. Cada servicio abre con la bandeja nueva sin cortar sus filas de opciones. Prueba en la tarea 5.

## Estructura de archivos

- Crear `tools/qa/qa.py`: arnés y pruebas (un solo archivo, un registro `TESTS` por nombre).
- Crear `www/fonts/*.woff2`: 8 variantes copiadas de `@fontsource/bodoni-moda` y `@fontsource/nunito` (paquetes npm, subconjunto `latin`).
- Modificar `www/index.html`: tokens de `:root`, `@font-face`, reglas de etiquetas, foco, pestañas, servicio, `:active`.
- Modificar `www/js/svc.js` (textos de progreso, barras por grupos, bandeja), `www/js/screens.js` (dos textos con punto medio) y `refreshCoins`.
- Modificar `www/sw.js` (lista de fuentes, quitar el caché de Google Fonts).
- Sobrescribir `www/icons/*.png` y `android-res/mipmap-*/*.png` con `iconos-ceci-fashion.zip` (ya generado).

---

### Tarea 1: Arnés de pruebas y línea base

**Archivos:**
- Crear: `tools/qa/qa.py`

**Interfaces:**
- Produce: `@test(name)` registra una función en `TESTS`; `browser(vw, vh)` es un administrador de contexto que entrega `(page, errors)` con red externa abortada (solo `127.0.0.1` pasa), `Math.random` con semilla fija y `S.review = true` activado; `show(page, screen)` con `screen` en `title|hub|shop|decor|locales|settings|service:<id>` y espera 1200 ms; `ratio(fg, bg) -> float` (contraste WCAG entre dos tuplas RGB); `serve() -> int` levanta `http.server` sobre `www/` en un puerto libre y devuelve el puerto. Uso: `python3 -I tools/qa/qa.py [nombre ...]` (sin argumentos corre todo; sale con código 1 si algo falla y lo imprime como `PASS nombre` o `FAIL nombre: motivo`).
- `show(page,'service:<id>')` ejecuta `goHub(); const c = makeClient(); c.svcs = ['<id>']; startService(c)`.

- [ ] **Paso 1: Escribir `tools/qa/qa.py` con dos pruebas que ya deben pasar.** `no_js_errors`: recorre las 7 pantallas simples y `service:makeup` a 390x844 y afirma `errors == []`. `no_horizontal_overflow`: para los 5 tamaños 320x568, 360x640, 390x844, 768x1024 y 1280x800 y las pantallas `title|hub|shop|decor|locales|service:makeup`, afirma `document.documentElement.scrollWidth <= innerWidth`.
- [ ] **Paso 2: Correr la línea base.** `python3 -I tools/qa/qa.py`. Esperado: `PASS no_js_errors` y `PASS no_horizontal_overflow`. Si falla alguna, arreglar el arnés (no el juego) y avisar a Vick de lo que muestre.

---

### Tarea 2: Fuentes propias

**Archivos:**
- Crear: `www/fonts/bodoni-moda-{500,700}-{normal,italic}.woff2`, `www/fonts/nunito-{500,600,700,800}.woff2`
- Modificar: `www/index.html:16-18` (quitar los tres `<link>` de Google), bloque `<style>` (añadir `@font-face`), `www/sw.js`

**Interfaces:**
- Produce: familias `'Bodoni Moda'` y `'Nunito'` con los mismos pesos y estilos que hoy; `--display` y `--body` no cambian.

- [ ] **Paso 1: Escribir las pruebas** en `qa.py`. `fonts_load_offline`: con red externa abortada, `document.fonts.ready`, y para cada combinación `italic 700 20px "Bodoni Moda"`, `normal 700 20px "Bodoni Moda"`, `normal 500 16px Nunito`, `normal 600 16px Nunito`, `normal 700 16px Nunito`, `normal 800 16px Nunito` afirma `document.fonts.check(...)`; afirma además que ninguna petición fue a `fonts.googleapis.com` o `fonts.gstatic.com` (registrar `page.on('request')`). `sw_precaches_fonts`: lee `www/sw.js` y `www/index.html`; toda `url(fonts/...)` de `@font-face` aparece en `FILES`.
- [ ] **Paso 2: Verlas fallar.** `python3 -I tools/qa/qa.py fonts_load_offline sw_precaches_fonts`. Esperado: `FAIL` en ambas.
- [ ] **Paso 3: Obtener los woff2.** En una carpeta temporal fuera del repo, `npm install @fontsource/bodoni-moda @fontsource/nunito` y copiar los 8 archivos `*-latin-<peso>-<estilo>.woff2` a `www/fonts/` con los nombres de arriba.
- [ ] **Paso 4: Declarar `@font-face`** (8 reglas, `font-display: swap`, `src: url(fonts/<archivo>) format('woff2')`) al inicio del `<style>` de `index.html` y quitar los `<link>` de preconnect y de la hoja de Google. En `sw.js` añadir los 8 archivos a `FILES`, y eliminar la constante `FONTS`, la rama `fonts.googleapis.com` del `fetch` y `k !== FONTS` en `activate` (el caché viejo se borra solo).
- [ ] **Paso 5: Verificar.** Mismo comando. Esperado: `PASS` en ambas. Correr también `python3 -I tools/qa/qa.py no_horizontal_overflow` (las fuentes cambian anchos).

---

### Tarea 3: Colores y anillo de foco

**Archivos:**
- Modificar: `www/index.html` (`:root` línea 21, regla de foco línea 27, texto con `color:var(--gold)`)

**Interfaces:**
- Produce: `--muted: #7d5d6d`, `--mint: #287a5f`, `--gold-text: #8a6420`; foco `outline: 3px solid var(--berry)`. `--gold` conserva su valor `#c9a15a` solo para fondos, bordes y adornos.

- [ ] **Paso 1: Escribir la prueba `contrast_tokens`.** Lee con `getComputedStyle(document.documentElement).getPropertyValue` los tokens y afirma: `ratio(--muted, --pearl) >= 4.5`, `ratio(--gold-text, --pearl) >= 4.5`, `ratio(--mint, #ffffff) >= 4.5`, `ratio(--berry, --pearl) >= 3`; en `hub`, tras `page.keyboard.press('Tab')`, el `outline-color` del elemento enfocado es igual a `--berry`. Prueba `no_gold_text`: en las 7 pantallas, ningún elemento visible con texto directo tiene `color` igual a `rgb(201, 161, 90)`.
- [ ] **Paso 2: Verlas fallar.** `python3 -I tools/qa/qa.py contrast_tokens no_gold_text`. Esperado: `FAIL` (muted 4.44, foco dorado, texto dorado en `.eyebrow` y `.svc-top .t small`).
- [ ] **Paso 3: Cambiar tokens y foco; sustituir `color:var(--gold)` de texto por `color:var(--gold-text)`.** Buscar con `grep -n "color:var(--gold)" www/index.html` y decidir una por una: texto pasa a `--gold-text`; fondos, bordes y trazos quedan.
- [ ] **Paso 4: Verificar.** Esperado: `PASS` en ambas. Mirar una captura de `hub`, `service:makeup` y `decor` a 390x844 con `page.screenshot` para confirmar que el verde y el dorado oscuro siguen viéndose de la paleta.

---

### Tarea 4: Etiquetas en oración y progreso legible

**Archivos:**
- Modificar: `www/index.html` (reglas `.eyebrow` l.76, `.svc-top .t small` l.122, `.tray-label` l.142, `.badge` l.235, `.sample` l.242, `.dots` l.124-126)
- Modificar: `www/js/svc.js:89` y `:112`, `www/js/screens.js:158` y `:176`

**Interfaces:**
- Produce: etiqueta de servicio `"<Servicio>, paso <n> de <m>"` (en `#sv-s`); chip de la clienta `"<Nombre> (VIP)"` o `"<Nombre> (Estrella)"`; texto del local `"<servicios>, pago x<mult>"`; estadísticas `"<n> atendidas, <n> con 5 estrellas, <n> dafcoins ganados"`; `.dots i.gap` marca el primer paso de cada servicio salvo el primero.

- [ ] **Paso 1: Escribir las pruebas.** `labels_sentence_case`: para los selectores `.eyebrow`, `.svc-top .t small`, `.tray-label`, `.badge`, `.sample` en las pantallas donde existan (`title`, `service:makeup`, `decor`, `locales`), afirma `textTransform != 'uppercase'` y `letterSpacing` en `normal` o `0px`; afirma que `#sv-s` coincide con `^\S.*, paso \d+ de \d+$`. `no_middle_dot`: en `title`, `hub`, `settings` (abrir con `openSettings()`), `locales`, `service:makeup`, ningún `innerText` visible contiene `" · "`. `dots_grouped_by_service`: con `c.svcs = ['skincare','makeup']`, `document.querySelectorAll('.dots i.gap').length === 1`.
- [ ] **Paso 2: Verlas fallar.** `python3 -I tools/qa/qa.py labels_sentence_case no_middle_dot dots_grouped_by_service`.
- [ ] **Paso 3: Quitar `text-transform:uppercase` y `letter-spacing` de esas cinco reglas y subirles el tamaño mínimo a 12px; cambiar los cuatro textos con punto medio a las formas de Interfaces; en `nextStep` agregar `gap` a la barra del primer paso de cada servicio salvo el primero y `.dots i.gap{margin-left:8px}`.**
- [ ] **Paso 4: Verificar.** Esperado: `PASS` en las tres. Revisar visualmente que `EN USO` y `TU SALÓN` (ahora "En uso" y "Tu salón") se leen bien dentro de la insignia verde.

---

### Tarea 5: Pantalla de servicio

**Archivos:**
- Modificar: `www/index.html` (`#sv-tr` l.271, `.hint` l.136 y l.264, `.svc-top .t b` l.123)
- Modificar: `www/js/svc.js` (nada si basta con CSS)

**Interfaces:**
- Produce: `#sv-tr{min-height:96px}`; `.hint` anclado abajo (`bottom: 22px`, sin `top`); título `#sv-t` con `font-size: clamp(18px, 5.6vw, 22px)`, hasta 2 líneas (`-webkit-line-clamp: 2`, `white-space: normal`).

- [ ] **Paso 1: Escribir las pruebas.** `service_stage_big_on_small_phone`: a 320x568 en `service:makeup`, `#sv-w` tiene `clientHeight >= 300` (hoy 202). `service_hint_not_over_face`: a 390x844 y a 320x568 en `service:makeup`, el rectángulo de `#sv-h` no se cruza con la zona de la cara, que es `x` de 30% a 70% y `y` de 25% a 60% del rectángulo de `#sv-st`. `service_title_not_truncated`: a 320x568 `#sv-t.scrollWidth <= #sv-t.clientWidth + 1` y `#sv-t.innerText === 'Base de maquillaje'`. `all_services_open_without_cutoff`: para los 9 `id` de `DATA.ORDER`, a 360x640 y 320x568, `show(page,'service:'+id)` y `#sv-next` tiene `getBoundingClientRect().bottom <= innerHeight` y `.tray` no tiene `scrollHeight > clientHeight + 1`.
- [ ] **Paso 2: Verlas fallar.** `python3 -I tools/qa/qa.py service_stage_big_on_small_phone service_hint_not_over_face service_title_not_truncated all_services_open_without_cutoff`. Esperado: `FAIL` en las dos primeras y la tercera; la cuarta puede pasar hoy y debe seguir pasando.
- [ ] **Paso 3: Aplicar los valores de Interfaces.** Si algún servicio queda con filas cortadas, subir `min-height` de `#sv-tr` solo lo necesario o dejar que `.tray` haga scroll vertical interno (`overflow-y:auto; max-height: 52vh`); no recortar opciones.
- [ ] **Paso 4: Verificar.** Esperado: `PASS` en las cuatro. Capturas de `service:makeup` en los 5 tamaños para ver el resultado.

---

### Tarea 6: Botones de al menos 44 px y respuesta al pulsar

**Archivos:**
- Modificar: `www/index.html` (`.tab` l.207, `.tabs.mini .tab` l.250, `.iconbtn`, `.pill`, `.bottomnav button`, regla `:active` global nueva)

**Interfaces:**
- Produce: `min-height:44px; min-width:44px` en botones de toque; `.btn:active,.opt:active,.tab:active,.iconbtn:active,.bottomnav button:active{transform:scale(.96)}` con `transition:transform .12s ease`.

- [ ] **Paso 1: Escribir las pruebas.** `tap_targets_44`: a 390x844 en `hub`, `shop`, `decor`, `locales` y `service:makeup`, todo `button` visible tiene ancho y alto >= 44. `press_feedback`: en `hub`, mover el ratón sobre `#hb-go`, `page.mouse.down()`, y afirmar que `getComputedStyle(#hb-go).transform` no es `none`; luego `mouse.up()`.
- [ ] **Paso 2: Verlas fallar.** `python3 -I tools/qa/qa.py tap_targets_44 press_feedback`.
- [ ] **Paso 3: Aplicar.** Para los iconos de 42 px subir el área de toque con `min-width/min-height` sin cambiar el dibujo (`padding` o pseudo-elemento).
- [ ] **Paso 4: Verificar.** `PASS` en ambas, y `no_horizontal_overflow` sigue en `PASS`.

---

### Tarea 7: Contador de monedas que sube contando

**Archivos:**
- Modificar: `www/js/svc.js:17` (`refreshCoins`)

**Interfaces:**
- Consume: `tween(ms, fn(t), done)` de `www/js/core.js:19`; `fmt(n)`.
- Produce: `refreshCoins()` mantiene su firma; anima el texto de cada `[data-coins]` desde el número que muestra hasta `S.coins` en 600 ms; con `matchMedia('(prefers-reduced-motion: reduce)').matches` lo pone directo.

- [ ] **Paso 1: Escribir las pruebas.** `coins_count_up`: en `hub`, `S.coins += 500; refreshCoins()`; a los 150 ms el valor numérico de `[data-coins]` es mayor que el anterior y menor que `S.coins`; a los 900 ms es `fmt(S.coins)`. `coins_reduced_motion`: con `page.emulate_media(reduced_motion='reduce')` el valor es `fmt(S.coins)` inmediatamente después de `refreshCoins()`.
- [ ] **Paso 2: Verlas fallar.** `python3 -I tools/qa/qa.py coins_count_up coins_reduced_motion`.
- [ ] **Paso 3: Implementar.** Leer el número visible quitando separadores; si dos llamadas se cruzan, la nueva cancela la animación anterior (guardar un contador de versión por elemento).
- [ ] **Paso 4: Verificar.** `PASS` en ambas. Comprobar a mano que comprar algo en la tienda y el regalo diario siguen dejando el saldo correcto (`S.coins` y el texto coinciden a los 900 ms).

---

### Tarea 8: Ícono nuevo

**Archivos:**
- Sobrescribir: `www/icons/{icon-192,icon-512,maskable-512,apple-touch-icon,favicon-64}.png` y `android-res/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/{ic_launcher,ic_launcher_round,ic_launcher_foreground}.png` con el contenido de `iconos-ceci-fashion.zip`.

- [ ] **Paso 1: Escribir la prueba `icons_spec`** (en `qa.py`, con Pillow, sin navegador): tamaños `icon-512` 512 RGBA, `icon-192` 192 RGBA, `maskable-512` 512 RGBA, `apple-touch-icon` 180 RGB, `favicon-64` 64 RGBA; `ic_launcher` y `_round` de 48, 72, 96, 144, 192 y `_foreground` de 108, 162, 216, 324, 432 (mdpi a xxxhdpi); en cada foreground el recuadro del canal alfa mide como máximo 64% del ancho.
- [ ] **Paso 2: Verla fallar.** `python3 -I tools/qa/qa.py icons_spec`. Esperado: `FAIL` (los foreground viejos miden otra cosa) o `PASS` si los tamaños coinciden; en ese caso comparar un hash contra el ZIP para confirmar que son los nuevos.
- [ ] **Paso 3: Copiar los 20 archivos del ZIP** sobre las mismas rutas. No tocar `ic_launcher_background.xml` (sigue `#A3295F`).
- [ ] **Paso 4: Verificar.** `PASS`.

---

### Tarea 9: Cierre

**Archivos:**
- Sin cambios de código.

- [ ] **Paso 1: Correr todo.** `python3 -I tools/qa/qa.py`. Esperado: todo en `PASS`.
- [ ] **Paso 2: Repetir las sondas de auditoría** (`probe-core.js` de la habilidad ux-ui-audit) en `title`, `hub`, `shop`, `decor`, `locales`, `service:makeup` a 390x844. Esperado: cero fallos de contraste en `contrast.failures` y `tapTargets.tooSmall` vacío.
- [ ] **Paso 3: Capturas de antes y después** (390x844 y 320x568) de las seis pantallas y enviarlas a Vick junto al parche: `git add -N . && git diff > parche-interfaz.diff` y un ZIP con `www/fonts/`.
- [ ] **Paso 4: Avisar a Vick** qué quedó fuera (nada de esta parte) y que la publicación necesita su vinculación con GitHub o que su equipo aplique el parche; sin esto la APK no se reconstruye.
