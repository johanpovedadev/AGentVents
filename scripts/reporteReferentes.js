require('dotenv').config();

const { parseArgs, list } = require('../services/cliArgs');
const { buildReferentesReport } = require('../services/social/referentesReport');

/**
 * Reporte semanal de referentes (Martell, Hormozi y Fede Caball por defecto). Uso:
 *   node scripts/reporteReferentes.js [--tenant N]  (sin --tenant: tu negocio Lion) [--cuentas danmartell,hormozi,fedecaball] [--canales @DanMartell,@AlexHormozi] [--buscar "agendar citas whatsapp"] [--top 5] [--telegram]
 * En Oracle lo corre PM2 el domingo a las 8:00 (agentvents-referentes) con --telegram.
 * Prueba sin red: IG_VIRALES=simulado (Instagram) y sin YOUTUBE_API_KEY.
 */
async function main() {
  const a = parseArgs(process.argv.slice(2));
  // Sin --tenant, tu negocio "Lion" de Lion Platform (lo busca o lo crea con SOCIAL); el 1 es Mundo Helados.
  let tenantId = a.tenant;
  if (!tenantId) {
    const negocio = await require('../services/negocioPropio').tenantPropio();
    if (!negocio.success) {
      const texto = `📊 Reporte semanal de referentes: ${negocio.error}`;
      console.log(texto);
      if (a.telegram) await require('../services/notifier').broadcast(texto);
      process.exitCode = 1;
      return;
    }
    tenantId = negocio.id;
  }
  const r = await buildReferentesReport({
    tenantId,
    igCuentas: list(a.cuentas),
    ytCanales: list(a.canales),
    busquedas: list(a.buscar),
    top: Number(a.top || 5)
  });
  console.log(r.texto);
  if (a.telegram) await require('../services/notifier').broadcast(r.texto);
  if (!r.ok) process.exitCode = 1;
}

main()
  .catch((error) => { console.error(`Error en el reporte de referentes: ${error.message}`); process.exitCode = 1; })
  .finally(() => require('../services/social/db').close());
