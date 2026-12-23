require('dotenv').config();

const { parseArgs } = require('../services/cliArgs');
const { analisisSemanal, formatAnalisis } = require('../services/video/analista');

/**
 * Analista semanal del video del día. Uso:
 *   node scripts/analistaSemanal.js --tenant 1 [--telegram]
 *
 * Cruza cada video publicado con sus vistas en Instagram, los mensajes con GUÍA de las 48 h siguientes y, para la
 * cuenta propia (tu negocio Lion), los prospectos nuevos de Lion Platform. Propone los 7 videos siguientes.
 * Solo lee y marca como "medidos" los videos de hace más de 7 días; no publica nada.
 */
async function main() {
  const a = parseArgs(process.argv.slice(2));
  // Sin --tenant, tu negocio "Lion" de Lion Platform (lo busca o lo crea con SOCIAL); el 1 es Mundo Helados.
  const negocio = await require('../services/negocioPropio').tenantPropio();
  const tenantId = a.tenant || (negocio.success ? negocio.id : null);
  const propio = negocio.success && String(tenantId) === String(negocio.id);
  const db = require('../services/social/db');
  // La corrida queda en social.job_run para la pantalla "Oficina" de Lion Platform (ADR-025).
  const result = await require('../services/oficina/registro').conRegistro({ db, job: 'analista', tenantId }, () => analisisSemanal({ tenantId }, {
    db,
    listProspects: propio ? require('../services/lionPlatformClient').listProspects : null
  }), { resumen: formatAnalisis, revision: (r) => require('../services/oficina/lion').revisar('analista', r) });
  const text = formatAnalisis(result);
  console.log(text);
  if (a.telegram) await require('../services/notifier').broadcast(text);
  if (!result.success) process.exitCode = 1;
}

main()
  .catch((error) => { console.error(`Error en el analista: ${error.message}`); process.exitCode = 1; })
  .finally(() => require('../services/social/db').close());
