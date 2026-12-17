# Salon 3D: herramientas de la fase 0 (prueba de arte)

Todo esto es herramienta de desarrollo. Nada de esta carpeta se carga en el juego: el juego solo recibe los `.glb`
terminados (y solo cuando la fase 0 se apruebe). El juego pesa menos de 3 MB al inicio y eso no se toca aqui.

## Presupuesto de un personaje (`budget.py`)

Maximo por `.glb`: 12000 triangulos, 65 huesos, 6 materiales, 900000 bytes.

    python3 budget.py assets/c1.glb        # imprime el informe en JSON; sale con 1 si se pasa
    python3 -m pytest test_budget.py test_assets.py -q

`budget.py` solo lee el trozo JSON del GLB, asi que funciona aunque la malla este comprimida con Draco.

## Cuerpo base (`blender/build_character.py`)

Construye `assets/c1.glb` (esqueleto de Mixamo + cuerpo con piel) y `assets/c1.face_uv.json` (donde pintar la cara).

Entorno (una vez):

    uv venv --python 3.11 /home/claude/work/blender/venv
    /home/claude/work/blender/venv/bin/pip install bpy==5.0.1

Datos de origen: los archivos de DATOS de MPFB2 (MakeHuman Community, licencia CC0), clonados en
`/home/claude/work/blender/mpfb2` (o la ruta de `--mpfb-data` / variable `MPFB2_DATA`). Se usan solo estos tres:
`3dobjs/base.obj`, `rigs/standard/rig.mixamo.json`, `rigs/standard/weights.mixamo.json`.

**Ruta B (decidida con Vick):** no se ejecuta ni se copia codigo de MPFB2 (es GPL-3). El script es propio y solo lee
esos archivos de datos. Ningun archivo de este repositorio deriva del codigo de MPFB2.

    /home/claude/work/blender/venv/bin/python blender/build_character.py --until body --out assets/c1.glb

Opciones: `--until body|layers|anim` (cada etapa incluye las anteriores), `--body-tris 6000`, `--mpfb-data RUTA`.

La version completa de `assets/c1.glb` se genera con `--until anim`.

### Como se arma

- La malla base de MakeHuman es una mujer joven promedio; se usa tal cual, sin objetivos macro (el objetivo
  `universal-female-young-averagemuscle-averageweight` esta vacio). Coordenadas de MakeHuman: y arriba, z al frente,
  decimetros. Se pasan a Blender con `(x*0.1, -z*0.1, y*0.1 + suelo)` para que los pies queden en z = 0; al exportar,
  el personaje mira a +Z.
- Los 52 huesos `mixamorig:*` salen del JSON del rig. Cabeza y cola de cada hueso se recalculan con su estrategia
  (`MEAN` de vertices o `CUBE` = centro de un cubo `joint-*`), porque las posiciones por defecto del JSON son para otro
  cuerpo.
- Los pesos de piel salen de `weights.mixamo.json`.
- Los globos oculares de MakeHuman quedan detras de la piel (la malla tiene los parpados cerrados), asi que no se
  exportan: los ojos se pintan sobre la piel con la textura de la cara.
- Reduccion de triangulos: **uniforme** (Decimate sin grupo de vertices), 26756 -> 6000. Probar a proteger la cabeza
  con un grupo de vertices hacia que la reduccion se concentrara en el resto del cuerpo (se quedaba en 18 mil) o que
  destruyera el cuerpo si se invertia el grupo. La cabeza tiene mas de la mitad de la geometria; si el cuerpo o las
  manos se ven toscos en el tablero de la tarea 7, se sube `--body-tris` (hasta 12000, el presupuesto).
- Sombreado suave (si no, el exportador duplica vertices por cara: 205 KB en vez de 66 KB).
- Materiales: `skin` (indice 0) y `face` (indice 1, las caras que estan a la altura de la cabeza o mas arriba); en la
  tarea 3 se agregan `hair`, `top`, `bottom`, `shoes` (total 6, el tope).
- Exportacion glTF binaria con compresion Draco nivel 6. El exportador avisa de "mas de 4 influencias por vertice" y
  conserva las 4 mayores; es lo esperado.

### `assets/c1.face_uv.json`

Donde pintar la cara en la textura del material `face`. Las coordenadas estan en convencion glTF (v hacia abajo):

- `eye_l`, `eye_r`, `brow_l`, `brow_r`, `mouth`: centros `[u, v]`. Los ojos caen sobre la abertura del parpado; las
  cejas y la boca salen de distancias fijas respecto a la linea de los ojos (cejas 0.2 dm arriba, boca 0.65 dm abajo).
- La UV de la cara de la malla base esta **girada 90 grados** y no es cuadrada: arriba-abajo de la cara es el eje `u`
  (crece hacia abajo) y de lado a lado es el eje `v`. Por eso se agregan tres claves extra:
  `up` (vector unitario en UV de la boca hacia la frente), `uv_per_dm_up` y `uv_per_dm_side` (cuanta UV recorre un
  decimetro hacia arriba y hacia el lado). Quien pinte la cara (tarea 6) debe dibujar los rasgos rotados con `up` y
  con esas escalas.
- Las posiciones de cejas y boca son estimaciones; se revisan a ojo en las tareas 6 y 7.

### Capas (`--until layers`)

Seis mallas con peso a los mismos huesos y su propio material de color liso: `hair_long`, `hair_short`, `top_tirantes`,
`top_cuello`, `bottom_falda`, `shoes` (materiales `hair`, `top`, `bottom`, `shoes`; con `skin` y `face` suman 6).

- Zapatos, blusas y casquete del cabello se recortan del cuerpo ya reducido, se inflan unos milimetros sobre la normal y
  heredan sus pesos. Las caras se eligen por el hueso dominante de sus vertices y por altura.
- La falda y las cortinas del cabello (largo hasta media espalda, corto hasta la barbilla) son superficies de anillos
  elipticos con pesos por altura. En la falda solo la mitad de adelante sigue a los muslos (para que se levante al
  sentarse); la de atras cuelga de la cadera.
- Limite conocido: la malla del cuerpo es gruesa, asi que los bordes de las blusas salen algo dentados; en la fase 1 la
  ropa se modela aparte.

### Animaciones (`--until anim`)

Ruta de respaldo del plan (sin Mixamo): tres acciones con claves hechas en Blender, `idle` (3 s, respiracion), `walk`
(1 s, dos pasos, en su lugar) y `sit` (3 s, sentada de cara adelante), todas en bucle a 30 fps. Los giros se definen en
los ejes del esqueleto en reposo y se convierten al eje local de cada hueso, de modo que no dependen del roll de los huesos.
Los tres clips tienen clave en los mismos huesos. `sit` baja la cadera 0.38 m: el origen del personaje debe quedar a la
altura del suelo y la silla se coloca con el asiento a 0.45 m, centrado en la cadera. Mas detalles y licencias: `LICENSES.md`.

## Visor, pruebas y tablero (tareas 5 a 7)

Todo corre desde `tools/salon3d`. Dependencias (una vez): `npm install` (Three.js 0.187.0 y esbuild 0.28.2).

    python3 -m pytest -q                 # presupuesto, activos y ruta B (esqueleto, pesos y cara de la clienta de IA)
    (cd viewer/src && node --test)       # de la persona del juego a las capas 3D
    node build.mjs                       # empaqueta el visor en dist/ (carpeta ignorada por git)
    python3 qa_viewer.py                 # pruebas en Chrome real con WebGL por software (tarda cerca de un minuto)

- `viewer/src/person_layers.js`: `personToLayers(p, art)` decide que capas y colores usa una persona del juego.
- `viewer/src/face_paint.js`: pinta cejas, ojos y boca de la persona en la textura de la cara.
- `viewer/src/main.js`: escena, camara, animaciones, clones (`clones(n)` = clientas en total) y el contador de FPS, llamadas
  de dibujo y triangulos. La pagina expone `window.__salon3d` para las pruebas.
- Respaldos de carga: si el servidor no entrega el decodificador WebAssembly de Draco se usa el de JavaScript; si no
  sirve `.glb`, se lee `c1.glb.txt` (base64, lo genera `build.mjs`).
- Los cuadros por segundo que dan estas pruebas **no valen** (Chrome dibuja por software en este entorno): el numero real
  sale del celular.

### Tablero de comparacion (`board/make_board.py`)

    python3 board/make_board.py          # escribe board/tablero.png (ignorado por git)

Pone el retrato pintado de la clienta junto al 3D (reposo, caminando, sentada, pieles Porcelana y Ebano) y, abajo,
la cara pintada contra las caras 3D de cerca. Es la base para el visto bueno del look.

## Ruta B: clienta generada con IA (tarea 12, aprobada por Vick el 2026-12-16)

`assets/c1_trellis.glb`: 11714 triangulos, unos 355 KB, 22 huesos `mixamorig:*`, 6 materiales (`Material_0` del cuerpo, `head` de la
cara y el cuello, `choker` del collar con su dije, y `top`, `bottom` y `shoes` de la ropa) y tres animaciones propias (`idle`, `walk`, `sit`, de `blender/trellis_anim.py`). En el visor se ve con `?model=trellis` o con el chip "B: hecha con IA"; `build.mjs`
tambien la copia como `c1_trellis.glb.txt` (base64) para hospedajes que no sirven `.glb`.

### Como se hizo (clienta 1)

1. Imagen de cuerpo completo con Gemini a partir de la imagen de Vick (Vick inicia sesion; yo no escribo contrasenas).
2. Malla con textura de 2048 px en el Space de TRELLIS de Hugging Face (modelo MIT, cuenta gratis de Vick). La salida cruda queda en
   `assets/source/clienta1_trellis_source.glb`.
3. Primer plano de la cara, tambien con Gemini: `assets/source/clienta1_face_closeup.jpg`. Los puntos `eye_r`, `eye_l`, `mouth` y `chin`
   (en pixeles) van en `clienta1_face_landmarks.json` junto con el recorte (`box`) y la ganancia de color por canal (`gain`).
4. `python3 blender/face_prepare.py assets/source/clienta1_face_landmarks.json assets/source/clienta1_face_ready.jpg` (python del
   sistema; usa Pillow y numpy) recorta, iguala el tono de piel y escribe `clienta1_face_ready.landmarks.json` (u, v de 0 a 1).
5. Desde `tools/salon3d`, con el Python de Blender:

       /home/claude/work/blender/venv/bin/python blender/rig_trellis.py -- --src assets/source/clienta1_trellis_source.glb \
         --out assets/c1_trellis.glb --face assets/source/clienta1_face_ready.jpg \
         --face-landmarks assets/source/clienta1_face_ready.landmarks.json --choker-z 0.845 [--preview /tmp/pose]

   `--preview` guarda capturas de reposo, caminar y sentarse (de frente y de lado) para revisarlas a ojo. `--choker-z` es la altura
   del collar de la foto (modelo normalizado): la limpia de la foto (`trellis_head.remove_choker`) y arma el collar de cuero y el dije
   de media luna en 3D alrededor del cuello medido en la malla; sin esa opcion la clienta no lleva collar.

   La cara no es una capa encima: `trellis_head.bake_head_texture` mezcla, texel por texel, la foto nitida con el color que la
   textura del cuerpo tiene en ese mismo punto de la piel (con el alfa de `trellis_face.overlay_alpha`) y la hornea en `head`
   (512 x 1024). Esos triangulos cambian de material y de UV pero siguen siendo la misma malla; ya no hay borde ni llamada de dibujo
   extra por una capa transparente (el collar es un objeto aparte, una llamada mas por clienta).

   **La ropa es de ella, no de su piel** (`blender/trellis_clothes.py`): TRELLIS entrega la clienta como una sola superficie con la
   blusa, el pantalon y los tenis pintados en la piel. `classify` reparte cada triangulo en cuerpo, blusa, pantalon o tenis por el color
   de la textura, el miembro al que pertenece y la altura, y limpia islas y bordes por votacion de vecinos. Cada prenda sale como un
   objeto aparte (`top`, `bottom`, `shoes`; mismo esqueleto, misma imagen de atlas, un material cada una) suavizada con Taubin y
   desplazada hacia afuera por la normal (`THICKNESS`: 3.0, 1.6 y 2.2 mm), asi la blusa cuelga sobre la cintura con su sombra y el
   pantalon y los tenis tienen borde. Debajo queda un cuerpo base de piel (`inner_body`: la superficie de las prendas hundida
   `INNER_DEPTH` y simplificada a unos 870 triangulos, con el color de la piel del brazo) para que no se vea hueco al cambiar o quitar
   una prenda. `repair_dark` arregla los triangulos que caen en huecos casi negros del atlas (sin eso salian manchas grises).
   Las prendas nuevas seran caparazones sobre este mismo cuerpo con su propia textura pintada.

Dependencias: `scipy` en el entorno de Blender (`uv pip install --python /home/claude/work/blender/venv/bin/python scipy`; `bpy` ya trae
numpy) y numpy, scipy y Pillow en el `python3` del sistema para las pruebas y `face_prepare.py`.

### Lo que esta medido a mano para la clienta 1 (se vuelve a medir en cada clienta nueva)

`rig_trellis.py` no es una tuberia automatica: el esqueleto, los pesos y la cara usan numeros medidos a mano en la malla de
esa clienta (en el modelo normalizado: alto = 1, z = fraccion del alto, el frente mira a -y). Una clienta nueva con otra figura o
postura necesita medirlos otra vez, con vistas ortograficas de frente y de lado y con `--preview`:

- `blender/trellis_joints.py`: cabeza, cola y padre de cada uno de los 22 huesos.
- `blender/trellis_weights.py`: las semillas de cada miembro (capsulas por brazo y pierna, la linea `x = 0.113` donde la mano casi toca
  la cadera, la zona del torso) y las alturas de las articulaciones donde se reparte el peso; tambien la zona de los triangulos que
  se cortan entre la mano y la cadera (`arm_body_bridges`).
- `blender/trellis_face.py`: `MESH_LANDMARKS` (donde caen en la malla los ojos, la boca y la barbilla), `FACE_OVAL` y `NECK_BAND`
  (el ovalo de la cara y la banda del cuello, con bordes suaves: de ahi sale el alfa de la mezcla).
- `blender/trellis_head.py`: la zona de la foto donde estan el collar y el dije (`remove_choker`, en fracciones de la foto) y las medidas
  del collar y del dije (alto de la correa, grosor, ancho y forma de la media luna). El circulo del cuello se mide solo en la malla.
- `blender/trellis_clothes.py`: las alturas de cada prenda (`TOP_MIN_Z`, `PANTS_MAX_Z`, `PANTS_MIN_Z`, `SHOES_MAX_Z`), las reglas de color
  de la blusa y el pantalon, el grosor (`THICKNESS`) y los umbrales de las manchas del atlas (`DARK_RATIO`, `SOLE_Z`).
- `blender/trellis_anim.py`: los angulos de reposo, caminar y sentada (probados contra la malla: brazos sin atravesar el cuerpo,
  pies en el piso), `SIT_HIPS_Z` (altura de la cadera sentada) y `TARGET_H` (alto final, 1.666 m como la ruta A).

Las pruebas de `test_trellis_rig.py`, `test_trellis_face.py`, `test_trellis_head.py` y `test_trellis_anim.py` fijan esos numeros de la clienta 1; una clienta
nueva lleva sus propias pruebas. La clienta 1 pesa unos 355 KB y tiene 11.7 mil triangulos (de las demas se espera algo parecido, sin medir); el collar
y cada prenda agregan una llamada de dibujo por clienta (cuatro mas).

### Limites conocidos

Un solo aspecto por clienta (no hay piel, cabello ni blusa intercambiables), manos con poco detalle y oscuras (una sola textura),
piernas cortas (sentada, los pies flotan unos 4 a 5 cm) y cara ilustrada junto a un cuerpo de estilo mas suave. Los cuadros por
segundo con 6 y 17 clientas distintas faltan medirlos en el celular de Vick.
