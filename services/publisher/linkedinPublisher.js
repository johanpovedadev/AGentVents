require('dotenv').config();

/**
 * Publicar en el perfil personal de LinkedIn (dic 2026), con la API oficial (Posts API).
 *
 * En fácil: LinkedIn deja publicar en el perfil de una persona si ella dio el permiso `w_member_social` (se conecta una
 * vez). Texto solo, o texto + una imagen: la imagen primero se "sube" a LinkedIn (pide un lugar, sube el archivo) y
 * luego se publica el post que la usa.
 *
 * Config (solo en el servidor): LINKEDIN_ACCESS_TOKEN, LINKEDIN_AUTHOR_URN (urn:li:person:XXXX),
 * LINKEDIN_VERSION (YYYYMM, por defecto 202611).
 */
const fs = require('fs');

const BASE = process.env.LINKEDIN_API_BASE || 'https://api.linkedin.com/rest';

function config(env = process.env) {
  return { token: env.LINKEDIN_ACCESS_TOKEN, author: env.LINKEDIN_AUTHOR_URN, version: env.LINKEDIN_VERSION || '202611' };
}

function headers(c, extra = {}) {
  return { Authorization: `Bearer ${c.token}`, 'LinkedIn-Version': c.version, 'X-Restli-Protocol-Version': '2.0.0', ...extra };
}

async function uploadImage(c, filePath) {
  const init = await fetch(`${BASE}/images?action=initializeUpload`, {
    method: 'POST',
    headers: headers(c, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({ initializeUploadRequest: { owner: c.author } })
  });
  const body = await init.json().catch(() => ({}));
  const value = body.value || {};
  if (!init.ok || !value.uploadUrl || !value.image) throw new Error(`LinkedIn (preparar imagen) respondió ${init.status}`);
  const put = await fetch(value.uploadUrl, { method: 'PUT', headers: { Authorization: `Bearer ${c.token}` }, body: fs.readFileSync(filePath) });
  if (!put.ok) throw new Error(`LinkedIn (subir imagen) respondió ${put.status}`);
  return value.image;
}

/** Publica texto (y una imagen opcional, por ruta local) en el perfil. Devuelve { success, data?, error? }. */
async function publishToLinkedIn({ texto, imagenPath } = {}, env = process.env) {
  const c = config(env);
  try {
    if (!c.token || !c.author) return { success: false, error: 'Falta conectar LinkedIn (LINKEDIN_ACCESS_TOKEN y LINKEDIN_AUTHOR_URN).' };
    if (!texto) return { success: false, error: 'Se requiere texto para publicar en LinkedIn.' };
    const post = {
      author: c.author,
      commentary: texto,
      visibility: 'PUBLIC',
      distribution: { feedDistribution: 'MAIN_FEED', targetEntities: [], thirdPartyDistributionChannels: [] },
      lifecycleState: 'PUBLISHED',
      isReshareDisabledByAuthor: false
    };
    if (imagenPath) post.content = { media: { id: await uploadImage(c, imagenPath) } };
    const response = await fetch(`${BASE}/posts`, { method: 'POST', headers: headers(c, { 'Content-Type': 'application/json' }), body: JSON.stringify(post) });
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      return { success: false, error: `LinkedIn (publicar) respondió ${response.status}: ${body.message || 'error desconocido'}` };
    }
    return { success: true, data: { id: response.headers && response.headers.get ? response.headers.get('x-restli-id') : null } };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

module.exports = { publishToLinkedIn };
