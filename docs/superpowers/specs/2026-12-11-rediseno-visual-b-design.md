# Ceci's Fashion: rediseño visual (camino B)

Estado: borrador para aprobación de Vick. Fecha: 2026-12-11.
Base de la auditoría: commit b496126, 8 pantallas, 5 tamaños (320 a 1280 px), sondas de accesibilidad y hojas de contacto de las 135 imágenes pintadas.

## Intención y por qué

Vick quiere un juego "perfecto". La auditoría muestra que lo pintado (clientas, ropa, herramientas, portada) ya está al nivel buscado, y que lo que desentona es lo demás: los cuartos son vectores planos, el ícono es el rostro vectorial viejo y la interfaz tiene etiquetas doradas ilegibles, una bandeja vacía en el servicio y tipografías que dependen de Google Fonts.

Vick dijo que no importa rehacer todo el diseño mientras se conserven las funciones. Se elige el camino B: renovar el mundo visual (cuartos, ícono, piel de la interfaz) sin tocar la lógica del juego.

## Objetivos

1. Cuartos pintados, distintos en cada uno de los 5 locales, con muebles pintados que se combinan según lo que el jugador compra en Decorar.
2. Ícono nuevo con el retrato pintado (ficha A, rostro en primer plano).
3. Interfaz sin fallos medidos de contraste (WCAG 1.4.3 y 1.4.11) y con tipografías propias que funcionan sin conexión.
4. Pantalla de servicio que aproveche el espacio: bandeja de altura según su contenido, con la herramienta activa y el progreso.
5. Movimiento con intención donde hoy falta: contador de monedas que sube contando, respuesta al pulsar y ambiente en los cuartos (la revelación ya tiene su celebración).

## No objetivos

- No se crean clientas nuevas (regla de CLAUDE.md).
- No se cambia la lógica de servicios, tienda, locales, fama, propinas, regalo diario ni códigos.
- No se reemplaza el motor de sonido ASMR.
- No se pasa a 3D ni a otro motor. Sigue siendo JavaScript sin compilación.

## Anti objetivos (fracaso aunque "funcione")

- Cuartos que se ven como pegatinas de otro estilo junto a las clientas.
- Que el juego pese tanto que la primera carga en el teléfono sea lenta.
- Perder una función existente por tocar archivos de lógica.

## Restricciones

- Reglas de CLAUDE.md: arte semirrealista 2D pintado, sin caras fotográficas, sin emojis en la interfaz, personajes originales, todo el arte nuevo con Gemini (respaldo Leonardo AI, unas 10 imágenes por ventana).
- Seguridad (CLAUDE.md): no escribir contraseñas ni tokens en el repo, no listar ni leer Descargas, solo pasar a staging imágenes recién generadas por ruta exacta, no tocar claves de otros proyectos.
- `sw.js` precarga listas de archivos; todo archivo nuevo debe agregarse ahí.
- Hoy no se puede subir a GitHub desde esta sesión (conector no vinculado). El trabajo se entrega como parche o carpeta hasta que Vick vincule GitHub o su equipo lo aplique.
- La APK carga la web publicada, así que solo se reconstruye si cambian `capacitor.config.json`, `package.json`, `android-res/` o el flujo de trabajo (el ícono sí cambia `android-res/`).

## Funciones que deben seguir igual (inventario por código)

Creador de personaje, portada, salón (clienta con ocasión, preferencias, "Atender" y "Otra"), los 9 servicios (facial, imperfecciones, cejas, depilación, pestañas, maquillaje, cabello, uñas, vestuario), bandeja de opciones y pasos con "omitir", calificación con estrellas y comentarios, propinas, antes y después, tienda de 3 niveles por kit, ropa y accesorios, Decorar con 8 categorías (papel tapiz, piso, sillón, espejo, sala de espera, plantas, lámpara, tapete) y su bono de ambiente, 5 locales con fama y precio, regalo diario, códigos, ajustes, instalación como app (PWA y APK), sonido y vibración.

## Enfoques considerados

- A, pulir: ícono, contraste, bandeja, fuentes y animación. Rápido y seguro, pero deja los cuartos vectoriales, que son lo más flojo.
- B, rehacer el mundo visual y conservar la lógica (elegido por Vick). Cuartos pintados por capas y piel nueva de interfaz. Casi no toca código de lógica.
- C, rediseño total con pantallas nuevas (decorar colocando muebles, por ejemplo). Es lo más ambicioso y el único con riesgo real de romper funciones. Se reevalúa después de B, reutilizando su arte.

## Diseño de B

### 1. Cuartos pintados por capas

`ART.room(st)` conserva su firma y devuelve un SVG, pero en vez de dibujar vectores compone imágenes pintadas con `<image>`. Así `screens.js` (salón, Decorar, Locales) cambia muy poco. Cámara fija y frontal, luz desde arriba a la izquierda. La escena actual es de 400x440 (`viewBox`); salón y miniaturas la recortan (las miniaturas de Decorar usan proporción 400x300), así que lo importante debe quedar en el centro. Hoy el local cambia: tipo de ventana (rejas, cuadrada, arco, arco dorado, vista nocturna), molduras del techo, borde del piso, maceta y cuadro de pared.

Orden de capas, de atrás hacia delante:

1. Papel tapiz (7 variantes, imagen completa).
2. Arquitectura del local (ventanas, molduras, cortinas, columnas, vista nocturna), 5 juegos de piezas.
3. Piso (6 variantes, imagen completa en perspectiva).
4. Tapete (3 piezas, y "sin tapete").
5. Espejo (4), lámpara (4), sillón (4), sala de espera (4), planta (4, y "sin planta").
6. Letrero "Ceci's Fashion", que se mantiene como texto SVG para no depender de imágenes.

Piezas nuevas: unas 41 más las de arquitectura, alrededor de 6 ventanas de Gemini. Muebles y arquitectura se generan en hojas de cuadrícula sobre fondo turquesa y se recortan con una copia de `tools/recortar_hojas.py` (por ejemplo `tools/recortar_muebles.py`): tamaño máximo mayor (512 px), carpeta propia `www/img/room/`, catálogo propio generado `www/js/roomart.js` y su lista en `sw.js`. El script original no se toca. Papeles tapiz y pisos se generan como imágenes completas, una por indicación.

Carácter de cada local (de `data.js`): 1 ladrillo y cemento de barrio; 2 rosa coqueto; 3 boutique con mármol y dorado; 4 columnas y cortinas de terciopelo; 5 vista nocturna a la ciudad y molduras doradas.

En Decorar, las miniaturas de cada opción muestran la pieza sola (no el cuarto completo), para que se note la diferencia entre opciones.

### 2. Piel de la interfaz

- Tokens: `--muted` pasa a `#7d5d6d` (5.45:1), el verde de "EN USO" y "TU SALÓN" a `#287a5f` (5.20:1), se añade `--gold-text: #8a6420` (5.08:1) para texto dorado; el dorado actual queda solo para adornos. Anillo de foco berry de 2 px (hoy 2.28:1).
- Sin etiquetas en mayúsculas separadas ("SALÓN DE BELLEZA", "MAQUILLAJE · PASO 1 DE 5"): oraciones normales, sin puntos medios.
- Menos pesos tipográficos (hoy el 56% y el 83% del texto en salón y servicio es negrita o más pesado) y mayor salto de tamaño del título.
- Fuentes propias: las mismas variantes que hoy pide el juego a Google (Bodoni Moda 500 y 700 normal y cursiva, Nunito 500, 600, 700 y 800), unos 130 KB en `www/fonts/`, con `@font-face` y precarga en `sw.js`. Se quita el enlace a Google Fonts.
- Pestañas y botones del pulgar de al menos 44 px.
- Zoom: se deja bloqueado (decisión de juego); Vick puede pedir lo contrario.

### 3. Pantalla de servicio

Bandeja con altura según su contenido (hoy `#sv-tr` tiene `min-height:178px`, que con el pie suma 252 px) para que en 320x568 la cara no se reduzca a 202 px de alto. El aviso de ayuda pasa de la parte alta (donde tapa la frente) a la parte baja del escenario. Título sin cortarse (dos líneas, tamaño según el ancho). El texto cuenta los pasos del servicio actual ("Maquillaje, paso 1 de 5") y las barras cuentan toda la visita; para que no parezcan contradecirse, las barras se agrupan por servicio con un hueco entre grupos.

### 4. Salón

Composición pensada para 390x844: espejo y sillón en el tercio central, tarjeta de la clienta sin tapar el sillón.

### 5. Ícono

Retrato pintado en espejo dorado sobre berry, recorte A (rostro en primer plano). Entregables: `www/icons/` (icon-192, icon-512, maskable-512, apple-touch-icon 180, favicon-64) y `android-res/mipmap-*` (ic_launcher, ic_launcher_round, ic_launcher_foreground en 5 densidades). El fondo adaptativo sigue siendo `#A3295F`.

### 6. Animación

Corrección tras leer `showReveal`: la pantalla de revelación ya tiene estrellas animadas, confeti desde 4 estrellas, total que sube contando y deslizador de antes y después, y cada pantalla ya entra con un fundido. No se rehace nada de eso. Lo que falta, solo con `transform` y `opacity` y respetando la reducción de movimiento (los efectos en JavaScript también deben respetarla, porque la regla CSS global no los alcanza): contador de monedas del encabezado que sube contando (hoy `refreshCoins` cambia el número de golpe), respuesta al pulsar (`:active`) en botones, opciones, pestañas y navegación, y movimiento ambiental suave en los cuartos pintados (brillo de la lámpara y haz de luz) cuando exista el arte. Un efecto por momento.

## Fases y verificación

0. Ícono (no depende de nada).
1. Ajustes de interfaz del punto 2 y 3 (sin arte nuevo).
2. Rebanada vertical: un cuarto completo (papel, piso, arquitectura del local 1, un mueble de cada tipo) y revisión de Vick antes de generar el resto.
3. Resto del arte, por hojas.
4. Salón, animaciones y pulido.
5. Auditoría final con las mismas sondas.

Criterios de cierre: cero fallos de contraste en las sondas, cero desborde horizontal de 320 a 1280 px, cero errores de JavaScript, y una prueba de humo que recorre cada servicio un paso, cambia una opción de cada categoría de Decorar, cambia de local y compra un kit, comprobando que las monedas y el ambiente se actualizan. Capturas de antes y después con el script de Playwright de la auditoría.

## Decisiones tomadas por mí (para que Vick las corrija)

- Ícono A.
- Zoom bloqueado.
- La arquitectura de cada local se cortará en piezas sobre turquesa y no como cuarto completo, para poder combinarla con 7 papeles tapiz.
- El letrero se queda como texto SVG.

## Riesgos

- Coherencia de luz y perspectiva entre piezas generadas por separado. Se mitiga con la rebanada vertical, una imagen de referencia en cada indicación y la regla de luz fija.
- Tiempo de generación con el límite de Gemini. Se reparte en ventanas y se usa Leonardo AI como respaldo.
- Peso: las piezas se exportan a webp con tamaño máximo y se miden antes de cerrar (hoy `www/` pesa 4.0 MB).
