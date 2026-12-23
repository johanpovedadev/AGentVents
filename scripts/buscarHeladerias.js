require('dotenv').config();

const client = require('../services/lionPlatformClient');
const notifier = require('../services/notifier');
const { fetchPlaces, importHeladerias, formatSummary } = require('../services/heladeriasApify');

/**
 * Busca heladerías con domicilio en Google Maps (Apify) y las carga al CRM. Uso:
 *   APIFY_TOKEN=... node scripts/buscarHeladerias.js [ciudad] [máximo por búsqueda]
 * Ej.: node scripts/buscarHeladerias.js "Bogotá" 80   ·   node scripts/buscarHeladerias.js "Santa Marta" 40
 */
async function main() {
  const city = process.argv[2] || process.env.HELADERIAS_CIUDAD || 'Bogotá';
  const max = Number(process.argv[3] || process.env.HELADERIAS_MAX || 80);
  const places = await fetchPlaces({ token: process.env.APIFY_TOKEN, city, max });
  const result = places.success ? await importHeladerias({ client, places: places.data, city }) : places;
  const text = formatSummary(result, city);
  console.log(text);
  await notifier.broadcast(text);
  if (!result.success) process.exitCode = 1;
}

main().catch((error) => {
  console.error(`Error buscando heladerías: ${error.message}`);
  process.exitCode = 1;
});
