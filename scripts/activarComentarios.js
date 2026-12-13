/**
 * Activa el agente de comentarios en el servidor (lo llama scripts/windows/activar_agente_comentarios.bat por SSH).
 *
 * Recibe por la entrada estándar (nunca por argumentos, que quedan en el historial) un JSON:
 *   { "appSecret": "...", "userToken": "...", "verifyToken": "...", "pageId": "575993766076127" }
 * y hace:
 *   1. Cambia el token de usuario corto (1–2 h) por uno largo (~60 días): "fb_exchange_token".
 *   2. Con el token largo pide /me/accounts y saca el TOKEN DE PÁGINA, que con un token largo no vence.
 *   3. Lee la cuenta de Instagram conectada a la página (instagram_business_account).
 *   4. Suscribe la página a la app (subscribed_apps: feed) para que Meta toque el timbre con los comentarios.
 *   5. Escribe en ~/agentvents/.env: META_APP_SECRET, FB_PAGE_ACCESS_TOKEN, FB_PAGE_ID, IG_BUSINESS_ACCOUNT_ID,
 *      META_WEBHOOK_VERIFY_TOKEN, SOCIAL_WEBHOOK_PORT. Nunca imprime las llaves: solo dice qué quedó.
 * En fácil: es el cerrajero que recibe las llaves en un sobre cerrado, saca copias que no vencen y las guarda en la caja
 * fuerte del servidor. Técnico: intercambio de tokens OAuth (short-lived → long-lived → page token) + suscripción de webhooks.
 */
const fs = require('fs');
const path = require('path');

const GRAPH = process.env.META_GRAPH_BASE_URL || 'https://graph.facebook.com/v21.0';
const APP_ID = process.env.META_APP_ID || '1720297936311036';

async function getJson(url, fetchImpl) {
  const r = await fetchImpl(url);
  const b = await r.json().catch(() => ({}));
  if (!r.ok || b.error) throw new Error((b.error && b.error.message) || `HTTP ${r.status}`);
  return b;
}

/** Reemplaza o agrega CLAVE=valor en el texto de un .env. */
function setEnv(text, key, value) {
  const line = `${key}=${value}`;
  const re = new RegExp(`^${key}=.*$`, 'm');
  return re.test(text) ? text.replace(re, line) : `${text.replace(/\n*$/, '\n')}${line}\n`;
}

async function activate(input, { fetchImpl = fetch, envPath = path.join(process.env.HOME || '.', 'agentvents', '.env') } = {}) {
  const { appSecret, userToken, verifyToken, pageId } = input || {};
  if (!appSecret || !userToken || !verifyToken || !pageId) throw new Error('Faltan datos: appSecret, userToken, verifyToken o pageId');
  const q = (o) => new URLSearchParams(o).toString();
  const long = await getJson(`${GRAPH}/oauth/access_token?${q({ grant_type: 'fb_exchange_token', client_id: APP_ID, client_secret: appSecret, fb_exchange_token: userToken })}`, fetchImpl);
  const accounts = await getJson(`${GRAPH}/me/accounts?${q({ fields: 'id,name,access_token', limit: 100, access_token: long.access_token })}`, fetchImpl);
  const page = (accounts.data || []).find((p) => p.id === String(pageId));
  if (!page) throw new Error(`El token no tiene acceso a la página ${pageId}. ¿Elegiste la página al generar el token?`);
  const ig = await getJson(`${GRAPH}/${pageId}?${q({ fields: 'instagram_business_account{id,username}', access_token: page.access_token })}`, fetchImpl);
  const igAcc = ig.instagram_business_account || null;
  const sub = await fetchImpl(`${GRAPH}/${pageId}/subscribed_apps`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: q({ subscribed_fields: 'feed', access_token: page.access_token })
  });
  const subBody = await sub.json().catch(() => ({}));
  let env = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
  for (const [k, v] of Object.entries({
    META_APP_SECRET: appSecret, FB_PAGE_ACCESS_TOKEN: page.access_token, FB_PAGE_ID: pageId,
    IG_BUSINESS_ACCOUNT_ID: igAcc ? igAcc.id : '', META_WEBHOOK_VERIFY_TOKEN: verifyToken, SOCIAL_WEBHOOK_PORT: '3100'
  })) env = setEnv(env, k, v);
  fs.writeFileSync(envPath, env, { mode: 0o600 });
  return {
    page: page.name,
    instagram: igAcc ? `@${igAcc.username}` : null,
    pageSubscribed: !!(sub.ok && subBody.success),
    subscribeError: sub.ok ? null : ((subBody.error && subBody.error.message) || `HTTP ${sub.status}`)
  };
}

async function main() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  const r = await activate(JSON.parse(raw.trim().replace(/^﻿/, '')));
  console.log(`Página: ${r.page}`);
  console.log(`Instagram: ${r.instagram || 'NO CONECTADO a la página (conéctalo en Meta Business Suite)'}`);
  console.log(`Avisos de la página (feed): ${r.pageSubscribed ? 'activados' : `NO (${r.subscribeError})`}`);
  console.log('Llaves guardadas en ~/agentvents/.env (no se muestran).');
}

if (require.main === module) {
  main().catch((e) => { console.error(`ERROR: ${e.message}`); process.exitCode = 1; });
}

module.exports = { activate, setEnv };
