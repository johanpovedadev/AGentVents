require('dotenv').config();

const { parseArgs } = require('../services/cliArgs');
const { seleccionar } = require('../services/publisher/selectorReels');

/**
 * Escogedor de los 3 reels de prueba del día (ADR-067). Corre en Oracle a las 6:40 a. m., antes del reel de las 7. Uso:
 *   node scripts/selectorReels.js [--telegram]   escoge y manda la recomendación a Jarvis
 *   node scripts/selectorReels.js --simular      escoge y muestra, sin guardar nada
 *   node scripts/selectorReels.js --rehacer      vuelve a escoger hoy aunque ya haya escogido
 * Modo (SELECTOR_REELS): avisar (por defecto, no toca la agenda), aplicar (la agenda de hoy usa lo escogido), apagado.
 * Solo lee la base (virales guardados) y las vistas de tus reels: no gasta IA.
 */
async function main(argv = process.argv.slice(2), deps = {}) {
  const a = parseArgs(argv);
  const env = deps.env || process.env;
  let r;
  try {
    const tenantId = a.tenant || env.SOCIAL_TENANT_ID;
    const db = deps.db !== undefined ? deps.db : (tenantId && env.DATABASE_URL ? require('../services/social/db') : null);
    r = await (deps.seleccionar || seleccionar)({ env, tenantId, db, simular: Boolean(a.simular), rehacer: Boolean(a.rehacer) });
  } catch (error) {
    r = { success: false, texto: `⚠️ El escogedor de reels no pudo correr: ${error.message}`, avisar: true };
  }
  if (r.avisar && a.telegram) await (deps.avisar || ((t) => require('../services/notifier').broadcast(t)))(r.texto);
  return r;
}

if (require.main === module) {
  main()
    .then((r) => { console.log(r.texto); if (!r.success) process.exitCode = 1; })
    .finally(() => { try { require('../services/social/db').close(); } catch (_) { /* sin base */ } });
}

module.exports = { main };
