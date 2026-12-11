'use strict';
/* Ceci's Fashion - catalogos y balance */
const DATA = (() => {
  const CODE = '250121', CODE_COINS = 5000, START_COINS = 300, DAILY = 150;

  const LOCALES = [
    { id: 1, n: 'Cuartito de barrio', fame: 0, price: 0, mult: 1, svc: ['skincare', 'imperf', 'brows', 'wax', 'makeup', 'nails'], d: 'Un cuartito con un espejo y muchas ganas. Aquí empieza todo.' },
    { id: 2, n: 'Local Coqueto', fame: 25, price: 1500, mult: 1.3, svc: ['lashes', 'outfit'], d: 'Ventana con cortinas, lambrín blanco y espacio para pestañas y vestuario.' },
    { id: 3, n: 'Boutique Glam', fame: 80, price: 6000, mult: 1.7, svc: ['hair'], d: 'Ventanal en arco y estación de color: tintes, extensiones y peinados.' },
    { id: 4, n: 'Salón Deluxe', fame: 200, price: 18000, mult: 2.2, svc: [], vip: true, d: 'Columnas, cortinas de terciopelo y clientas VIP que dejan grandes propinas.' },
    { id: 5, n: 'Fashion Palace', fame: 450, price: 50000, mult: 3, svc: [], vip: true, star: true, d: 'Vista nocturna a la ciudad, molduras doradas y celebridades en la agenda.' }
  ];

  const SERVICES = {
    skincare: { n: 'Facial', long: 'Limpieza y mascarilla', icon: 'drop', base: 60, kit: 'skincare' },
    imperf: { n: 'Imperfecciones', long: 'Granitos, puntos negros y verrugas', icon: 'sparkle', base: 55, kit: 'skincare' },
    brows: { n: 'Cejas', long: 'Depilado y perfilado', icon: 'brow', base: 45, kit: 'brows' },
    wax: { n: 'Depilación', long: 'Cera tibia, banda y jalón', icon: 'wax', base: 65, kit: 'wax' },
    lashes: { n: 'Pestañas', long: 'Extensiones de pestañas', icon: 'lash', base: 65, kit: 'lashes' },
    makeup: { n: 'Maquillaje', long: 'Base, sombras, rubor y labial', icon: 'lips', base: 80, kit: 'makeup' },
    hair: { n: 'Cabello', long: 'Desenredado, tinte y peinado', icon: 'hair', base: 110, kit: 'hair' },
    nails: { n: 'Uñas', long: 'Forma, color y decoración', icon: 'nail', base: 70, kit: 'nails' },
    outfit: { n: 'Vestuario', long: 'Ropa y accesorios', icon: 'hanger', base: 70, kit: null }
  };
  const ORDER = ['skincare', 'imperf', 'brows', 'wax', 'lashes', 'makeup', 'hair', 'nails', 'outfit'];

  const KITS = {
    skincare: { n: 'Kit facial', d: ['Mascarillas de arcilla y carbón', 'Pepino y oro 24k, propinas +30%', 'Colágeno y perlas, propinas +70%'], price: [0, 900, 3500] },
    makeup: { n: 'Paleta de maquillaje', d: ['6 sombras y 6 labiales básicos', 'Tonos de temporada, contorno e iluminador', 'Glitter, metálicos y labiales de colección'], price: [0, 1200, 4500] },
    nails: { n: 'Kit de uñas', d: ['Forma redonda y cuadrada, 8 esmaltes', 'Almendra, uñas medianas, glitter y corazones', 'Stiletto, coffin, gemas, cromo y flores'], price: [0, 1000, 4000] },
    brows: { n: 'Kit de cejas', d: ['Pinzas y lápiz básico', 'Formas gruesa y fina, tonos caoba y gris', 'Laminado de cejas'], price: [0, 700, 2500] },
    wax: { n: 'Kit de cera', d: ['Cera de miel y aguacate, gel de aloe', 'Cera rosa y azul, aceite calmante', 'Cera de oro y de perla con destellos'], price: [0, 800, 3200] },
    lashes: { n: 'Kit de pestañas', d: ['Natural y clásicas', 'Volumen, cat eye y muñeca', 'Mega volumen, de color y con brillos'], price: [0, 1100, 4200] },
    hair: { n: 'Estación de color', d: ['Tonos naturales, largo medio, 4 peinados', 'Cobrizo, cereza, platino, plata, bob y trenza; largo', 'Fantasía, ombré, rizos y extra largo'], price: [0, 1800, 6000] }
  };
  const KIT_MULT = [1, 1.3, 1.7];

  const WAX_TYPES = [
    { id: 'miel', n: 'Miel', c: '#f0b84a', t: 1 }, { id: 'aguacate', n: 'Aguacate', c: '#9fd08a', t: 1 },
    { id: 'rosa', n: 'Rosa', c: '#f3a3bf', t: 2 }, { id: 'azul', n: 'Azul', c: '#8cc5ea', t: 2 },
    { id: 'oro', n: 'Oro', c: '#e6bf55', t: 3, shim: 1 }, { id: 'perla', n: 'Perla', c: '#efe6f4', t: 3, shim: 1 }
  ];
  // zonas de depilación: puntos de la cara donde se pone la cera (r = radio de trabajo, rx/ry = donde crecen los vellos, a = dirección, sw/rot = banda)
  const WAX_ZONES = {
    lip: { n: 'Bigote', spots: [[184, 310], [216, 310]], r: 17, rx: 14, ry: 6, a: 90, sw: 17, rot: 90 },
    side: { n: 'Patillas', spots: [[112, 286], [288, 286]], r: 19, rx: 10, ry: 15, a: 90, sw: 17, rot: 0 },
    brow: { n: 'Entrecejo', spots: [[200, 207]], r: 16, rx: 9, ry: 8, a: -90, sw: 15, rot: 0 },
    chin: { n: 'Mentón', spots: [[200, 368]], r: 23, rx: 17, ry: 11, a: 90, sw: 20, rot: 90 }
  };

  const MASKS = [
    { id: 'arcilla', n: 'Arcilla rosa', c: '#e9a9bb', t: 1 }, { id: 'carbon', n: 'Carbón', c: '#3d383a', t: 1 },
    { id: 'pepino', n: 'Pepino', c: '#a9d48a', t: 2 }, { id: 'oro', n: 'Oro 24k', c: '#e2b85a', t: 2, shim: 1 },
    { id: 'colageno', n: 'Colágeno', c: '#f4eef6', t: 3, shim: 1 }, { id: 'perla', n: 'Perlas', c: '#e9e1f2', t: 3, shim: 1 }
  ];
  const SHADOWS = [
    { id: 'nude', n: 'Nude', c: '#c9a28a', fam: 'nude', t: 1 }, { id: 'cafe', n: 'Café', c: '#8a5a44', fam: 'café', t: 1 }, { id: 'rosa', n: 'Rosa', c: '#e39bb0', fam: 'rosa', t: 1 },
    { id: 'dorado', n: 'Dorado', c: '#d4af6a', fam: 'dorado', t: 1 }, { id: 'humo', n: 'Ahumado', c: '#4a4045', fam: 'ahumado', t: 1 }, { id: 'durazno', n: 'Durazno', c: '#f0a98a', fam: 'durazno', t: 1 },
    { id: 'morado', n: 'Morado', c: '#8e5bb0', fam: 'morado', t: 2 }, { id: 'azul', n: 'Azul', c: '#4f74c4', fam: 'azul', t: 2 }, { id: 'esmeralda', n: 'Esmeralda', c: '#2f8a6a', fam: 'verde', t: 2 },
    { id: 'vino', n: 'Vino', c: '#7a2a3e', fam: 'vino', t: 2 }, { id: 'plata', n: 'Plata', c: '#c8c8d4', fam: 'plateado', t: 2 }, { id: 'coral', n: 'Coral', c: '#ee7f6a', fam: 'coral', t: 2 },
    { id: 'gOro', n: 'Glitter oro', c: '#e0b85a', fam: 'dorado', t: 3, glitter: 1 }, { id: 'gRosa', n: 'Glitter rosa', c: '#f08fb4', fam: 'rosa', t: 3, glitter: 1 }, { id: 'bronce', n: 'Bronce metálico', c: '#a8683a', fam: 'bronce', t: 3, glitter: 1 }, { id: 'lilaH', n: 'Lila holográfico', c: '#b9a3ec', fam: 'morado', t: 3, glitter: 1 }
  ];
  const LIPSTICKS = [
    { id: 'nude', n: 'Nude', c: '#c98a7a', fam: 'nude', t: 1 }, { id: 'rosa', n: 'Rosa', c: '#e0788f', fam: 'rosa', t: 1 }, { id: 'rojo', n: 'Rojo', c: '#c41e3a', fam: 'rojo', t: 1 },
    { id: 'coral', n: 'Coral', c: '#ef6f5e', fam: 'coral', t: 1 }, { id: 'vino', n: 'Vino', c: '#7c1f35', fam: 'vino', t: 1 }, { id: 'durazno', n: 'Durazno', c: '#f29b84', fam: 'durazno', t: 1 },
    { id: 'fucsia', n: 'Fucsia', c: '#d6337a', fam: 'fucsia', t: 2 }, { id: 'ciruela', n: 'Ciruela', c: '#7b3b7a', fam: 'morado', t: 2 }, { id: 'chocolate', n: 'Chocolate', c: '#8b4a3a', fam: 'café', t: 2 },
    { id: 'rojoMate', n: 'Rojo mate', c: '#a51b2e', fam: 'rojo', t: 2 }, { id: 'brillo', n: 'Gloss transparente', c: '#f0b9b4', fam: 'gloss', t: 2, sheer: 1 },
    { id: 'negro', n: 'Negro gótico', c: '#2b1b22', fam: 'negro', t: 3 }, { id: 'electrico', n: 'Azul eléctrico', c: '#2f5fd0', fam: 'azul', t: 3 }, { id: 'oroL', n: 'Oro líquido', c: '#d9a948', fam: 'dorado', t: 3, metal: 1 }, { id: 'holo', n: 'Holográfico', c: '#d7b8ef', fam: 'morado', t: 3, metal: 1 }
  ];
  const BLUSHES = [
    { id: 'rosa', n: 'Rosa', c: '#ef8ea4', t: 1 }, { id: 'durazno', n: 'Durazno', c: '#f4a17f', t: 1 }, { id: 'coral', n: 'Coral', c: '#ee7a66', t: 1 },
    { id: 'malva', n: 'Malva', c: '#c97aa0', t: 2 }, { id: 'bronce', n: 'Bronceado', c: '#b9764e', t: 2 }, { id: 'baya', n: 'Baya', c: '#b23a5e', t: 3 }
  ];
  const LINERS = [
    { id: 'none', n: 'Sin delineado', t: 1 }, { id: 'fino', n: 'Fino', t: 1 }, { id: 'gato', n: 'Cat eye', t: 1 }, { id: 'grueso', n: 'Grueso', t: 2 }, { id: 'grafico', n: 'Gráfico', t: 3 }
  ];
  const LASHES = [
    { id: 'natural', n: 'Natural', t: 1 }, { id: 'clasicas', n: 'Clásicas', t: 1 }, { id: 'volumen', n: 'Volumen', t: 2 }, { id: 'cateye', n: 'Cat eye', t: 2 }, { id: 'muneca', n: 'Muñeca', t: 2 },
    { id: 'mega', n: 'Mega volumen', t: 3 }, { id: 'color', n: 'Rosa', t: 3 }, { id: 'azul', n: 'Azul', t: 3 }, { id: 'brillos', n: 'Con brillos', t: 3 }
  ];
  const BROW_SHAPES = [
    { id: 'natural', n: 'Natural', t: 1 }, { id: 'arqueada', n: 'Arqueada', t: 1 }, { id: 'recta', n: 'Recta', t: 1 }, { id: 'gruesa', n: 'Gruesa', t: 2 }, { id: 'fina', n: 'Fina', t: 2 }, { id: 'laminada', n: 'Laminada', t: 3 }
  ];
  const BROW_COLORS = [{ id: 'rubio', t: 1 }, { id: 'castano', t: 1 }, { id: 'oscuro', t: 1 }, { id: 'negro', t: 1 }, { id: 'caoba', t: 2 }, { id: 'gris', t: 2 }];
  const HAIR_COLORS = [
    { id: 'negro', t: 1 }, { id: 'castOsc', t: 1 }, { id: 'castano', t: 1 }, { id: 'caramelo', t: 1 }, { id: 'rubio', t: 1 },
    { id: 'pelirrojo', t: 2 }, { id: 'cereza', t: 2 }, { id: 'platino', t: 2 }, { id: 'plata', t: 2 },
    { id: 'rosa', t: 3 }, { id: 'lila', t: 3 }, { id: 'azul', t: 3 }, { id: 'menta', t: 3 }
  ];
  const HAIR_STYLES = [
    { id: 'liso', n: 'Liso', t: 1 }, { id: 'ondas', n: 'Ondas', t: 1 }, { id: 'chongo', n: 'Chongo alto', t: 1 }, { id: 'coleta', n: 'Coleta', t: 1 },
    { id: 'bob', n: 'Bob', t: 2 }, { id: 'trenza', n: 'Trenza lateral', t: 2 }, { id: 'rizos', n: 'Rizos', t: 3 }
  ];
  const HAIR_LENS = [{ id: 0, n: 'Corto', t: 1 }, { id: 1, n: 'Medio', t: 1 }, { id: 2, n: 'Largo', t: 2 }, { id: 3, n: 'Extra largo', t: 3 }];
  const NAIL_SHAPES = [{ id: 'redonda', n: 'Redonda', t: 1 }, { id: 'cuadrada', n: 'Cuadrada', t: 1 }, { id: 'almendra', n: 'Almendra', t: 2 }, { id: 'coffin', n: 'Coffin', t: 3 }, { id: 'stiletto', n: 'Stiletto', t: 3 }];
  const NAIL_LENS = [{ id: 0, n: 'Cortas', t: 1 }, { id: 1, n: 'Medianas', t: 2 }, { id: 2, n: 'Largas', t: 3 }];
  const NAIL_COLORS = [
    { id: 'rojo', c: '#c8102e', fam: 'rojo', t: 1 }, { id: 'rosa', c: '#f08fb0', fam: 'rosa', t: 1 }, { id: 'nude', c: '#e3b9a8', fam: 'nude', t: 1 }, { id: 'coral', c: '#f27a5e', fam: 'coral', t: 1 },
    { id: 'blanco', c: '#f8f6f2', fam: 'blanco', t: 1 }, { id: 'negro', c: '#1d1a1c', fam: 'negro', t: 1 }, { id: 'vino', c: '#6e1a33', fam: 'vino', t: 1 }, { id: 'lila', c: '#b89be0', fam: 'lila', t: 1 },
    { id: 'azul', c: '#3d6cc9', fam: 'azul', t: 2 }, { id: 'verde', c: '#3f9a76', fam: 'verde', t: 2 }, { id: 'dorado', c: '#d6ae55', fam: 'dorado', t: 2 }, { id: 'fucsia', c: '#e0358a', fam: 'fucsia', t: 2 },
    { id: 'durazno', c: '#f6b089', fam: 'durazno', t: 2 }, { id: 'plata', c: '#c9cdd6', fam: 'plateado', t: 2 }, { id: 'menta', c: '#9fe0cc', fam: 'menta', t: 3 }, { id: 'cielo', c: '#9cc8f2', fam: 'azul', t: 3 }
  ];
  const NAIL_DECOR = [
    { id: 'none', n: 'Sin decoración', t: 1 }, { id: 'frances', n: 'Francés', t: 1 }, { id: 'glitter', n: 'Glitter', t: 2 }, { id: 'corazones', n: 'Corazones', t: 2 },
    { id: 'puntos', n: 'Puntos', t: 2 }, { id: 'gemas', n: 'Gemas', t: 3 }, { id: 'cromo', n: 'Cromo', t: 3 }, { id: 'flores', n: 'Flores', t: 3 }
  ];
  const CLOTH_COLORS = ['#c93d6f', '#f2a7c0', '#1d1d22', '#f6f1ea', '#3b5b8a', '#2d6b58', '#7a1f3d', '#d6ae55', '#a88ad8', '#e8734f', '#8fc4e8', '#6b4a33'];

  // ropa y accesorios (se compran una vez, sirven para clientas y para tu personaje)
  const CLOTHES = [
    { id: 'tirantes', n: 'Top de tirantes', price: 0, style: 1 }, { id: 'cuello', n: 'Suéter cuello alto', price: 0, style: 1 },
    { id: 'strapless', n: 'Vestido strapless', price: 400, style: 3 }, { id: 'hombros', n: 'Blusa hombros descubiertos', price: 600, style: 3 },
    { id: 'blazer', n: 'Blazer de sastre', price: 900, style: 4 }, { id: 'encaje', n: 'Blusa de encaje', price: 1200, style: 5 },
    { id: 'halter', n: 'Vestido halter de gala', price: 1500, style: 6 }, { id: 'corset', n: 'Corset de lentejuela', price: 2500, style: 8 },
    { id: 'lentejuelas', n: 'Vestido de un hombro', price: 4000, style: 10 }
  ];
  const ACCS = [
    { id: 'perlas', slot: 'ear', n: 'Aretes de perla', price: 0, style: 1 }, { id: 'aros', slot: 'ear', n: 'Arracadas doradas', price: 300, style: 2 },
    { id: 'diamantes', slot: 'ear', n: 'Broqueles de diamante', price: 1200, style: 5 }, { id: 'candelabro', slot: 'ear', n: 'Aretes candelabro', price: 2000, style: 6 },
    { id: 'choker', slot: 'neck', n: 'Gargantilla de terciopelo', price: 350, style: 2 }, { id: 'cadena', slot: 'neck', n: 'Cadena con corazón', price: 600, style: 3 },
    { id: 'perlas', slot: 'neck', n: 'Collar de perlas', price: 900, style: 4, key: 'perlasN' },
    { id: 'lentes', slot: 'face', n: 'Lentes de sol', price: 500, style: 3 },
    { id: 'mono', slot: 'head', n: 'Moño de satín', price: 250, style: 1 }, { id: 'flor', slot: 'head', n: 'Flor en el cabello', price: 300, style: 2 },
    { id: 'diadema', slot: 'head', n: 'Diadema', price: 400, style: 2 }, { id: 'tiara', slot: 'head', n: 'Tiara de cristal', price: 3000, style: 9 }
  ];
  ACCS.forEach(a => { if (!a.key) a.key = a.id; });
  const SLOT_N = { ear: 'Aretes', neck: 'Collar', face: 'Lentes', head: 'Cabeza' };

  const DECOR = {
    wall: { n: 'Papel tapiz', items: [['liso', 'Pintura lisa', 0, 0], ['rayas', 'Rayas rosas', 400, 2], ['lila', 'Lunares lila', 600, 3], ['floral', 'Floral', 700, 3], ['damasco', 'Damasco', 1500, 5], ['marmol', 'Mármol', 3000, 7], ['deco', 'Art déco esmeralda', 6000, 10]] },
    floor: { n: 'Piso', items: [['cemento', 'Cemento', 0, 0], ['madera', 'Duela de madera', 600, 3], ['rosa', 'Alfombra rosa', 800, 3], ['ajedrez', 'Ajedrez', 1500, 5], ['marmol', 'Mármol', 3500, 8], ['dorado', 'Negro y oro', 7000, 10]] },
    chair: { n: 'Sillón', items: [['basica', 'Sillón básico', 0, 0], ['tapizada', 'Capitonado rosa', 900, 3], ['terciopelo', 'Terciopelo frambuesa', 2500, 6], ['trono', 'Trono dorado', 9000, 12]] },
    mirror: { n: 'Espejo', items: [['simple', 'Espejo sencillo', 0, 0], ['redondo', 'Redondo dorado', 700, 3], ['hollywood', 'Hollywood con focos', 2200, 6], ['barroco', 'Barroco', 6000, 9]] },
    sofa: { n: 'Sala de espera', items: [['banca', 'Banca de madera', 0, 0], ['sofa', 'Sofá rosa', 900, 3], ['chaise', 'Chaise capitonada', 2500, 6], ['chester', 'Chesterfield esmeralda', 5000, 8]] },
    plant: { n: 'Plantas', items: [['none', 'Sin planta', 0, 0], ['suculenta', 'Suculenta', 150, 1], ['orquidea', 'Orquídea', 500, 2], ['monstera', 'Monstera', 900, 3], ['olivo', 'Olivo', 2000, 5]] },
    lamp: { n: 'Lámpara', items: [['foco', 'Foco', 0, 0], ['moderna', 'Colgante moderna', 500, 2], ['globo', 'Globo de cristal', 1200, 4], ['candelabro', 'Candelabro de cristal', 5000, 8]] },
    rug: { n: 'Tapete', items: [['none', 'Sin tapete', 0, 0], ['redonda', 'Redondo rosa', 400, 2], ['pelo', 'Peludito blanco', 900, 3], ['persa', 'Persa', 2500, 5]] }
  };

  const NAMES = ['Sofía', 'Valentina', 'Regina', 'Ximena', 'Camila', 'Renata', 'María José', 'Fernanda', 'Daniela', 'Andrea', 'Paola', 'Mariana', 'Lucía', 'Isabella', 'Natalia', 'Ana Paula', 'Montserrat', 'Alejandra', 'Brenda', 'Karla', 'Itzel', 'Citlali', 'Abril', 'Jimena', 'Romina', 'Victoria', 'Elena', 'Carolina', 'Lupita', 'Dulce', 'Yaretzi', 'Frida', 'Nayeli', 'Marisol', 'Estefanía', 'Valeria', 'Aitana', 'Julieta'];
  const OCCASIONS = ['una boda', 'mis XV años', 'una primera cita', 'mi graduación', 'una entrevista de trabajo', 'una sesión de fotos', 'la posada de la oficina', 'un concierto', 'mi aniversario', 'el bautizo de mi sobrina', 'una cena elegante', 'una fiesta de cumpleaños', 'el Año Nuevo'];
  const VIP_OCC = ['una alfombra roja', 'la portada de una revista', 'un desfile de moda', 'la entrega de premios', 'el estreno de mi película', 'un video musical'];
  const COMMENTS = {
    5: ['¡Me encanta! Les voy a contar a todas mis amigas.', '¡Quedé divina! Eres la mejor.', '¡Wow! Justo lo que soñaba.', '¡Perfecto! Ya tengo estilista de cabecera.'],
    4: ['¡Quedó precioso, muchas gracias!', 'Me gusta mucho cómo quedó.', 'Muy bonito, volveré pronto.'],
    3: ['Está bonito, aunque esperaba algo un poco distinto.', 'No está mal, pero no era exactamente lo que pedí.'],
    2: ['Mmm... no era lo que pedí.', 'Esperaba más, la verdad.'],
    1: ['No me gustó nada.', 'Creo que mejor voy a otro salón.']
  };

  return { CODE, CODE_COINS, START_COINS, DAILY, LOCALES, SERVICES, ORDER, KITS, KIT_MULT, WAX_TYPES, WAX_ZONES, MASKS, SHADOWS, LIPSTICKS, BLUSHES, LINERS, LASHES, BROW_SHAPES, BROW_COLORS, HAIR_COLORS, HAIR_STYLES, HAIR_LENS, NAIL_SHAPES, NAIL_LENS, NAIL_COLORS, NAIL_DECOR, CLOTH_COLORS, CLOTHES, ACCS, SLOT_N, DECOR, NAMES, OCCASIONS, VIP_OCC, COMMENTS };
})();
