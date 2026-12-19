require('dotenv').config();

const { parseArgs } = require('../services/cliArgs');
const { prepararReelsDePrueba, formatReelsDePrueba } = require('../services/publisher/reelsDePrueba');

/**
 * Reels de prueba de Instagram para tu video ganador (ADR-017). Uso:
 *   node scripts/reelsDePrueba.js --tenant 1 [--versiones 2] [--graduacion MANUAL|SS_PERFORMANCE] [--telegram]
 * Deja las versiones en /publicar; nada sale sin tu ✅ en Jarvis. Necesita FFmpeg y el video maestro en este equipo.
 */
async function main(argv = process.argv.slice(2), deps = {}) {
  const a = parseArgs(argv);
  const result = await prepararReelsDePrueba({
    tenantId: a.tenant || process.env.SOCIAL_TENANT_ID,
    versiones: Number(a.versiones || 2),
    graduacion: a.graduacion || process.env.IG_PRUEBA_GRADUACION || 'MANUAL'
  }, { db: deps.db || require('../services/social/db'), ...deps });
  return { ok: result.success, texto: formatReelsDePrueba(result) };
}

if (require.main === module) {
  main()
    .then(async (r) => {
      console.log(r.texto);
      if (parseArgs(process.argv.slice(2)).telegram) await require('../services/notifier').broadcast(r.texto);
      if (!r.ok) process.exitCode = 1;
    })
    .catch((error) => { console.error(`Error en los reels de prueba: ${error.message}`); process.exitCode = 1; })
    .finally(() => require('../services/social/db').close());
}

module.exports = { main };
