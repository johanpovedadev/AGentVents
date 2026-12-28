require('dotenv').config();

const { parseArgs } = require('../services/cliArgs');
const oficina = require('../services/oficina/oficina');

/**
 * La oficina de agentes de contenido (ADR-022). Uso:
 *   node scripts/oficina.js --estado                      tablero: qué agente está listo y qué le falta
 *   node scripts/oficina.js --tenant 1 [--telegram]       jornada de hoy (lunes estudio, diario video); con --telegram
 *                                                         te llega el resumen y el video
 * En el servidor de Oracle corre sola todos los días a las 9:00 (agentvents-oficina, ADR-024).
 *   node scripts/oficina.js --tenant 1 --solo estudio     una sola tarea: estudio | video | analista
 * Nunca publica en público: si Lion aprueba el video, queda como borrador en TikTok y Short privado en YouTube
 * (OFICINA_SUBIR, ADR-027); Instagram y Facebook esperan tu ✅ en Jarvis.
 */
/**
 * El estudio de los lunes busca primero (mismo banco de ganchos, gratis). Guarda hasta 15 virales por fuente: el
 * estudio pide mínimo 10. Sin búsquedas en el .env usa las del nicho.
 */
function buscarParaEstudio(env = process.env, banco = require('./bancoGanchos').main) {
  return async ({ tenantId }) => {
    const args = ['--tenant', String(tenantId), '--top', '15'];
    if (!String(env.VIRALES_BUSCAR || '').trim()) args.push('--buscar', BUSQUEDAS_NICHO);
    const r = await banco(args);
    return { avisos: r.ok ? r.avisos : [r.texto] };
  };
}

const BUSQUEDAS_NICHO = 'agendar citas whatsapp,automatizar whatsapp con ia,ideas para negocio de uñas,marketing para estudio de pilates';

function depsReales(env = process.env, propioId = null) {
  const db = require('../services/social/db');
  const { estudioVirales, formatEstudio } = require('../services/social/estudioVirales');
  const { videoDelDia, formatVideoDelDia } = require('../services/video/videoDelDia');
  const { analisisSemanal, formatAnalisis } = require('../services/video/analista');
  const { conRegistro } = require('../services/oficina/registro');
  // Cada tarea anota su corrida en social.job_run para la pantalla "Oficina" de Lion Platform (ADR-025).
  const lion = require('../services/oficina/lion');
  // Cada trabajo lo revisa Lion (aprueba o devuelve) y la corrida queda anotada con su veredicto.
  const anotar = (job, trabajo, resumen, esperaAprobacion) => ({ tenantId }) =>
    conRegistro({ db, job, tenantId }, async () => {
      const r = await trabajo({ tenantId });
      if (r && typeof r === 'object') r.revisionLion = lion.revisar(job, r);
      return r;
    }, { resumen, esperaAprobacion, revision: (r) => (r && r.revisionLion) || null });
  return {
    estudio: anotar('estudio', ({ tenantId }) => estudioVirales({ tenantId }, { db, buscar: buscarParaEstudio(env) }), formatEstudio),
    video: anotar('video', ({ tenantId }) => videoDelDia({ tenantId, ...oficina.opcionesVideo(env) }, { videoDeps: { db } }),
      formatVideoDelDia, (r) => Boolean(r.data && r.data.video && r.data.video.archivo)),
    analista: anotar('analista', ({ tenantId }) => analisisSemanal({ tenantId }, {
      db,
      listProspects: propioId && String(tenantId) === String(propioId) ? require('../services/lionPlatformClient').listProspects : null
    }), formatAnalisis),
    // Video aprobado: la oficina lo deja como borrador en TikTok y Short privado en YouTube (ADR-027).
    subir: (r) => require('../services/oficina/subida').subirBorradores(r, { env }),
    // El primer video con sus números y lecciones queda en el registro de videos del CRM (una sola vez, ADR-030).
    lecciones: () => require('../services/video/lecciones').registrarEnCrm(),
    formatEstudio,
    formatVideo: formatVideoDelDia,
    formatAnalista: formatAnalisis
  };
}

async function main(argv = process.argv.slice(2), { env = process.env, deps, tenantPropio = require('../services/negocioPropio').tenantPropio } = {}) {
  const a = parseArgs(argv);
  if (a.estado) return { ok: true, texto: oficina.formatEstado(oficina.estadoOficina({ env })) };
  // Sin --tenant la oficina trabaja para tu negocio "Lion" de Lion Platform (lo busca, lo crea o le prende SOCIAL si
  // falta). Antes decía "Falta el tenant" en Oracle, y el 1 es Mundo Helados (20 dic 2026).
  const propio = await tenantPropio({ env });
  if (!a.tenant && !propio.success) return { ok: false, texto: `🏢 Jornada de la oficina: ${propio.error}`, video: null };
  const tenantId = a.tenant || propio.id;
  const d = deps || depsReales(env, propio.success ? propio.id : null);
  const r = await oficina.jornada({ tenantId, solo: a.solo === true ? undefined : a.solo }, d);
  const crm = d.lecciones ? require('../services/video/lecciones').lineaCrm(await d.lecciones()) : '';
  const texto = [oficina.formatJornada(r), crm].filter(Boolean).join('\n');
  return { ok: r.success, texto, video: oficina.videoDeLaJornada(r) };
}

/**
 * Con --telegram: el resumen (con la nota del video), y si hubo video, dos mensajes más en orden: el archivo, sin
 * pie, y la descripción con hashtags sola, lista para pegar (26 dic 2026). Así te llega aunque Jarvis no vea la carpeta
 * del servidor de Oracle. Un fallo al mandar el video se avisa por texto, la descripción se manda igual y no tumba la
 * jornada.
 */
// El texto va urgente: acompaña al video que espera tu ✅ hoy (si fuera al resumen, llegaría separado del video).
async function avisar(r, {
  broadcast = (t) => require('../services/notifier').urgente(t),
  sendVideo = require('../services/telegramNotifier').sendVideo,
  enviarTexto = require('../services/telegramNotifier').postToTelegram
} = {}) {
  await broadcast([r.texto, r.video && r.video.nota].filter(Boolean).join('\n\n'));
  if (!r.video) return;
  const envio = await sendVideo({ archivo: r.video.archivo, caption: '' });
  if (!envio.success) await broadcast(`⚠️ El video quedó en el servidor (${r.video.archivo}) pero no llegó a Telegram: ${envio.error}`);
  if (r.video.texto) await enviarTexto(r.video.texto);
}

if (require.main === module) {
  main()
    .then(async (r) => {
      console.log(r.texto);
      if (parseArgs(process.argv.slice(2)).telegram) await avisar(r);
      if (!r.ok) process.exitCode = 1;
    })
    .catch((error) => { console.error(`Error en la oficina: ${error.message}`); process.exitCode = 1; })
    .finally(() => require('../services/social/db').close());
}

module.exports = { main, depsReales, avisar, buscarParaEstudio };
