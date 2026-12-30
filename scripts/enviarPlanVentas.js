require('dotenv').config();

/**
 * Manda el plan de ventas del día desde el 313 en Evolution (servidor de Oracle). Lo lanza PM2 de lunes a viernes a las
 * 9:35 (deploy/oracle/ecosystem.oracle.config.js) y termina solo. Primero salen los mensajes que Johan aprobó a mano en
 * el CRM (services/ventasAprobados.js) y después el plan de las 6 a. m.
 *
 * Apagado por defecto. Así no sale nada doble mientras siga prendida la tarea de Cowork del PC que hace lo mismo: para
 * pasarlo al servidor, primero se apaga esa tarea y después se prende aquí.
 *
 * Uso: node scripts/enviarPlanVentas.js            (manda, si está prendido)
 *      node scripts/enviarPlanVentas.js --revisar  (dice si está listo y qué mandaría; no manda nada)
 *      node scripts/enviarPlanVentas.js --prender  (prende el envío; no manda nada en ese momento)
 *      node scripts/enviarPlanVentas.js --apagar   (lo apaga)
 */
const lionPlatformClient = require('../services/lionPlatformClient');
const notifier = require('../services/notifier');
const { createEvolutionWhatsapp } = require('../services/evolutionWhatsapp');
const S = require('../services/salesSender');
const { leerAprobados } = require('../services/ventasAprobados');
const { juezGemini } = require('../services/respuestaReal');

/** Lista de chequeo: interruptor, 313, plan y aprobados. Solo lee. Muestra códigos, no teléfonos ni nombres. */
async function revisar({ today, items, client, crearWa, interruptor }) {
  const lineas = [`Envío de ventas: ${interruptor.prendido() ? 'PRENDIDO' : 'apagado (--prender para prenderlo)'}`];
  try {
    lineas.push((await crearWa().isConnected()) ? '313 conectado en Evolution: OK' : '313 NO conectado: en Jarvis /vincular johan313');
  } catch (e) {
    lineas.push(`No pude revisar el 313 en Evolution: ${e.message}`);
  }
  const aprobados = await leerAprobados(client);
  lineas.push(...aprobados.avisos);
  lineas.push(items ? `Plan de hoy (${today}): ${items.length} mensajes` : `No hay plan de hoy (${today}) en el servidor.`);
  lineas.push(`Aprobados a mano: ${aprobados.items.length}`);
  for (const it of [...aprobados.items, ...(items || [])]) lineas.push(`${it.code}: ${S.motivoDeSalto(it, today) || 'pasa la revisión'}`);
  return lineas.join('\n');
}

async function main(argv = process.argv.slice(2), env = process.env, deps = {}) {
  const today = deps.today || S.bogota(new Date()).fecha;
  const client = deps.client || lionPlatformClient;
  const crearWa = deps.crearWa || (() => createEvolutionWhatsapp());
  const interruptor = deps.interruptor || S.interruptor(env);
  if (argv.includes('--prender') || argv.includes('--apagar')) {
    const prender = argv.includes('--prender') && !argv.includes('--apagar');
    interruptor.poner(prender);
    console.log(prender ? 'Envío de ventas PRENDIDO: sale de lunes a viernes a las 9:35.' : 'Envío de ventas apagado.');
    return 0;
  }
  const items = S.leerPlan(today, deps.planDir);
  if (argv.includes('--revisar')) {
    console.log(await revisar({ today, items, client, crearWa, interruptor }));
    return 0;
  }
  if (!interruptor.prendido()) {
    console.log('Envío de ventas apagado: no se manda nada.');
    return 0;
  }
  const aprobados = await leerAprobados(client);
  const notify = deps.notify || ((texto) => notifier.broadcast(texto));
  const r = await S.enviarPlan({
    items: [...aprobados.items, ...(items || [])],
    today,
    client,
    wa: crearWa(),
    store: deps.store || S.fileStore(),
    sleep: deps.sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms))),
    now: deps.now,
    notify: (texto) => notify([texto, ...aprobados.avisos].join('\n')),
    // La IA que distingue una respuesta de verdad de un saludo automático (21 dic 2026). Sin clave: no salen seguimientos.
    juez: deps.juez || juezGemini(env),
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
