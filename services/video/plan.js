/**
 * Plan del video: cuántas tomas, cuánto dura cada una y en qué segundo arranca. También arma los subtítulos.
 * Todo son funciones puras (entran números y texto, salen números y texto), por eso se prueban sin FFmpeg.
 *
 * En fácil: si la voz dura 40 segundos y hay 4 tomas, cada toma dura 10 segundos. De cada video se toma el pedazo
 * del medio, que casi siempre es el más estable. Los subtítulos se parten en frases cortas de hasta 5 palabras,
 * grandes y fáciles de leer en el celular.
 */

const WORDS_PER_SECOND = 2.5;
const MIN_TOMAS = 3;
const MAX_TOMAS = 5;
const SECONDS_PER_TOMA = 8;

function round2(n) {
  return Math.round(n * 100) / 100;
}

/** Cuánto dura más o menos el texto leído en voz alta (unas 150 palabras por minuto). */
function estimateSpeechSeconds(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(5, round2(words / WORDS_PER_SECOND + 0.6));
}

/** Cuántas tomas caben: una cada ~8 s, entre 3 y 5, sin pasar de los clips que hay. */
function tomasPara(durationS, disponibles) {
  const ideal = Math.min(MAX_TOMAS, Math.max(MIN_TOMAS, Math.round(durationS / SECONDS_PER_TOMA)));
  return Math.max(1, Math.min(ideal, disponibles));
}

/**
 * clips: [{ path, tipo, durationS? }] ya escogidos. Devuelve las tomas con inicio y duración.
 * Un video más corto que la toma se repite (loop); una foto se anima con un zoom lento.
 */
function buildPlan({ clips, durationS }) {
  if (!clips || clips.length === 0) throw new Error('No hay tomas para armar el video.');
  if (!(durationS > 0)) throw new Error('La duración del video debe ser mayor que 0.');
  const n = tomasPara(durationS, clips.length);
  const cada = round2(durationS / n);
  return clips.slice(0, n).map((clip, i) => {
    const dur = i === n - 1 ? round2(durationS - cada * (n - 1)) : cada;
    if (clip.tipo === 'foto') return { path: clip.path, tipo: 'foto', start: 0, duration: dur, loop: false };
    const largo = typeof clip.durationS === 'number' ? clip.durationS : null;
    if (largo !== null && largo < dur) return { path: clip.path, tipo: 'video', start: 0, duration: dur, loop: true };
    const start = largo === null ? 0 : round2((largo - dur) / 2);
    return { path: clip.path, tipo: 'video', start, duration: dur, loop: false };
  });
}

/** Parte el texto en frases cortas y les reparte el tiempo según su largo. */
function cuesFromText(text, durationS, { maxWords = 5 } = {}) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const chunks = [];
  let current = [];
  for (const w of words) {
    current.push(w);
    if (current.length >= maxWords || /[.!?¿¡,:;]$/.test(w)) {
      chunks.push(current.join(' '));
      current = [];
    }
  }
  if (current.length) chunks.push(current.join(' '));
  const total = chunks.reduce((s, c) => s + c.length, 0);
  let t = 0;
  return chunks.map((c, i) => {
    const end = i === chunks.length - 1 ? durationS : round2(t + (c.length / total) * durationS);
    const cue = { start: round2(t), end: round2(end), text: c };
    t = end;
    return cue;
  });
}

function srtTime(seconds) {
  const ms = Math.round(seconds * 1000);
  const h = String(Math.floor(ms / 3600000)).padStart(2, '0');
  const m = String(Math.floor((ms % 3600000) / 60000)).padStart(2, '0');
  const s = String(Math.floor((ms % 60000) / 1000)).padStart(2, '0');
  const r = String(ms % 1000).padStart(3, '0');
  return `${h}:${m}:${s},${r}`;
}

/** Subtítulos en formato SRT (el que leen FFmpeg, CapCut, YouTube...). */
function toSrt(cues) {
  return cues.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n');
}

module.exports = { estimateSpeechSeconds, tomasPara, buildPlan, cuesFromText, toSrt, srtTime };
