require('dotenv').config();

const { parseArgs, list } = require('../services/cliArgs');
const { findVirals, formatVirals } = require('../services/social/viralFinder');

/**
 * Buscador de virales. Uso:
 *   node scripts/buscarVirales.js --tenant 1 --buscar "agendar citas whatsapp" --hashtag pilates --top 5 [--fuente youtube|instagram|tiktok] [--cuentas a,b] [--telegram]
 *
 * --fuente youtube (por defecto, o VIRALES_FUENTE): YouTube Shorts gratis con YOUTUBE_API_KEY (ADR-013).
 *   YOUTUBE_VIRALES=simulado prueba con datos inventados (no toca la red, no guarda).
 * --fuente instagram --cuentas curiosfer,otra (o VIRALES_IG_CUENTAS): reels de esas cuentas Business/Creator por
 *   Business Discovery, gratis con el token de Instagram (ADR-014). IG_VIRALES=simulado para probar sin red.
 * --fuente tiktok: TIKTOK_SOURCE=simulado para probar; TIKTOK_SOURCE=apify lee TikTok de verdad y cuesta plata:
 *   necesita TIKTOK_APIFY_APROBADO=1 y APIFY_TOKEN (ver ADR-009).
 */
async function main() {
  const a = parseArgs(process.argv.slice(2));
  const result = await findVirals({
    tenantId: a.tenant || process.env.SOCIAL_TENANT_ID,
    terms: list(a.buscar),
    hashtags: list(a.hashtag),
    cuentas: list(a.cuentas || process.env.VIRALES_IG_CUENTAS),
    top: Number(a.top || 5),
    perTerm: Number(a.porBusqueda || 20),
    fuente: a.fuente || process.env.VIRALES_FUENTE || 'youtube'
  });
  const text = result.success ? formatVirals(result) : `🔥 Buscador de virales: ${result.error}`;
  console.log(text);
  if (a.telegram) await require('../services/notifier').broadcast(text);
  if (!result.success) process.exitCode = 1;
}

main()
  .catch((error) => { console.error(`Error buscando virales: ${error.message}`); process.exitCode = 1; })
  .finally(() => require('../services/social/db').close());
