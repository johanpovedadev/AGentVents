require('dotenv').config();

const { subirElDeHoy } = require('../services/publisher/carruseles');

/**
 * Sube el carrusel que toca hoy (ADR-062). Uso:
 *   node scripts/carruselDelDia.js [--telegram]   sube el siguiente aprobado y avisa en Jarvis
 *   node scripts/carruselDelDia.js --simular      solo dice cuál tocaría; no publica nada
 * Pausa: CARRUSELES_AUTO=0 en el .env, o borrar el aprobado.txt de su carpeta.
 */
async function main(argv = process.argv.slice(2), { subir = subirElDeHoy, avisar = (t) => require('../services/notifier').urgente(t) } = {}) {
  let r;
  try {
    r = await subir({ simular: argv.includes('--simular') });
  } catch (error) {
    r = { success: false, texto: `⚠️ El carrusel del día no pudo correr: ${error.message}`, avisar: true };
  }
  if (r.avisar && argv.includes('--telegram')) await avisar(r.texto);
  return r;
}

if (require.main === module) {
  main().then((r) => { console.log(r.texto); if (!r.success) process.exitCode = 1; });
}

module.exports = { main };
