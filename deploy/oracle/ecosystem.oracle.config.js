/**
 * AGentVents en el servidor de Oracle (PM2). Cada tarea corre a su hora (cron_restart) y termina sola.
 * Hora del servidor: America/Bogota (la pone deploy/oracle/setup.sh de saas-bot).
 * El importador de chats de WhatsApp (data/chats_entrantes) sigue en el PC: esos archivos se dejan allá.
 */
const base = {
  cwd: require('path').resolve(__dirname, '..', '..'),
  interpreter: 'node',
  watch: false,
  autorestart: false,
  max_restarts: 10,
  min_uptime: '20s',
  stop_exit_codes: [78],
  env: { NODE_ENV: 'production', TZ: 'America/Bogota' },
};

/**
 * Las tareas que no anotan sus corridas solas pasan por scripts/conRegistro.js (ADR-026), para que la pantalla
 * "Oficina" de Lion Platform muestre cuándo trabajaron y qué dijeron. `soloEstado` no guarda su mensaje (puede traer
 * nombres de clientes).
 */
function conRegistro(job, tarea, { soloEstado = false } = {}) {
  const args = [job, ...(soloEstado ? ['--solo-estado'] : []), tarea.script, ...(tarea.args ? [tarea.args] : [])].join(' ');
  return { ...tarea, script: 'scripts/conRegistro.js', args, job };
}

const tareas = [
  // Informes (antes en PM2 del PC)
  conRegistro('seguimientos', { name: 'agentvents-seguimientos', script: 'scripts/runScheduledReport.js', args: 'seguimientos', cron_restart: '0 6 * * 1-6' }),
  conRegistro('informe-ventas', { name: 'agentvents-ventas', script: 'scripts/runScheduledReport.js', args: 'ventas', cron_restart: '10 8 * * 1' }),
  // Analista de mensajes de ventas (21 dic 2026): lunes 8:15, qué primeros mensajes tuvieron respuesta de una persona y
  // cuáles no, el patrón, y guarda los que funcionaron para que el plan de las 6 a. m. se guíe por ellos. No envía nada.
  conRegistro('analista-mensajes', { name: 'agentvents-analista-mensajes', script: 'scripts/analistaMensajes.js', args: '--telegram', cron_restart: '15 8 * * 1' }, { soloEstado: true }),
  conRegistro('informe-marketing', { name: 'agentvents-marketing', script: 'scripts/runScheduledReport.js', args: 'marketing', cron_restart: '20 8 * * 1' }),
  // Redes (antes en GitHub Actions: social-collect.yml y social-inbox.yml)
  { name: 'agentvents-redes-metricas', script: 'scripts/collectSocial.js', cron_restart: '47 6 * * *' },
  { name: 'agentvents-redes-mensajes', script: 'scripts/collectMessages.js', cron_restart: '43 */2 * * *' },
  // Agente de comentarios (12 dic 2026): YouTube no tiene webhook, se revisa cada 15 min de 7 a. m. a 10 p. m.
  // Analista semanal (19 dic 2026): lunes 7:30, después de la foto de métricas de las 6:47. Manda el resumen a Jarvis.
  { name: 'agentvents-analista', script: 'scripts/analistaSemanal.js', args: '--telegram', cron_restart: '30 7 * * 1' },
  // Envío del plan de ventas por el 313 en Evolution (20 dic 2026): lunes a viernes 9:35, después del plan de las 6:00.
  // Solo manda con VENTAS_ENVIO=1 en el .env (apagado mientras siga la tarea de Cowork del PC que hace lo mismo).
  conRegistro('ventas-313', { name: 'agentvents-ventas-envio', script: 'scripts/enviarPlanVentas.js', cron_restart: '35 9 * * 1-5' }, { soloEstado: true }),
  // Blog (20 dic 2026, ADR-019): antes eran tareas de Cowork en el Chrome del PC. El reporte solo lee Google; el agente
  // deja UN borrador en Blogger (publicar espera el sí de Johan). Sin GOOGLE_BLOG_REFRESH_TOKEN avisan y no hacen nada.
  conRegistro('blog-reporte', { name: 'agentvents-blog-reporte', script: 'scripts/blogReporte.js', args: '--telegram', cron_restart: '50 5 * * 4' }),
  conRegistro('blog-agente', { name: 'agentvents-blog-agente', script: 'scripts/blogAgente.js', args: '--telegram', cron_restart: '10 6 * * 5' }),
  // Referentes (20 dic 2026): domingo 8:00, reporte de Dan Martell y Alex Hormozi (Instagram y YouTube, gratis) a Jarvis.
  conRegistro('referentes', { name: 'agentvents-referentes', script: 'scripts/reporteReferentes.js', args: '--telegram', cron_restart: '0 8 * * 0' }),
  // Oficina de contenido (20 dic 2026, ADR-024): todos los días 9:00. Lunes también el estudio de virales. Arma el video
  // con Lion sobre los fondos de la marca (tus fotos están en el PC) y te lo manda a Telegram; nunca publica.
  // Video completo sin paso manual (ADR-027): la voz de Lion con Google (ALLOW_REAL_TTS prende solo la voz, no Gemini)
  // y, si Lion lo aprueba, borrador en TikTok y Short privado en YouTube. Nunca en público.
  { name: 'agentvents-oficina', script: 'scripts/oficina.js', args: '--telegram', cron_restart: '0 9 * * *',
    env: { VIDEO_VOZ: 'google', ALLOW_REAL_TTS: '1' } },
  // Salón de pruebas de Instagram (ADR-028): cada 15 min de 7 a 22 sube lo que ya tiene tu ✅, mide a las 72 h y arma el
  // siguiente lote. Publicar siempre espera tu ✅ en /publicar de Jarvis.
  conRegistro('salon', { name: 'agentvents-salon', script: 'scripts/salonPruebas.js', args: '--telegram', cron_restart: '*/15 7-22 * * *' }),
  conRegistro('youtube-comentarios', { name: 'agentvents-youtube-comentarios', script: 'scripts/replyYoutubeComments.js', cron_restart: '*/15 7-22 * * *' }),
];

// Procesos siempre prendidos (no son tareas con hora): el receptor del "timbre" de Meta para responder comentarios.
const servicios = [
  { name: 'agentvents-webhooks', script: 'scripts/socialWebhooks.js', autorestart: true },
];

// El env de cada tarea se suma al de base (NODE_ENV y TZ siempre quedan).
module.exports = { apps: [...tareas, ...servicios].map(({ job, ...t }) => ({ ...base, ...t, env: { ...base.env, ...(t.env || {}) } })), tareas, servicios };
