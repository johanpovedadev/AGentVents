require('dotenv').config();

const { parseArgs } = require('../services/cliArgs');
const salon = require('../services/salon/salon');

/**
 * Salón de pruebas de Instagram (ADR-028). Uso:
 *   node scripts/salonPruebas.js --tenant 1 [--telegram]
 *       la vuelta automática (PM2 cada 15 min en Oracle): sube lo aprobado, mide lo que cumplió 72 h y arma el
 *       siguiente lote cuando toca. Con --telegram solo avisa si pasó algo.
 *   node scripts/salonPruebas.js armar --tenant 1 [--ronda estilos|ganchos] [--estilo comic] [--gancho nicho]
 *       [--job 123] [--forzar] [--telegram]
 *       arma un lote ya, a mano.
 * Nunca publica sin tu ✅: los lotes quedan en /publicar de Jarvis como una sola tarjeta.
 */
async function main(argv = process.argv.slice(2), { env = process.env, deps = {}, tenantPropio = require('../services/negocioPropio').tenantPropio } = {}) {
  const a = parseArgs(argv);
  // Sin --tenant, tu negocio "Lion" de Lion Platform (el 1 es Mundo Helados). Si no existe se crea con SOCIAL prendido.
  let tenantId = a.tenant;
  if (!tenantId) {
    const propio = await tenantPropio({ env });
    if (!propio.success) return { ok: false, texto: `🧪 Salón de pruebas: ${propio.error}`, mosaico: null };
    tenantId = propio.id;
  }
  const db = deps.db || require('../services/social/db');
  if (argv[0] === 'armar') {
    const r = await salon.armarLote({
      tenantId,
      ronda: a.ronda === true ? undefined : a.ronda,
      estilo: a.estilo === true ? undefined : a.estilo,
      gancho: a.gancho === true ? undefined : a.gancho,
      jobId: a.job === true ? undefined : a.job,
      forzar: Boolean(a.forzar)
    }, { db, env, ...deps });
    return { ok: r.success, texto: salon.formatLote(r), mosaico: r.success && r.data.mosaico ? r.data.mosaico : null };
  }
  const r = await salon.ciclo({ tenantId }, { db, env, ...deps });
  const armado = r.success && r.data.armado;
  return { ok: r.success, texto: salon.formatCiclo(r), mosaico: armado && armado.success && armado.data.mosaico ? armado.data.mosaico : null };
}

/** Con --telegram: el texto (si hay algo que contar) y el mosaico de vista previa del lote nuevo. */
// Urgente: acompaña la vista previa del lote que espera tu ✅.
async function avisar(r, { broadcast = (t) => require('../services/notifier').urgente(t), sendVideo = require('../services/telegramNotifier').sendVideo } = {}) {
  if (!r.texto) return;
  await broadcast(r.texto);
  if (!r.mosaico) return;
  const envio = await sendVideo({ archivo: r.mosaico, caption: '🧪 Vista previa del lote: los primeros 8 segundos de cada versión.' });
  if (!envio.success) await broadcast(`⚠️ La vista previa no llegó a Telegram: ${envio.error}`);
}

if (require.main === module) {
  main()
    .then(async (r) => {
      if (r.texto) console.log(r.texto);
      if (parseArgs(process.argv.slice(2)).telegram) await avisar(r);
      if (!r.ok) process.exitCode = 1;
    })
    .catch((error) => { console.error(`Error en el salón de pruebas: ${error.message}`); process.exitCode = 1; })
    .finally(() => require('../services/social/db').close());
}

module.exports = { main, avisar };
