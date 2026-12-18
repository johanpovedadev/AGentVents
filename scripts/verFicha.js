const { agenteBranding, formatFicha } = require('../services/branding/agenteBranding');

/**
 * Muestra la ficha del personaje del león (la que usan todos los videos). Uso:
 *   pnpm marca
 * Para cambiar algo (por ejemplo la firma), escribe solo eso en data/archivo/ficha-personaje.json:
 *   { "firma": "Tu negocio no para." }
 */
const marca = agenteBranding();
console.log(formatFicha(marca.ficha));
console.log(`\nFuente: ${marca.fuente}`);
if (marca.aviso) console.log(`⚠️ ${marca.aviso}`);
