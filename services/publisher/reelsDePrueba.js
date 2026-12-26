const nodeFs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const licenseService = require('../licenseService');
const { median } = require('../social/analytics');
const ganchos = require('../social/ganchos');
const { TITULAR_POR_TIPO } = require('../video/guion');
const plan = require('../video/plan');
const ffmpeg = require('../video/ffmpeg');
const subtitulosAss = require('../video/subtitulosAss');
const { enviarABandeja } = require('../video/bandeja');

/**
 * Reels de prueba (trial reels de Instagram, ADR-017).
 *
 * En fácil: cuando uno de tus videos rinde 2× o más de lo normal de TU cuenta, este agente saca 2 versiones del
 * mismo video con OTRO gancho en los primeros 3 segundos (los tipos que más ganan en el banco de ganchos) y las deja
 * en Jarvis como reels de prueba. Un reel de prueba solo lo ven personas que NO te siguen: así pruebas qué gancho
 * engancha más sin llenar a tus seguidores con el mismo video. Tú das ✅ y salen; después, en la app de Instagram,
 * decides cuál pasa a tus seguidores (o, con SS_PERFORMANCE, Instagram lo pasa solo si le va bien).
 *
 * Técnico:
 *   - Ganador = vistas ≥ 2× la mediana de tus videos del día publicados en los últimos 14 días (mínimo 3 para tener
 *     mediana). Los que ya son pruebas (es_prueba_de) no cuentan.
 *   - Cada versión: FFmpeg tapa el titular de arriba los primeros 3 s y pone el gancho nuevo (buildGanchoArgs).
 *   - Queda en la bandeja con redes = instagram y un .prueba con la graduación; una fila nueva en social.video_job con
 *     es_prueba_de = el video original. Nada se publica sin tu ✅.
 *   - El video maestro tiene que estar en el equipo donde corre esto (data/videos).
 */

const DIA_MS = 24 * 3600 * 1000;
const SCORE_GANADOR = 2;
const MIN_VIDEOS = 3;
const VERSIONES = 2;

const SQL_PUBLICADOS = `
SELECT j.id, j.titular, j.texto, j.tema, j.archivo, j.publicado_at, s.views
  FROM social.video_job j
  LEFT JOIN social.account a ON a.tenant_id = j.tenant_id AND a.platform = 'instagram' AND NOT a.is_competitor
  LEFT JOIN social.media md ON md.account_id = a.id AND md.platform_media_id = j.ig_media_id
  LEFT JOIN LATERAL (SELECT * FROM social.media_snapshot ms WHERE ms.media_id = md.id ORDER BY ms.day DESC LIMIT 1) s ON TRUE
 WHERE j.tenant_id = $1 AND j.publicado_at >= $2 AND j.es_prueba_de IS NULL
 ORDER BY j.publicado_at`;

// Ya se le sacaron pruebas: no repetir.
const SQL_CON_PRUEBAS = 'SELECT DISTINCT es_prueba_de AS id FROM social.video_job WHERE tenant_id = $1 AND es_prueba_de IS NOT NULL';

function num(v) {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

/** Videos que rindieron 2× o más de tu mediana. Función pura. */
function ganadores(videos) {
  const conVistas = (videos || []).filter((v) => num(v.views) !== null);
  if (conVistas.length < MIN_VIDEOS) return [];
  const m = median(conVistas.map((v) => num(v.views)));
  if (!m) return [];
  return conVistas
    .map((v) => ({ ...v, views: num(v.views), vsMediana: Math.round((num(v.views) / m) * 100) / 100 }))
    .filter((v) => v.vsMediana >= SCORE_GANADOR)
    .sort((a, b) => b.vsMediana - a.vsMediana);
}

/**
 * Ganchos nuevos para las versiones: primero los tipos que más ganan en el banco, luego el resto, sin repetir el
 * titular que ya tiene el video.
 */
function ganchosParaVersiones(banco, titularActual, cuantos = VERSIONES) {
  const orden = [...new Set([...ganchos.rankingTipos(banco).map((t) => t.tipo), ...Object.keys(TITULAR_POR_TIPO)])];
  return orden
    .filter((tipo) => TITULAR_POR_TIPO[tipo] && TITULAR_POR_TIPO[tipo] !== String(titularActual || '').trim())
    .slice(0, Math.max(1, cuantos))
    .map((tipo) => ({ tipo, titular: TITULAR_POR_TIPO[tipo] }));
}

function nombreVersion(archivo, tipo) {
  const base = path.basename(archivo).replace(/\.[^.]+$/, '');
  return `${base}_prueba-${tipo.replace(/_/g, '-')}.mp4`;
}

async function guardarJob(db, tenantId, original, version) {
  if (!db) return null;
  const [row] = await db.query(
    `INSERT INTO social.video_job (tenant_id, estado, titular, texto, archivo, tema, es_prueba_de)
     VALUES ($1, 'esperando_aprobacion', $2, $3, $4, $5, $6) RETURNING id`,
    [tenantId, version.titular, original.texto, version.archivo, original.tema || null, original.id]
  );
  return row ? row.id : null;
}

/**
 * Arma las versiones de prueba de tus videos ganadores y las deja en la bandeja de Jarvis.
 * Opciones: tenantId, versiones (2), graduacion ('MANUAL' por defecto o 'SS_PERFORMANCE'), salidaDir.
 */
async function prepararReelsDePrueba(opts = {}, deps = {}) {
  const d = {
    requireProduct: licenseService.requireProduct,
    db: null,
    fs: nodeFs,
    run: ffmpeg.run,
    now: () => new Date(),
    cargarGanchos: async (tenantId, db) => (db ? ganchos.ganchosValidados(db, tenantId) : []),
    enviarABandeja,
    ...deps
  };
  const { tenantId } = opts;
  const graduacion = String(opts.graduacion || 'MANUAL').toUpperCase();
  if (!tenantId) return { success: false, error: 'Falta el tenant.' };
  if (!['MANUAL', 'SS_PERFORMANCE'].includes(graduacion)) return { success: false, error: 'La graduación es MANUAL o SS_PERFORMANCE.' };
  const license = await d.requireProduct(tenantId, licenseService.PRODUCTS.SOCIAL);
  if (!license.success) return license;

  const desde = new Date(d.now().getTime() - 14 * DIA_MS).toISOString();
  const publicados = await d.db.query(SQL_PUBLICADOS, [tenantId, desde]);
  const yaProbados = new Set((await d.db.query(SQL_CON_PRUEBAS, [tenantId])).map((r) => String(r.id)));
  const candidatos = ganadores(publicados).filter((v) => !yaProbados.has(String(v.id)));
  const avisos = [];
  if (publicados.filter((v) => num(v.views) !== null).length < MIN_VIDEOS) {
    avisos.push(`Necesito al menos ${MIN_VIDEOS} videos publicados con vistas en los últimos 14 días para saber cuál se salió de lo normal.`);
  }
  const banco = await d.cargarGanchos(tenantId, d.db);
  const listos = [];
  for (const original of candidatos.slice(0, 1)) {
    if (!original.archivo || !d.fs.existsSync(original.archivo)) {
      avisos.push(`"${original.titular}" ganó (${original.vsMediana}× tu normal), pero su video no está en este equipo (${original.archivo || 'sin ruta'}).`);
      continue;
    }
    const salidaDir = opts.salidaDir || path.dirname(original.archivo);
    for (const g of ganchosParaVersiones(banco, original.titular, opts.versiones || VERSIONES)) {
      const tmp = d.fs.mkdtempSync(path.join(os.tmpdir(), 'prueba-'));
      try {
        const srt = path.join(tmp, 'gancho.srt');
        d.fs.writeFileSync(srt, plan.toSrt([{ start: 0, end: 3, text: g.titular }]));
        const archivo = path.join(salidaDir, nombreVersion(original.archivo, g.tipo));
        await d.run(ffmpeg.buildGanchoArgs({ video: original.archivo, ganchoSrtPath: srt, salida: archivo, fuentesDir: subtitulosAss.FUENTES_DIR }));
        const version = { ...g, archivo };
        version.jobId = await guardarJob(d.db, tenantId, original, version);
        version.enBandeja = d.enviarABandeja({ archivo, titular: g.titular, texto: original.texto, jobId: version.jobId, redes: ['instagram'], prueba: graduacion });
        listos.push({ original: { id: original.id, titular: original.titular, vsMediana: original.vsMediana }, ...version });
      } catch (error) {
        avisos.push(`No pude armar la versión "${g.titular}": ${error.message}`);
      } finally {
        d.fs.rmSync(tmp, { recursive: true, force: true });
      }
    }
  }
  return { success: true, data: { graduacion, candidatos: candidatos.length, versiones: listos, avisos } };
}

/** Mensaje para Telegram. */
function formatReelsDePrueba(result) {
  if (!result.success) return `🧪 Reels de prueba: ${result.error}`;
  const r = result.data;
  const lineas = [];
  if (r.versiones.length === 0) lineas.push('🧪 Reels de prueba: ningún video tuyo rindió 2× o más de tu normal esta vez, así que no armé versiones.');
  else {
    const o = r.versiones[0].original;
    lineas.push(`🧪 "${o.titular}" rindió ${o.vsMediana}× tu normal. Armé ${r.versiones.length} versiones con otro gancho en los primeros 3 s:`);
    for (const v of r.versiones) lineas.push(`• "${v.titular}" → en /publicar como ${v.enBandeja}`);
    lineas.push(r.graduacion === 'MANUAL'
      ? 'Con ✅ salen como reels de prueba (solo para quien no te sigue). Después tú decides en Instagram cuál pasa a tus seguidores.'
      : 'Con ✅ salen como reels de prueba; Instagram pasa a tus seguidores el que funcione bien.');
  }
  for (const a of r.avisos) lineas.push(`⚠️ ${a}`);
  return lineas.join('\n');
}

module.exports = { prepararReelsDePrueba, formatReelsDePrueba, ganadores, ganchosParaVersiones, nombreVersion, SCORE_GANADOR };
