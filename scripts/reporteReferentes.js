require('dotenv').config();

const { parseArgs, list } = require('../services/cliArgs');
const fs = require('fs');
const path = require('path');
const { buildReferentesReport, yaSalioEstaSemana } = require('../services/social/referentesReport');

// Cuándo salió el último reporte. data/ se conserva entre actualizaciones (instalar_agentvents.sh la pasa).
const MARCA = path.join(__dirname, '..', 'data', 'referentes', 'ultimo_reporte.json');

function leerMarca() {
  try { return JSON.parse(fs.readFileSync(MARCA, 'utf8')).enviado; } catch { return null; }
}

function guardarMarca() {
  fs.mkdirSync(path.dirname(MARCA), { recursive: true });
  fs.writeFileSync(MARCA, JSON.stringify({ enviado: new Date().toISOString() }));
}

/**
 * Reporte semanal de referentes (Martell, Hormozi y Fede Caball por defecto). Uso:
 *   node scripts/reporteReferentes.js [--tenant N]  (sin --tenant: tu negocio Lion) [--cuentas danmartell,hormozi,fedecaball] [--canales @DanMartell,@AlexHormozi] [--buscar "agendar citas whatsapp"] [--top 5] [--telegram]
 * En Oracle lo corre PM2 el domingo a las 8:00 (agentvents-referentes) con --telegram.
 * Prueba sin red: IG_VIRALES=simulado (Instagram) y sin YOUTUBE_API_KEY.
 * Sale máximo una vez cada 6 días aunque PM2 la arranque más veces (por ejemplo al actualizar); --forzar la corre igual.
 */
async function main() {
  const a = parseArgs(process.argv.slice(2));
  if (!a.forzar && yaSalioEstaSemana(leerMarca())) {
    console.log('Reporte de referentes: ya salió esta semana; no lo repito (usa --forzar para correrlo igual).');
    return;
  }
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
  if (a.telegram) {
    await require('../services/notifier').broadcast(r.texto);
    guardarMarca();
  }
  if (!r.ok) process.exitCode = 1;
}

main()
  .catch((error) => { console.error(`Error en el reporte de referentes: ${error.message}`); process.exitCode = 1; })
  .finally(() => require('../services/social/db').close());
