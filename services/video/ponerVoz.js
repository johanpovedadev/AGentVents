const nodeFs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ffmpeg = require('./ffmpeg');
const { prepareVoice } = require('./voice');
const queue = require('../publisher/queue');

/**
 * Ponerle la voz de Lion a un video que YA está armado (24 dic 2026, ADR-040).
 *
 * En fácil: hay videos que se arman por fuera de la oficina (por ejemplo el reel de Meta, hecho con Python en la nube)
 * y salen mudos, con subtítulos. Se dejan en una "fila de voz" con su guion por frases (.voz.json: inicio, fin y lo que
 * dice cada frase). El agente lee cada frase con la voz de Lion (Google), la pone en su segundo, y deja el video con voz
 * en la bandeja de Jarvis (/publicar) con sus mismos textos (.txt, .gancho, .redes, .prueba). Nada se publica solo.
 *
 * Fila: data/voz/pendientes (VOZ_PENDIENTES_DIR) y contenido/voz (videos que viajan en el paquete del PC a Oracle).
 * Lo ya hecho se anota en data/voz/hechos.json para no repetirlo en la siguiente corrida.
 *
 * Técnico: cada frase es un audio aparte; si no cabe en su tramo se acelera hasta 1,35x (atempo) y se le avisa; luego
 * se mezclan con adelay + amix y se copian los cuadros del video tal cual (-c:v copy). Las dependencias (FFmpeg, voz,
 * fs) se inyectan para probar sin gastar nada.
 */

const TEMPO_MAX = 1.35;
const COMPANEROS = ['txt', 'gancho', 'redes', 'prueba'];
const RAIZ = path.join(__dirname, '..', '..');

function filas(env = process.env) {
  return [
    env.VOZ_PENDIENTES_DIR || path.join(RAIZ, 'data', 'voz', 'pendientes'),
    env.VOZ_CONTENIDO_DIR || path.join(RAIZ, 'contenido', 'voz')
  ];
}

function registroHechos(env = process.env) {
  return env.VOZ_HECHOS_FILE || path.join(RAIZ, 'data', 'voz', 'hechos.json');
}

/** Cuánto hay que acelerar una frase para que quepa en su tramo (deja 0,15 s de aire). */
function tempoPara(duracionVoz, inicio, fin) {
  const espacio = Math.max(0.5, Number(fin) - Number(inicio) - 0.15);
  if (!(duracionVoz > espacio)) return { tempo: 1, rapida: false };
  const tempo = duracionVoz / espacio;
  return tempo > TEMPO_MAX ? { tempo: TEMPO_MAX, rapida: true } : { tempo: Number(tempo.toFixed(3)), rapida: false };
}

/** Lee y revisa el guion por frases. */
function leerLineas(texto) {
  let lineas;
  try { lineas = JSON.parse(texto); } catch (_) { throw new Error('El .voz.json no es un JSON válido.'); }
  if (!Array.isArray(lineas) || !lineas.length) throw new Error('El .voz.json no trae frases.');
  return lineas.map((l, i) => {
    const inicio = Number(l.inicio); const fin = Number(l.fin); const voz = String(l.voz || '').trim();
    if (!Number.isFinite(inicio) || !Number.isFinite(fin) || fin <= inicio) throw new Error(`La frase ${i + 1} tiene mal el inicio o el fin.`);
    if (!voz) throw new Error(`La frase ${i + 1} no dice qué leer (campo "voz").`);
    return { inicio, fin, voz };
  });
}

/** Argumentos de FFmpeg para mezclar las frases sobre el video (puro, se prueba sin FFmpeg). */
function buildMezclaArgs({ video, frases, duracionS, salida }) {
  const entradas = frases.flatMap((f) => ['-i', f.path]);
  const filtros = frases.map((f, i) => {
    const ms = Math.round(f.inicio * 1000 + 80);
    return `[${i + 1}:a]atempo=${f.tempo},adelay=${ms}|${ms}[a${i}]`;
  });
  const mezcla = frases.map((_, i) => `[a${i}]`).join('');
  const filtro = `${filtros.join(';')};${mezcla}amix=inputs=${frases.length}:duration=longest:normalize=0,apad,atrim=0:${Number(duracionS).toFixed(3)}[voz]`;
  return ['-y', '-loglevel', 'error', '-i', video, ...entradas, '-filter_complex', filtro,
    '-map', '0:v', '-map', '[voz]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', salida];
}

/** Le pone la voz a un video. Devuelve { salida, avisos }. */
async function ponerVozAVideo({ video, lineas, salida, voz }, deps = {}) {
  const d = { fs: nodeFs, run: ffmpeg.run, probe: ffmpeg.probeDuration, voice: prepareVoice, env: process.env, ...deps };
  const tmp = d.fs.mkdtempSync(path.join(os.tmpdir(), 'poner-voz-'));
  const frases = []; const avisos = [];
  for (const [i, l] of lineas.entries()) {
    const dir = path.join(tmp, `f${String(i + 1).padStart(2, '0')}`);
    d.fs.mkdirSync(dir, { recursive: true });
    const v = await d.voice({ voz, texto: l.voz, dir }, { run: d.run, probe: d.probe, env: d.env, fs: d.fs });
    const { tempo, rapida } = tempoPara(v.durationS, l.inicio, l.fin);
    if (rapida) avisos.push(`La frase ${i + 1} no cabe en su tramo ni a ${TEMPO_MAX}x: acórtala ("${l.voz.slice(0, 40)}…").`);
    frases.push({ path: v.path, inicio: l.inicio, tempo });
  }
  const duracionS = (await d.probe(video)) || lineas[lineas.length - 1].fin;
  await d.run(buildMezclaArgs({ video, frases, duracionS, salida }));
  return { salida, avisos };
}

function leerHechos(fs, archivo) {
  try { return JSON.parse(fs.readFileSync(archivo, 'utf8')); } catch (_) { return {}; }
}

/** Busca en las filas los videos con su .voz.json que todavía no tienen voz. */
function pendientes({ fs = nodeFs, env = process.env } = {}) {
  const hechos = leerHechos(fs, registroHechos(env));
  const lista = [];
  for (const dir of filas(env)) {
    if (!fs.existsSync(dir)) continue;
    for (const nombre of fs.readdirSync(dir).sort()) {
      if (!/\.mp4$/i.test(nombre)) continue;
      const stem = nombre.replace(/\.mp4$/i, '');
      const guion = path.join(dir, `${stem}.voz.json`);
      if (!fs.existsSync(guion) || hechos[nombre]) continue;
      lista.push({ dir, nombre, stem, video: path.join(dir, nombre), guion });
    }
  }
  return lista;
}

/**
 * Procesa la fila: a cada video le pone la voz y lo deja en la bandeja de Jarvis con sus textos.
 * Sin voz real (VIDEO_VOZ=simulada) no manda nada a la bandeja: un video "con voz" muda no sirve.
 */
async function procesarFila({ voz } = {}, deps = {}) {
  const d = { fs: nodeFs, env: process.env, bandeja: queue.dirs(), ...deps };
  const elegida = String(voz || d.env.VIDEO_VOZ || 'simulada').toLowerCase();
  const lista = pendientes({ fs: d.fs, env: d.env });
  if (!lista.length) return { success: true, data: { hechos: [], errores: [] }, mensaje: 'No hay videos esperando voz.' };
  if (elegida === 'simulada' && !d.permitirSimulada) {
    return { success: false, error: `Hay ${lista.length} video(s) esperando voz, pero la voz está en "simulada". Pon VIDEO_VOZ=google y GOOGLE_TTS_API_KEY.` };
  }
  const archivoHechos = registroHechos(d.env);
  const hechos = leerHechos(d.fs, archivoHechos);
  const listos = []; const errores = [];
  queue.ensure(d.bandeja);
  for (const p of lista) {
    try {
      const lineas = leerLineas(d.fs.readFileSync(p.guion, 'utf8'));
      const salida = path.join(d.bandeja.pending, p.nombre);
      const r = await ponerVozAVideo({ video: p.video, lineas, salida, voz: elegida }, d);
      for (const ext of COMPANEROS) {
        const origen = path.join(p.dir, `${p.stem}.${ext}`);
        if (d.fs.existsSync(origen)) d.fs.copyFileSync(origen, path.join(d.bandeja.pending, `${p.stem}.${ext}`));
      }
      hechos[p.nombre] = { fecha: new Date().toISOString(), voz: elegida };
      listos.push({ nombre: p.nombre, avisos: r.avisos });
    } catch (e) {
      errores.push({ nombre: p.nombre, error: e.message });
    }
  }
  d.fs.mkdirSync(path.dirname(archivoHechos), { recursive: true });
  d.fs.writeFileSync(archivoHechos, JSON.stringify(hechos, null, 2));
  return { success: errores.length === 0, data: { hechos: listos, errores } };
}

function formatResultado(r) {
  if (r.error) return `🎙️ Voz de Lion: ${r.error}`;
  if (r.mensaje) return `🎙️ ${r.mensaje}`;
  const l = ['🎙️ Voz de Lion para videos ya armados'];
  for (const h of r.data.hechos) {
    l.push(`✅ ${h.nombre}: con voz y en tu bandeja. Dale ✅ en /publicar.`);
    for (const a of h.avisos) l.push(`   ⚠️ ${a}`);
  }
  for (const e of r.data.errores) l.push(`❌ ${e.nombre}: ${e.error}`);
  return l.join('\n');
}

module.exports = { tempoPara, leerLineas, buildMezclaArgs, ponerVozAVideo, pendientes, procesarFila, formatResultado, filas, registroHechos, TEMPO_MAX };
