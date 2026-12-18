const viralFinder = require('../social/viralFinder');
const producer = require('./producer');
const { escribirGuion } = require('./guion');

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
 * día no se cae por eso.
 */

async function videoDelDia(opts = {}, deps = {}) {
  const d = {
    findVirals: viralFinder.findVirals,
    produceVideo: producer.produceVideo,
    escribirGuion,
    ...deps
  };
  const { tenantId, terms = [], hashtags = [] } = opts;
  if (!tenantId) return { success: false, error: 'Falta el tenant.' };

  const avisos = [];
  let viral = null;
  const busqueda = await d.findVirals({ tenantId, terms, hashtags, top: 3 });
  if (!busqueda.success) {
    if (/licencia/i.test(busqueda.error || '')) return busqueda;
    avisos.push(`No se buscaron virales: ${busqueda.error}`);
  } else if (busqueda.data.ganadores.length === 0) {
    avisos.push('Ningún video se salió de lo normal; usé un guion base.');
  } else {
    viral = busqueda.data.ganadores[0];
    if (busqueda.data.simulado) avisos.push('Virales SIMULADOS (datos de prueba).');
  }

  const guion = await d.escribirGuion(viral);
  if (guion.aviso) avisos.push(guion.aviso);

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
    evitar: opts.evitar
  }, d.videoDeps || {});
  if (!video.success) return { success: false, error: video.error, data: { viral, guion, avisos } };
  if (video.data.aviso) avisos.push(video.data.aviso);
  return { success: true, data: { viral, guion, video: video.data, avisos } };
}

/** Mensaje de Telegram para Johan. */
function formatVideoDelDia(result) {
  if (!result.success) return `🎬 Video del día: no se pudo armar. ${result.error}`;
  const { viral, guion, video, avisos } = result.data;
  const nombres = { personaje: 'con el león', avatar: 'con tu avatar', viajes: 'con tus viajes' };
  const lineas = [`🎬 Video del día ${nombres[video.formato] || ''} listo para revisar.`.replace('  ', ' ')];
  if (viral) {
    const autor = viral.author && viral.author.handle ? `@${viral.author.handle}` : 'un video';
    lineas.push(`Idea tomada de ${autor} (${viral.score}× su normal)${viral.permalink ? `: ${viral.permalink}` : ''}`);
  }
  lineas.push(`Titular: ${guion.titular}`, `Texto: ${guion.texto}`, `Archivo: ${video.archivo}`);
  if (video.voz === 'simulada') lineas.push('Va sin voz: graba el texto y vuelve a armarlo con --voz grabada --audio, o súbelo con música y subtítulos.');
  for (const a of avisos) lineas.push(`⚠️ ${a}`);
  lineas.push('Queda esperando tu ✅ antes de publicar.');
  return lineas.join('\n');
}

module.exports = { videoDelDia, formatVideoDelDia };
