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
  // Voz de Lion para videos ya armados (24 dic 2026, ADR-040): cada 15 min de día mira data/voz/pendientes y contenido/voz;
  // al que tenga su .voz.json le pone la voz y lo deja en /publicar. Solo prende la voz (ALLOW_REAL_TTS), no Gemini.
  { name: 'agentvents-poner-voz', script: 'scripts/ponerVoz.js', args: '--telegram', cron_restart: '*/15 7-22 * * *',
    env: { VIDEO_VOZ: 'google', ALLOW_REAL_TTS: '1' } },
  // Carruseles (29 dic 2026, ADR-064): 12:30 p. m., uno por día, solo los que tienen aprobado.txt (el sí de Johan a ese
  // carrusel). Las vueltas de 1:30, 2:30 y 3:30 solo sirven para reintentar; si ya salió el de hoy no hacen nada.
  conRegistro('carruseles', { name: 'agentvents-carruseles', script: 'scripts/carruselDelDia.js', args: '--telegram', cron_restart: '30 12-15 * * *' }),
  // Reels de prueba a su hora (29 dic 2026, ADR-065): cada 15 min de 7 a. m. a 8 p. m. mira contenido/programados/plan.json
  // y sube a Instagram, SOLO como reel de prueba, el que ya cumplió su hora. Johan aprobó la agenda (3 por día).
  // Escogedor de reels del día (30 dic 2026, ADR-067): 6:40 a. m., antes del primer reel (9 a. m.). Mira los virales guardados, el
  // kit y tus vistas, y escoge los 3 reels de prueba de hoy. Johan eligió 'aplicar' (30 dic): el publicador de abajo usa lo
  // escogido. Con 'avisar' solo recomienda (no toca la agenda); 'apagado' lo para. No gasta IA.
  conRegistro('selector-reels', { name: 'agentvents-selector-reels', script: 'scripts/selectorReels.js', args: '--telegram', cron_restart: '40 6 * * *',
    env: { SELECTOR_REELS: 'aplicar' } }),
  conRegistro('reels-programados', { name: 'agentvents-reels-programados', script: 'scripts/reelsProgramados.js', args: '--telegram', cron_restart: '*/15 7-20 * * *' }),
  // Reels de prueba ganadores (30 dic 2026, ADR-070): 8:30 p. m., después del último reel del día. Mide los reels de
  // prueba de hace 2 días o más y guarda los que pasan 100 vistas. Johan dijo sí al aviso (30 dic): GANADORES_REELS
  // 'avisar' le manda la lista a Jarvis para compartirlos con sus seguidores en la app. 'publicar' (además los sube a
  // TikTok borrador y YouTube privado) y GANADORES_SEMILLA=1 (el video del día parte del ganador) siguen apagados.
  conRegistro('ganadores', { name: 'agentvents-ganadores', script: 'scripts/ganadores.js', args: '--telegram', cron_restart: '30 20 * * *',
    env: { GANADORES_REELS: 'avisar' } }),
  // Informe Kaizen (31 dic 2026, ADR-072): 8:45 p. m., después de los ganadores. Mide en vivo los reels de prueba y tus
  // publicaciones normales, dice qué formato va ganando (con probabilidad) y qué mandar mañana, y te lo manda a Jarvis.
  // Guarda el texto en data/informes (se borra a los 30 días); nada va al repo. Sin IA.
  conRegistro('kaizen', { name: 'agentvents-kaizen', script: 'scripts/informeKaizen.js', args: '--telegram --guardar', cron_restart: '45 20 * * *' }),
  conRegistro('youtube-comentarios', { name: 'agentvents-youtube-comentarios', script: 'scripts/replyYoutubeComments.js', cron_restart: '*/15 7-22 * * *' }),
];

// Procesos siempre prendidos (no son tareas con hora): el receptor del "timbre" de Meta para responder comentarios.
const servicios = [
  { name: 'agentvents-webhooks', script: 'scripts/socialWebhooks.js', autorestart: true },
];

// Receptor de avisos en Python (29 dic 2026, ADR-062): apagado hasta instalarlo una vez con
// deploy/oracle/instalar_receptor.sh, que crea su entorno de Python en ~/.venvs/receptor. Sin ese entorno no se registra.
// Sale con 78 si falta configuración o el puerto 8110 está ocupado, y PM2 no lo reinicia (stop_exit_codes).
const RECEPTOR_PYTHON = process.env.RECEPTOR_PYTHON || require('path').join(require('os').homedir(), '.venvs', 'receptor', 'bin', 'python');
if (require('fs').existsSync(RECEPTOR_PYTHON)) {
  servicios.push({ name: 'agentvents-receptor', script: RECEPTOR_PYTHON, args: '-m receptor', interpreter: 'none', autorestart: true });
}

// El env de cada tarea se suma al de base (NODE_ENV y TZ siempre quedan).
module.exports = { apps: [...tareas, ...servicios].map(({ job, ...t }) => ({ ...base, ...t, env: { ...base.env, ...(t.env || {}) } })), tareas, servicios };
