require('dotenv').config();

const { revisarLlaves, formatLlaves } = require('../services/social/revisarLlaves');

/**
 * Revisa si las llaves de Instagram y YouTube del .env siguen funcionando. Uso: pnpm revisar-llaves [--telegram]
 * No muestra ninguna llave. Sale con código 1 si alguna falla.
 */
async function main() {
  const r = await revisarLlaves();
  const text = formatLlaves(r);
  console.log(text);
  if (process.argv.includes('--telegram')) await require('../services/notifier').broadcast(text);
  if (r.some((x) => x.ok === false)) process.exitCode = 1;
}

main().catch((error) => { console.error(`Error revisando llaves: ${error.message}`); process.exitCode = 1; });
