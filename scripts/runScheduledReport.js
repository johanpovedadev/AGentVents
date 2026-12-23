require('dotenv').config();

const agent = require('../services/agent');
const { runScheduledReport } = require('../services/scheduledReports');
const lionPlatformClient = require('../services/lionPlatformClient');
const notifier = require('../services/notifier');
const { generateFollowUpPlan, geminiWriter, todayBogota } = require('../services/followUpPlan');
const { createEvolutionWhatsapp } = require('../services/evolutionWhatsapp');
const { juezGemini } = require('../services/respuestaReal');
const { analizarVentas, aprendizajeStore } = require('../services/ventasAprendizaje');

/** Plan de seguimiento del día: se arma con Lion Platform y se manda a Telegram. */
async function followUpPlan() {
  // Revisión antes del plan (21 dic 2026): el plan ya no trae a quien solo contestó su automático ni "nuevos" que ya
  // tenían chat en el 313. Así no importa si lo manda el servidor o la tarea de Cowork del PC.
  let wa = null;
  try { wa = createEvolutionWhatsapp(); } catch (_) { wa = null; }
  const today = todayBogota();
  const juez = juezGemini();
  // Qué mensajes funcionan (21 dic 2026): antes del plan se miran las conversaciones; el plan escribe los nuevos guiándose
  // por los que sí recibieron respuesta. El reporte con las cifras va a Jarvis solo los lunes (para no llenarte de avisos).
  let aprendizaje = null;
  try {
    const a = await analizarVentas(lionPlatformClient, { today, juez, writer: geminiWriter() });
    if (a.success) {
      aprendizaje = aprendizajeStore().load();
      if (new Date(`${today}T12:00:00Z`).getUTCDay() === 1) await notifier.broadcast(a.data);
    }
  } catch (e) {
    console.error(`No pude analizar qué mensajes funcionan: ${e.message}`);
  }
  const plan = await generateFollowUpPlan(lionPlatformClient, {
    today, writer: geminiWriter(), revisar: { wa, juez }, aprendizaje
  });
  if (plan.success) await notifier.broadcast(plan.data);
  return plan;
}

/**
 * Corre un informe y termina. Lo lanza PM2 con cron_restart y autorestart:false
 * (ver ecosystem.config.js de saas-bot). Uso: node scripts/runScheduledReport.js seguimientos
 */
runScheduledReport(process.argv[2], agent, { followUpPlan })
  .then((result) => {
    if (!result.success) {
      console.error(`Informe "${process.argv[2]}" falló: ${result.error}`);
      process.exitCode = 1;
      return;
    }
    console.log(`Informe "${process.argv[2]}" enviado a Telegram.`);
  })
  .catch((error) => {
    console.error(`Error inesperado: ${error.message}`);
    process.exitCode = 1;
  });
