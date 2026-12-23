require('dotenv').config();

const TELEGRAM_BASE_URL = 'https://api.telegram.org';

const MAX_CHARS = 4000; // Telegram acepta hasta 4096 por mensaje

/**
 * Parte un texto largo en trozos de máximo MAX_CHARS, cortando en líneas en blanco (entre contactos del plan)
 * y, si un bloque solo ya es muy largo, por líneas.
 */
function splitMessage(text, max = MAX_CHARS) {
  const t = String(text || '');
  if (t.length <= max) return [t];
  const parts = [];
  let cur = '';
  const push = (piece, sep) => {
    if (!cur) { cur = piece; return; }
    if (cur.length + sep.length + piece.length <= max) { cur += sep + piece; return; }
    parts.push(cur);
    cur = piece;
  };
  for (const block of t.split('\n\n')) {
    if (block.length <= max) { push(block, '\n\n'); continue; }
    for (const line of block.split('\n')) push(line.slice(0, max), '\n');
  }
  if (cur) parts.push(cur);
  return parts;
}

/** Envía texto al chat configurado del bot de Telegram (Jarvis León). Si es muy largo, lo manda en varios mensajes. */
async function postToTelegram(message) {
  if (!process.env.HERMES_BOT_TOKEN || !process.env.HERMES_CHAT_ID) {
    return { success: false, error: 'Faltan las variables de entorno HERMES_BOT_TOKEN o HERMES_CHAT_ID.' };
  }
  for (const part of splitMessage(message)) {
    const sent = await postOne(part);
    if (!sent.success) return sent;
  }
  return { success: true };
}

async function postOne(message) {
  try {
    const response = await fetch(`${TELEGRAM_BASE_URL}/bot${process.env.HERMES_BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: process.env.HERMES_CHAT_ID, text: message })
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      return { success: false, error: `Telegram respondió ${response.status}: ${body.description || 'No fue posible enviar el mensaje.'}` };
    }
    return { success: true };
  } catch (error) {
    return { success: false, error: `No fue posible notificar a Telegram: ${error.message}` };
  }
}

const MAX_CAPTION = 1024; // pie de foto o video en Telegram

/**
 * Manda un archivo de video al chat de Jarvis (sendVideo de la API de bots, multipart con FormData de Node 22).
 * Sirve cuando el video se arma en un equipo donde Jarvis no ve la carpeta (el servidor de Oracle): te llega al chat
 * para revisarlo y subirlo tú como borrador. El pie va recortado a 1024 caracteres, el límite de Telegram.
 */
async function sendVideo({ archivo, caption = '' }, { env = process.env, fetchImpl = globalThis.fetch, fs = require('node:fs') } = {}) {
  if (!env.HERMES_BOT_TOKEN || !env.HERMES_CHAT_ID) return { success: false, error: 'Faltan las variables de entorno HERMES_BOT_TOKEN o HERMES_CHAT_ID.' };
  try {
    const form = new FormData();
    form.append('chat_id', env.HERMES_CHAT_ID);
    form.append('caption', String(caption).slice(0, MAX_CAPTION));
    form.append('supports_streaming', 'true');
    form.append('video', new Blob([fs.readFileSync(archivo)], { type: 'video/mp4' }), require('node:path').basename(archivo));
    const response = await fetchImpl(`${TELEGRAM_BASE_URL}/bot${env.HERMES_BOT_TOKEN}/sendVideo`, { method: 'POST', body: form });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) return { success: false, error: `Telegram respondió ${response.status}: ${body.description || 'no recibió el video'}` };
    return { success: true };
  } catch (error) {
    return { success: false, error: `No pude mandar el video a Telegram: ${error.message}` };
  }
}

module.exports = { postToTelegram, sendVideo, splitMessage, MAX_CHARS, MAX_CAPTION };
