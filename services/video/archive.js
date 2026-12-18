const nodeFs = require('node:fs');
const path = require('node:path');

/**
 * Archivo de viajes: lee la carpeta de videos y fotos de Johan y escoge las tomas del video del día.
 *
 * En fácil: le das una carpeta (por ejemplo la de Google Drive sincronizada en el PC) y el agente mira qué hay
 * adentro, separa videos de fotos y escoge unas pocas tomas. La escogencia es "al azar pero repetible": con la
 * misma semilla (por ejemplo la fecha) sale siempre lo mismo, así un video se puede volver a armar igual.
 *
 * Técnico: recorrido recursivo de carpetas + barajado determinista (PRNG mulberry32 con semilla de texto).
 */

const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.webm', '.mkv']);
const PHOTO_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const MAX_FILES = 5000;

function tipoDe(file) {
  const ext = path.extname(file).toLowerCase();
  if (VIDEO_EXT.has(ext)) return 'video';
  if (PHOTO_EXT.has(ext)) return 'foto';
  return null;
}

/** Lista los videos y fotos de una carpeta (y sus subcarpetas). Ignora archivos ocultos. */
function listMedia(dir, { fs = nodeFs } = {}) {
  if (!dir || !fs.existsSync(dir)) throw new Error(`No encuentro la carpeta del archivo: ${dir}`);
  const out = [];
  const stack = [dir];
  while (stack.length > 0 && out.length < MAX_FILES) {
    const current = stack.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else {
        const tipo = tipoDe(entry.name);
        if (tipo) out.push({ path: full, tipo });
      }
    }
  }
  return out.sort((a, b) => a.path.localeCompare(b.path));
}

function hashSeed(text) {
  let h = 2166136261;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(items, seed) {
  const rand = mulberry32(hashSeed(seed));
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Escoge `count` tomas: primero videos (se ven mejor), y si no alcanzan, fotos. `avoid` son rutas ya usadas en
 * videos recientes, que se dejan de últimas para no repetir paisaje.
 */
function pickClips(items, { count = 4, seed = 'lion', avoid = [] } = {}) {
  const usados = new Set(avoid);
  const ordenar = (lista) => {
    const mezclada = shuffle(lista, seed);
    return [...mezclada.filter((i) => !usados.has(i.path)), ...mezclada.filter((i) => usados.has(i.path))];
  };
  const videos = ordenar(items.filter((i) => i.tipo === 'video'));
  const fotos = ordenar(items.filter((i) => i.tipo === 'foto'));
  return [...videos, ...fotos].slice(0, count);
}

module.exports = { listMedia, pickClips, shuffle, tipoDe };
