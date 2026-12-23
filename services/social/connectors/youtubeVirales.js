require('dotenv').config();

const { getJson, toNumber } = require('../http');
const { normalizeVideo } = require('./youtube');
const tiktokSimulado = require('./tiktokSimulado');

/**
 * Fuente GRATIS de virales: YouTube Shorts por la YouTube Data API v3 (ADR-013, dic 2026).
 *
 * En fácil: busca en YouTube videos cortos del nicho ("agendar citas whatsapp", #pilates...), los más vistos de los
 * últimos meses en Colombia y en español, y le pasa al buscador de virales las vistas, likes y comentarios de cada
 * uno, más los suscriptores del canal. Es la API oficial de Google con la llave YOUTUBE_API_KEY que ya usa el
 * recolector: no cuesta plata, solo cuota diaria gratis.
 *
 * Técnico: misma interfaz que el conector de TikTok (mode, enabled, disabledReason, searchVideos) para que
 * viralFinder no note la diferencia.
 *   - search.list con type=video, videoDuration=short (menos de 4 min), order=viewCount, regionCode y
 *     relevanceLanguage; una llamada por palabra o hashtag.
 *   - videos.list (hasta 50 ids por llamada) para vistas, likes, comentarios y duración.
 *   - channels.list (hasta 50 canales por llamada) para los suscriptores; ocultos = null, nunca 0.
 *   - Modos: apagado (sin llave), api (con YOUTUBE_API_KEY) y simulado (YOUTUBE_VIRALES=simulado, datos fijos
 *     que no tocan la red ni se guardan).
 */

const BASE = 'https://www.googleapis.com/youtube/v3';
const MAX_POR_PAGINA = 50;
const DIAS_POR_DEFECTO = 90;
const SHORT_MAX_S = 180;

function mode(env = process.env) {
  if (String(env.YOUTUBE_VIRALES || '').trim().toLowerCase() === 'simulado') return 'simulado';
  return env.YOUTUBE_API_KEY ? 'api' : 'apagado';
}

/** true solo cuando se leen datos reales que se pueden guardar en la base. */
function enabled(env = process.env) {
  return mode(env) === 'api';
}

function disabledReason(env = process.env) {
  const m = mode(env);
  if (m === 'simulado') return 'YouTube está en modo simulado: datos de prueba que no se guardan.';
  if (m === 'apagado') return 'Falta YOUTUBE_API_KEY en el .env (es gratis: se crea en Google Cloud, YouTube Data API v3).';
  return null;
}

function partes(lista, tam) {
  const out = [];
  for (let i = 0; i < lista.length; i += tam) out.push(lista.slice(i, i + tam));
  return out;
}

function fechaDesde(dias, ahora = new Date()) {
  return new Date(ahora.getTime() - dias * 86400000).toISOString();
}

/** Un video de la API al formato común, con el canal como autor y el enlace de Shorts si es corto. */
function normalizeShort(video, canales = new Map()) {
  const base = normalizeVideo(video);
  const snippet = video.snippet || {};
  const canal = canales.get(snippet.channelId) || null;
  const stats = (canal && canal.statistics) || {};
  return {
    ...base,
    permalink: base.durationS !== null && base.durationS <= SHORT_MAX_S ? `https://www.youtube.com/shorts/${video.id}` : base.permalink,
    author: {
      handle: snippet.channelTitle || null,
      externalId: snippet.channelId || null,
      followers: !canal || stats.hiddenSubscriberCount ? null : toNumber(stats.subscriberCount),
      videoCount: canal ? toNumber(stats.videoCount) : null
    }
  };
}

/** Datos fijos para probar sin red: los mismos del simulado de TikTok, con forma de YouTube. */
function simulados(consultas) {
  return tiktokSimulado.searchItems(consultas).map((item) => normalizeShort(
    {
      id: item.id,
      snippet: { title: item.text, publishedAt: item.createTimeISO, channelId: item.authorMeta.id, channelTitle: item.authorMeta.name },
      statistics: { viewCount: item.playCount, likeCount: item.diggCount, commentCount: item.commentCount },
      contentDetails: { duration: `PT${item.videoMeta.duration}S` }
    },
    new Map([[item.authorMeta.id, { statistics: { subscriberCount: item.authorMeta.fans, videoCount: item.authorMeta.video } }]])
  ));
}

/**
 * Busca Shorts por palabras o hashtags del nicho y devuelve los videos con sus números.
 * @param {{ terms?: string[], hashtags?: string[], perTerm?: number, days?: number, region?: string, idioma?: string }} q
 */
async function searchVideos({ terms = [], hashtags = [], perTerm = 20, days, region, idioma } = {}, opts = {}) {
  const env = opts.env || process.env;
  const limpiosTerminos = terms.map((t) => String(t).trim()).filter(Boolean);
  const limpiosHashtags = hashtags.map((h) => `#${String(h).replace(/^#/, '').trim()}`).filter((h) => h.length > 1);
  const consultas = [...limpiosTerminos, ...limpiosHashtags];
  if (consultas.length === 0) throw new Error('Dame al menos una palabra o un hashtag para buscar.');
  if (mode(env) === 'simulado') return simulados(consultas);
  const reason = disabledReason(env);
  if (reason) throw new Error(reason);

  const key = encodeURIComponent(env.YOUTUBE_API_KEY);
  const max = Math.min(Math.max(1, Number(perTerm) || 20), MAX_POR_PAGINA);
  const desde = fechaDesde(Number(days || env.YOUTUBE_VIRALES_DIAS) || DIAS_POR_DEFECTO, opts.ahora);
  const regionCode = region || env.YOUTUBE_VIRALES_REGION || 'CO';
  const lang = idioma || env.YOUTUBE_VIRALES_IDIOMA || 'es';

  const ids = [];
  for (const q of consultas) {
    const body = await getJson(`${BASE}/search?part=id&type=video&videoDuration=short&order=viewCount&maxResults=${max}`
      + `&q=${encodeURIComponent(q)}&regionCode=${regionCode}&relevanceLanguage=${lang}&publishedAfter=${encodeURIComponent(desde)}&key=${key}`);
    for (const it of body.items || []) {
      const id = it.id && it.id.videoId;
      if (id && !ids.includes(id)) ids.push(id);
    }
  }
  if (ids.length === 0) return [];

  const videos = [];
  for (const grupo of partes(ids, MAX_POR_PAGINA)) {
    const body = await getJson(`${BASE}/videos?part=snippet,statistics,contentDetails&id=${grupo.join(',')}&key=${key}`);
    videos.push(...(body.items || []));
  }

  const canalIds = [...new Set(videos.map((v) => v.snippet && v.snippet.channelId).filter(Boolean))];
  const canales = new Map();
  for (const grupo of partes(canalIds, MAX_POR_PAGINA)) {
    const body = await getJson(`${BASE}/channels?part=statistics&id=${grupo.join(',')}&key=${key}`);
    for (const c of body.items || []) canales.set(c.id, c);
  }

  return videos.map((v) => normalizeShort(v, canales));
}

/** Videos recientes de prueba por canal (mismas vistas fijas del simulado de TikTok). */
function baselinesSimulados(canales) {
  const out = new Map();
  for (const canal of canales) {
    const autor = tiktokSimulado.AUTORES.find((a) => a.id === canal || a.name === canal);
    const handle = autor ? autor.name : canal;
    out.set(canal, tiktokSimulado.profileItems(handle).map((it) => ({ id: it.id, views: it.playCount })));
  }
  return out;
}

const VIDEOS_POR_CANAL = 20;

/**
 * El "normal" de cada creador: las vistas de sus Shorts recientes (los últimos 20 subidos que duran 3 min o menos).
 *
 * En fácil: para saber si un video de un canal se salió de lo normal hay que mirar los OTROS videos de ese canal, no
 * solo el que salió en la búsqueda. Esto los trae.
 *
 * Técnico: channels.list (contentDetails → lista "uploads"), playlistItems.list por canal y videos.list por grupos
 * de 50. Cuesta 1 unidad por llamada de la cuota gratis diaria (10.000): con 15 canales, unas 25 unidades.
 * @param {string[]} canales ids de canal (author.externalId)
 * @returns {Promise<Map<string, {id: string, views: number|null}[]>>}
 */
async function creatorBaselines(canales = [], opts = {}) {
  const env = opts.env || process.env;
  const ids = [...new Set((canales || []).filter(Boolean))];
  if (ids.length === 0) return new Map();
  if (mode(env) === 'simulado') return baselinesSimulados(ids);
  const reason = disabledReason(env);
  if (reason) throw new Error(reason);
  const key = encodeURIComponent(env.YOUTUBE_API_KEY);

  const uploads = new Map();
  for (const grupo of partes(ids, MAX_POR_PAGINA)) {
    const body = await getJson(`${BASE}/channels?part=contentDetails&id=${grupo.join(',')}&key=${key}`);
    for (const c of body.items || []) {
      const lista = c.contentDetails && c.contentDetails.relatedPlaylists && c.contentDetails.relatedPlaylists.uploads;
      if (lista) uploads.set(c.id, lista);
    }
  }

  const deCanal = new Map();
  for (const [canal, lista] of uploads) {
    const body = await getJson(`${BASE}/playlistItems?part=contentDetails&playlistId=${encodeURIComponent(lista)}&maxResults=${VIDEOS_POR_CANAL}&key=${key}`);
    for (const it of body.items || []) {
      const id = it.contentDetails && it.contentDetails.videoId;
      if (id) deCanal.set(id, canal);
    }
  }

  const out = new Map();
  for (const grupo of partes([...deCanal.keys()], MAX_POR_PAGINA)) {
    const body = await getJson(`${BASE}/videos?part=statistics,contentDetails&id=${grupo.join(',')}&key=${key}`);
    for (const v of body.items || []) {
      const n = normalizeVideo(v);
      if (n.durationS === null || n.durationS > SHORT_MAX_S) continue;
      const canal = deCanal.get(v.id);
      if (!out.has(canal)) out.set(canal, []);
      out.get(canal).push({ id: String(v.id), views: n.metrics.views });
    }
  }
  return out;
}

module.exports = { mode, enabled, disabledReason, searchVideos, creatorBaselines, normalizeShort, PLATFORM: 'youtube', NOMBRE: 'YouTube' };
