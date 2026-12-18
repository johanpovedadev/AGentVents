const nodeFs = require('node:fs');
const path = require('node:path');

/**
 * El video del día en la nube (GitHub Actions, ADR-015): sin PC prendido.
 *
 * En fácil: GitHub arma el video en una máquina prestada que se borra al terminar. Por eso el video no puede quedar
 * en una carpeta: se le manda a Johan por Telegram (al chat de Jarvis), con el titular, para que lo apruebe. Como el
 * repo es público y cualquiera ve el registro de cada corrida, ese registro solo dice "listo" o el error, nunca los
 * nombres de sus fotos ni el guion.
 *
 * Técnico: `sendVideo` de la API de bots de Telegram con multipart (FormData nativo de Node 22). El pie de foto de
 * Telegram admite 1024 caracteres; lo demás va en un mensaje de texto aparte.
 */

const TELEGRAM_BASE_URL = 'https://api.telegram.org';
const MAX_CAPTION = 1024;

/** Manda el archivo de video al chat de Jarvis. */
async function enviarVideoATelegram({ archivo, caption = '' }, { env = process.env, fetchImpl = globalThis.fetch, fs = nodeFs } = {}) {
  if (!env.HERMES_BOT_TOKEN || !env.HERMES_CHAT_ID) return { success: false, error: 'Faltan HERMES_BOT_TOKEN o HERMES_CHAT_ID.' };
  const form = new FormData();
  form.append('chat_id', env.HERMES_CHAT_ID);
  form.append('caption', String(caption).slice(0, MAX_CAPTION));
  form.append('supports_streaming', 'true');
  form.append('video', new Blob([fs.readFileSync(archivo)], { type: 'video/mp4' }), path.basename(archivo));
  try {
    const response = await fetchImpl(`${TELEGRAM_BASE_URL}/bot${env.HERMES_BOT_TOKEN}/sendVideo`, { method: 'POST', body: form });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) return { success: false, error: `Telegram respondió ${response.status}: ${body.description || 'no recibió el video'}` };
    return { success: true };
  } catch (error) {
    return { success: false, error: `No pude mandar el video a Telegram: ${error.message}` };
  }
}

/** Pie del video: lo justo para reconocerlo en el chat. */
function pieDelVideo(result) {
  const { guion, video } = result.data;
  const formatos = { personaje: 'con Lion', avatar: 'con tu avatar', viajes: 'con tus viajes' };
  const con = formatos[video.formato] ? ` ${formatos[video.formato]}` : '';
  return `🎬 Video del día${con}: ${guion.titular}\nSi te gusta, súbelo primero como borrador. Desde aquí no se publica nada solo.`;
}

/**
 * Línea para el registro público de GitHub Actions: sin nombres de archivos, guion ni enlaces.
 */
function lineaDeEstado(result, envio) {
  if (!result.success) return 'Video del día: no se pudo armar (detalle enviado a Telegram).';
  const v = result.data.video;
  const voz = v.voz === 'simulada' ? 'sin voz' : `voz ${v.voz}`;
  const telegram = envio && envio.success ? 'enviado a Telegram' : `no se pudo enviar a Telegram (${envio ? envio.error.replace(/bot[^/\s]+/g, 'bot***') : 'sin intento'})`;
  return `Video del día listo: ${v.duracionS} s, formato ${v.formato}, ${voz}, ${telegram}.`;
}

module.exports = { enviarVideoATelegram, pieDelVideo, lineaDeEstado, MAX_CAPTION };
