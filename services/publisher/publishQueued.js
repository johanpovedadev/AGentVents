/**
 * Publica UNA pieza de la bandeja en las redes pedidas (dic 2026). Solo corre cuando Johan da ✅ en Jarvis.
 *
 * Reparto del video maestro (ADR-017): el MISMO archivo que armó el agente va a cada red por su API oficial. Nunca se
 * baja un video de TikTok para subirlo a otra red.
 *   - tiktok: queda como BORRADOR en tu bandeja de TikTok; ahí le pones la música de TikTok y lo publicas tú.
 *   - instagram: reel normal, o reel de PRUEBA si la pieza trae .prueba (solo lo ven quienes no te siguen). Con
 *     IG_AUDIO_ID o IG_AUDIO_BUSCAR le pone música de la biblioteca de Instagram por la API.
 *   - youtube: Short PRIVADO (tu borrador en YouTube Studio). Con YOUTUBE_MUSICA (ruta a una canción libre de
 *     derechos) se la mezcla bajita antes de subir, porque la API de YouTube no pone música.
 *   - facebook y linkedin: como antes.
 *   - whatsapp: NO es el video. Es la portada con el gancho y el link de Facebook en los estados del 313 (ADR-039).
 *     Va siempre de último, porque necesita el link del video ya publicado.
 *
 * Si una red falla, la pieza se queda en "pendientes" para reintentar; las redes donde ya salió quedan anotadas en el
 * .hecho y el reintento NO las vuelve a publicar. Si todas salen bien, pasa a "publicados".
 */
const nodeFs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const queue = require('./queue');
const metaPublisher = require('../metaPublisher');
const { publishToLinkedIn } = require('./linkedinPublisher');
const tiktokPublisher = require('./tiktokPublisher');
const youtubePublisher = require('./youtubePublisher');
const estadoWhatsapp = require('./estadoWhatsapp');
const ffmpeg = require('../video/ffmpeg');

function publicUrl(file, env = process.env) {
  const base = String(env.PUBLIC_MEDIA_BASE_URL || '').replace(/\/+$/, '');
  return base ? `${base}/${encodeURIComponent(file)}` : null;
}

function idDe(resultado) {
  return resultado && resultado.success && resultado.data && resultado.data.id ? String(resultado.data.id) : null;
}

/**
 * Música de Instagram: un id fijo (IG_AUDIO_ID) o la primera canción que encuentre con IG_AUDIO_BUSCAR.
 * Devuelve { opciones, aviso }. Nunca frena el reel: sin música, sale con el audio del video.
 */
async function musicaInstagram(meta, env) {
  const volumen = Number(env.IG_AUDIO_VOLUMEN || 20);
  if (env.IG_AUDIO_ID) return { opciones: { audioId: env.IG_AUDIO_ID, volumenMusica: volumen, volumenVideo: 100 }, aviso: null };
  if (!env.IG_AUDIO_BUSCAR || !meta.buscarAudio) return { opciones: {}, aviso: null };
  const r = await meta.buscarAudio({ texto: env.IG_AUDIO_BUSCAR });
  if (!r.success || !r.data.length) {
    return { opciones: {}, aviso: `Instagram salió sin música: ${r.success ? `no encontré "${env.IG_AUDIO_BUSCAR}"` : r.error}` };
  }
  return { opciones: { audioId: r.data[0].id, volumenMusica: volumen, volumenVideo: 100 }, aviso: null };
}

/** Copia del maestro con la música libre de derechos mezclada bajita, para YouTube. Sin YOUTUBE_MUSICA, el maestro. */
async function versionYoutube(item, d) {
  if (!d.env.YOUTUBE_MUSICA) return { archivo: item.ruta, limpiar: null };
  const dir = d.fs.mkdtempSync(path.join(os.tmpdir(), 'yt-'));
  const limpiar = () => d.fs.rmSync(dir, { recursive: true, force: true });
  const salida = path.join(dir, item.archivo);
  try {
    await d.run(ffmpeg.buildMusicArgs({ video: item.ruta, musica: d.env.YOUTUBE_MUSICA, salida, volumen: Number(d.env.YOUTUBE_MUSICA_VOLUMEN || 0.15) }));
  } catch (error) {
    limpiar();
    throw error;
  }
  return { archivo: salida, limpiar };
}

async function publicarYoutube(item, d) {
  if (item.tipo !== 'video') return { success: false, error: 'A YouTube solo van videos.' };
  const reason = d.youtube.disabledReason(d.env);
  if (reason) return { success: false, error: reason };
  let version;
  try {
    version = await versionYoutube(item, d);
  } catch (error) {
    return { success: false, error: `No pude mezclar la música para YouTube: ${error.message}` };
  }
  try {
    return await d.youtube.subirShort({ archivo: version.archivo, texto: item.texto }, { env: d.env });
  } finally {
    if (version.limpiar) version.limpiar();
  }
}

async function publicarInstagram(item, url, d) {
  if (item.tipo !== 'video') return d.meta.publishToInstagram({ imagenUrl: url, texto: item.texto });
  const musica = await musicaInstagram(d.meta, d.env);
  const r = await d.meta.publishInstagramReel({ videoUrl: url, texto: item.texto, esperar: d.esperar, prueba: item.prueba || undefined, ...musica.opciones });
  return musica.aviso && r.success ? { ...r, aviso: musica.aviso } : r;
}

async function publicarEn(red, item, url, d) {
  if ((red === 'instagram' || red === 'facebook') && !url) {
    return { success: false, error: 'Falta PUBLIC_MEDIA_BASE_URL (Instagram y Facebook necesitan el archivo en internet).' };
  }
  if (red === 'tiktok') {
    if (item.tipo !== 'video') return { success: false, error: 'A TikTok solo van videos desde aquí.' };
    return d.tiktok.subirBorrador({ archivo: item.ruta }, { env: d.env });
  }
  if (red === 'youtube') return publicarYoutube(item, d);
  if (red === 'instagram') return publicarInstagram(item, url, d);
  if (red === 'facebook') {
    return d.meta.publishFacebookMedia(item.tipo === 'video' ? { videoUrl: url, texto: item.texto } : { imagenUrl: url, texto: item.texto });
  }
  return item.tipo === 'video'
    ? { success: false, error: 'Videos a LinkedIn todavía no: sube una imagen o solo texto.' }
    : d.linkedin({ texto: item.texto, imagenPath: item.ruta });
}

/**
 * prueba (opcional): cambia la graduación de un reel que YA es de prueba (MANUAL ↔ SS_PERFORMANCE). Nunca vuelve de
 * prueba un reel normal ni al revés. La usa la agenda con REELS_PRUEBA_GRADUACION (ADR-070).
 */
async function publishQueued(name, redesPedidas, { d: dirs = queue.dirs(), deps = {}, prueba } = {}) {
  const d = {
    meta: deps.metaPublisher || metaPublisher,
    linkedin: deps.publishToLinkedIn || publishToLinkedIn,
    tiktok: deps.tiktokPublisher || tiktokPublisher,
    youtube: deps.youtubePublisher || youtubePublisher,
    run: deps.run || ffmpeg.run,
    fs: deps.fs || nodeFs,
    env: deps.env || process.env,
    esperar: deps.esperar
  };
  const item = queue.get(name, dirs);
  if (!item) return { success: false, error: 'No está en la bandeja (o el nombre no es válido).' };
  const graduacion = String(prueba || '').trim().toUpperCase();
  if (item.prueba && queue.GRADUACIONES.includes(graduacion)) item.prueba = graduacion;
  const redes = (redesPedidas && redesPedidas.length ? redesPedidas : item.redes).filter((r) => queue.REDES_VALIDAS.includes(r));
  // El estado del 313 lleva el link del video: se deja para el final, cuando las otras redes ya respondieron.
  redes.sort((a, b) => (a === 'whatsapp') - (b === 'whatsapp'));
  if (!redes.length) return { success: false, error: `Ninguna red válida (${queue.REDES_VALIDAS.join(', ')}).` };
  const url = publicUrl(item.archivo, deps.env);
  const resultados = {};
  const yaEstaban = [];
  for (const red of redes) {
    if (item.hecho[red]) {
      resultados[red] = { success: true, data: { id: item.hecho[red] === true ? null : item.hecho[red] }, yaPublicado: true };
      yaEstaban.push(red);
      continue;
    }
    resultados[red] = red === 'whatsapp'
      ? await (deps.estadoWhatsapp || estadoWhatsapp).dejarEnEstados(item, { resultados, env: d.env, fs: d.fs, run: d.run })
      : await publicarEn(red, item, url, d);
    if (resultados[red] && resultados[red].success) queue.marcarRedHecha(item.archivo, red, idDe(resultados[red]), dirs);
  }
  const todoBien = Object.values(resultados).every((r) => r && r.success);
  const extra = yaEstaban.length ? { yaEstaban } : {};
  if (todoBien) {
    queue.markPublished(item.archivo, dirs);
    if (item.jobId) {
      const registrar = deps.registrarPublicacion || require('../video/jobs').registrarPublicacion;
      try {
        await registrar({
          jobId: item.jobId,
          igMediaId: idDe(resultados.instagram),
          fbPostId: idDe(resultados.facebook),
          tiktokPublishId: idDe(resultados.tiktok),
          youtubeVideoId: idDe(resultados.youtube)
        });
      } catch (error) {
        return { success: true, archivo: item.archivo, resultados, ...extra, aviso: `Publicado, pero no se pudo registrar para el analista: ${error.message}` };
      }
    }
  }
  return { success: todoBien, archivo: item.archivo, resultados, ...extra };
}

/**
 * Redes a las que va un video nuevo si no se dice otra cosa: TikTok primero cuando está conectado, Instagram y Facebook
 * como antes, y YouTube solo si lo prendes con YOUTUBE_SUBIR=1 (las llaves de YouTube ya existen para responder
 * comentarios y no por eso deben empezar a subir videos). Así nada se traba en "pendientes" por una red sin llaves.
 */
function redesPorDefecto(env = process.env) {
  const redes = [];
  if (tiktokPublisher.mode(env) !== 'apagado') redes.push('tiktok');
  redes.push('instagram');
  const youtubePrendido = env.YOUTUBE_SUBIR === '1' || youtubePublisher.mode(env) === 'simulado';
  if (youtubePrendido && youtubePublisher.mode(env) !== 'apagado') redes.push('youtube');
  redes.push('facebook');
  // Gancho con el link en los estados del 313 (ADR-039): solo si la carpeta de estados está configurada.
  if (String(env.WA_ESTADOS_DIR || '').trim()) redes.push('whatsapp');
  return redes;
}

module.exports = { publishQueued, publicUrl, redesPorDefecto, musicaInstagram };
