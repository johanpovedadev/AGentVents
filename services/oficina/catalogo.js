const ecosystem = require('../../deploy/oracle/ecosystem.oracle.config');

/**
 * Catálogo de los agentes que Lion Platform muestra en la pantalla "Oficina" (ADR-025).
 *
 * En fácil: es la lista de empleados con su puesto y su horario. El horario NO se escribe aquí: se toma de la tarea de
 * PM2 del servidor (ecosystem.oracle.config.js), para que si cambias la hora allá, la pantalla también cambie.
 *
 * Técnico: `job` es el nombre con que cada corrida queda en social.job_run; `pm2` la tarea que lo despierta; `cron`
 * sale de esa tarea salvo cuando el agente solo corre algunos días dentro de ella (el estudio, solo los lunes).
 */
const AGENTES = [
  { job: 'collect', nombre: 'Recolector de métricas', rol: 'trae las vistas de tus videos de Instagram, YouTube y TikTok', haciendo: 'midiendo las vistas de tus videos', pm2: 'agentvents-redes-metricas' },
  { job: 'inbox', nombre: 'Escucha de mensajes', rol: 'lee los mensajes de Instagram y Messenger, como los que dicen GUÍA', haciendo: 'leyendo tus mensajes nuevos', pm2: 'agentvents-redes-mensajes' },
  { job: 'estudio', nombre: 'Investigador de virales', rol: 'estudia qué duración, hora y gancho rinden más', haciendo: 'estudiando los virales de la semana', pm2: 'agentvents-oficina', cron: '0 9 * * 1' },
  { job: 'video', nombre: 'Editor del video del día', rol: 'arma el video con Lion: el mejor de 4 guiones según el juez ciego, descripción con CITAS y voz', haciendo: 'armando el video del día con Lion', pm2: 'agentvents-oficina' },
  { job: 'analista', nombre: 'Analista semanal', rol: 'mide qué video trajo chats con GUÍA y propone la semana', haciendo: 'midiendo qué video trajo chats con GUÍA', pm2: 'agentvents-analista' },
  // Los demás agentes que ya corren en el servidor (20 dic 2026, ADR-026): anotan sus corridas con scripts/conRegistro.js.
  { job: 'referentes', nombre: 'Espía de referentes', rol: 'mira qué publican Dan Martell, Alex Hormozi y el nicho', haciendo: 'revisando las cuentas de referentes', pm2: 'agentvents-referentes' },
  { job: 'youtube-comentarios', nombre: 'Agente de comentarios', rol: 'contesta los comentarios de YouTube', haciendo: 'contestando comentarios de YouTube', pm2: 'agentvents-youtube-comentarios' },
  { job: 'blog-reporte', nombre: 'Reportero del blog', rol: 'mira Search Console y AdSense y elige qué entradas mejorar', haciendo: 'leyendo las visitas del blog', pm2: 'agentvents-blog-reporte' },
  { job: 'blog-agente', nombre: 'Escritor del blog', rol: 'deja un borrador mejorado en Blogger (publicar espera tu sí)', haciendo: 'escribiendo el borrador del blog', pm2: 'agentvents-blog-agente' },
  { job: 'seguimientos', nombre: 'Planeador de ventas', rol: 'arma el plan de seguimientos y negocios nuevos del día', haciendo: 'armando el plan de ventas del día', pm2: 'agentvents-seguimientos' },
  { job: 'ventas-313', nombre: 'Vendedor del 313', rol: 'manda el plan de ventas por el WhatsApp 313 (solo con VENTAS_ENVIO=1)', haciendo: 'mandando mensajes del plan por el 313', pm2: 'agentvents-ventas-envio' },
  { job: 'informe-ventas', nombre: 'Informe de ventas', rol: 'resume las ventas de la semana a Jarvis', haciendo: 'armando el informe de ventas', pm2: 'agentvents-ventas' },
  { job: 'salon', nombre: 'Salón de pruebas', rol: 'saca tu video en 6 estilos y varios ganchos como reels de prueba y mide cuál gana', haciendo: 'probando estilos y ganchos en Instagram', pm2: 'agentvents-salon' },
  { job: 'carruseles', nombre: 'Publicador de carruseles', rol: 'sube un carrusel aprobado por día a Instagram y Facebook', haciendo: 'subiendo el carrusel del día', pm2: 'agentvents-carruseles' },
  { job: 'selector-reels', nombre: 'Escogedor de reels del día', rol: 'cada mañana escoge, de los reels listos, los 3 que más se parecen a lo que está pegando', haciendo: 'comparando tus reels listos con los virales de estos días', pm2: 'agentvents-selector-reels' },
  { job: 'reels-programados', nombre: 'Publicador de reels de prueba', rol: 'sube a Instagram, solo como reel de prueba, el video que toca según la agenda', haciendo: 'subiendo el reel de prueba de esta hora', pm2: 'agentvents-reels-programados' },
  { job: 'kaizen', nombre: 'Analista Kaizen', rol: 'mide tus reels de prueba y normales, dice qué formato va ganando con probabilidad y qué mandar mañana', haciendo: 'midiendo qué formato va ganando', pm2: 'agentvents-kaizen' },
  { job: 'ganadores', nombre: 'Buscador de ganadores', rol: 'mide los reels de prueba y guarda los que pasan 100 vistas para compartirlos con tus seguidores', haciendo: 'midiendo los reels de prueba de hace 2 días', pm2: 'agentvents-ganadores' },
  { job: 'informe-marketing', nombre: 'Informe de marketing', rol: 'resume el marketing de la semana a Jarvis', haciendo: 'armando el informe de marketing', pm2: 'agentvents-marketing' }
];

/** El catálogo con la hora de cada uno tomada de PM2. */
function catalogo(apps = ecosystem.apps) {
  return AGENTES.map((a, i) => {
    const tarea = apps.find((t) => t.name === a.pm2);
    return { ...a, orden: i + 1, cron: a.cron || (tarea && tarea.cron_restart) || null, activo: Boolean(tarea) };
  });
}

/** Escribe el catálogo en social.agente (upsert). Lion Platform solo lo lee. */
async function guardarCatalogo(db, lista = catalogo()) {
  for (const a of lista) {
    await db.query(
      `INSERT INTO social.agente (job, orden, nombre, rol, haciendo, pm2, cron, activo, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())
       ON CONFLICT (job) DO UPDATE SET orden = EXCLUDED.orden, nombre = EXCLUDED.nombre, rol = EXCLUDED.rol,
         haciendo = EXCLUDED.haciendo, pm2 = EXCLUDED.pm2, cron = EXCLUDED.cron, activo = EXCLUDED.activo, updated_at = now()`,
      [a.job, a.orden, a.nombre, a.rol, a.haciendo, a.pm2, a.cron, a.activo]
    );
  }
  return lista.length;
}

module.exports = { AGENTES, catalogo, guardarCatalogo };
