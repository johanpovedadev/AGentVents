const nodeFs = require('node:fs');
const path = require('node:path');
const { execFile: nodeExecFile } = require('node:child_process');
const { geminiModel } = require('../aiModel');
const lecciones = require('./lecciones');

/**
 * Disección de un video de redes paso a paso (ADR-036, 23 dic 2026).
 *
 * En fácil: es como ver un video en cámara lenta con una libreta. Primero lo MEDIMOS sin IA (cuánto dura, cada cuánto
 * cambia la imagen, en qué segundo empieza a hablar) y sacamos fotos del segundo 0, 1, 3 y de cada cambio de toma.
 * Después, si está prendida la IA, Gemini "mira" el video completo con su audio y escribe cómo se hizo: el gancho,
 * los tramos, el texto en pantalla, la música o la voz, los ganchos de mitad de video y el cierre. Al final lo
 * comparamos con lo que ya aprendimos de nuestros videos (15 a 20 s, gancho en los primeros 3 s).
 *
 * Técnico:
 *   - Medición con FFmpeg: `ffprobe` (duración, tamaño), filtro `select='gt(scene,U)'` + `showinfo` (cortes de escena)
 *     y `silencedetect` (dónde hay silencio, para saber cuándo arranca la voz). Los parsers son puros y se prueban sin
 *     FFmpeg.
 *   - Cuadros: un `-ss T -frames:v 1` por cada momento clave.
 *   - IA: Gemini mira el video entero (video + audio) con la File API, o un enlace público de YouTube directo (Google
 *     lo permite oficialmente, sin bajar nada). Solo con ALLOW_REAL_AI=1; si no, sale el analista simulado (regla del
 *     ecosistema: las pruebas nunca gastan IA real).
 *   - De dónde sale el video: un archivo tuyo, el `media_url` oficial de Instagram (Business Discovery) o un enlace de
 *     YouTube. Nada de bajar videos con herramientas que raspan las redes (regla 3 de AGENTS.md).
 *
 * Para recordarlo: "medir, mirar, comparar" (MMC): FFmpeg mide, Gemini mira, las lecciones comparan.
 */

const UMBRAL_ESCENA = 0.3;
const SILENCIO_DB = -35;
const SILENCIO_MIN_S = 0.4;
const MOMENTOS_FIJOS = [0, 1, 3];
const MAX_CUADROS = 12;

// ───────────────────────── Parsers puros (salida de FFmpeg → números) ─────────────────────────

/** Tiempos (en segundos) de los cambios de toma que imprime `showinfo`. */
function parseCortes(stderr) {
  const tiempos = [];
  for (const m of String(stderr || '').matchAll(/pts_time:\s*([0-9]+(?:\.[0-9]+)?)/g)) {
    const t = Math.round(Number(m[1]) * 100) / 100;
    if (Number.isFinite(t) && t > 0 && !tiempos.includes(t)) tiempos.push(t);
  }
  return tiempos.sort((a, b) => a - b);
}

/** Tramos de silencio que imprime `silencedetect`. Un silencio sin final llega hasta el final del video. */
function parseSilencios(stderr, duracionS = null) {
  const tramos = [];
  let inicio = null;
  for (const linea of String(stderr || '').split('\n')) {
    const a = linea.match(/silence_start:\s*(-?[0-9.]+)/);
    if (a) inicio = Math.max(0, Number(a[1]));
    const b = linea.match(/silence_end:\s*([0-9.]+)/);
    if (b && inicio !== null) {
      tramos.push({ desde: round(inicio), hasta: round(Number(b[1])) });
      inicio = null;
    }
  }
  if (inicio !== null) tramos.push({ desde: round(inicio), hasta: duracionS });
  return tramos;
}

/** Segundo en que empieza a sonar algo (voz o música). null si todo es silencio o no hay audio. */
function inicioSonido(silencios, duracionS, tieneAudio = true) {
  if (!tieneAudio) return null;
  if (!silencios.length || silencios[0].desde > 0.05) return 0;
  const primero = silencios[0];
  if (primero.hasta === null || (duracionS && primero.hasta >= duracionS - 0.1)) return null;
  return primero.hasta;
}

/** Lo que devuelve ffprobe en JSON → duración, ancho, alto y si tiene audio. */
function parseProbe(json) {
  let p;
  try { p = typeof json === 'string' ? JSON.parse(json) : json; } catch (_) { return null; }
  if (!p || !p.format) return null;
  const streams = p.streams || [];
  const video = streams.find((s) => s.codec_type === 'video') || {};
  const duracion = Number(p.format.duration);
  return {
    duracionS: Number.isFinite(duracion) && duracion > 0 ? round(duracion) : null,
    ancho: video.width || null,
    alto: video.height || null,
    tieneAudio: streams.some((s) => s.codec_type === 'audio')
  };
}

function round(n) {
  return Math.round(Number(n) * 100) / 100;
}

/** Ritmo del video: cuántas tomas, cada cuánto cambia y en qué segundo llega el primer cambio. */
function ritmo(cortes, duracionS) {
  if (!duracionS) return { tomas: null, segundosPorToma: null, primerCorteS: null, cortesPor10s: null };
  const tomas = cortes.length + 1;
  return {
    tomas,
    segundosPorToma: round(duracionS / tomas),
    primerCorteS: cortes.length ? cortes[0] : null,
    cortesPor10s: round((cortes.length / duracionS) * 10)
  };
}

/** Momentos para sacar cuadros: 0, 1 y 3 s y cada cambio de toma (sin repetir y sin pasarse del final). */
function momentosClave(cortes, duracionS, max = MAX_CUADROS) {
  const tope = duracionS ? Math.max(0, duracionS - 0.1) : Infinity;
  const todos = [...MOMENTOS_FIJOS, ...cortes.map((c) => round(c + 0.2))].filter((t) => t <= tope).sort((a, b) => a - b);
  // Dos momentos a menos de medio segundo muestran lo mismo: se deja el primero.
  const unicos = todos.filter((t, i) => i === 0 || t - todos[i - 1] >= 0.5);
  if (unicos.length <= max) return unicos;
  // Muchos cortes: se dejan los fijos y se reparten los demás a lo largo del video.
  const fijos = unicos.filter((t) => MOMENTOS_FIJOS.includes(t));
  const resto = unicos.filter((t) => !MOMENTOS_FIJOS.includes(t));
  const cupo = max - fijos.length;
  const paso = resto.length / cupo;
  const elegidos = Array.from({ length: cupo }, (_, i) => resto[Math.floor(i * paso)]);
  return [...fijos, ...elegidos].sort((a, b) => a - b);
}

// ───────────────────────── Comparar con lo aprendido (sin IA) ─────────────────────────

/** Revisa la medición contra las lecciones de la oficina. Cada punto dice qué se vio y si cumple. */
function revisarMedicion(m) {
  const puntos = [];
  const { minS, maxS, topeS } = lecciones.DURACION;
  if (m.duracionS !== null) {
    const ok = m.duracionS >= minS && m.duracionS <= maxS;
    puntos.push({ punto: 'Duración', ok, nota: `${m.duracionS} s (lo que buscamos: ${minS} a ${maxS} s${m.duracionS > topeS ? '; pasa del tope de ' + topeS + ' s' : ''}).` });
  }
  if (m.ritmo.primerCorteS !== null || m.ritmo.tomas === 1) {
    const ok = m.ritmo.primerCorteS !== null && m.ritmo.primerCorteS <= 3;
    puntos.push({ punto: 'Primer cambio de imagen', ok, nota: m.ritmo.primerCorteS === null ? 'Nunca cambia de toma.' : `En el segundo ${m.ritmo.primerCorteS}${ok ? '' : ': tarde, la gente se va en los primeros 3 s'}.` });
  }
  if (m.ritmo.segundosPorToma !== null) {
    const ok = m.ritmo.segundosPorToma <= 3.5;
    puntos.push({ punto: 'Ritmo', ok, nota: `Una toma cada ${m.ritmo.segundosPorToma} s (${m.ritmo.tomas} tomas).` });
  }
  if (m.tieneAudio) {
    const s = m.sonidoDesdeS;
    const ok = s !== null && s <= 0.5;
    puntos.push({ punto: 'Arranque del sonido', ok, nota: s === null ? 'No se oye nada en todo el video (le falta la voz).' : `Suena desde el segundo ${s}.` });
  } else {
    puntos.push({ punto: 'Arranque del sonido', ok: false, nota: 'El archivo no trae audio.' });
  }
  return puntos;
}

// ───────────────────────── Frontera con FFmpeg ─────────────────────────

function correr(bin, args, { execFile = nodeExecFile } = {}) {
  return new Promise((resolve) => {
    execFile(bin, args, { maxBuffer: 20 * 1024 * 1024 }, (error, stdout, stderr) => resolve({ ok: !error, stdout: String(stdout || ''), stderr: String(stderr || '') }));
  });
}

/** Mide un video con FFmpeg. No usa IA ni red. */
async function medirVideo(archivo, { env = process.env, execFile } = {}) {
  const ffprobe = env.FFPROBE_PATH || 'ffprobe';
  const ffmpeg = env.FFMPEG_PATH || 'ffmpeg';
  const probe = await correr(ffprobe, ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,width,height', '-of', 'json', archivo], { execFile });
  const info = probe.ok ? parseProbe(probe.stdout) : null;
  if (!info) throw new Error(`No pude leer el video ${path.basename(archivo)} (¿existe y es un video? ¿está instalado FFmpeg?).`);
  const escenas = await correr(ffmpeg, ['-hide_banner', '-i', archivo, '-vf', `select='gt(scene,${UMBRAL_ESCENA})',showinfo`, '-an', '-f', 'null', '-'], { execFile });
  const cortes = parseCortes(escenas.stderr);
  let silencios = [];
  if (info.tieneAudio) {
    const s = await correr(ffmpeg, ['-hide_banner', '-i', archivo, '-af', `silencedetect=noise=${SILENCIO_DB}dB:d=${SILENCIO_MIN_S}`, '-vn', '-f', 'null', '-'], { execFile });
    silencios = parseSilencios(s.stderr, info.duracionS);
  }
  const medicion = {
    ...info,
    cortes,
    ritmo: ritmo(cortes, info.duracionS),
    silencios,
    sonidoDesdeS: inicioSonido(silencios, info.duracionS, info.tieneAudio)
  };
  return { ...medicion, revision: revisarMedicion(medicion) };
}

/** Saca un cuadro (JPG) por cada momento clave. Devuelve las rutas que sí quedaron. */
async function sacarCuadros(archivo, dir, momentos, { env = process.env, execFile, fs = nodeFs } = {}) {
  const ffmpeg = env.FFMPEG_PATH || 'ffmpeg';
  fs.mkdirSync(dir, { recursive: true });
  const cuadros = [];
  for (const t of momentos) {
    const salida = path.join(dir, `cuadro_${String(t.toFixed(2)).replace('.', '_')}s.jpg`);
    const r = await correr(ffmpeg, ['-hide_banner', '-y', '-ss', String(t), '-i', archivo, '-frames:v', '1', '-vf', 'scale=360:-2', '-q:v', '4', salida], { execFile });
    if (r.ok && fs.existsSync(salida)) cuadros.push({ segundo: t, archivo: salida });
  }
  return cuadros;
}

// ───────────────────────── La IA que mira el video ─────────────────────────

const CAMPOS_ANALISIS = ['gancho', 'tramos', 'textoEnPantalla', 'audio', 'rehooks', 'cierre', 'formato', 'porQueEngancha', 'comoHacerloConLion'];

const PROMPT = 'Eres analista de videos cortos para redes (reels, TikTok, Shorts). Mira este video completo, con su audio, '
  + 'y explica paso a paso cómo está hecho, para que un negocio pequeño de Colombia que vende un agente de WhatsApp que '
  + 'agenda citas pueda hacer uno parecido con su personaje animado, el león Lion (nunca grabando a una persona a cámara). '
  + 'Responde SOLO JSON con estas claves: gancho {texto, tipo, segundos, porQueFrena}, tramos [{desde, hasta, queHace}], '
  + 'textoEnPantalla [{segundo, texto}], audio {voz, musica, efectos}, rehooks [{segundo, como}], cierre {segundo, llamadoALaAccion}, '
  + 'formato (talking head, tutorial, lista, antes y después, historia, etc.), porQueEngancha (máximo 3 frases), '
  + 'comoHacerloConLion (3 pasos concretos). Usa solo lo que ves y oyes en el video: no inventes cifras, vistas ni resultados, '
  + 'y no copies el guion palabra por palabra. Escribe en español de Colombia.';

function validarAnalisis(a) {
  if (!a || typeof a !== 'object') throw new Error('la IA no devolvió un objeto');
  const faltan = CAMPOS_ANALISIS.filter((k) => a[k] === undefined);
  if (faltan.length > 2) throw new Error(`a la IA le faltan partes: ${faltan.join(', ')}`);
  const out = {};
  for (const k of CAMPOS_ANALISIS) out[k] = a[k] === undefined ? null : a[k];
  return out;
}

function vozSimulada(desde) {
  if (desde === undefined) return null;
  return desde === null ? 'no se oye' : `desde el segundo ${desde}`;
}

/** Analista sin IA: no mira el video, solo arma la disección con lo que midió FFmpeg. Para pruebas y sin llave. */
async function analistaSimulado({ medicion } = {}) {
  const m = medicion || {};
  const primer = m.ritmo && m.ritmo.primerCorteS;
  return {
    fuente: 'simulado',
    gancho: { texto: null, tipo: null, segundos: primer !== null && primer !== undefined ? primer : null, porQueFrena: 'Sin IA no se sabe qué dice: prende ALLOW_REAL_AI=1 para que Gemini lo mire.' },
    tramos: (m.cortes || []).length ? [0, ...m.cortes].map((desde, i, arr) => ({ desde, hasta: arr[i + 1] || m.duracionS || null, queHace: `toma ${i + 1}` })) : [],
    textoEnPantalla: [],
    audio: { voz: vozSimulada(m.sonidoDesdeS), musica: null, efectos: null },
    rehooks: [],
    cierre: null,
    formato: null,
    porQueEngancha: null,
    comoHacerloConLion: null
  };
}

/** Gemini mira el video: sube el archivo (File API) o usa el enlace público de YouTube tal cual. */
function geminiAnalista({ apiKey = process.env.GEMINI_API_KEY, Gemini, FileManager, esperarMs = 3000, maxEsperas = 40, dormir } = {}) {
  const pausa = dormir || ((ms) => new Promise((r) => setTimeout(r, ms)));
  return async function analizar({ archivo, youtubeUrl } = {}) {
    const { GoogleGenerativeAI } = Gemini ? { GoogleGenerativeAI: Gemini } : require('@google/generative-ai');
    const model = new GoogleGenerativeAI(apiKey).getGenerativeModel({ model: geminiModel(), generationConfig: { responseMimeType: 'application/json' } });
    let fileData;
    if (youtubeUrl) {
      fileData = { fileUri: youtubeUrl, mimeType: 'video/mp4' };
    } else {
      const { GoogleAIFileManager } = FileManager ? { GoogleAIFileManager: FileManager } : require('@google/generative-ai/server');
      const fm = new GoogleAIFileManager(apiKey);
      const subida = await fm.uploadFile(archivo, { mimeType: 'video/mp4', displayName: path.basename(archivo) });
      let f = subida.file;
      for (let i = 0; f.state === 'PROCESSING' && i < maxEsperas; i += 1) {
        await pausa(esperarMs);
        f = await fm.getFile(f.name);
      }
      if (f.state !== 'ACTIVE') throw new Error(`Gemini no terminó de procesar el video (estado ${f.state}).`);
      fileData = { fileUri: f.uri, mimeType: f.mimeType || 'video/mp4' };
    }
    const result = await model.generateContent([{ fileData }, { text: PROMPT }]);
    return { fuente: 'gemini', ...validarAnalisis(JSON.parse(result.response.text())) };
  };
}

function defaultAnalista(env = process.env) {
  if (env.ALLOW_REAL_AI === '1' && env.GEMINI_API_KEY) return geminiAnalista({ apiKey: env.GEMINI_API_KEY });
  return analistaSimulado;
}

const YOUTUBE_RE = /^https:\/\/(www\.)?(youtube\.com\/(watch\?v=|shorts\/)|youtu\.be\/)[A-Za-z0-9_-]{6,}/;

function esYoutube(url) {
  return YOUTUBE_RE.test(String(url || ''));
}

/**
 * Disección completa. Recibe un archivo de video (lo mide y saca cuadros) o un enlace de YouTube (solo la IA lo mira,
 * porque no se baja). Las métricas públicas (vistas, likes, cuándo salió) llegan aparte, de las APIs oficiales.
 */
async function diseccionar({ archivo = null, youtubeUrl = null, metricas = null, dirCuadros = null } = {}, deps = {}) {
  if (!archivo && !youtubeUrl) return { success: false, error: 'Dame un archivo de video o un enlace de YouTube.' };
  if (youtubeUrl && !esYoutube(youtubeUrl)) return { success: false, error: 'Ese enlace no parece de YouTube. Para Instagram o TikTok, dame el archivo del video.' };
  const analista = deps.analista || defaultAnalista(deps.env);
  const avisos = [];
  let medicion = null;
  let cuadros = [];
  if (archivo) {
    medicion = await (deps.medirVideo || medirVideo)(archivo, deps);
    if (dirCuadros) cuadros = await (deps.sacarCuadros || sacarCuadros)(archivo, dirCuadros, momentosClave(medicion.cortes, medicion.duracionS), deps);
  } else {
    avisos.push('Con un enlace de YouTube no se mide con FFmpeg (no bajamos el video): la disección es solo de la IA.');
  }
  let analisis;
  try {
    analisis = await analista({ archivo, youtubeUrl, medicion });
  } catch (error) {
    analisis = await analistaSimulado({ medicion });
    avisos.push(`La IA no pudo mirar el video (${error.message}); quedó solo la medición.`);
  }
  if (analisis.fuente === 'simulado') avisos.push('IA apagada: la parte de "cómo se hizo" sale con ALLOW_REAL_AI=1 y GEMINI_API_KEY.');
  return { success: true, data: { archivo, youtubeUrl, metricas, medicion, cuadros, analisis, avisos } };
}

// ───────────────────────── Informe ─────────────────────────

function lista(arr, fn) {
  return Array.isArray(arr) && arr.length ? arr.map(fn) : null;
}

/** Informe en Markdown, para leer en el celular o mandar a Jarvis. */
function informe(result) {
  if (!result.success) return `🎬 Disección de video: ${result.error}`;
  const d = result.data;
  const nombre = d.archivo ? path.basename(d.archivo) : d.youtubeUrl;
  const out = [`# Disección: ${nombre}`, ''];
  if (d.metricas) {
    const m = d.metricas;
    const partes = [['vistas', m.vistas], ['me gusta', m.likes], ['comentarios', m.comentarios], ['guardados', m.guardados]].filter(([, v]) => v !== null && v !== undefined).map(([k, v]) => `${v} ${k}`);
    if (partes.length) out.push(`**Números públicos:** ${partes.join(', ')}${m.score ? ` (${m.score}× lo normal de su cuenta)` : ''}.`, '');
  }
  if (d.medicion) {
    const m = d.medicion;
    out.push('## Lo que midió FFmpeg (sin IA)', '');
    for (const p of m.revision) out.push(`- ${p.ok ? '✅' : '⚠️'} **${p.punto}:** ${p.nota}`);
    if (m.cortes.length) out.push(`- **Cambios de toma en:** ${m.cortes.map((c) => `${c} s`).join(', ')}`);
    out.push('');
  }
  if (d.cuadros.length) {
    out.push('## Cuadros clave', '');
    for (const c of d.cuadros) out.push(`- Segundo ${c.segundo}: ${c.archivo}`);
    out.push('');
  }
  const a = d.analisis;
  if (a.fuente !== 'simulado') {
    out.push('## Cómo está hecho (Gemini)', '');
    if (a.gancho) out.push(`- **Gancho** (${a.gancho.segundos ?? '?'} s, ${a.gancho.tipo || 'sin tipo'}): "${a.gancho.texto || ''}". ${a.gancho.porQueFrena || ''}`.trim());
    const tramos = lista(a.tramos, (t) => `  - ${t.desde ?? '?'} a ${t.hasta ?? '?'} s: ${t.queHace}`);
    if (tramos) out.push('- **Tramos:**', ...tramos);
    const textos = lista(a.textoEnPantalla, (t) => `  - ${t.segundo ?? '?'} s: "${t.texto}"`);
    if (textos) out.push('- **Texto en pantalla:**', ...textos);
    if (a.audio) out.push(`- **Audio:** voz ${a.audio.voz || '—'}; música ${a.audio.musica || '—'}; efectos ${a.audio.efectos || '—'}.`);
    const rehooks = lista(a.rehooks, (r) => `  - ${r.segundo ?? '?'} s: ${r.como}`);
    if (rehooks) out.push('- **Ganchos de mitad de video:**', ...rehooks);
    if (a.cierre) out.push(`- **Cierre** (${a.cierre.segundo ?? '?'} s): ${a.cierre.llamadoALaAccion || '—'}`);
    if (a.formato) out.push(`- **Formato:** ${a.formato}`);
    if (a.porQueEngancha) out.push('', `**Por qué engancha:** ${[].concat(a.porQueEngancha).join(' ')}`);
    const pasos = lista([].concat(a.comoHacerloConLion || []), (p, i) => `${i + 1}. ${p}`);
    if (pasos) out.push('', '**Cómo hacerlo con Lion:**', ...pasos);
    out.push('');
  }
  for (const av of d.avisos) out.push(`> ⚠️ ${av}`);
  out.push('', 'Regla: adaptar la idea con la voz de Lion, nunca republicar el video de otro.', '');
  return out.join('\n');
}

module.exports = {
  diseccionar,
  informe,
  medirVideo,
  sacarCuadros,
  parseCortes,
  parseSilencios,
  parseProbe,
  inicioSonido,
  ritmo,
  momentosClave,
  revisarMedicion,
  analistaSimulado,
  geminiAnalista,
  defaultAnalista,
  validarAnalisis,
  esYoutube,
  PROMPT,
  UMBRAL_ESCENA
};
