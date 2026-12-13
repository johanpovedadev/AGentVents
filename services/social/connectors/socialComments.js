require('dotenv').config();

const { getJson } = require('../http');

/**
 * Comentarios de Instagram, Facebook y YouTube por las APIs oficiales (nada de scraping, ADR-005):
 * leer los recientes y responder. TikTok no tiene API para responder comentarios: queda fuera.
 *
 * Variables:
 *   FB_PAGE_ACCESS_TOKEN, FB_PAGE_ID, IG_BUSINESS_ACCOUNT_ID  (permisos: instagram_manage_comments,
 *     instagram_manage_messages, pages_manage_engagement, pages_read_user_content, pages_messaging)
 *   YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN (OAuth con youtube.force-ssl), YOUTUBE_CHANNEL_ID
 */

const DAY_MS = 24 * 60 * 60 * 1000;

function metaConfig(env = process.env) {
  return {
    base: env.META_GRAPH_BASE_URL || 'https://graph.facebook.com/v21.0',
    token: env.FB_PAGE_ACCESS_TOKEN || env.IG_ACCESS_TOKEN || '',
    pageId: env.FB_PAGE_ID || '',
    igId: env.IG_BUSINESS_ACCOUNT_ID || ''
  };
}

function youtubeConfig(env = process.env) {
  return {
    clientId: env.YOUTUBE_CLIENT_ID || '',
    clientSecret: env.YOUTUBE_CLIENT_SECRET || '',
    refreshToken: env.YOUTUBE_REFRESH_TOKEN || '',
    channelId: env.YOUTUBE_CHANNEL_ID || ''
  };
}

/** POST con parámetros de formulario; lanza el mensaje de error de la API. */
async function postForm(url, params, fetchImpl = fetch, headers = {}) {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
    body: new URLSearchParams(params).toString()
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(String((body.error && (body.error.message || body.error)) || `HTTP ${response.status}`));
  return body;
}

async function postJson(url, payload, fetchImpl = fetch, headers = {}) {
  const response = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(payload)
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(String((body.error && (body.error.message || body.error)) || `HTTP ${response.status}`));
  return body;
}

function recent(iso, days, now) {
  const t = Date.parse(iso);
  return Number.isFinite(t) && now - t <= days * DAY_MS;
}

/**
 * Comentarios de Instagram de los últimos `days` días que no tienen respuesta de la cuenta.
 * Formato común: { platform, commentId, postId, postText, author, text, createdAt }.
 */
async function instagramComments({ days = 7, now = Date.now(), get = getJson, env = process.env } = {}) {
  const c = metaConfig(env);
  if (!c.token || !c.igId) return { skipped: 'Falta FB_PAGE_ACCESS_TOKEN o IG_BUSINESS_ACCOUNT_ID' };
  const me = await get(`${c.base}/${c.igId}?fields=username&access_token=${c.token}`);
  const media = await get(`${c.base}/${c.igId}/media?fields=id,caption,timestamp&limit=15&access_token=${c.token}`);
  const out = [];
  for (const m of (media.data || []).filter((x) => recent(x.timestamp, days, now))) {
    const res = await get(`${c.base}/${m.id}/comments?fields=id,text,username,timestamp,replies{username}&limit=50&access_token=${c.token}`);
    for (const cm of res.data || []) {
      if (cm.username === me.username) continue;
      const replied = ((cm.replies && cm.replies.data) || []).some((r) => r.username === me.username);
      if (replied || !recent(cm.timestamp, days, now)) continue;
      out.push({ platform: 'instagram', commentId: cm.id, postId: m.id, postText: m.caption || '', author: cm.username || '', text: cm.text || '', createdAt: cm.timestamp });
    }
  }
  return { comments: out };
}

/** Comentarios de la página de Facebook (publicaciones y reels) sin respuesta de la página. */
async function facebookComments({ days = 7, now = Date.now(), get = getJson, env = process.env } = {}) {
  const c = metaConfig(env);
  if (!c.token || !c.pageId) return { skipped: 'Falta FB_PAGE_ACCESS_TOKEN o FB_PAGE_ID' };
  const posts = await get(`${c.base}/${c.pageId}/posts?fields=id,message,created_time&limit=15&access_token=${c.token}`);
  const reels = await get(`${c.base}/${c.pageId}/video_reels?fields=id,description,created_time&limit=15&access_token=${c.token}`).catch(() => ({ data: [] }));
  const items = [
    ...(posts.data || []).map((p) => ({ id: p.id, text: p.message || '', at: p.created_time })),
    ...(reels.data || []).map((r) => ({ id: r.id, text: r.description || '', at: r.created_time }))
  ].filter((p) => recent(p.at, days, now));
  const out = [];
  for (const p of items) {
    const res = await get(`${c.base}/${p.id}/comments?fields=id,message,from,created_time,comments{from}&limit=50&access_token=${c.token}`);
    for (const cm of res.data || []) {
      const fromId = cm.from && cm.from.id;
      if (fromId === c.pageId) continue;
      const replied = ((cm.comments && cm.comments.data) || []).some((r) => r.from && r.from.id === c.pageId);
      if (replied || !recent(cm.created_time, days, now)) continue;
      out.push({ platform: 'facebook', commentId: cm.id, postId: p.id, postText: p.text, author: (cm.from && cm.from.name) || '', text: cm.message || '', createdAt: cm.created_time });
    }
  }
  return { comments: out };
}

/** Token de acceso de YouTube a partir del refresh token (OAuth). */
async function youtubeAccessToken({ env = process.env, fetchImpl = fetch } = {}) {
  const y = youtubeConfig(env);
  const body = await postForm('https://oauth2.googleapis.com/token', {
    client_id: y.clientId, client_secret: y.clientSecret, refresh_token: y.refreshToken, grant_type: 'refresh_token'
  }, fetchImpl);
  return body.access_token;
}

/** Comentarios de YouTube del canal sin respuesta del canal. */
async function youtubeComments({ days = 7, now = Date.now(), env = process.env, fetchImpl = fetch, accessToken } = {}) {
  const y = youtubeConfig(env);
  if (!y.clientId || !y.clientSecret || !y.refreshToken || !y.channelId) {
    return { skipped: 'Falta la conexión OAuth de YouTube (YOUTUBE_CLIENT_ID/SECRET/REFRESH_TOKEN/CHANNEL_ID)' };
  }
  const token = accessToken || await youtubeAccessToken({ env, fetchImpl });
  const url = `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet,replies&allThreadsRelatedToChannelId=${y.channelId}&maxResults=50&order=time`;
  const response = await fetchImpl(url, { headers: { Authorization: `Bearer ${token}` } });
  const res = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(String((res.error && res.error.message) || `HTTP ${response.status}`));
  const out = [];
  for (const th of res.items || []) {
    const top = th.snippet && th.snippet.topLevelComment && th.snippet.topLevelComment.snippet;
    if (!top || !recent(top.publishedAt, days, now)) continue;
    if (top.authorChannelId && top.authorChannelId.value === y.channelId) continue;
    const replied = ((th.replies && th.replies.comments) || []).some((r) => r.snippet.authorChannelId && r.snippet.authorChannelId.value === y.channelId);
    if (replied) continue;
    out.push({ platform: 'youtube', commentId: th.snippet.topLevelComment.id, postId: th.snippet.videoId, postText: '', author: (top.authorDisplayName || '').replace(/^@/, ''), text: top.textOriginal || top.textDisplay || '', createdAt: top.publishedAt });
  }
  return { comments: out, accessToken: token };
}

/** Responde en público. */
async function replyPublic(comment, text, { env = process.env, fetchImpl = fetch, youtubeToken } = {}) {
  const c = metaConfig(env);
  if (comment.platform === 'instagram') return postForm(`${c.base}/${comment.commentId}/replies`, { message: text, access_token: c.token }, fetchImpl);
  if (comment.platform === 'facebook') return postForm(`${c.base}/${comment.commentId}/comments`, { message: text, access_token: c.token }, fetchImpl);
  if (comment.platform === 'youtube') {
    return postJson('https://www.googleapis.com/youtube/v3/comments?part=snippet', { snippet: { parentId: comment.commentId, textOriginal: text } }, fetchImpl, { Authorization: `Bearer ${youtubeToken}` });
  }
  throw new Error(`Red sin respuesta pública: ${comment.platform}`);
}

/** Mensaje privado a quien comentó ("private reply" de Meta). Solo Instagram y Facebook. */
async function replyPrivate(comment, text, { env = process.env, fetchImpl = fetch } = {}) {
  const c = metaConfig(env);
  const sender = comment.platform === 'instagram' ? c.igId : comment.platform === 'facebook' ? c.pageId : null;
  if (!sender) return null;
  return postJson(`${c.base}/${sender}/messages?access_token=${c.token}`, { recipient: { comment_id: comment.commentId }, message: { text } }, fetchImpl);
}

module.exports = { instagramComments, facebookComments, youtubeComments, youtubeAccessToken, replyPublic, replyPrivate, metaConfig, youtubeConfig };
