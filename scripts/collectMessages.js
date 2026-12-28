require('dotenv').config();

const { collectMessages, formatSummary, shouldNotify, exitCode } = require('../services/social/inboxCollector');
const notifier = require('../services/notifier');
const db = require('../services/social/db');

/**
 * Escucha de mensajes de Instagram y Messenger (PM2 en Oracle cada 2 horas, agentvents-redes-mensajes).
 * Avisa por Telegram solo si llegaron mensajes nuevos sin responder o algo falló.
 */
async function main() {
  const outcome = await collectMessages();
  const text = formatSummary(outcome);
  console.log(text);
  // Mensajes de clientes sin responder: urgente (el cartero lo manda ya, no en el resumen).
  if (shouldNotify(outcome)) await notifier.urgente(text);
  // Solo una falla de verdad sale con 1: "todavía no está conectado" no hace saltar el aviso del vigía de Jarvis.
  process.exitCode = exitCode(outcome);
}

main()
  .catch(async (error) => {
    console.error(error.message);
    await notifier.broadcast(`❌ La escucha de mensajes de redes falló: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => db.close());
