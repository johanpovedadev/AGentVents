const nodeFs = require('node:fs');
const path = require('node:path');
const diag = require('./diagnosticoReels');
const registro = require('./registroExperimentos');
const formatos = require('./formatos');

/**
 * Informe Kaizen de los reels (ADR-071, 30 dic 2026). Hoy lo arma Claude; después lo manda Jarvis cada día.
 *
 * En fácil: es la reunión de cada mañana del equipo de contenido en una sola nota. Qué reels de prueba salieron,
 * cuál fue el mejor y por qué, cuáles no sirvieron y por qué, qué cambiamos en el próximo, qué virales encontramos
 * hoy y qué les copiamos, cómo van los experimentos, a qué hora compartir el mejor y cómo van los seguidores.
 *
 * Técnico: función pura `armarInforme` sobre datos ya leídos (base, Graph API o capturas), más `cargarDesdeBase`
 * para Oracle. No publica nada ni gasta IA. Usa `diagnosticoReels` (embudo de retención por etapas y ruido) y el
 * registro de experimentos.
 *
 * Para recordarlo: Kaizen es "cambio bueno" en japonés: un paso pequeño cada día, medido.
 */

// Qué cambiar en el próximo reel según dónde se cayó el mejor. Sale del kit (docs/marca/kit-de-videos.md).
const QUE_CAMBIAR = {
  'sin-reparto': 'Una sola versión por día, primer cuadro que ya se mueve y una escena del día a día (nada de letrero quieto ni fecha especial).',
  gancho: 'Cambiar solo los primeros 3 s: una escena que ella reconoce, máximo 4 palabras, y que la imagen haga lo que dice la voz.',
  historia: 'Cortar al centro: escena nueva cada 2,5 a 3 s y la respuesta justo antes del cierre, no en el segundo 5.',
  senal: 'Darle una razón para actuar: pedir el comentario CITAS en el segundo 3 a 5 con una promesa concreta, cerrar con "¿tú qué harías?" y darle a quién mandárselo.',
  rompio: 'Repetir el mismo gancho y formato con otra escena (3 versiones distintas, un día cada una).',
  'sin-datos': 'Leer la tasa de salto y el tiempo promedio en Instagram antes de cambiar nada.',
  'muy-nuevo': 'Esperar 24 h antes de juzgarlo.'
};

const NOMBRE_ETAPA = {
  'sin-reparto': 'Instagram casi no lo mostró',
  gancho: 'se va la gente en los primeros 3 s',
  historia: 'no lo ven hasta el final',
  senal: 'lo ven, pero nadie lo manda, lo guarda ni comenta',
  rompio: 'pasó del primer lote',
  'sin-datos': 'sin datos',
  'muy-nuevo': 'muy nuevo'
};

/** Número a la colombiana: 18.000.000 y 3,2. */
function cifra(n, decimales = 0) {
  return Number(n).toLocaleString('es-CO', { maximumFractionDigits: decimales });
}

function vistasTexto(v) {
  const n = diag.num(v);
  return n === null ? 'sin dato de vistas' : `${cifra(n)} vistas`;
}

function seccionReels(lote) {
  const lineas = [];
  const { filas, mejor, empatados, ruido } = lote;
  const juzgables = filas.filter((f) => !['muy-nuevo', 'sin-datos'].includes(f.etapa));
  lineas.push(`Reels de prueba medidos: ${juzgables.length}${filas.length > juzgables.length ? ` (y ${filas.length - juzgables.length} muy nuevos o sin datos)` : ''}.`);
  if (mejor) {
    lineas.push(`El mejor: "${mejor.titular}" con ${vistasTexto(mejor.views)}. Dónde se cae: ${NOMBRE_ETAPA[mejor.etapa]} (${mejor.razones.join('; ')}).`);
    if (empatados.length) {
      lineas.push(`Ojo: no le ganó de verdad a ${empatados.slice(0, 3).map((e) => `"${e.titular}" (${vistasTexto(e.views)})`).join(', ')}. La diferencia es menor que el ruido: el mismo reel puede sacar ${cifra(ruido, 1)} veces más o menos solo por azar.`);
    }
    const p = diag.probAlMenosUno(mejor.views, diag.REFERENCIAS.comentariosPorVista);
    if (p !== null && (diag.num(mejor.comments) || 0) === 0) {
      lineas.push(`Sin comentarios es lo esperado con estas vistas: con una tasa normal (0,3 %), la probabilidad de ver al menos uno era ${Math.round(p * 100)} %.`);
    }
    lineas.push(`Qué aplicamos en el próximo: ${QUE_CAMBIAR[mejor.etapa]}`);
  }
  const caidos = filas.filter((f) => f.etapa === 'sin-reparto');
  if (caidos.length) {
    lineas.push(`No sirvieron (${caidos.length}): ${caidos.slice(0, 4).map((f) => `"${f.titular}" (${vistasTexto(f.views)}: ${f.razones[0]})`).join('; ')}.`);
  }
  if (lote.duplicados.length) {
    lineas.push(`Repetidos: ${lote.duplicados.map((g) => `"${g[0].titular}" ×${g.length}`).join(', ')}. Una versión por día.`);
  }
  return lineas;
}

function seccionVirales(virales = []) {
  if (!virales.length) return ['Virales de hoy: no se encontró ninguno (revisa las palabras de búsqueda).'];
  const top = [...virales].sort((a, b) => (diag.num(b.views) || 0) - (diag.num(a.views) || 0)).slice(0, 5);
  return [
    `Hoy encontré ${top.length} virales del nicho:`,
    ...top.map((v, i) => {
      const e = v.explicacion || {};
      const porque = e.gancho ? `engancha con "${e.gancho}"${e.formato ? ` en formato ${e.formato}` : ''}` : 'sin explicación guardada';
      return `${i + 1}. ${v.autor ? `@${String(v.autor).replace(/^@/, '')}` : 'sin autor'} (${v.plataforma || 'red'}, ${vistasTexto(v.views)}): ${porque}. Para nosotros: ${e.comoAdaptarlo || 'pendiente de adaptar'}`;
    })
  ];
}

function seccionNormales(normales = []) {
  if (!normales.length) return [];
  const top = [...normales].sort((a, b) => (diag.num(b.reach) ?? diag.num(b.views) ?? 0) - (diag.num(a.reach) ?? diag.num(a.views) ?? 0)).slice(0, 5);
  return [
    `Publicaciones normales (últimos 14 días), las ${top.length} de más alcance:`,
    ...top.map((n, i) => {
      const extra = [
        diag.num(n.reach) !== null ? `${cifra(n.reach)} personas` : null,
        diag.num(n.shares) ? `${cifra(n.shares)} enviados` : null,
        diag.num(n.saves) ? `${cifra(n.saves)} guardados` : null,
        diag.num(n.skipRate) !== null ? `se va el ${Math.round(n.skipRate * 100)} % en 3 s` : null
      ].filter(Boolean).join(', ');
      return `${i + 1}. "${n.titular}": ${vistasTexto(n.views)}${extra ? ` (${extra})` : ''}`;
    })
  ];
}

function seccionHora(audiencia, opciones) {
  const franja = audiencia && audiencia.enLinea ? diag.mejorFranja(audiencia.enLinea, opciones) : null;
  if (!franja) return ['Mejor hora: no se leyó cuándo se conectan tus seguidores (Instagram lo da por la API con 100 seguidores o más).'];
  return [`Mejor hora para compartir el mejor reel a tus seguidores: ${franja.franja} (hora de Bogotá). Confianza: ${diag.confianzaHora(franja.fuerza)}.`];
}

function seccionSeguidores(audiencia) {
  const s = diag.leerSeguidores(audiencia && audiencia.seguidores);
  if (!s) return ['Seguidores: sin datos de quién llegó y quién se fue.'];
  return [`Seguidores en ${s.dias} días: llegaron ${s.nuevos} y se fueron ${s.perdidos}; ${s.lectura}.`];
}

/**
 * Arma el informe. datos: { reels, virales, experimentos, audiencia, ahora, zonaFuenteH }.
 * Devuelve { texto, lote, experimentos } (experimentos con el veredicto recalculado).
 */
function armarInforme({ reels = [], normales = [], virales = [], experimentos = [], audiencia = null, ahora = Date.now(), zonaFuenteH } = {}) {
  const lote = diag.diagnosticarLote(reels, { ahora });
  const comp = formatos.compararFormatos(reels.filter((r) => r.video), { ahora });
  const exps = registro.recalcular(experimentos, { ruido: lote.ruido });
  const fecha = new Date(ahora - 5 * 3600000).toISOString().slice(0, 10);
  const partes = [
    `📈 Informe Kaizen de reels, ${fecha}`,
    '',
    ...seccionReels(lote),
    '',
    ...(reels.some((r) => r.video) ? [...formatos.lineasFormatos(comp), ''] : []),
    ...(normales.length ? [...seccionNormales(normales), ''] : []),
    ...seccionVirales(virales),
    '',
    'Experimentos:',
    ...registro.resumen(exps).slice(0, 8).map((l) => `• ${l}`),
    '',
    ...seccionHora(audiencia, zonaFuenteH === undefined ? {} : { zonaFuenteH }),
    ...seccionSeguidores(audiencia)
  ];
  return { texto: partes.join('\n'), lote, formatos: comp, experimentos: exps };
}

const SQL_REELS = `
SELECT j.titular, j.duracion_s, j.publicado_at, j.ig_media_id, s.views, s.likes, s.comments, s.shares, s.saves,
       s.reach, s.avg_watch_s, s.skip_rate
  FROM social.video_job j
  LEFT JOIN social.account a ON a.tenant_id = j.tenant_id AND a.platform = 'instagram' AND NOT a.is_competitor
  LEFT JOIN social.media md ON md.account_id = a.id AND md.platform_media_id = j.ig_media_id
  LEFT JOIN LATERAL (SELECT * FROM social.media_snapshot ms WHERE ms.media_id = md.id ORDER BY ms.day DESC LIMIT 1) s ON TRUE
 WHERE j.tenant_id = $1 AND j.ig_media_id IS NOT NULL AND j.publicado_at >= $2
 ORDER BY j.publicado_at DESC`;

const SQL_VIRALES = `
SELECT author_handle, platform, views, explicacion
  FROM social.viral_video
 WHERE tenant_id = $1 AND first_seen >= $2
 ORDER BY views DESC NULLS LAST
 LIMIT 10`;

/** Lee de la base los reels publicados en los últimos `dias` y los virales encontrados en el último día. */
async function cargarDesdeBase(db, tenantId, { dias = 7, ahora = Date.now() } = {}) {
  const desde = new Date(ahora - dias * 86400000).toISOString();
  const ayer = new Date(ahora - 86400000).toISOString();
  const filas = await db.query(SQL_REELS, [tenantId, desde]);
  const reels = filas.map((r) => ({
    titular: r.titular,
    mediaId: r.ig_media_id,
    publishedAt: r.publicado_at,
    durationS: diag.num(r.duracion_s),
    views: diag.num(r.views),
    likes: diag.num(r.likes),
    comments: diag.num(r.comments),
    shares: diag.num(r.shares),
    saves: diag.num(r.saves),
    reach: diag.num(r.reach),
    avgWatchS: diag.num(r.avg_watch_s),
    skipRate: diag.num(r.skip_rate)
  }));
  const virales = (await db.query(SQL_VIRALES, [tenantId, ayer])).map((v) => ({
    autor: v.author_handle, plataforma: v.platform, views: diag.num(v.views), explicacion: v.explicacion || null
  }));
  return { reels, virales };
}

const DIAS_ATRAS = 14;

/** Primera línea de un texto, corta: el "titular" de una publicación normal. */
function titularDe(caption) {
  const linea = String(caption || '').split('\n').map((l) => l.trim()).find(Boolean) || 'sin texto';
  return linea.length > 60 ? `${linea.slice(0, 57)}...` : linea;
}

/**
 * Lo que corre en el servidor (ADR-072): los reels de prueba que subió la agenda (con su id de Instagram) y tus
 * publicaciones normales, todo medido en vivo por la Graph API. Una llamada por reel; nada se guarda en la base.
 * deps: { env, fs, ahora, d (carpetas de la bandeja), medir (métricas de un reel por id), propias (tus publicaciones) }.
 */
async function cargarDelServidor({ env = process.env, fs = nodeFs, ahora = Date.now(), d, medir, propias } = {}) {
  const ganadores = require('../publisher/ganadores');
  const { leerEstado } = require('../publisher/carruseles');
  const queue = require('../publisher/queue');
  const cfg = ganadores.config(env);
  const dirs = d || queue.dirs(env.PUBLICAR_DIR || undefined);
  const medirReel = medir || require('../salon/metricas').metricasReel;
  const desde = ahora - DIAS_ATRAS * 86400000;
  const publicados = ganadores.reelsPublicados({ estado: leerEstado(cfg.estado, fs), d: dirs, fs })
    .filter((r) => new Date(r.publicadoEn).getTime() >= desde);
  const reels = [];
  const errores = [];
  for (const r of publicados) {
    const m = await medirReel(r.igId, { env });
    if (m.error) errores.push(r.video);
    reels.push({ titular: r.video, video: r.video, mediaId: r.igId, publishedAt: r.publicadoEn, publicadoEn: r.publicadoEn,
      views: m.views, reach: m.reach, likes: m.likes, comments: m.comments, shares: m.shares, saves: m.saves, avgWatchS: m.avgWatchS, skipRate: m.skipRate ?? null });
  }
  let normales = [];
  try {
    const ids = new Set(publicados.map((r) => r.igId));
    const lista = await (propias || require('./connectors/instagram').fetchPropias)({ limite: 15 });
    normales = lista
      .filter((m) => !ids.has(String(m.platformMediaId)) && (!m.publishedAt || new Date(m.publishedAt).getTime() >= desde))
      .map((m) => ({ titular: titularDe(m.caption), ...m.metrics, publishedAt: m.publishedAt }));
  } catch (_) { /* sin llaves o sin red: el informe sale sin normales */ }
  return { reels, normales, errores };
}

const DIAS_GUARDADO = 30;

/**
 * Guarda el informe del día en el servidor (texto liviano) y borra los de más de 30 días. Nunca va al repo: la carpeta
 * data/informes está en .gitignore (las cifras son solo de Johan). Devuelve la ruta.
 */
function guardarInforme(texto, { dir = path.join(__dirname, '..', '..', 'data', 'informes'), fs = nodeFs, ahora = Date.now(), dias = DIAS_GUARDADO } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const fecha = new Date(ahora - 5 * 3600000).toISOString().slice(0, 10);
  const archivo = path.join(dir, `kaizen-${fecha}.txt`);
  fs.writeFileSync(archivo, `${texto}\n`);
  const limite = new Date(ahora - 5 * 3600000 - dias * 86400000).toISOString().slice(0, 10);
  for (const f of fs.readdirSync(dir)) {
    const m = /^kaizen-(\d{4}-\d{2}-\d{2})\.txt$/.exec(f);
    if (m && m[1] < limite) fs.unlinkSync(path.join(dir, f));
  }
  return archivo;
}

module.exports = { armarInforme, cargarDesdeBase, cargarDelServidor, guardarInforme, titularDe, QUE_CAMBIAR, NOMBRE_ETAPA };
