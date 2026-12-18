const { agenteBranding, formatFicha } = require('../services/branding/agenteBranding');

/**
 * Muestra la ficha del personaje del león (la que usan todos los videos). Uso:
 *   pnpm marca
 * Para cambiar algo (por ejemplo el nombre), escribe solo eso en data/archivo/ficha-personaje.json:
 *   { "nombre": "Pacho" }
 */
const marca = agenteBranding();
console.log(formatFicha(marca.ficha));
console.log(`\nFuente: ${marca.fuente}`);
if (marca.aviso) console.log(`⚠️ ${marca.aviso}`);
