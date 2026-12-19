require('dotenv').config();

const crypto = require('node:crypto');
const { parseArgs } = require('../services/cliArgs');
const tiktok = require('../services/publisher/tiktokPublisher');

/**
 * Conecta tu TikTok UNA vez para que el agente pueda dejarte borradores (ADR-017).
 *
 * Paso 1: node scripts/tiktokAutorizar.js
 *   Imprime un enlace. Ábrelo, entra con tu TikTok y acepta. TikTok te manda a TIKTOK_REDIRECT_URI con ?code=...
 * Paso 2: node scripts/tiktokAutorizar.js --code EL_CODIGO
 *   Imprime el refresh token (dura 365 días). Tú lo pones en el .env como TIKTOK_REFRESH_TOKEN.
 *
 * Antes: en developers.tiktok.com tu app necesita el producto Content Posting API con el scope video.upload aprobado,
 * y TIKTOK_REDIRECT_URI registrada en la app. TIKTOK_CLIENT_KEY y TIKTOK_CLIENT_SECRET van en el .env.
 */
async function main(argv = process.argv.slice(2), { env = process.env, fetchImpl = globalThis.fetch } = {}) {
  const a = parseArgs(argv);
  if (a.code && a.code !== true) {
    const t = await tiktok.canjearCodigo(a.code, { env, fetchImpl });
    return [
      `Listo. Scope concedido: ${t.scope || 'sin dato'}.`,
      'Pon esta línea en tu .env (no la compartas con nadie):',
      `TIKTOK_REFRESH_TOKEN=${t.refreshToken}`
    ].join('\n');
  }
  const state = crypto.randomBytes(12).toString('hex');
  return [
    'Abre este enlace, entra con tu TikTok y acepta:',
    tiktok.urlAutorizacion({ env, state }),
    `Cuando TikTok te devuelva a tu página, revisa que en la dirección diga state=${state} y copia lo que va después de code=.`,
    'Luego corre: node scripts/tiktokAutorizar.js --code EL_CODIGO'
  ].join('\n');
}

if (require.main === module) {
  main().then((t) => console.log(t)).catch((e) => { console.error(`TikTok: ${e.message}`); process.exitCode = 1; });
}

module.exports = { main };
