const licenseService = require('../licenseService');
const { median } = require('./analytics');

/**
 * Mejores horarios para publicar, sacados de TUS propios videos (ADR-036, 23 dic 2026).
 *
 * En fácil: miramos cada video que ya subiste, a qué hora y qué día salió, y cuántas vistas sacó comparado con lo
 * normal de tu cuenta (si lo normal son 200 vistas y uno sacó 400, ese rindió 2×). Luego juntamos por franja de 2 horas
 * y por día de la semana. La franja donde tus videos rinden más es la mejor hora PARA TU público, que es lo que importa
 * (la hora de los virales de otros ya sale en el estudio de virales).
 *
 * Técnico: una consulta a social.media + la última foto de social.media_snapshot, solo cuentas propias del tenant (con
 * licencia SOCIAL), y funciones puras. Rendimiento = vistas / mediana de vistas de esa misma cuenta. Agrupado por
 * franja de 2 h y por día en hora de Bogotá (UTC-5). Un grupo con menos de 2 videos se muestra pero no se recomienda.
 * Video sin fecha o sin vistas no entra (no se inventa).
 *
 * Para recordarlo: "tu hora, no la de otros": la regla sale de tu cuenta contra tu cuenta.
 */

const OFFSET_BOGOTA_H = -5;
const MIN_POR_GRUPO = 2;
const MIN_VIDEOS = 8;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const SQL_PROPIOS = `
SELECT a.id AS account_id, a.platform, a.handle, m.published_at, s.views
  FROM social.media m
  JOIN social.account a ON a.id = m.account_id
  JOIN LATERAL (
        SELECT views FROM social.media_snapshot ms WHERE ms.media_id = m.id ORDER BY ms.day DESC LIMIT 1
       ) s ON TRUE
 WHERE a.tenant_id = $1 AND a.active AND NOT a.is_competitor
   AND m.published_at IS NOT NULL AND s.views IS NOT NULL`;

function horaBogota(fecha) {
  const t = new Date(fecha).getTime();
  if (!Number.isFinite(t)) return null;
  const d = new Date(t + OFFSET_BOGOTA_H * 3600 * 1000);
  return { hora: d.getUTCHours(), dia: d.getUTCDay() };
}

function franja2h(hora) {
  const desde = hora - (hora % 2);
  const fmt = (h) => {
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12} ${h < 12 ? 'a. m.' : 'p. m.'}`;
  };
  return `${fmt(desde)} a ${fmt((desde + 2) % 24)}`;
}

/** Cada video con su rendimiento frente a la mediana de SU cuenta. */
function conRendimiento(filas) {
  const porCuenta = new Map();
  for (const f of filas) {
    const v = Number(f.views);
    if (!Number.isFinite(v)) continue;
    if (!porCuenta.has(f.account_id)) porCuenta.set(f.account_id, []);
    porCuenta.get(f.account_id).push(v);
  }
  const normal = new Map([...porCuenta].map(([k, vs]) => [k, median(vs)]));
  return filas
    .map((f) => {
      const h = horaBogota(f.published_at);
      const base = normal.get(f.account_id);
      const v = Number(f.views);
      if (!h || !Number.isFinite(v) || !base) return null;
      return { red: f.platform, franja: franja2h(h.hora), orden: h.hora - (h.hora % 2), dia: DIAS[h.dia], rendimiento: Math.round((v / base) * 10) / 10 };
    })
    .filter(Boolean);
}

function agrupar(videos, llave) {
  const grupos = new Map();
  for (const v of videos) {
    if (!grupos.has(v[llave])) grupos.set(v[llave], []);
    grupos.get(v[llave]).push(v.rendimiento);
  }
  return [...grupos.entries()]
    .map(([nombre, rs]) => ({ nombre, videos: rs.length, mediana: Math.round(median(rs) * 10) / 10 }))
    .sort((a, b) => b.mediana - a.mediana || b.videos - a.videos || a.nombre.localeCompare(b.nombre));
}

/** Análisis puro. */
function analizarHorarios(filas) {
  const videos = conRendimiento(filas);
  const franjas = agrupar(videos, 'franja');
  const dias = agrupar(videos, 'dia');
  const confiables = (g) => g.filter((x) => x.videos >= MIN_POR_GRUPO);
  const avisos = [];
  if (videos.length < MIN_VIDEOS) avisos.push(`Solo hay ${videos.length} videos tuyos con vistas: con menos de ${MIN_VIDEOS} es una pista, no una regla. Sigue publicando en horas distintas para aprender.`);
  return { total: videos.length, franjas, dias, mejoresFranjas: confiables(franjas).slice(0, 3), mejorDia: confiables(dias)[0] || null, avisos };
}

async function mejoresHorarios({ tenantId } = {}, deps = {}) {
  const d = { requireProduct: licenseService.requireProduct, ...deps };
  if (!tenantId) return { success: false, error: 'Falta el tenant.' };
  const license = await d.requireProduct(tenantId, licenseService.PRODUCTS.SOCIAL);
  if (!license.success) return license;
  const db = d.db || require('./db');
  const filas = await db.query(SQL_PROPIOS, [tenantId]);
  return { success: true, data: analizarHorarios(filas) };
}

function formatHorarios(result) {
  if (!result.success) return `🕒 Mejores horarios: ${result.error}`;
  const h = result.data;
  if (!h.total) return '🕒 Mejores horarios: todavía no hay videos tuyos con vistas guardadas. Corre pnpm collect y vuelve a intentar.';
  const lineas = [`🕒 Mejores horarios (Bogotá), según ${h.total} videos tuyos:`];
  if (h.mejoresFranjas.length) h.mejoresFranjas.forEach((f, i) => lineas.push(`${i + 1}. ${f.nombre}: rinden ${f.mediana}× tu normal (${f.videos} videos)`));
  else lineas.push('Ninguna franja tiene 2 o más videos todavía.');
  if (h.mejorDia) lineas.push(`Mejor día: ${h.mejorDia.nombre} (${h.mejorDia.mediana}×, ${h.mejorDia.videos} videos).`);
  for (const a of h.avisos) lineas.push(`⚠️ ${a}`);
  return lineas.join('\n');
}

module.exports = { mejoresHorarios, analizarHorarios, formatHorarios, conRendimiento, franja2h, horaBogota, SQL_PROPIOS };
