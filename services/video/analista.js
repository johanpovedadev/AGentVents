const licenseService = require('../licenseService');
const { median } = require('../social/analytics');
const { PLANTILLAS } = require('./guion');
const { marcarMedidos } = require('./jobs');

/**
 * Analista semanal (agente 5 del plan de contenido): qué video ganó, cuál perdió y cuáles son los 7 siguientes.
 *
 * En fácil: mira los videos del día que publicaste esta semana y, para cada uno, cuántas vistas tuvo en Instagram,
 * cuántas personas escribieron GUÍA por Instagram o Messenger en las 48 horas siguientes y cuántos prospectos nuevos
 * entraron al CRM en ese tiempo. Las vistas solas no dicen si un video sirvió; los chats sí. Con eso, y con los temas
 * que más pegan en TikTok, te propone la semana siguiente con el formato de la semana tipo del plan.
 *
 * Técnico: una consulta a social.video_job con la última foto de métricas (social.media_snapshot) y el conteo de
 * mensajes entrantes (social.message). Un dato que no existe es null, nunca 0. Los prospectos vienen de Lion Platform
 * y solo para la cuenta propia de Johan.
 */

const DIA_MS = 24 * 3600 * 1000;
const VENTANA_CHATS_H = 48;

// Semana tipo del plan de contenido (sección 5): 1 de venta por cada 2 de alcance o confianza.
const SEMANA_TIPO = [
  { dia: 'Lunes', tipo: 'Alcance: un error común en WhatsApp' },
  { dia: 'Martes', tipo: 'Confianza: el agente contestando en pantalla' },
  { dia: 'Miércoles', tipo: 'Alcance: tutorial corto de WhatsApp Business' },
  { dia: 'Jueves', tipo: 'Emoción: tu historia' },
  { dia: 'Viernes', tipo: 'Venta: los cupos de fundador' },
  { dia: 'Sábado', tipo: 'Alcance: tendencia del momento con el dolor del cliente' },
  { dia: 'Domingo', tipo: 'Confianza: pregunta frecuente' }
];

const SQL_VIDEOS = `
SELECT j.id, j.titular, j.tema, j.formato, j.publicado_at, j.ig_media_id,
       s.views, s.likes, s.comments, s.shares, s.saves,
       (SELECT count(*) FROM social.message m
         WHERE m.tenant_id = j.tenant_id AND m.direction = 'INBOUND'
           AND m.sent_at >= j.publicado_at AND m.sent_at < j.publicado_at + interval '${VENTANA_CHATS_H} hours'
           AND m.body ILIKE '%gu_a%') AS chats_guia
  FROM social.video_job j
  LEFT JOIN social.account a ON a.tenant_id = j.tenant_id AND a.platform = 'instagram' AND NOT a.is_competitor
  LEFT JOIN social.media md ON md.account_id = a.id AND md.platform_media_id = j.ig_media_id
  LEFT JOIN LATERAL (SELECT * FROM social.media_snapshot ms WHERE ms.media_id = md.id ORDER BY ms.day DESC LIMIT 1) s ON TRUE
 WHERE j.tenant_id = $1 AND j.publicado_at >= $2
 ORDER BY j.publicado_at`;

const SQL_TEMAS_VIRALES = `
SELECT explicacion->>'tema' AS tema, count(*) AS videos, max(score) AS mejor_score
  FROM social.viral_video
 WHERE tenant_id = $1 AND last_seen >= $2 AND explicacion->>'tema' IS NOT NULL
 GROUP BY 1 ORDER BY count(*) DESC, max(score) DESC`;

function num(v) {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Prospectos del CRM creados en las 48 h después de publicar. null si no hay CRM para este tenant. */
function prospectosTras(prospectos, publicadoAt) {
  if (!prospectos) return null;
  const desde = new Date(publicadoAt).getTime();
  const hasta = desde + VENTANA_CHATS_H * 3600 * 1000;
  return prospectos.filter((p) => {
    const t = new Date(p.createdAt).getTime();
    return Number.isFinite(t) && t >= desde && t < hasta;
  }).length;
}

/** Ordena: primero los que trajeron conversaciones (chats + prospectos), después por vistas. Sin datos, al final. */
function ordenar(videos) {
  const conv = (v) => (v.chatsGuia || 0) + (v.prospectos || 0);
  return [...videos].sort((a, b) => conv(b) - conv(a) || (b.views ?? -1) - (a.views ?? -1));
}

/** Los 7 videos de la semana siguiente: temas propios que ganaron, luego los virales de TikTok, luego el resto. */
function proponerSemana(temasPropios, temasVirales) {
  const orden = [...new Set([...temasPropios, ...temasVirales, ...Object.keys(PLANTILLAS)].filter((t) => PLANTILLAS[t]))];
  return SEMANA_TIPO.map((d, i) => {
    const tema = orden[i % orden.length];
    return { ...d, tema, titular: PLANTILLAS[tema].titular, formato: d.dia === 'Lunes' ? 'avatar' : 'león' };
  });
}

async function analisisSemanal({ tenantId } = {}, deps = {}) {
  const d = {
    requireProduct: licenseService.requireProduct,
    now: () => new Date(),
    listProspects: null,
    marcarMedidos,
    ...deps
  };
  if (!tenantId) return { success: false, error: 'Falta el tenant.' };
  const license = await d.requireProduct(tenantId, licenseService.PRODUCTS.SOCIAL);
  if (!license.success) return license;

  const ahora = d.now();
  const avisos = [];
  const filas = await d.db.query(SQL_VIDEOS, [tenantId, new Date(ahora.getTime() - 7 * DIA_MS).toISOString()]);

  let prospectos = null;
  if (d.listProspects) {
    const r = await d.listProspects();
    if (r && r.success) prospectos = r.data || [];
    else avisos.push(`No pude leer el CRM: ${(r && r.error) || 'sin respuesta'}.`);
  }

  const videos = filas.map((f) => ({
    id: f.id,
    titular: f.titular,
    tema: f.tema || null,
    formato: f.formato || null,
    publicadoAt: f.publicado_at,
    views: num(f.views),
    likes: num(f.likes),
    saves: num(f.saves),
    shares: num(f.shares),
    chatsGuia: num(f.chats_guia),
    prospectos: prospectosTras(prospectos, f.publicado_at)
  }));
  const mediana = median(videos.map((v) => v.views).filter((v) => v !== null));
  for (const v of videos) v.vsMediana = v.views !== null && mediana ? Math.round((v.views / mediana) * 100) / 100 : null;
  if (videos.some((v) => v.views === null)) avisos.push('Algunos videos todavía no tienen vistas: el recolector los mide en su corrida diaria.');

  const ordenados = ordenar(videos);
  const temasPropios = ordenados.map((v) => v.tema).filter(Boolean);
  const virales = await d.db.query(SQL_TEMAS_VIRALES, [tenantId, new Date(ahora.getTime() - 14 * DIA_MS).toISOString()]);
  const temasVirales = virales.map((r) => r.tema);

  const medidos = await d.marcarMedidos(tenantId, { db: d.db, now: d.now });
  return {
    success: true,
    data: {
      videos: ordenados,
      ganador: ordenados[0] || null,
      perdedor: ordenados.length > 1 ? ordenados[ordenados.length - 1] : null,
      medianaVistas: mediana,
      temasVirales,
      semana: proponerSemana(temasPropios, temasVirales),
      medidos: medidos.length,
      avisos
    }
  };
}

function dato(n, palabra) {
  return n === null ? `${palabra}: sin datos aún` : `${n.toLocaleString('es-CO')} ${palabra}`;
}

function lineaVideo(v) {
  const partes = [dato(v.views, 'vistas'), dato(v.chatsGuia, 'GUÍA por DM')];
  if (v.prospectos !== null) partes.push(dato(v.prospectos, 'prospectos nuevos'));
  return `"${v.titular}" (${partes.join(', ')})`;
}

/** Mensaje para Telegram. */
function formatAnalisis(result) {
  if (!result.success) return `📊 Analista semanal: ${result.error}`;
  const a = result.data;
  const lineas = [`📊 Analista semanal: ${a.videos.length} videos del día publicados en los últimos 7 días.`];
  if (a.ganador) lineas.push(`🏆 Ganó: ${lineaVideo(a.ganador)}`);
  if (a.perdedor) lineas.push(`📉 Perdió: ${lineaVideo(a.perdedor)}`);
  if (a.videos.length === 0) lineas.push('Todavía no hay videos publicados con ✅ para medir.');
  if (a.temasVirales.length) lineas.push(`🔥 Temas que más pegan en TikTok: ${a.temasVirales.slice(0, 3).join(', ')}.`);
  lineas.push('🗓️ Próximos 7 videos:');
  for (const s of a.semana) lineas.push(`• ${s.dia} (${s.formato}) ${s.tipo}: "${s.titular}"`);
  for (const av of a.avisos) lineas.push(`⚠️ ${av}`);
  return lineas.join('\n');
}

module.exports = { analisisSemanal, formatAnalisis, proponerSemana, prospectosTras, ordenar, SEMANA_TIPO };
