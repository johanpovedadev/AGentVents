const viralFinder = require('../social/viralFinder');
const producer = require('./producer');
const { escribirConJuez } = require('./guion');
const { lineaJuez } = require('./juezCiego');
const { agenteBranding } = require('../branding/agenteBranding');
const { enviarABandeja } = require('./bandeja');
const ganchos = require('../social/ganchos');
const lecciones = require('./lecciones');

/** Semilla del video del día: un reel de prueba ganador (ADR-070). Solo con GANADORES_SEMILLA=1; si falla, null. */
function semillaGanadora() {
  try {
    return require('../publisher/ganadores').siguienteSemilla();
  } catch (_) {
    return null;
  }
}

/** Ganchos validados guardados en la base (últimos 30 días). Si no hay base o falla, sigue sin ellos. */
async function ganchosDelBanco(tenantId, { db = require('../social/db') } = {}) {
  if (!process.env.DATABASE_URL) return [];
  try {
    return await ganchos.ganchosValidados(db, tenantId);
  } catch (_) {
    return [];
  }
}

/** Temas de tus últimos videos (sin las versiones del salón), del más nuevo al más viejo. Sin base: []. */
async function temasRecientes(tenantId, { db = require('../social/db') } = {}) {
  if (!process.env.DATABASE_URL) return [];
  try {
    const filas = await db.query(
      `SELECT tema FROM social.video_job WHERE tenant_id = $1 AND es_prueba_de IS NULL ORDER BY created_at DESC LIMIT 3`,
      [tenantId]
    );
    return filas.map((f) => f.tema);
  } catch (_) {
    return [];
  }
}

/**
 * Video del día: une los dos agentes. Busca lo que se está volviendo viral en tu nicho, escribe un guion propio
 * sobre la mejor idea y arma el video (avatar el día del avatar, león los demás). No publica: te lo manda para
 * que lo apruebes.
 *
 * En fácil: es la "línea de producción" completa. Por la mañana corre solo y a ti te llega a Telegram: "este es
 * el video de hoy, está basado en este viral, ¿lo subo?".
 *
 * Técnico: orquestador con dependencias inyectadas (buscador, guionista, productor) para probar sin TikTok, sin
 * IA y sin FFmpeg. Si no hay virales (o TikTok está apagado), sigue con un guion base y lo avisa: el video del
 * día no se cae por eso. El guion sale del mejor de 3 o 4 versiones, escogido por el juez ciego (ADR-066). Al final lo deja en la bandeja de Jarvis (/publicar) para tu ✅; con --sin-bandeja no.
 */

// Palabras del nicho para buscar virales cuando el .env no trae ninguna (las mismas de .env.example y del estudio).
const BUSQUEDAS_POR_DEFECTO = ['agendar citas whatsapp', 'clientes que no llegan a la cita'];

async function videoDelDia(opts = {}, deps = {}) {
  const d = {
    findVirals: viralFinder.findVirals,
    produceVideo: producer.produceVideo,
    // Desde el 29 dic 2026 (ADR-066): 3 o 4 versiones y el juez ciego escoge la que se anima.
    escribirGuion: escribirConJuez,
    enviarABandeja,
    cargarGanchos: ganchosDelBanco,
    cargarTemas: temasRecientes,
    cargarSemilla: semillaGanadora,
    anotarSemilla: (igId) => require('../publisher/ganadores').anotarSemilla(igId),
    ...deps
  };
  // El agente de branding se carga aquí para que cada video lea la ficha del personaje del día.
  const marca = d.marca || agenteBranding();
  const { tenantId } = opts;
  if (!tenantId) return { success: false, error: 'Falta el tenant.' };

  const avisos = [];
  // Un reel de prueba tuyo que ganó (ADR-070) va primero: el video de hoy repite su gancho con otras palabras.
  const semilla = d.cargarSemilla();
  // Sin palabras en el .env (VIDEO_BUSQUEDAS y VIDEO_HASHTAGS vacías) el buscador no buscaba nada (30 dic 2026). Ahora
  // busca con las del nicho y lo avisa, para que el video del día nunca salga sin mirar los virales (ADR-071).
  let terms = [].concat(opts.terms || []).filter(Boolean);
  const hashtags = [].concat(opts.hashtags || []).filter(Boolean);
  if (!semilla && terms.length === 0 && hashtags.length === 0) {
    terms = [...BUSQUEDAS_POR_DEFECTO];
    avisos.push(`No hay palabras de búsqueda en el .env (VIDEO_BUSQUEDAS): busqué con las del nicho (${terms.join(', ')}).`);
  }
  let viral = null;
  const busqueda = semilla
    ? { success: true, data: { ganadores: [semilla.viral], ganchos: [] } }
    : await d.findVirals({ tenantId, terms, hashtags, top: 3 });
  if (!busqueda.success) {
    if (/licencia/i.test(busqueda.error || '')) return busqueda;
    avisos.push(`No se buscaron virales: ${busqueda.error}`);
  } else if (busqueda.data.ganadores.length === 0) {
    avisos.push('Ningún video se salió de lo normal; usé un guion base.');
  } else {
    viral = busqueda.data.ganadores[0];
    if (busqueda.data.simulado) avisos.push('Virales SIMULADOS (datos de prueba).');
  }

  if (marca.aviso) avisos.push(marca.aviso);
  // El gancho del titular: el tipo que más gana entre el banco guardado y lo que salió hoy.
  const delBanco = await d.cargarGanchos(tenantId);
  const deHoy = busqueda.success ? (busqueda.data.ganchos || []) : [];
  const gancho = semilla ? semilla.gancho : ganchos.mejorTipo([...delBanco, ...deHoy]);
  // Embudo de 3 etapas (ADR-030): toca tutorial si en los últimos 3 videos no hubo uno; si no, la etapa que sigue.
  const etapa = opts.etapa || lecciones.etapaSiguiente(await d.cargarTemas(tenantId));
  const guion = marca.aplicar(await d.escribirGuion(viral, { gancho, etapa }));
  if (guion.aviso) avisos.push(guion.aviso);
  if (guion.juez && !guion.juez.aprobado) avisos.push(`Ningún guion pasó al juez ciego: ${guion.juez.tabla[0].motivos.join(', ') || `la mejor sacó ${guion.juez.puntaje}/100`}.`);
  if (!guion.revision.ok) avisos.push(`El guion no sigue del todo la ficha de ${guion.personaje}: ${guion.revision.problemas.join(', ')}.`);

  const video = await d.produceVideo({
    tenantId,
    carpeta: opts.carpeta,
    titular: guion.titular,
    texto: guion.texto,
    voz: opts.voz,
    audio: opts.audio,
    salidaDir: opts.salidaDir,
    formato: opts.formato || 'auto',
    avatar: opts.avatar,
    diaAvatar: opts.diaAvatar,
    evitar: opts.evitar,
    segundosToma: opts.segundosToma,
    tema: guion.tema || null,
    viralPermalink: viral && viral.permalink ? viral.permalink : null,
    personaje: opts.personaje || guion.personajeCarpeta
  }, d.videoDeps || {});
  if (!video.success) return { success: false, error: video.error, data: { viral, guion, avisos } };
  if (video.data.aviso) avisos.push(video.data.aviso);
  if (semilla) {
    try {
      d.anotarSemilla(semilla.ganador.igId);
    } catch (error) {
      avisos.push(`No pude anotar el video nuevo del ganador: ${error.message}`);
    }
  }
  let enBandeja = null;
  if (opts.bandeja !== false) {
    try {
      enBandeja = d.enviarABandeja({ archivo: video.data.archivo, titular: guion.titular, texto: guion.texto, descripcion: guion.descripcion, hashtags, jobId: video.data.jobId,
        // El video nuevo de un ganador sale como reel de prueba, igual que el ganador (ADR-070).
        ...(semilla ? { prueba: 'MANUAL' } : {}) });
    } catch (error) {
      avisos.push(`No pude dejarlo en la bandeja de Jarvis: ${error.message}`);
    }
  }
  return { success: true, data: { viral, guion, gancho, etapa, video: video.data, enBandeja, avisos } };
}

/** Mensaje de Telegram para Johan. */
function formatVideoDelDia(result) {
  if (!result.success) return `🎬 Video del día: no se pudo armar. ${result.error}`;
  const { viral, guion, video, avisos, enBandeja } = result.data;
  const nombres = { personaje: 'con el león', avatar: 'con tu avatar', viajes: 'con tus viajes' };
  const lineas = [`🎬 Video del día ${nombres[video.formato] || ''} listo para revisar.`.replace('  ', ' ')];
  if (viral && viral.ganadorDe) {
    lineas.push(`Idea tomada de tu reel de prueba ganador "${viral.explicacion.gancho}" (${viral.vistas} vistas): mismo gancho, otras palabras.`);
  } else if (viral) {
    const autor = viral.author && viral.author.handle ? `@${viral.author.handle}` : 'un video';
    lineas.push(`Idea tomada de ${autor} (${viral.score}× su normal)${viral.permalink ? `: ${viral.permalink}` : ''}`);
  }
  if (result.data.etapa && lecciones.EMBUDO[result.data.etapa]) lineas.push(`Etapa del embudo: ${lecciones.EMBUDO[result.data.etapa].nombre}`);
  lineas.push(`Titular: ${guion.titular}`, `Texto: ${guion.texto}`, `Archivo: ${video.archivo}`);
  if (guion.juez) lineas.push(lineaJuez(guion.juez));
  if (result.data.gancho) lineas.push(`Gancho: ${result.data.gancho.descripcion} (gana en ${result.data.gancho.creadores} ${result.data.gancho.creadores === 1 ? 'creador' : 'creadores'})`);
  if (guion.personaje) {
    if (video.formato === 'personaje') lineas.push(`Personaje: ${guion.personaje}${guion.revision && guion.revision.ok ? ' (cumple su ficha ✅)' : ''}`);
    if (guion.descripcion) lineas.push(`Texto para la publicación:\n${guion.descripcion}`);
  }
  if (video.voz === 'simulada') lineas.push('Va sin voz: pon VIDEO_VOZ=google en el .env (voz del león) o grábalo con --voz grabada --audio.');
  for (const a of avisos) lineas.push(`⚠️ ${a}`);
  lineas.push(enBandeja ? `Está en /publicar como ${enBandeja}: con ✅ sale como reel en Instagram y video en Facebook.` : 'Queda esperando tu ✅ antes de publicar.');
  return lineas.join('\n');
}

module.exports = { videoDelDia, formatVideoDelDia, ganchosDelBanco, temasRecientes, BUSQUEDAS_POR_DEFECTO };
