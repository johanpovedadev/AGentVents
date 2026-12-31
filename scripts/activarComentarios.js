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
 *   5. (28 dic 2026) Suscribe la APP a los comentarios de Instagram (object=instagram, fields=comments). Sin esto Meta
 *      solo avisaba de Facebook y nadie contestaba "GUÍA" en Instagram. Se hace después de reiniciar el receptor,
 *      porque Meta prueba la URL con la frase de verificación nueva.
 *      También suscribe la app a "page" (feed), porque sin ese timbre de la app Meta tampoco avisaba de Facebook.
 *   6. Escribe en ~/agentvents/.env: META_APP_SECRET, FB_PAGE_ACCESS_TOKEN, FB_PAGE_ID, IG_BUSINESS_ACCOUNT_ID,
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

/**
 * Suscribe la app a los comentarios de Instagram. En fácil: además del timbre de la página de Facebook, se conecta el
 * timbre de Instagram. Técnico: POST /{app-id}/subscriptions con token de app (app_id|app_secret).
 * Meta llama a callbackUrl con la frase de verificación para confirmar que la URL es nuestra.
 */
async function subscribeApp({ object, fields, appSecret, verifyToken, callbackUrl }, { fetchImpl = fetch } = {}) {
  const q = (o) => new URLSearchParams(o).toString();
  const r = await fetchImpl(`${GRAPH}/${APP_ID}/subscriptions`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: q({ object, callback_url: callbackUrl, fields, include_values: 'true', verify_token: verifyToken, access_token: `${APP_ID}|${appSecret}` })
  });
  const b = await r.json().catch(() => ({}));
  return r.ok && b.success ? { ok: true, error: null } : { ok: false, error: (b.error && b.error.message) || `HTTP ${r.status}` };
}

/** Comentarios de Instagram (28 dic 2026). */
const subscribeInstagram = (o, d) => subscribeApp({ ...o, object: 'instagram', fields: 'comments' }, d);
/**
 * Comentarios de la página de Facebook (28 dic 2026). La página ya estaba suscrita a la app (subscribed_apps: feed),
 * pero la app no tenía su propio timbre de "page", así que Meta tampoco avisaba de los comentarios de Facebook.
 */
const subscribeFacebook = (o, d) => subscribeApp({ ...o, object: 'page', fields: 'feed' }, d);

/**
 * Reinicia el receptor del timbre con las llaves nuevas y prueba la verificación local.
 * Se hace aquí (y no en el .bat) porque los símbolos de bash ($, &, comillas) se rompen al pasar por CMD de Windows
 * (13 dic 2026: "unexpected EOF while looking for matching").
 */
async function restartAndCheck({ envPath, run = require('child_process').execSync, fetchImpl = fetch, wait = 5000 } = {}) {
  const sh = (cmd) => run(`bash -lc ${JSON.stringify(cmd)}`, { stdio: 'pipe', cwd: path.dirname(envPath) });
  try { sh('pm2 restart agentvents-webhooks --update-env'); } catch (_) {
    sh('pm2 start deploy/oracle/ecosystem.oracle.config.js --only agentvents-webhooks');
  }
  try { sh('pm2 save'); } catch (_) { /* no es grave */ }
  await new Promise((r) => setTimeout(r, wait));
  const verify = (fs.readFileSync(envPath, 'utf8').match(/^META_WEBHOOK_VERIFY_TOKEN=(.*)$/m) || [])[1] || '';
  const url = `http://127.0.0.1:3100/hooks/meta?${new URLSearchParams({ 'hub.mode': 'subscribe', 'hub.verify_token': verify, 'hub.challenge': 'ok' })}`;
  try { return (await fetchImpl(url)).status; } catch (_) { return 0; }
}

async function main() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  const envPath = path.join(process.env.HOME || '.', 'agentvents', '.env');
  const r = await activate(JSON.parse(raw.trim().replace(/^\uFEFF/, '')), { envPath });
  console.log(`Página: ${r.page}`);
  console.log(`Instagram: ${r.instagram || 'NO CONECTADO a la página (conéctalo en Meta Business Suite)'}`);
  console.log(`Avisos de la página (feed): ${r.pageSubscribed ? 'activados' : `NO (${r.subscribeError})`}`);
  console.log('Llaves guardadas en ~/agentvents/.env (no se muestran).');
  const status = await restartAndCheck({ envPath });
  console.log(`Timbre local: ${status} (debe decir 200)`);
  if (r.instagram) {
    const input = JSON.parse(raw.trim().replace(/^\uFEFF/, ''));
    const callbackUrl = process.env.META_WEBHOOK_URL || 'https://149-130-188-163.sslip.io/hooks/meta';
    const ig = await subscribeInstagram({ appSecret: input.appSecret, verifyToken: input.verifyToken, callbackUrl });
    console.log(`Avisos de comentarios de Instagram: ${ig.ok ? 'activados' : `NO (${ig.error})`}`);
  }
  {
    const input = JSON.parse(raw.trim().replace(/^\uFEFF/, ''));
    const callbackUrl = process.env.META_WEBHOOK_URL || 'https://149-130-188-163.sslip.io/hooks/meta';
    const fb = await subscribeFacebook({ appSecret: input.appSecret, verifyToken: input.verifyToken, callbackUrl });
    console.log(`Avisos de comentarios de Facebook: ${fb.ok ? 'activados' : `NO (${fb.error})`}`);
  }
}

if (require.main === module) {
  main().catch((e) => { console.error(`ERROR: ${e.message}`); process.exitCode = 1; });
}

module.exports = { activate, setEnv, restartAndCheck, subscribeApp, subscribeInstagram, subscribeFacebook };
