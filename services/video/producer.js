const nodeFs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const licenseService = require('../licenseService');
const archive = require('./archive');
const plan = require('./plan');
const ffmpeg = require('./ffmpeg');
const { prepareVoice } = require('./voice');
const { transcribeToSrt } = require('./whisper');
const formatos = require('./formato');
const subtitulosAss = require('./subtitulosAss');
const pruebaSocial = require('./pruebaSocial');

/**
 * Productor de video (agente 3 del plan de contenido, dic 2026).
 *
 * En fácil: le das el texto del día (o tu audio grabado) y la carpeta de tus viajes. El agente cambia de toma cada 3 segundos,
 * las corta, las pone en vertical, les pega la voz, una línea de subtítulos palabra por palabra, el titular los primeros
 * 3 segundos y la tarjeta del dato real con su fuente (ADR-053), y te deja el
 * video listo en una carpeta. NO publica nada: el video queda "esperando tu ✅".
 *
 * Técnico: pipeline de pasos pequeños (archivo → voz → plan → subtítulos → FFmpeg → cola). Cada paso es un módulo
 * que se prueba solo, y las dependencias (FFmpeg, ffprobe, base, licencias) se inyectan para probar sin nada real.
 */

function defaultDeps() {
  return {
    fs: nodeFs,
    run: ffmpeg.run,
    probe: ffmpeg.probeDuration,
    requireProduct: licenseService.requireProduct,
    db: null,
    env: process.env,
    fetchImpl: globalThis.fetch,
    now: () => new Date()
  };
}

function hoy(date) {
  return date.toISOString().slice(0, 10);
}

/** Nombre del archivo de salida a partir del titular: "2026-12-18_cuanto-pierdes.mp4". */
function nombreSalida(titular, date) {
  const slug = String(titular || 'video').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'video';
  return `${hoy(date)}_${slug}.mp4`;
}

async function guardarEnCola(db, job) {
  if (!db) return null;
  const [row] = await db.query(
    `INSERT INTO social.video_job (tenant_id, estado, formato, titular, texto, voz, archivo, duracion_s, clips, tema, viral_permalink)
     VALUES ($1, 'esperando_aprobacion', $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
    [job.tenantId, job.formato, job.titular, job.texto, job.voz, job.archivo, job.duracionS, JSON.stringify(job.clips), job.tema || null, job.viralPermalink || null]
  );
  return row.id;
}

/**
 * Arma un video. Opciones:
 *   tenantId, carpeta (archivo de viajes), texto, titular, voz ('simulada'|'grabada'|'clonada'), audio (si grabada),
 *   salidaDir (dónde dejar el .mp4), tomas (cuántos clips distintos escoger como máximo, por defecto 8),
 *   segundosToma (cambio de toma cada 3 s por defecto), saturacion (colores vivos: 1,5 por defecto; VIDEO_SATURACION), semilla (para repetir la escogencia),
 *   evitar (rutas usadas en videos recientes),
 *   formato ('auto' por defecto: avatar el día del avatar y león los demás; o 'personaje', 'avatar', 'viajes'),
 *   avatar (video del avatar de Johan, ya con su voz), diaAvatar ('lunes' por defecto), personaje ('leon').
 */
// Fondos propios de la marca (tools/dibujarFondos.py): Lion es animado y no necesita tus fotos para salir.
const FONDOS_DIR = path.join(__dirname, '..', '..', 'assets', 'fondos');

/**
 * Lo que va detrás del video. Tus fotos y videos de viaje si están en este equipo. Si no están (por ejemplo en el
 * servidor de Oracle, adonde no se suben) y el video es con Lion, sale sobre los fondos de la marca y lo avisa. Los
 * videos solo de viajes sí necesitan tus fotos: ahí el error sigue.
 */
function materialDeFondo({ carpeta, formato, fondosDir = FONDOS_DIR }, fs) {
  let material = [];
  try {
    material = archive.listMedia(carpeta, { fs });
  } catch (error) {
    if (formato !== 'personaje') throw error;
  }
  if (material.length > 0 || formato !== 'personaje') return { material, aviso: null };
  return {
    material: archive.listMedia(fondosDir, { fs }),
    aviso: 'En este equipo no están tus fotos de viaje: Lion salió sobre los fondos de la marca.'
  };
}

async function produceVideo(opts = {}, deps = {}) {
  const d = { ...defaultDeps(), ...deps };
  const { tenantId, carpeta, texto, titular, voz = 'simulada', audio, salidaDir, tomas = 8, evitar = [] } = opts;
  const segundosToma = plan.segundosPorToma(opts.segundosToma);
  if (!tenantId) return { success: false, error: 'Falta el tenant.' };
  const license = await d.requireProduct(tenantId, licenseService.PRODUCTS.SOCIAL);
  if (!license.success) return license;

  const date = d.now();
  let elegido;
  try {
    elegido = formatos.resolverFormato({ formato: opts.formato, avatar: opts.avatar, date, diaAvatar: opts.diaAvatar });
  } catch (error) {
    return { success: false, error: error.message };
  }
  const semilla = opts.semilla || `${hoy(date)}-${titular || ''}`;
  const trabajo = d.fs.mkdtempSync(path.join(opts.tmpDir || os.tmpdir(), 'video-'));
  try {
    const esAvatar = elegido.formato === 'avatar';
    const { material, aviso: avisoMaterial } = esAvatar
      ? { material: [{ path: opts.avatar, tipo: 'video' }], aviso: null }
      : materialDeFondo({ carpeta, formato: elegido.formato, fondosDir: opts.fondosDir }, d.fs);
    if (material.length === 0) return { success: false, error: `La carpeta ${carpeta} no tiene videos ni fotos.` };
    const poses = elegido.formato === 'personaje' ? formatos.posesDe(opts.personaje || 'leon', { fs: d.fs }) : null;

    // En el avatar la voz ya viene dentro del video del avatar.
    const vozPedida = esAvatar ? { voz: 'grabada', texto, audio: opts.avatar, dir: trabajo } : { voz, texto, audio, dir: trabajo };
    const vozLista = await prepareVoice(vozPedida, d);
    const necesarias = Math.min(tomas, plan.tomasPara(vozLista.durationS, segundosToma));
    const escogidas = esAvatar ? material : archive.pickClips(material, { count: necesarias, seed: semilla, avoid: evitar });
    for (const clip of escogidas) {
      if (clip.tipo === 'video') clip.durationS = await d.probe(clip.path);
    }
    // El avatar habla con su propia voz: va de corrido, sin cortes, para que la boca coincida con el audio.
    const tomasPlan = esAvatar
      ? [{ path: opts.avatar, tipo: 'video', start: 0, duration: vozLista.durationS, loop: false }]
      : plan.buildPlan({ clips: escogidas, durationS: vozLista.durationS, segundosToma });

    // Whisper (voz grabada) trae sus propios tiempos en SRT; si no, la línea palabra por palabra sale del texto (ADR-053).
    const srtPath = vozLista.voz === 'grabada' ? await transcribeToSrt(vozLista.path, trabajo, { env: d.env, run: d.run, fs: d.fs }) : null;
    const cues = plan.cuesFromText(texto, vozLista.durationS, { maxWords: subtitulosAss.MAX_PALABRAS });
    const personaje = poses
      ? { ...poses, habla: cues.length ? cues.map((c) => ({ start: c.start, end: c.end })) : [{ start: 0, end: vozLista.durationS }] }
      : null;
    // El dato real del estudio de pilates sale en tarjeta, con su fuente; o la captura real si Johan la dejó (sin nombres).
    const prueba = esAvatar ? null : pruebaSocial.pruebaEnCues(cues, vozLista.durationS);
    const capturaPrueba = opts.pruebaImagen || d.env.VIDEO_PRUEBA_IMAGEN || null;
    const pruebaImagen = prueba && capturaPrueba && d.fs.existsSync(capturaPrueba)
      ? { imagen: capturaPrueba, start: prueba.start, end: prueba.end }
      : null;
    let assPath = null;
    const cuesAss = srtPath ? [] : cues;
    if (cuesAss.length || String(titular || '').trim() || prueba) {
      assPath = path.join(trabajo, 'subtitulos.ass');
      d.fs.writeFileSync(assPath, subtitulosAss.buildAss({ cues: cuesAss, titular, durationS: vozLista.durationS, prueba: prueba && { ...prueba, conImagen: Boolean(pruebaImagen) } }));
    }

    const dirSalida = salidaDir || path.join(process.cwd(), 'data', 'videos');
    d.fs.mkdirSync(dirSalida, { recursive: true });
    const archivo = path.join(dirSalida, nombreSalida(titular, date));
    const args = ffmpeg.buildArgs({ plan: tomasPlan, audioPath: vozLista.path, srtPath, assPath, fuentesDir: subtitulosAss.FUENTES_DIR, pruebaImagen, output: archivo, durationS: vozLista.durationS, personaje, saturacion: ffmpeg.saturacionDe(opts.saturacion ?? d.env.VIDEO_SATURACION) });
    await d.run(args);

    const clips = tomasPlan.map((t) => ({ path: t.path, tipo: t.tipo, inicio: t.start, duracion: t.duration }));
    const jobId = await guardarEnCola(d.db, { tenantId, formato: elegido.formato, tema: opts.tema, viralPermalink: opts.viralPermalink, titular, texto, voz: vozLista.voz, archivo, duracionS: vozLista.durationS, clips });
    const aviso = [elegido.aviso, avisoMaterial].filter(Boolean).join(' ') || null;
    return { success: true, data: { formato: elegido.formato, aviso, archivo, duracionS: vozLista.durationS, voz: vozLista.voz, clips, jobId, subtitulos: Boolean(srtPath || cuesAss.length), prueba: prueba ? (pruebaImagen ? 'captura' : 'tarjeta') : null } };
  } catch (error) {
    return { success: false, error: error.message };
  } finally {
    d.fs.rmSync(trabajo, { recursive: true, force: true });
  }
}

/** Texto para Telegram cuando el video queda listo. */
function formatResult(result) {
  if (!result.success) return `🎬 No se pudo armar el video: ${result.error}`;
  const v = result.data;
  const nombres = { personaje: 'con el león', avatar: 'con tu avatar', viajes: 'solo con tus viajes' };
  return [
    `🎬 Video ${nombres[v.formato] || ''} listo para revisar (${v.duracionS} s, voz ${v.voz}${v.subtitulos ? ', con subtítulos' : ''}).`.replace('  ', ' '),
    ...(v.aviso ? [`⚠️ ${v.aviso}`] : []),
    `Archivo: ${v.archivo}`,
    `Tomas: ${v.clips.map((c) => path.basename(c.path)).join(', ')}`,
    'Queda esperando tu ✅ antes de publicar.'
  ].join('\n');
}

module.exports = { materialDeFondo, FONDOS_DIR, produceVideo, formatResult, nombreSalida };
