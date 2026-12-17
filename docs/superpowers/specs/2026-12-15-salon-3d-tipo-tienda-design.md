# Ceci's Fashion: el salón como una tienda en 3D (diseño)

Fecha: 2026-12-15. Estado: borrador para que Vick lo apruebe. Nada de esto está construido; la prueba técnica del salón 3D fue desechable y no está en el repositorio.

Convención del documento: lo que dice "Vick decidió" lo dijo él. Lo que dice "mi decisión" lo propuse yo y puede cambiarse. Lo que dice "por verificar" no lo he comprobado todavía.

## 1. Intención y por qué

Vick quiere que Ceci's Fashion se juegue como un simulador de tienda en primera persona, al estilo de TCG Card Shop Simulator, pero con un salón de belleza. El jugador recorre su propio salón, atiende clientas que llegan hechas un desastre, las limpia, les da un servicio, las viste, les cobra y hace crecer el negocio: renta locales mejores, compra decoración y mercancía, contrata empleadas y paga las cuentas.

Lo que se conserva: el arte semirrealista pintado, los minijuegos pintados de cerca (dan la precisión que un recorrido en 3D no da) y toda la lógica de servicios, calificación, fama y monedas que ya existe.

## 2. Metas, no metas y anti metas

Metas:
- Que el jugador sienta que camina por un salón vivo, con clientas que esperan, se sientan, pasan a la silla y al mostrador.
- Que el negocio tenga decisiones reales: qué mercancía comprar, cuándo pagar cuentas, a quién contratar, qué local rentar.
- Que la clienta que se ve en el salón sea la misma que luego se ve en el minijuego (mismo cabello, piel, maquillaje, ropa, problemas).

No metas (por ahora):
- Fotorrealismo. El look es semirrealista pintado, creíble y fluido.
- Multijugador, desplazamiento por varios pisos, o salir a la calle.
- Reemplazar los minijuegos pintados por servicios en 3D.

Anti metas (si pasa esto, el proyecto falló aunque funcione):
- Que se sienta lento o con tirones en un celular de gama media.
- Que la clienta en 3D parezca otra persona que en el minijuego.
- Que el juego actual (que ya está publicado) se rompa o se vuelva mucho más pesado de descargar para quien no entra al salón 3D.

## 3. Restricciones

- Reglas vigentes del proyecto (CLAUDE.md): arte nuevo con Gemini (respaldo Leonardo AI), sin emojis en la interfaz, personajes originales, nada de caras con acabado fotográfico, no crear clientas nuevas hasta que Vick lo pida, y las reglas de seguridad (nunca escribir contraseñas, claves ni tokens en el repositorio; la carpeta Descargas es personal).
- Vick inicia sesión él mismo en cualquier servicio (Adobe para Mixamo, Meshy o Tripo si se usan, Gemini). Yo no escribo contraseñas ni códigos.
- El juego no tiene paso de compilación hoy. El APK solo carga el sitio de Render, así que los cambios web no piden APK nuevo.
- Peso: el juego actual debe seguir por debajo de 3 MB al arrancar. El salón 3D se descarga aparte, solo al entrar.
- Celular primero: controles táctiles, vertical y horizontal.

## 4. Enfoques considerados

Vista:
- A. Desde arriba (como el hub actual): rechazada por Vick, no es lo que quiere.
- B. Corte lateral: rechazada.
- C. Primera persona 3D como TCG: elegida por Vick.

Cómo se construye el 3D (mi decisión, Vick me entregó el cómo):
- 1. Three.js dentro del juego actual, con personas armadas por capas (cuerpo, cabello, ropa y zapatos sobre un mismo esqueleto) y animaciones de caminar y sentarse. Elegida: reutiliza todo lo que ya existe (minijuegos, datos, guardado) y los modelos por capas permiten cambiar ropa y cabello.
- 2. Un motor aparte (Godot o Unity) exportado a web: descartada por ahora. Obligaría a reescribir o incrustar los minijuegos y, en teoría, carga más, pero esto último no lo verifiqué.
- 3. Generar a las personas con IA de imagen a 3D: descartada para personas (salen como una sola pieza fusionada, no se les cambia la ropa) y reservada para muebles y productos, donde una pieza única sirve. Las condiciones de licencia de los planes gratuitos varían según la fuente: por verificar antes de usarlas.

Cómo se hacen las personas (mi decisión): MakeHuman para cuerpos base, a través de su complemento para Blender (MPFB2), y Blender para ensamblar y ajustar. Mixamo para animaciones (gratis con cuenta Adobe, uso comercial permitido, por verificar términos al empezar).

Verificado el 2026-12-15: el repositorio de MPFB2 declara sus activos (cuerpo base, huesos, texturas) con licencia CC0 y su código con GPL-3, por lo que se usa como herramienta externa y su código no se copia al repositorio del juego. Exige Blender 4.2 o más reciente, y en mi entorno Blender corre como módulo de Python (`bpy` 5.0.1, con Python 3.11). Incluye un esqueleto compatible con Mixamo. Sin verificar todavía: que MPFB2 cree una persona y la exporte desde un script sin interfaz.

## 5. Lo que Vick decidió

- Vista en primera persona como TCG. Modelos 3D reales para clientas, empleadas, muebles y productos, aunque cueste más trabajo. Look semirrealista pintado.
- Controles en celular: joystick virtual para caminar, arrastrar para mirar, tocar para interactuar (mi propuesta, él aceptó).
- Ritmo del día intermedio: el jugador abre y cierra el salón; reloj suave mientras está abierto; una clienta solo se va tras una espera muy larga; indicador de paciencia sobre su cabeza.
- Las cuentas (luz, agua, renta) las paga el jugador cuando decida, desde el celular del juego, no se cobran solas al cerrar.
- Cuentas sin pagar: recargo que crece cada día y luego un corte temporal. Sin luz: salón a oscuras, lámparas y secadora no funcionan. Sin agua: no se puede lavar cabello. Renta atrasada: la dueña advierte pero no desaloja. Al pagar, todo vuelve de inmediato.
- Todo lo demás del recorrido, productos, celular y empleados, tal como se describe en la sección 6 (Vick respondió "Todo está correcto").
- Hacer primero una prueba técnica antes de escribir este documento.

## 6. Diseño

### 6.1 Vista y controles
- Primera persona dentro del salón. Cámara a altura de ojos, con balanceo leve al caminar.
- Celular: joystick virtual en la mitad izquierda (aparece donde se toca), arrastrar en la mitad derecha para mirar, botón Interactuar y mira en el centro. Computadora: WASD, ratón y tecla E.
- Una etiqueta junto a la mira nombra lo que se puede hacer ("Atender a Sofía", "Cobrar", "Estante de productos").
- Opción de calidad baja (sin sombras, resolución normal) para celulares lentos.

### 6.2 Ritmo del día (mi decisión sobre las cifras)
- Un día de juego dura de 6 a 8 minutos reales con el salón abierto. Las cuentas llegan cada 7 días de juego y se tienen 3 días para pagarlas. Todas las cifras se afinan al jugar.

### 6.3 Recorrido de una clienta
1. Llega hecha un desastre: de 1 a 3 problemas visibles en su modelo 3D (cabello enredado o sucio, cara sucia, granitos). Son los mismos que aparecen en el minijuego.
2. Sala de espera: se sienta y espera su turno. Su barra de paciencia baja; si llega a cero se va y cuenta como perdida.
3. Silla de servicio libre: la clienta pasa sola. Limpieza solo de lo que necesita: desenredar, limpieza facial, quitar granitos (minijuegos existentes) y lavar el cabello (minijuego nuevo en el lavabo).
4. Servicio principal, distinto en cada clienta: uñas, depilación, maquillaje, pestañas, tinte o recortar cejas (minijuegos existentes).
5. Probador: el jugador la viste sobre su modelo 3D que gira, según las preferencias que ella muestra. No hay minijuego pintado de ropa. Ella califica el atuendo.
6. Puede recorrer el salón y comprar productos de los estantes.
7. Paga todo junto en la caja; el jugador cobra servicios y productos.

Los minijuegos existentes se reutilizan: `startService(c)` ya recibe una clienta con una lista de servicios. El salón 3D arma esa lista por etapas (limpieza, servicio principal) y retoma cuando cada etapa termina. La calificación, la fama y las monedas siguen saliendo de `scoreService` y `finishService`.

### 6.4 Productos y estantes
- Los estantes sirven para vender y para trabajar: los servicios gastan productos del mismo inventario.
- Si algo se acaba a mitad de un servicio, el jugador se levanta, lo toma del estante y regresa.
- La mercancía se compra desde el celular.

### 6.5 El celular
Secciones: mercancía, muebles y decoración, ropa, locales para rentar, cuentas (luz, agua, renta), fama y empleadas.

### 6.6 Locales
Se empieza en un local pobre y chico. Los locales siguientes dan más espacio y mejor vista y se rentan desde el celular. La decoración se compra y se coloca. Los cinco locales actuales de `DATA.LOCALES` son el punto de partida de los cinco tamaños de salón.

### 6.7 Empleadas
Como en TCG: reponen estantes, hacen servicios y cobran, según el puesto que el jugador les asigne desde el celular. Cada una tiene un nivel distinto en cada tarea (cobrar, acomodar, limpieza y cada servicio). Los servicios automáticos gastan el mismo inventario y su calidad depende del nivel. Sueldo semanal pagado desde el celular.

### 6.8 Que la clienta en 3D sea la misma
- Una sola fuente de verdad: el objeto de persona (`p`) que ya usan los minijuegos (piel, ojos, cabello, maquillaje, uñas, ropa, problemas). El modelo 3D se arma a partir de ese objeto.
- La cara 3D usa una textura hecha con las mismas capas pintadas del minijuego.
- Límite honesto: a distancia de caminata la clienta es reconocible (cabello, piel, maquillaje, atuendo) pero no idéntica píxel por píxel al retrato pintado de cerca.

### 6.9 Cómo se conecta con el código actual (mi decisión)
- El salón 3D reemplaza al hub como pantalla principal. Los minijuegos, `data.js`, el estado `S` y el guardado se conservan.
- El juego sigue sin paso de compilación. El módulo 3D se compila aparte a un solo archivo (por ejemplo `www/js/salon3d.js`, generado con una herramienta del repositorio) y se carga solo al entrar al salón. Su lista va en `sw.js`.
- Las pantallas actuales de tienda y decoración quedan como menú temporal hasta que exista el celular.

## 7. Fases

Cada fase termina en algo que Vick puede jugar en su celular, y se aprueba antes de pasar a la siguiente.

- Fase 0, prueba de arte (mi decisión): una clienta modelada por capas con esqueleto, caminar, sentarse y reposo, dentro de un salón de prueba, comparada con su retrato pintado. Define el proceso de arte, las licencias y el costo real en el celular de Vick. Termina con su visto bueno al look.
  Estado (2026-12-16): terminada. Vick aprobó el look con la clienta generada con IA (ruta B de la tarea 12, ver 8 y 11). Falta la medición de cuadros por segundo en su celular.
- Fase 1, salón y flujo de clientas: local 1 en 3D, nombrar el salón, abrir y cerrar, sala de espera, sillas, mostrador y caja, recorrido completo con los minijuegos existentes, lavar cabello nuevo, probador con vestido 3D y calificación.
- Fase 2, celular, mercancía y estantes: el celular, compra de mercancía, estantes para vender, clientas que compran productos, muebles, decoración y ropa.
- Fase 3, consumibles: los servicios gastan el inventario y se pueden acabar a mitad de servicio.
- Fase 4, cuentas, fama y locales: luz, agua y renta con recargos y cortes, fama y los locales con distinto espacio y vista.
- Fase 5, empleadas.

## 8. Lo que enseñó la prueba técnica

Medido en el celular de Vick con la página de prueba (figuras de relleno, calidad alta, horizontal, lienzo de 1678 por 510): 60 FPS estables con 5 o 6 clientas, de 152 a 204 llamadas de dibujo y de 9.7 a 13.1 mil triángulos. Joystick, mirar, atender, cobrar y tomar productos funcionaron.

Con la carga alta (unas 17 figuras a la vez), Vick midió 60 FPS con 404 a 416 llamadas de dibujo y de 28.8 a 29.9 mil triángulos. Sobre los controles, Vick dijo que el joystick y la sensibilidad de la cámara se sintieron bien.

Sin medir todavía: vertical, y modelos reales con textura y esqueleto (cuestan más que las figuras de relleno). Los 60 FPS pueden ser el tope de su pantalla.

Metas de rendimiento (mi propuesta, por confirmar en la fase 0): como el celular de Vick aguantó más de 400 llamadas con figuras de relleno, la meta de unas 100 ya no es urgente. Lo que importa medir es el costo de los modelos reales, usando piezas unidas por clienta, y conservar el modo de calidad baja.

### Lo que enseñó la prueba de arte (fase 0, 2026-12-15)

Ruta de arte elegida por Vick: **ruta B**. Solo se leen los DATOS de MPFB2 (licencia CC0: malla base, huesos y pesos de Mixamo) y todo el código es propio; no se ejecuta ni se copia código de MPFB2 (GPL-3). Blender corre sin interfaz como módulo de Python (`bpy` 5.0.1), así que el modelado se programa y se repite. Las animaciones `idle`, `walk` y `sit` son claves propias hechas en Blender, no vienen de Mixamo: no arrastran licencia y se pueden cambiar por clips de Mixamo después, porque usan los mismos nombres de hueso. Licencias y fechas de verificación: `tools/salon3d/LICENSES.md`.

Hechos verificados (en pruebas, no en el celular):
- Clienta c1: 11,630 triángulos (la tarea 8 la subió de 9349 a 11,107, el pulido de la tarea 9 la bajó a 10,711 y el estilo de la tarea 10 —cabello con flequillo y volumen, falda plisada— la subió), 52 huesos, 6 materiales, 3 animaciones, 7 mallas; el `.glb` pesa 242,548 bytes con compresión Draco (presupuesto: 12000 triángulos, 65 huesos, 6 materiales, 900,000 bytes).
- Una clienta se dibuja con 7 llamadas de dibujo (cuerpo y cabello tienen dos piezas cada uno), no con una: con 17 clientas son unas 262 con sombras.
- Peso nuevo que el 3D agrega al juego: el visor empaquetado con Three.js pesa 657 KB (168 KB comprimido), el decodificador Draco 192 KB en WebAssembly (63 KB comprimido) más 58 KB de envoltorio, y cada clienta 229 KB. El juego hoy pesa menos de 3 MB al inicio; esto hay que cargarlo solo al entrar al salón 3D, nunca al inicio.
- Cuidado con la multitud: 17 clientas de 11,630 triángulos son unos 198 mil, contra 29.9 mil medidos con figuras de relleno. Para las clientas de fondo hará falta una versión con menos triángulos.
- Cara: se pinta con código en una textura (cejas, ojos, boca) a partir de la persona del juego, y la piel Porcelana a Ébano se ve bien (sin caras negras ni quemadas).
- Pulido (tarea 9): zapatos lisos tipo mocasín, falda que envuelve los muslos de pie y sentada, blusa de cuello con mangas y cuello de borde limpio, cara sin la raya oscura en la sien, pestañas pegadas al párpado y boca neutra. Límites conocidos: al dar un paso el dobladillo del frente de la falda sube unos 10 cm con el muslo, y sentada queda un trozo de piel entre los muslos y una abertura en el costado.
- El visor funciona con y sin WebGL2 (muestra un aviso), con el decodificador Draco en WebAssembly o en JavaScript, y en vertical y horizontal; 22 pruebas en navegador lo verifican (incluidas poses fijas de la caminata, medidas con el reloj detenido).
- Estilo de personaje (tarea 10, a partir de las 4 imágenes de referencia de Vick): cuerpo más esbelto y juvenil con la malla de MPFB2 moldeada por objetivos de datos y escalada a 1.666 m (`blender/body_shape.py`, probado aparte), busto suavizado, cabeza más redonda, cabello largo con flequillo de cortina, raya al centro, volumen lateral, ondas y brillo en anillo, ojos más grandes y brillantes con mapa de rugosidad propio (ojos y labios brillan, piel mate), cejas finas, pecas leves, falda plisada de 16 pliegues con sombreado plano, luz de borde y entorno de estudio suave para el personaje. Límites honestos frente a las referencias: las 3 primeras imágenes son arte pre-renderizado de alto detalle y la 4.ª (captura de juego) es la vara real; con 12,000 triángulos por archivo y 17 clientas en pantalla no caben botas, joyería ni tela acanalada con relieve, y la cara aún tiene la frente alta y la mandíbula ancha.
- Calidad pintada (tarea 11, ruta A, por el pedido de Vick de llegar al nivel de un modelo de Tripo con 4.8 millones de caras): la cara gana relieve pintado (`bumpMap`: labios, párpados, fosas nasales, cejas), sombreado de contorno y viñeta, sombra de ojos, estrías en el iris, labios más llenos con punto de brillo, cabeza más angosta y una gargantilla (48 triángulos, mismo material que los zapatos); el cabello gana mechas, rendijas entre mechones y miles de hebras finas. El detalle sale de la textura, no de triángulos. Ruta B (si la A no alcanza): clientas generadas con Tripo y reducidas a unos 10,000 triángulos con la retopología de Tripo (500 a 20,000 triángulos), con rig automático; cada clienta quedaría con su aspecto fijo y haría falta un plan de pago para uso comercial (el plan gratis es solo para probar) y arte de entrada propio.
- Los cuadros por segundo medidos aquí no valen (el entorno dibuja por software): la cifra real sale del celular de Vick.

Lo que se ve, a ojo, en el tablero de comparación con el retrato pintado (honesto):
- Primera versión: el 3D quedaba por debajo del retrato pintado (maniquí, rasgos pintados planos, ojos de unos 18 px, borde de blusas y flequillo dentados, parche de piel en una sien). Vick pidió mejorar cara y cabello.
- Segunda versión (2026-12-15, tarea 8): la cara usa toda su textura (antes solo una cuarta parte), con ojos grandes, labios, nariz y cejas pintados; el cabello es una pieza propia con raya y flequillo (`hair_long`/`hair_short`, UV propio, textura de hebras con recorte alfa); la blusa de tirantes se corta con planos y ya no sale dentada. Siguen pendientes: blusa de cuello y mangas con borde dentado, puntas del cabello irregulares, zapatos como bultos oscuros y falda amontonada al sentarse.
- Los zapatos son bultos oscuros; sentada, la falda se amontona y las manos flotan.
- Proporciones, caminar y sentarse sí se ven bien.

- Ruta B, clienta generada con IA (tarea 12, 2026-12-16, **aprobada por Vick**): a partir de su imagen se generó el cuerpo completo (Gemini), se convirtió en malla con textura (TRELLIS, MIT) y se rigeó con un esqueleto de Mixamo reducido a 22 huesos y pesos propios; caminar, sentarse y reposo son las mismas claves de la ruta A. La cara y el collar con su dije salen de un primer plano nítido proyectado de frente sobre la cabeza (un objeto aparte, `face_overlay`, unos 570 triángulos, con transparencia en los bordes). Medido en pruebas: `c1_trellis.glb` pesa 338,172 bytes, 11,017 triángulos, 22 huesos, 2 materiales y 3 animaciones, dentro del presupuesto. Hecha con TRELLIS sin `metallicFactor`, la clienta salía gris: se fijó mate. Límites honestos: cada clienta es un solo look (no hay piel, cabello ni blusa intercambiables), las manos tienen poco detalle, las piernas son cortas (sentada, los pies flotan unos 4 a 5 cm) y 17 clientas distintas son unos 187 mil triángulos y 34 llamadas de dibujo por cuerpo y cara. Una clienta nueva no es un paso mecánico: tras la imagen de cuerpo completo (Gemini) y la malla de TRELLIS hay que repetir la medición a mano de las articulaciones (`blender/trellis_joints.py`), las zonas de pesos (`blender/trellis_weights.py`) y los puntos y el óvalo de la cara (`blender/trellis_face.py`), que hoy son los de la clienta 1, medidos a mano en su malla, y revisar a ojo reposo, caminar y sentarse; los pasos y comandos están en `tools/salon3d/README.md`.

Medición pendiente en el celular de Vick (la hace él con el enlace del visor, junto con la versión mejorada de cara y cabello): FPS, llamadas de dibujo y triángulos con 1, 6 y 17 clientas, calidad alta y baja, vertical y horizontal.

## 9. Riesgos

- Que el 3D se vea distinto del retrato pintado. **Confirmado en parte:** hoy queda claramente por debajo del retrato (ver 8). Depende del veredicto de Vick; opciones si no pasa: más pintura en la textura de la cara, cabello y ropa modelados aparte, o cambiar de enfoque antes de la fase 1.
- Rendimiento con modelos reales en celulares de gama media. Falta la medición en el celular de Vick (ver 8); el riesgo principal son los 10,711 triángulos por clienta en multitudes.
- Arte: cuerpos, ropa y muebles son mucho trabajo. **Resuelto para el cuerpo:** Blender corre sin interfaz y los datos de MPFB2 (CC0) bastan, sin usar su código (ruta B). Sigue abierto el mismo trabajo para ropa, muebles y mercancía.
- Variedad: hoy solo hay tres diseños de clienta pintada (c1 a c3) y una generada con IA. Un salón con mucha gente necesita más; con la ruta B cada clienta nueva son dos imágenes de Gemini (cuerpo completo y primer plano), una pasada por TRELLIS en Hugging Face (cuenta gratis de Vick, con cola y límites de GPU), la medición a mano de articulaciones, pesos y puntos de la cara sobre su malla (trabajo mío) y el rig; crearlas requiere que Vick lo pida y que inicie sesión él mismo en cada servicio.
- Calidad de lo generado: TRELLIS entrega manos, piernas y textura de baja resolución; hay que revisar cada clienta (manos, proporciones, costuras) y la cara depende de que el primer plano coincida con la malla.
- Licencias de modelos, animaciones y herramientas de IA. **Verificadas para lo usado en la fase 0** (`tools/salon3d/LICENSES.md`); Mixamo y las herramientas de IA se revisan de nuevo antes de usarlos.
- Peso de la descarga del salón 3D. Medido: unos 0.9 MB de motor más 229 KB por clienta distinta (ver 8); se carga solo al entrar al salón.
- Que sea demasiado grande: por eso las fases.

## 10. Para quien construya

- Precios, balance de dinero, número de clientas por día, valores de recargo y de sueldos: se afinan jugando.
- Catálogo de muebles, ropa nueva (pantalones, faldas, shorts, blusas, playeras, zapatillas, tenis, collares, anillos, pulseras) y mercancía: lo define cada fase con Vick.
- Distribución de cada local: se decide en la fase 4.
- Pruebas: ampliar el arnés de `tools/qa/qa.py` con una prueba del recorrido completo en el salón 3D y una de rendimiento medida (llamadas de dibujo y FPS) por fase.

## 11. Preguntas abiertas para Vick

1. Los controles en tu celular: respondida, se sintieron bien.
2. Permiso para crear clientas nuevas (la fase 1 con tres sería muy repetitiva).
3. Aceptar que la fase 0 va antes de construir el salón completo: aprobado por Vick el 2026-12-15, junto con este documento.
4. Veredicto sobre el look del 3D de la fase 0: primero **no todavía** (2026-12-15): Vick pidió mejorar cara y cabello y luego algo como Tripo (la ruta A pintada no lo convenció). **Aprobado el 2026-12-16** con la clienta generada con IA de la tarea 12 (ruta B): "sí me convence". Las mediciones en su celular de cuadros por segundo con 1, 6 y 17 clientas, calidad alta y baja, vertical y horizontal, siguen pendientes y se piden con el visor actualizado (chip "Modelo: B hecha con IA").
