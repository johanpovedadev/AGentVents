require('dotenv').config();

/**
 * Manda el plan de ventas del día desde el 313 en Evolution (servidor de Oracle). Lo lanza PM2 de lunes a viernes a las
 * 9:35 (deploy/oracle/ecosystem.oracle.config.js) y termina solo.
 *
 * Apagado por defecto: solo envía con VENTAS_ENVIO=1 en el .env. Así no sale nada doble mientras siga prendida la
 * tarea de Cowork del PC que hace lo mismo. Para pasarlo al servidor: apagar esa tarea de Cowork y poner VENTAS_ENVIO=1.
 *
 * Uso: node scripts/enviarPlanVentas.js            (manda si VENTAS_ENVIO=1)
 *      node scripts/enviarPlanVentas.js --revisar  (solo revisa el plan y dice qué mandaría; no manda nada)
 */
const lionPlatformClient = require('../services/lionPlatformClient');
const notifier = require('../services/notifier');
const { createEvolutionWhatsapp } = require('../services/evolutionWhatsapp');
const S = require('../services/salesSender');
const { juezGemini } = require('../services/respuestaReal');

async function main(argv = process.argv.slice(2), env = process.env) {
  const today = S.bogota(new Date()).fecha;
  const items = S.leerPlan(today);
  if (argv.includes('--revisar')) {
    const filas = (items || []).map((it) => `${it.code}: ${S.motivoDeSalto(it, today) || 'pasa la revisión'}`);
    console.log(filas.length ? filas.join('\n') : `No hay plan de hoy (${today}) en el servidor.`);
    return 0;
  }
  if (env.VENTAS_ENVIO !== '1') {
    console.log('Envío de ventas apagado (VENTAS_ENVIO distinto de 1): no se manda nada.');
    return 0;
  }
  const r = await S.enviarPlan({
    items,
    today,
    client: lionPlatformClient,
    wa: createEvolutionWhatsapp(),
    store: S.fileStore(),
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    notify: (texto) => notifier.broadcast(texto),
    // La IA que distingue una respuesta de verdad de un saludo automático (21 dic 2026). Sin clave: no salen seguimientos.
    juez: juezGemini(env),
    env,
    maxNuevos: Number(env.VENTAS_NUEVOS_DIA) > 0 ? Number(env.VENTAS_NUEVOS_DIA) : S.MAX_NUEVOS,
    maxSeguimientos: Number(env.VENTAS_MAX_SEGUIMIENTOS) > 0 ? Number(env.VENTAS_MAX_SEGUIMIENTOS) : S.MAX_SEGUIMIENTOS
  });
  console.log(r.texto);
  return r.parado && !r.enviados.length ? 1 : 0;
}

if (require.main === module) {
  main().then((code) => { process.exitCode = code; }).catch((e) => {
    console.error(`Error inesperado: ${e.message}`);
    process.exitCode = 1;
  });
}

module.exports = { main };
