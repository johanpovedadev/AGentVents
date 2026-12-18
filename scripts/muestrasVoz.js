require('dotenv').config();
const { generarMuestras, formatMuestras } = require('../services/branding/muestrasVoz');

/**
 * Muestras de voz de Lion. Uso (en el PC, con la llave de Google en el .env):
 *   ALLOW_REAL_AI=1 pnpm muestras-voz
 * Deja un .mp3 por voz en data/videos/muestras-voz/. Usa la cuota gratis de Google Text-to-Speech.
 */
generarMuestras()
  .then((r) => { console.log(formatMuestras(r)); if (!r.success) process.exitCode = 1; })
  .catch((error) => { console.error(`Error en las muestras de voz: ${error.message}`); process.exitCode = 1; });
