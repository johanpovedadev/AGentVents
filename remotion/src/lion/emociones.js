// Emociones de Lion para Remotion (ADR-033). Solo datos y cuentas: sin React, para probarlo con node:test.
//
// En fácil: cada emoción es una receta con cuatro ingredientes: la cara (qué dibujo de cabeza), el color del
// ambiente, el adorno que sale junto a la cabeza (un "!", gotas de sudor, estrellas) y la forma de moverse.
// Cuando Lion cambia de emoción no salta de golpe: primero se encoge y cierra los ojos un instante
// (anticipación), cambia de cara y rebota un poco al llegar (toma, con sobrepaso). Además parpadea solo.
//
// En técnico: cada frame es una función pura del tiempo (mismo frame = misma imagen, sirve para render en
// paralelo). La idea de "emoción = cara + color + movimiento + reacción" y los principios de animación
// (anticipación, squash and stretch, follow-through, no gemelos) vienen de leer ClaudeAnimationBase (MIT,
// John Heibel); el código es propio.

const EMOCIONES = {
  neutral:     { cara: 'neutral', pose: 'abajo', movimiento: 'respira', emote: null, tinte: null, toma: 0.3 },
  hablando:    { cara: 'hablando', pose: 'saludo', movimiento: 'respira', emote: null, tinte: null, toma: 0.3, habla: true },
  feliz:       { cara: 'feliz', pose: 'saludo', movimiento: 'rebote', emote: 'brillo', tinte: null, toma: 0.6 },
  sorprendido: { cara: 'sorprendido', pose: 'abajo', movimiento: 'estirado', emote: '!', tinte: null, toma: 1.3 },
  preocupado:  { cara: 'preocupado', pose: 'telefono', movimiento: 'temblor', emote: 'sudor', tinte: 'rgba(90,120,255,0.18)', toma: 0.5 },
  cansado:     { cara: 'cansado', pose: 'telefono', movimiento: 'caida', emote: 'zzz', tinte: 'rgba(40,60,140,0.25)', toma: 0.3 },
  pensando:    { cara: 'pensando', pose: 'abajo', movimiento: 'balanceo', emote: 'puntos', tinte: null, toma: 0.4 },
  idea:        { cara: 'feliz', pose: 'saludo', movimiento: 'salto', emote: 'bombillo', tinte: 'rgba(255,220,60,0.18)', toma: 1.0 },
  celebrando:  { cara: 'celebrando', pose: 'arriba', movimiento: 'salto', emote: 'estrellas', tinte: 'rgba(255,200,40,0.15)', toma: 1.1 },
  decidido:    { cara: 'decidido', pose: 'abajo', movimiento: 'firme', emote: null, tinte: null, toma: 0.8 },
  picaro:      { cara: 'picaro', pose: 'saludo', movimiento: 'balanceo', emote: 'brillo', tinte: null, toma: 0.5 }
};

// Caras con los ojos abiertos normales: son las que parpadean.
const CARAS_QUE_PARPADEAN = new Set(['neutral', 'hablando', 'sorprendido', 'preocupado', 'pensando', 'decidido']);

const ANTICIPACION_FRAMES = 6;   // se encoge y cierra los ojos antes de cambiar
const CADA_PARPADEO_FRAMES = 96; // un parpadeo cada 3,2 s a 30 fps
const PARPADEO_FRAMES = 4;

function emocion(nombre) {
  const e = EMOCIONES[nombre];
  if (!e) throw new Error(`Emoción desconocida: ${nombre}`);
  return e;
}

// Rebote con sobrepaso que se apaga solo: 0 al empezar, sube, se pasa un poco y se asienta en 1.
function rebote(edad, rigidez = 0.55, amortiguacion = 0.18) {
  if (edad <= 0) return 0;
  return 1 - Math.exp(-amortiguacion * edad) * Math.cos(rigidez * edad);
}

// Movimiento de cada emoción en reposo, en función del frame. Nada se queda quieto.
function movimiento(nombre, frame) {
  const t = frame / 30;
  switch (nombre) {
    case 'rebote': return { dy: -Math.abs(Math.sin(t * Math.PI * 2)) * 18, rot: Math.sin(t * Math.PI * 2) * 2, sy: 1 };
    case 'estirado': return { dy: -10 - Math.sin(t * 9) * 3, rot: 0, sy: 1.06 };
    case 'temblor': return { dy: 0, rot: Math.sin(frame * 1.9) * 1.6, sy: 1 };
    case 'caida': return { dy: 14 + Math.sin(t * 2) * 4, rot: -3 + Math.sin(t * 1.5) * 1.5, sy: 0.96 };
    case 'balanceo': return { dy: Math.sin(t * 3) * 4, rot: Math.sin(t * 2.4) * 5, sy: 1 };
    case 'salto': return { dy: -Math.abs(Math.sin(t * Math.PI * 2.4)) * 46, rot: Math.sin(t * 7) * 4, sy: 1 + Math.abs(Math.sin(t * Math.PI * 2.4)) * 0.05 };
    case 'firme': return { dy: Math.sin(t * 4) * 2, rot: 0, sy: 1.02 };
    case 'respira': return { dy: Math.sin(t * 2.2) * 5, rot: Math.sin(t * 1.3) * 1.2, sy: 1 + Math.sin(t * 2.2) * 0.01 };
    default: throw new Error(`Movimiento desconocido: ${nombre}`);
  }
}

// claves: [[segundo, 'emocion', { pose }], ...] ordenadas por tiempo.
// Devuelve qué mostrar en ese frame: cara, pose, cuánto encogerse, cuánto rebotar y cómo va el adorno.
function emocionEnFrame(claves, frame, fps = 30) {
  if (!Array.isArray(claves) || claves.length === 0) throw new Error('Faltan las claves de emoción');
  const inicios = claves.map(([seg]) => Math.round(seg * fps));
  let i = 0;
  while (i + 1 < claves.length && frame >= inicios[i + 1]) i++;
  const [, nombre, extra = {}] = claves[i];
  const e = emocion(nombre);
  const edad = frame - inicios[i];

  // Anticipación: los últimos frames antes del próximo cambio.
  let anticipacion = 0;
  if (i + 1 < claves.length) {
    const falta = inicios[i + 1] - frame;
    if (falta <= ANTICIPACION_FRAMES) anticipacion = 1 - falta / (ANTICIPACION_FRAMES + 1);
  }

  // Toma: el rebote al llegar a la emoción nueva, del tamaño que pide la emoción.
  const toma = edad <= 0 ? 0 : e.toma * Math.exp(-edad / 7) * Math.sin(edad * 0.7);

  let cara = e.cara;
  if (e.habla && Math.floor(frame / 5) % 2 === 1) cara = 'neutral';
  const parpadea = CARAS_QUE_PARPADEAN.has(cara) && frame % CADA_PARPADEO_FRAMES < PARPADEO_FRAMES;
  if (anticipacion > 0.5 || parpadea) cara = 'parpadeo';

  return {
    nombre,
    cara,
    pose: extra.pose || e.pose,
    emote: extra.emote === undefined ? e.emote : extra.emote,
    tinte: e.tinte,
    movimiento: movimiento(e.movimiento, frame),
    // La cabeza va un poco detrás del cuerpo (follow-through): mismo movimiento con 3 frames de retraso.
    movimientoCabeza: movimiento(e.movimiento, frame - 3),
    anticipacion,
    toma,
    emoteK: rebote(edad),
    edad
  };
}

module.exports = {
  EMOCIONES, CARAS_QUE_PARPADEAN, ANTICIPACION_FRAMES, CADA_PARPADEO_FRAMES, PARPADEO_FRAMES,
  emocion, rebote, movimiento, emocionEnFrame
};
