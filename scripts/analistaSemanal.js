require('dotenv').config();

const { parseArgs } = require('../services/cliArgs');
const { analisisSemanal, formatAnalisis } = require('../services/video/analista');

/**
 * Analista semanal del video del día. Uso:
 *   node scripts/analistaSemanal.js --tenant 1 [--telegram]
 *
 * Cruza cada video publicado con sus vistas en Instagram, los mensajes con GUÍA de las 48 h siguientes y, para la
 * cuenta propia (SOCIAL_TENANT_ID), los prospectos nuevos de Lion Platform. Propone los 7 videos siguientes.
 * Solo lee y marca como "medidos" los videos de hace más de 7 días; no publica nada.
 */
async function main() {
  const a = parseArgs(process.argv.slice(2));
  const tenantId = a.tenant || process.env.SOCIAL_TENANT_ID;
  const propio = String(tenantId) === String(process.env.SOCIAL_TENANT_ID || '1');
  const result = await analisisSemanal({ tenantId }, {
    db: require('../services/social/db'),
    listProspects: propio ? require('../services/lionPlatformClient').listProspects : null
  });
  const text = formatAnalisis(result);
  console.log(text);
  if (a.telegram) await require('../services/notifier').broadcast(text);
  if (!result.success) process.exitCode = 1;
}

main()
  .catch((error) => { console.error(`Error en el analista: ${error.message}`); process.exitCode = 1; })
  .finally(() => require('../services/social/db').close());
