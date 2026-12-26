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
 * Con enviarVideo (24 dic 2026), Jarvis además le manda a Johan el archivo con voz y el texto para pegar: ahora él
 * los sube por su cuenta. Si el archivo pasa de 50 MB (límite de Telegram), queda solo en la bandeja y se avisa.
 *
 * Técnico: cada frase es un audio aparte; si no cabe en su tramo se acelera hasta 1,35x (atempo) y se le avisa; luego
 * se mezclan con adelay + amix y se copian los cuadros del video tal cual (-c:v copy). Las dependencias (FFmpeg, voz,
 * fs) se inyectan para probar sin gastar nada.
 *
 * Música y efectos (24 dic 2026, ADR-044): si el video ya suena, su sonido queda bajito debajo de la voz y se agacha
 * más mientras Lion habla (ducking, con sidechaincompress), como la radio cuando entra el locutor.
 */

const TEMPO_MAX = 1.35;
const FONDO_VOLUMEN = 0.5; // el sonido del video, a la mitad; mientras Lion habla baja más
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

const AIRE = 0.08; // silencio mínimo entre dos frases

/**
 * Dónde y a qué velocidad va cada frase para que NUNCA suenen dos a la vez (25 dic 2026).
 * En fácil: cada frase puede usar su tramo y el silencio que queda antes de la siguiente; si aun así no cabe a 1,35x,
 * la siguiente espera a que termine (se corre un poquito) en vez de montarse encima.
 * Técnico: planificador voraz (greedy): inicio = max(inicio del guion, fin real de la anterior + aire); el espacio llega
 * hasta el inicio de la siguiente frase (o el final del video); tempo = duración / espacio, entre 1 y TEMPO_MAX.
 * Devuelve por frase { inicio, tempo, fin, corrida (s de retraso), rapida } y si la última se pasa del video.
 */
function programarFrases(lineas, duraciones, duracionVideo) {
  let libre = 0;
  const plan = lineas.map((l, i) => {
    const inicio = Math.max(l.inicio, i ? libre + AIRE : 0);
    const limite = i + 1 < lineas.length ? Math.max(lineas[i + 1].inicio, l.fin) : Math.max(duracionVideo || 0, l.fin);
    const espacio = Math.max(0.5, limite - inicio - AIRE);
    const bruto = duraciones[i] / espacio;
    const tempo = Math.min(TEMPO_MAX, Math.max(1, Number(bruto.toFixed(3))));
    const fin = inicio + duraciones[i] / tempo;
    libre = fin;
    return { inicio: Number(inicio.toFixed(3)), tempo, fin: Number(fin.toFixed(3)), corrida: Number((inicio - l.inicio).toFixed(3)), rapida: bruto > TEMPO_MAX };
  });
  const sobra = duracionVideo ? Number((libre - duracionVideo).toFixed(3)) : 0;
  return { plan, pasaDelFinal: sobra > 0 ? sobra : 0 };
}

/**
 * Quita el silencio del principio y del final del audio de Google (25 dic 2026): esa cola contaba como si Lion
 * estuviera hablando y hacía que las frases "no cupieran". Devuelve { path, durationS }; si algo falla, el original.
 */
async function recortarSilencio(v, dir, d) {
  if (v.voz === 'simulada') return v;
  const salida = path.join(dir, 'voz-recortada.wav');
  const corte = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.04';
  try {
    await d.run(['-y', '-loglevel', 'error', '-i', v.path, '-af', `${corte},areverse,${corte},areverse`, salida]);
    const durationS = await d.probe(salida);
    return durationS && durationS >= 0.2 ? { ...v, path: salida, durationS } : v;
  } catch (_) {
    return v;
  }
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
function buildMezclaArgs({ video, frases, duracionS, salida, fondo = false }) {
  const entradas = frases.flatMap((f) => ['-i', f.path]);
  const filtros = frases.map((f, i) => {
    const ms = Math.round(f.inicio * 1000 + 80);
    return `[${i + 1}:a]atempo=${f.tempo},adelay=${ms}|${ms}[a${i}]`;
  });
  const mezcla = frases.map((_, i) => `[a${i}]`).join('');
  const largo = `apad,atrim=0:${Number(duracionS).toFixed(3)}`;
  const soloVoz = `${filtros.join(';')};${mezcla}amix=inputs=${frases.length}:duration=longest:normalize=0,${largo}`;
  const formato = 'aformat=sample_rates=44100:channel_layouts=stereo';
  const filtro = !fondo ? `${soloVoz}[voz]` : [
    `${soloVoz},${formato},asplit=2[lion][llave]`,
    `[0:a:0]${formato},volume=${FONDO_VOLUMEN},${largo}[musica]`,
    '[musica][llave]sidechaincompress=threshold=0.015:ratio=1.6:attack=20:release=400[bajita]',
    '[lion][bajita]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95:level=false[voz]'
  ].join(';');
  return ['-y', '-loglevel', 'error', '-i', video, ...entradas, '-filter_complex', filtro,
    '-map', '0:v', '-map', '[voz]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', salida];
}

/** Le pone la voz a un video. Devuelve { salida, avisos, fondo } (fondo: si quedó su música debajo). */
async function ponerVozAVideo({ video, lineas, salida, voz }, deps = {}) {
  const d = { fs: nodeFs, run: ffmpeg.run, probe: ffmpeg.probeDuration, suena: ffmpeg.probeSonido, voice: prepareVoice, env: process.env, ...deps };
  const tmp = d.fs.mkdtempSync(path.join(os.tmpdir(), 'poner-voz-'));
  const voces = []; const avisos = [];
  for (const [i, l] of lineas.entries()) {
    const dir = path.join(tmp, `f${String(i + 1).padStart(2, '0')}`);
    d.fs.mkdirSync(dir, { recursive: true });
    const v = await d.voice({ voz, texto: l.voz, dir }, { run: d.run, probe: d.probe, env: d.env, fs: d.fs });
    voces.push(await recortarSilencio(v, dir, d));
  }
  const duracionS = (await d.probe(video)) || lineas[lineas.length - 1].fin;
  const { plan, pasaDelFinal } = programarFrases(lineas, voces.map((v) => v.durationS), duracionS);
  const frases = plan.map((p, i) => {
    const corta = `"${lineas[i].voz.slice(0, 40)}…"`;
    if (p.corrida > 0.3) avisos.push(`La frase ${i + 1} entra ${p.corrida.toFixed(1)} s tarde para no montarse en la anterior: acorta la anterior o esta (${corta}).`);
    else if (p.rapida) avisos.push(`La frase ${i + 1} va a ${TEMPO_MAX}x y casi no cabe: acórtala (${corta}).`);
    return { path: voces[i].path, inicio: p.inicio, tempo: p.tempo };
  });
  if (pasaDelFinal > 0) avisos.push(`La voz se pasa ${pasaDelFinal.toFixed(1)} s del final del video y se corta: acorta las últimas frases.`);
  const fondo = await d.suena(video);
  await d.run(buildMezclaArgs({ video, frases, duracionS, salida, fondo }));
  return { salida, avisos, fondo };
}

/**
 * Videos ya hechos que toca repetir: los que se piden por nombre (rehacer: 'a.mp4,b' o 'todos') y, solos, los que
 * recibieron la voz antes del ADR-044 y perdieron su música. Los que ya se publicaron no se repiten solos.
 * Los borra de `hechos` para que la fila los tome otra vez y devuelve sus nombres.
 */
async function reabrir({ hechos, rehacer }, d) {
  const pedidos = String(rehacer || '').split(',').map((x) => x.trim().replace(/\.mp4$/i, '')).filter(Boolean);
  const reabiertos = [];
  for (const nombre of Object.keys(hechos)) {
    const video = filas(d.env).map((dir) => path.join(dir, nombre)).find((f) => d.fs.existsSync(f));
    if (!video) continue;
    let toca = pedidos.includes('todos') || pedidos.includes(nombre.replace(/\.mp4$/i, ''));
    if (!toca && hechos[nombre].fondo === undefined) {
      const publicado = d.fs.existsSync(path.join(d.bandeja.done, nombre));
      toca = !publicado && await d.suena(video);
      if (!toca) hechos[nombre].fondo = false; // ya se revisó: no se vuelve a mirar cada 15 minutos
    }
    // Versión corregida del mismo video (archivo .version distinto al que se anotó): reemplaza a la anterior.
    if (!toca) toca = versionDe(d.fs, video) !== (hechos[nombre].version || '') && !d.fs.existsSync(path.join(d.bandeja.done, nombre));
    if (toca) { delete hechos[nombre]; reabiertos.push(nombre); }
  }
  return reabiertos;
}

/** Versión de la pieza: lo que diga su archivo .version ('' si no tiene). Se sube cuando se corrige un video ya enviado. */
function versionDe(fs, video) {
  const archivo = video.replace(/\.mp4$/i, '.version');
  return fs.existsSync(archivo) ? fs.readFileSync(archivo, 'utf8').trim() : '';
}

function leerHechos(fs, archivo) {
  try { return JSON.parse(fs.readFileSync(archivo, 'utf8')); } catch (_) { return {}; }
}

/** Busca en las filas los videos con su .voz.json que todavía no tienen voz. */
function pendientes({ fs = nodeFs, env = process.env, hechos = leerHechos(fs, registroHechos(env)) } = {}) {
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
async function procesarFila({ voz, rehacer } = {}, deps = {}) {
  const d = { fs: nodeFs, env: process.env, bandeja: queue.dirs(), suena: ffmpeg.probeSonido, ...deps };
  const elegida = String(voz || d.env.VIDEO_VOZ || 'simulada').toLowerCase();
  const archivoHechos = registroHechos(d.env);
  const hechos = leerHechos(d.fs, archivoHechos);
  const antes = JSON.stringify(hechos);
  const reabiertos = await reabrir({ hechos, rehacer }, d);
  const lista = pendientes({ fs: d.fs, env: d.env, hechos });
  const guardar = () => {
    d.fs.mkdirSync(path.dirname(archivoHechos), { recursive: true });
    d.fs.writeFileSync(archivoHechos, JSON.stringify(hechos, null, 2));
  };
  if (!lista.length) {
    if (JSON.stringify(hechos) !== antes) guardar();
    return { success: true, data: { hechos: [], errores: [] }, mensaje: 'No hay videos esperando voz.' };
  }
  if (elegida === 'simulada' && !d.permitirSimulada) {
    return { success: false, error: `Hay ${lista.length} video(s) esperando voz, pero la voz está en "simulada". Pon VIDEO_VOZ=google y GOOGLE_TTS_API_KEY.` };
  }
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
      hechos[p.nombre] = { fecha: new Date().toISOString(), voz: elegida, fondo: r.fondo, version: versionDe(d.fs, p.video) };
      const envio = d.enviarVideo ? await enviarArchivo(salida, p, d) : null;
      listos.push({ nombre: p.nombre, avisos: r.avisos, fondo: r.fondo, repetido: reabiertos.includes(p.nombre), ...(envio ? { envio } : {}) });
    } catch (e) {
      errores.push({ nombre: p.nombre, error: e.message });
    }
  }
  guardar();
  return { success: errores.length === 0, data: { hechos: listos, errores } };
}

const MAX_TELEGRAM_MB = 49; // la API de bots recibe videos de hasta 50 MB

/** Descripción y hashtags listos para pegar en redes: el .txt de la pieza tal cual, sin títulos ni notas ('' si no hay). */
function textoParaPegar(p, fs) {
  const f = path.join(p.dir, `${p.stem}.txt`);
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : '';
}

/** Hasta 3 intentos (pausas de 4 y 10 s): un "fetch failed" suelto dejó 3 videos sin llegar (25 dic 2026). */
async function conReintentos(fn, d) {
  const esperar = d.esperar || ((ms) => new Promise((ok) => setTimeout(ok, ms)));
  let error = 'Telegram no lo recibió';
  for (const [i, pausa] of [0, 4000, 10000].entries()) {
    if (pausa) await esperar(pausa);
    try {
      const r = await fn();
      if (r && r.success) return { success: true, ...(i ? { intentos: i + 1 } : {}) };
      error = (r && r.error) || error;
    } catch (e) {
      error = e.message;
    }
  }
  return { success: false, error: `${error} (3 intentos)` };
}

/**
 * Le manda a Johan el video con voz por Jarvis, para que lo suba él (24 dic 2026). Desde el 26 dic van DOS mensajes,
 * en orden: primero el video, sin pie; después uno con solo la descripción y los hashtags, para copiar y pegar en
 * las redes. Los avisos para él (frases largas, versión nueva) nunca van en esos dos: van en el resumen. Si el video
 * no llega, el texto se manda igual (el video sigue en /publicar).
 */
async function enviarArchivo(archivo, p, d) {
  let envio;
  try {
    const mb = d.fs.statSync(archivo).size / (1024 * 1024);
    envio = mb > MAX_TELEGRAM_MB
      ? { success: false, error: `pesa ${mb.toFixed(1)} MB y Telegram recibe hasta 50 MB; está en la bandeja` }
      : await conReintentos(() => d.enviarVideo({ archivo, caption: '' }), d);
  } catch (e) {
    envio = { success: false, error: e.message };
  }
  const texto = textoParaPegar(p, d.fs);
  if (texto && d.enviarTexto) {
    const t = await conReintentos(() => d.enviarTexto(texto), d);
    envio.texto = t.success ? true : t.error;
  }
  return envio;
}

function formatResultado(r) {
  if (r.error) return `🎙️ Voz de Lion: ${r.error}`;
  if (r.mensaje) return `🎙️ ${r.mensaje}`;
  const l = ['🎙️ Voz de Lion para videos ya armados'];
  for (const h of r.data.hechos) {
    if (h.envio && h.envio.success) l.push(`✅ ${h.nombre}: con voz. Te mandé el archivo para que lo subas (también está en /publicar).`);
    else l.push(`✅ ${h.nombre}: con voz y en tu bandeja. Dale ✅ en /publicar.`);
    if (h.envio && !h.envio.success) l.push(`   ⚠️ No te pude mandar el archivo: ${h.envio.error}`);
    if (h.envio && h.envio.texto === true) l.push('   📝 Te mandé aparte la descripción con los hashtags, lista para pegar.');
    else if (h.envio && typeof h.envio.texto === 'string') l.push(`   ⚠️ No te pude mandar la descripción: ${h.envio.texto}`);
    if (h.repetido) l.push('   🔁 Es una versión nueva: usa esta y borra la anterior.');
    if (h.fondo) l.push('   🎵 Su música quedó bajita debajo de la voz.');
    for (const a of h.avisos) l.push(`   ⚠️ ${a}`);
  }
  for (const e of r.data.errores) l.push(`❌ ${e.nombre}: ${e.error}`);
  return l.join('\n');
}

module.exports = { programarFrases, recortarSilencio, AIRE, textoParaPegar, MAX_TELEGRAM_MB, tempoPara, leerLineas, buildMezclaArgs, ponerVozAVideo, pendientes, procesarFila, formatResultado, filas, registroHechos, TEMPO_MAX };
