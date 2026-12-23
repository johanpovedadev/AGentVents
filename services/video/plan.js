/**
 * Plan del video: cuántas tomas, cuánto dura cada una y en qué segundo arranca. También arma los subtítulos.
 * Todo son funciones puras (entran números y texto, salen números y texto), por eso se prueban sin FFmpeg.
 *
 * En fácil: si la voz dura 40 segundos y hay 4 tomas, cada toma dura 10 segundos. De cada video se toma el pedazo
 * del medio, que casi siempre es el más estable. Los subtítulos se parten en frases cortas de hasta 5 palabras,
 * grandes y fáciles de leer en el celular.
 */

const WORDS_PER_SECOND = 2.5;
// Johan, 18 dic 2026: "que cualquier video cambie de toma cada 3 segundos para que la gente no se aburra".
// Se cambia con VIDEO_SEGUNDOS_TOMA o --segundos-toma.
const SEGUNDOS_TOMA = 3;

function round2(n) {
  return Math.round(n * 100) / 100;
}

/** Cuánto dura más o menos el texto leído en voz alta (unas 150 palabras por minuto). */
function estimateSpeechSeconds(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  return Math.max(5, round2(words / WORDS_PER_SECOND + 0.6));
}

/** Segundos por toma: el valor pedido si es un número mayor que 0; si no, 3. */
function segundosPorToma(valor) {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? n : SEGUNDOS_TOMA;
}

/** Cuántas tomas lleva el video para cambiar de toma cada `segundos` (como mínimo una). */
function tomasPara(durationS, segundos = SEGUNDOS_TOMA) {
  return Math.max(1, Math.ceil(round2(durationS / segundosPorToma(segundos))));
}

/**
 * clips: [{ path, tipo, durationS? }] ya escogidos. Devuelve una toma cada `segundosToma` (3 por defecto).
 * Si hay menos clips que tomas, los clips se repiten tomando otro pedazo del mismo video, repartidos a lo largo
 * del clip, para que no se vea la misma imagen dos veces. Un video más corto que la toma se repite (loop); una
 * foto se anima con un zoom lento.
 */
function buildPlan({ clips, durationS, segundosToma = SEGUNDOS_TOMA }) {
  if (!clips || clips.length === 0) throw new Error('No hay tomas para armar el video.');
  if (!(durationS > 0)) throw new Error('La duración del video debe ser mayor que 0.');
  const n = tomasPara(durationS, segundosToma);
  const cada = round2(durationS / n);
  const usos = Math.ceil(n / clips.length);
  const tomas = [];
  for (let i = 0; i < n; i += 1) {
    const clip = clips[i % clips.length];
    const vuelta = Math.floor(i / clips.length);
    const dur = i === n - 1 ? round2(durationS - cada * (n - 1)) : cada;
    if (clip.tipo === 'foto') {
      tomas.push({ path: clip.path, tipo: 'foto', start: 0, duration: dur, loop: false });
      continue;
    }
    const largo = typeof clip.durationS === 'number' ? clip.durationS : null;
    if (largo !== null && largo < dur) {
      tomas.push({ path: clip.path, tipo: 'video', start: 0, duration: dur, loop: true });
      continue;
    }
    // Con un solo uso, el pedazo del medio; con varios, pedazos repartidos a lo largo del video.
    const start = largo === null ? round2(vuelta * dur) : round2((largo - dur) * ((vuelta + 0.5) / usos));
    tomas.push({ path: clip.path, tipo: 'video', start, duration: dur, loop: false });
  }
  return tomas;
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

module.exports = { segundosPorToma, SEGUNDOS_TOMA, estimateSpeechSeconds, tomasPara, buildPlan, cuesFromText, toSrt, srtTime };
