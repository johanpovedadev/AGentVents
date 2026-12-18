const nodeFs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const licenseService = require('../licenseService');
const archive = require('./archive');
const plan = require('./plan');
const ffmpeg = require('./ffmpeg');
const { prepareVoice } = require('./voice');
const { transcribeToSrt } = require('./whisper');

/**
 * Productor de video (agente 3 del plan de contenido, dic 2026).
 *
 * En fácil: le das el texto del día (o tu audio grabado) y la carpeta de tus viajes. El agente escoge 3 a 5 tomas,
 * las corta, las pone en vertical, les pega la voz, los subtítulos grandes abajo y un titular arriba, y te deja el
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
    `INSERT INTO social.video_job (tenant_id, estado, titular, texto, voz, archivo, duracion_s, clips)
     VALUES ($1, 'esperando_aprobacion', $2, $3, $4, $5, $6, $7) RETURNING id`,
    [job.tenantId, job.titular, job.texto, job.voz, job.archivo, job.duracionS, JSON.stringify(job.clips)]
  );
  return row.id;
}

/**
 * Arma un video. Opciones:
 *   tenantId, carpeta (archivo de viajes), texto, titular, voz ('simulada'|'grabada'|'clonada'), audio (si grabada),
 *   salidaDir (dónde dejar el .mp4), tomas (cuántas escoger, por defecto 5), semilla (para repetir la escogencia),
 *   evitar (rutas usadas en videos recientes).
 */
async function produceVideo(opts = {}, deps = {}) {
  const d = { ...defaultDeps(), ...deps };
  const { tenantId, carpeta, texto, titular, voz = 'simulada', audio, salidaDir, tomas = 5, evitar = [] } = opts;
  if (!tenantId) return { success: false, error: 'Falta el tenant.' };
  const license = await d.requireProduct(tenantId, licenseService.PRODUCTS.SOCIAL);
  if (!license.success) return license;

  const date = d.now();
  const semilla = opts.semilla || `${hoy(date)}-${titular || ''}`;
  const trabajo = d.fs.mkdtempSync(path.join(opts.tmpDir || os.tmpdir(), 'video-'));
  try {
    const material = archive.listMedia(carpeta, { fs: d.fs });
    if (material.length === 0) return { success: false, error: `La carpeta ${carpeta} no tiene videos ni fotos.` };

    const vozLista = await prepareVoice({ voz, texto, audio, dir: trabajo }, d);
    const escogidas = archive.pickClips(material, { count: tomas, seed: semilla, avoid: evitar });
    for (const clip of escogidas) {
      if (clip.tipo === 'video') clip.durationS = await d.probe(clip.path);
    }
    const tomasPlan = plan.buildPlan({ clips: escogidas, durationS: vozLista.durationS });

    let srtPath = vozLista.voz === 'grabada' ? await transcribeToSrt(vozLista.path, trabajo, { env: d.env, run: d.run, fs: d.fs }) : null;
    if (!srtPath && String(texto || '').trim()) {
      srtPath = path.join(trabajo, 'subtitulos.srt');
      d.fs.writeFileSync(srtPath, plan.toSrt(plan.cuesFromText(texto, vozLista.durationS)));
    }
    let titularPath = null;
    if (String(titular || '').trim()) {
      titularPath = path.join(trabajo, 'titular.srt');
      d.fs.writeFileSync(titularPath, plan.toSrt([{ start: 0, end: vozLista.durationS, text: titular.trim() }]));
    }

    const dirSalida = salidaDir || path.join(process.cwd(), 'data', 'videos');
    d.fs.mkdirSync(dirSalida, { recursive: true });
    const archivo = path.join(dirSalida, nombreSalida(titular, date));
    const args = ffmpeg.buildArgs({ plan: tomasPlan, audioPath: vozLista.path, srtPath, titularSrtPath: titularPath, output: archivo, durationS: vozLista.durationS });
    await d.run(args);

    const clips = tomasPlan.map((t) => ({ path: t.path, tipo: t.tipo, inicio: t.start, duracion: t.duration }));
    const jobId = await guardarEnCola(d.db, { tenantId, titular, texto, voz: vozLista.voz, archivo, duracionS: vozLista.durationS, clips });
    return { success: true, data: { archivo, duracionS: vozLista.durationS, voz: vozLista.voz, clips, jobId, subtitulos: Boolean(srtPath) } };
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
  return [
    `🎬 Video listo para revisar (${v.duracionS} s, voz ${v.voz}${v.subtitulos ? ', con subtítulos' : ''}).`,
    `Archivo: ${v.archivo}`,
    `Tomas: ${v.clips.map((c) => path.basename(c.path)).join(', ')}`,
    'Queda esperando tu ✅ antes de publicar.'
  ].join('\n');
}

module.exports = { produceVideo, formatResult, nombreSalida };
