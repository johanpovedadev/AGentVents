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
function depsReales(env = process.env) {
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
    estudio: anotar('estudio', ({ tenantId }) => estudioVirales({ tenantId }, { db }), formatEstudio),
    video: anotar('video', ({ tenantId }) => videoDelDia({ tenantId, ...oficina.opcionesVideo(env) }, { videoDeps: { db } }),
      formatVideoDelDia, (r) => Boolean(r.data && r.data.video && r.data.video.archivo)),
    analista: anotar('analista', ({ tenantId }) => analisisSemanal({ tenantId }, {
      db,
      listProspects: String(tenantId) === String(env.SOCIAL_TENANT_ID || '1') ? require('../services/lionPlatformClient').listProspects : null
    }), formatAnalisis),
    // Video aprobado: la oficina lo deja como borrador en TikTok y Short privado en YouTube (ADR-027).
    subir: (r) => require('../services/oficina/subida').subirBorradores(r, { env }),
    formatEstudio,
    formatVideo: formatVideoDelDia,
    formatAnalista: formatAnalisis
  };
}

async function main(argv = process.argv.slice(2), { env = process.env, deps } = {}) {
  const a = parseArgs(argv);
  if (a.estado) return { ok: true, texto: oficina.formatEstado(oficina.estadoOficina({ env })) };
  // Sin --tenant ni SOCIAL_TENANT_ID va el tenant 1, como el reporte de referentes (PR #52) y el salón: en Oracle la
  // tarea corre sin --tenant y decía "Falta el tenant".
  const r = await oficina.jornada({ tenantId: a.tenant || env.SOCIAL_TENANT_ID || '1', solo: a.solo === true ? undefined : a.solo }, deps || depsReales(env));
  return { ok: r.success, texto: oficina.formatJornada(r), video: oficina.videoDeLaJornada(r) };
}

/**
 * Con --telegram: el resumen y, si hubo video, el archivo, para que te llegue aunque Jarvis no vea la carpeta del
 * equipo donde se armó (el servidor de Oracle). Un fallo al mandar el video se avisa por texto y no tumba la jornada.
 */
async function avisar(r, { broadcast = (t) => require('../services/notifier').broadcast(t), sendVideo = require('../services/telegramNotifier').sendVideo } = {}) {
  await broadcast(r.texto);
  if (!r.video) return;
  const envio = await sendVideo(r.video);
  if (!envio.success) await broadcast(`⚠️ El video quedó en el servidor (${r.video.archivo}) pero no llegó a Telegram: ${envio.error}`);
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

module.exports = { main, depsReales, avisar };
