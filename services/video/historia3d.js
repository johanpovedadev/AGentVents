'use strict';
/**
 * Plan de una HISTORIA de Lion en 3D: muchas tomas cortas en vez de un solo plano hablando.
 *
 * En fácil: el guion es una lista de tomas (escenas). Esto le pone hora de entrada y salida a cada una, revisa que
 * ninguna se quede quieta más de lo permitido (la regla de Johan: que cambie cada 3 segundos), reparte las palabras
 * del subtítulo en el tiempo y calcula cómo abre la boca Lion en las tomas donde habla. Blender y Python solo leen
 * esa lista y la dibujan.
 *
 * En técnico: función pura guion → plan (24 fps). Reusa sílabas, boca y parpadeos de lion3d.js. Cada toma empieza en
 * un cuadro entero y termina donde empieza la siguiente (corte directo, sin huecos). Truco para recordarlo:
 * "tomas → tiempos → regla de los 3 segundos".
 */
const { silabas, duracionFrase, bocaDeFrases, parpadeos, FPS } = require('./lion3d');

const TOMA_MAX = 3.2; // segundos que puede durar una toma antes de aburrir
const ANTES = 0.12; // la voz entra un pelo después del corte
const AIRE = 0.16; // respiro después de la frase
const ID = /^[a-z0-9-]+$/;

const vozDe = (t) => String(t.voz || t.frase || '').trim();

function validar(guion, tomaMax) {
  if (!guion || !Array.isArray(guion.tomas) || !guion.tomas.length) throw new Error('La historia necesita al menos una toma');
  const vistos = new Set();
  guion.tomas.forEach((t, i) => {
    if (!ID.test(t.id || '')) throw new Error(`La toma ${i + 1} necesita un id en minúsculas y con guiones`);
    if (vistos.has(t.id)) throw new Error(`Hay dos tomas con el id ${t.id}`);
    vistos.add(t.id);
    if (!vozDe(t)) throw new Error(`La toma ${t.id} no tiene frase`);
    const dura = ANTES + duracionFrase(vozDe(t)) + (t.aire ?? AIRE);
    if (dura > tomaMax) throw new Error(`La toma ${t.id} dura ${dura.toFixed(1)} s y el máximo es ${tomaMax}: pártela en dos o acórtala`);
  });
}

/** Reparte las palabras del subtítulo según sus sílabas (los números y signos cuentan como una). */
function palabras(toma, inicio, fin) {
  const lista = String(toma.frase || toma.voz).trim().split(/\s+/);
  const pesos = lista.map((p) => Math.max(1, silabas(p).length));
  const total = pesos.reduce((a, b) => a + b, 0);
  const fuertes = new Set(toma.resalta || []);
  let t = inicio;
  return lista.map((texto, i) => {
    const dura = ((fin - inicio) * pesos[i]) / total;
    const p = { texto, inicio: +t.toFixed(3), fin: +(t + dura).toFixed(3), fuerte: fuertes.has(texto) };
    t += dura;
    return p;
  });
}

function planHistoria(guion, { fps = FPS, tomaMax = TOMA_MAX } = {}) {
  validar(guion, tomaMax);
  let cuadro = 0;
  const tomas = guion.tomas.map((t) => {
    const voz = vozDe(t);
    const desde = cuadro / fps;
    const inicio = desde + ANTES;
    const fin = inicio + duracionFrase(voz);
    const cuadros = Math.min(Math.floor(tomaMax * fps), Math.ceil((fin - desde + (t.aire ?? AIRE)) * fps));
    const toma = {
      id: t.id, sello: t.sello || '', voz, subtitulo: t.frase || voz, habla: t.habla !== false,
      cuadroIni: cuadro + 1, cuadros, desde: +desde.toFixed(3), hasta: +((cuadro + cuadros) / fps).toFixed(3),
      inicio: +inicio.toFixed(3), fin: +fin.toFixed(3), palabras: palabras(t, inicio, fin)
    };
    cuadro += cuadros;
    return toma;
  });
  const habladas = tomas.filter((t) => t.habla).map((t) => ({ texto: t.voz, inicio: t.inicio, fin: t.fin }));
  return {
    version: 1, titulo: guion.titulo || '', fps, cuadros: cuadro, duracion: +(cuadro / fps).toFixed(3), tomas,
    boca: bocaDeFrases(habladas, cuadro, fps),
    parpadeos: parpadeos(cuadro, fps, guion.semilla || 24)
  };
}

/** Frases para la fila de voz (contenido/voz/<video>.voz.json). */
function lineasVozHistoria(plan) {
  return plan.tomas.map((t) => ({ inicio: t.inicio, fin: +Math.max(t.fin, t.hasta - 0.05).toFixed(3), voz: t.voz }));
}

module.exports = { planHistoria, lineasVozHistoria, palabras, TOMA_MAX };
