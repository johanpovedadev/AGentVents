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
 * Nunca publica: el video queda en la bandeja de Jarvis esperando tu ✅. No se programa solo: eso lo decide Johan.
 */
function depsReales(env = process.env) {
  const db = require('../services/social/db');
  const { estudioVirales, formatEstudio } = require('../services/social/estudioVirales');
  const { videoDelDia, formatVideoDelDia } = require('../services/video/videoDelDia');
  const { analisisSemanal, formatAnalisis } = require('../services/video/analista');
  return {
    estudio: ({ tenantId }) => estudioVirales({ tenantId }, { db }),
    video: ({ tenantId }) => videoDelDia({ tenantId, ...oficina.opcionesVideo(env) }, { videoDeps: { db } }),
    analista: ({ tenantId }) => analisisSemanal({ tenantId }, {
      db,
      listProspects: String(tenantId) === String(env.SOCIAL_TENANT_ID || '1') ? require('../services/lionPlatformClient').listProspects : null
    }),
    formatEstudio,
    formatVideo: formatVideoDelDia,
    formatAnalista: formatAnalisis
  };
}

async function main(argv = process.argv.slice(2), { env = process.env, deps } = {}) {
  const a = parseArgs(argv);
  if (a.estado) return { ok: true, texto: oficina.formatEstado(oficina.estadoOficina({ env })) };
  const r = await oficina.jornada({ tenantId: a.tenant || env.SOCIAL_TENANT_ID, solo: a.solo === true ? undefined : a.solo }, deps || depsReales(env));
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
