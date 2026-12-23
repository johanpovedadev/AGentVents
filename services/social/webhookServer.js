require('dotenv').config();

const http = require('http');
const crypto = require('crypto');

/**
 * El "timbre" de Meta (webhook): Instagram y Facebook le avisan a este servidor apenas alguien comenta, y el agente
 * responde en segundos (antes había que preguntar cada rato = polling).
 *
 * Cómo funciona:
 *   GET  /hooks/meta  → Meta comprueba que la puerta es nuestra: si hub.verify_token coincide, devolvemos hub.challenge.
 *   POST /hooks/meta  → llega el aviso. 1) Revisamos la firma X-Hub-Signature-256 (HMAC SHA-256 con META_APP_SECRET):
 *                       así sabemos que es Meta y no alguien haciéndose pasar. 2) Respondemos 200 de una (si tardamos,
 *                       Meta reintenta). 3) Después, sin afán, el agente atiende el comentario (procesamiento asíncrono).
 *
 * Variables: SOCIAL_WEBHOOK_PORT (3100), META_WEBHOOK_VERIFY_TOKEN, META_APP_SECRET, FB_PAGE_ID, IG_BUSINESS_ACCOUNT_ID.
 * Caddy manda https://<servidor>/hooks/meta a 127.0.0.1:3100.
 */

/** true si la firma del cuerpo coincide con la de Meta. timingSafeEqual: comparar sin dar pistas por el tiempo. */
function validSignature(rawBody, header, secret) {
  if (!secret || !header || !String(header).startsWith('sha256=')) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  const a = Buffer.from(expected);
  const b = Buffer.from(String(header));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Pasa el aviso de Meta al formato común del agente. Ignora lo que no sea un comentario nuevo de otra persona.
 * Instagram: object "instagram", change.field "comments". Facebook: object "page", field "feed", item "comment", verb "add".
 */
function commentsFromPayload(payload, { pageId = '', igId = '' } = {}) {
  const out = [];
  for (const entry of (payload && payload.entry) || []) {
    for (const ch of entry.changes || []) {
      const v = ch.value || {};
      if (payload.object === 'instagram' && ch.field === 'comments') {
        if (!v.id || (v.from && v.from.id === igId)) continue;
        out.push({ platform: 'instagram', commentId: v.id, postId: v.media && v.media.id, postText: '', author: (v.from && v.from.username) || '', text: v.text || '' });
      } else if (payload.object === 'page' && ch.field === 'feed' && v.item === 'comment' && v.verb === 'add') {
        if (!v.comment_id || (v.from && v.from.id === pageId)) continue;
        out.push({ platform: 'facebook', commentId: v.comment_id, postId: v.post_id, postText: '', author: (v.from && v.from.name) || '', text: v.message || '' });
      }
    }
  }
  return out;
}

/**
 * Crea el servidor. `onComments` recibe la lista de comentarios del aviso (se llama después de responder 200).
 * Se exporta separado de `listen` para poder probarlo sin abrir puertos reales.
 */
function createWebhookServer({ verifyToken, appSecret, pageId, igId, onComments, log = console }) {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/hooks/meta') { res.writeHead(404).end(); return; }

    if (req.method === 'GET') {
      const ok = url.searchParams.get('hub.mode') === 'subscribe' && verifyToken && url.searchParams.get('hub.verify_token') === verifyToken;
      if (ok) { res.writeHead(200, { 'Content-Type': 'text/plain' }).end(url.searchParams.get('hub.challenge') || ''); return; }
      res.writeHead(403).end(); return;
    }

    if (req.method !== 'POST') { res.writeHead(405).end(); return; }
    const chunks = [];
    let size = 0;
    req.on('data', (c) => { size += c.length; if (size > 1_000_000) req.destroy(); else chunks.push(c); });
    req.on('end', () => {
      const raw = Buffer.concat(chunks);
      if (!validSignature(raw, req.headers['x-hub-signature-256'], appSecret)) {
        log.warn('[webhook] firma inválida: aviso descartado');
        res.writeHead(401).end(); return;
      }
      res.writeHead(200).end('EVENT_RECEIVED');
      let payload = null;
      try { payload = JSON.parse(raw.toString('utf8')); } catch (_) { return; }
      const comments = commentsFromPayload(payload, { pageId, igId });
      if (comments.length) Promise.resolve(onComments(comments)).catch((e) => log.error(`[webhook] ${e.message}`));
    });
  });
}

module.exports = { createWebhookServer, validSignature, commentsFromPayload };
