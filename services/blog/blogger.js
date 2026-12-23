/**
 * Blogger del blog Ruta de Viaje Lion — Blogger API v3.
 *
 * En fácil: lee las entradas del blog y deja BORRADORES (no se ven en el blog). Publicar es otro paso, que solo se hace
 * cuando Johan dice "sí" (scripts/blogPublicar.js). Nunca se publica en una tarea programada.
 * Técnico:
 *   - Listar: GET /blogs/{id}/posts?status=live&fetchBodies=false (paginado con pageToken).
 *   - Leer: GET /blogs/{id}/posts/{postId}.
 *   - Borrador: POST /blogs/{id}/posts?isDraft=true. Una entrada ya publicada no tiene "borrador" en Blogger: la
 *     propuesta de actualización se guarda como un borrador aparte (etiqueta propuesta-actualizacion) y al publicar se
 *     copia sobre la original (PATCH) y se borra el borrador.
 */

const BASE = 'https://www.googleapis.com/blogger/v3/blogs';
const BLOG_ID = '8423672150327242355';
const ETIQUETA_PROPUESTA = 'propuesta-actualizacion';

function linkEditor(blogId, postId) {
  return `https://www.blogger.com/blog/post/edit/${blogId}/${postId}`;
}

function crearBlogger({ sesion, blogId = process.env.BLOG_ID || BLOG_ID }) {
  const base = `${BASE}/${blogId}/posts`;

  async function listarEntradas({ maximo = 500 } = {}) {
    const out = [];
    let pageToken = null;
    do {
      const q = new URLSearchParams({ status: 'live', fetchBodies: 'false', maxResults: '100' });
      if (pageToken) q.set('pageToken', pageToken);
      const data = await sesion.pedir(`${base}?${q.toString()}`);
      for (const p of data.items || []) {
        out.push({ id: p.id, titulo: p.title, url: p.url, publicada: p.published, actualizada: p.updated, etiquetas: p.labels || [] });
      }
      pageToken = data.nextPageToken || null;
    } while (pageToken && out.length < maximo);
    return out;
  }

  async function obtener(postId) {
    const p = await sesion.pedir(`${base}/${postId}`);
    return { id: p.id, titulo: p.title, url: p.url, html: p.content || '', etiquetas: p.labels || [], actualizada: p.updated, publicada: p.published };
  }

  async function crearBorrador({ titulo, html, etiquetas = [] }) {
    const p = await sesion.pedir(`${base}?isDraft=true`, { method: 'POST', body: { kind: 'blogger#post', title: titulo, content: html, labels: etiquetas } });
    return { id: p.id, editor: linkEditor(blogId, p.id) };
  }

  /** Publica: un borrador de entrada nueva se publica tal cual; una propuesta se copia sobre la original. */
  async function publicar({ borradorId, entradaId = null }) {
    if (!entradaId) {
      const p = await sesion.pedir(`${base}/${borradorId}/publish`, { method: 'POST' });
      return { url: p.url, id: p.id };
    }
    const b = await obtener(borradorId);
    const etiquetas = b.etiquetas.filter((e) => e !== ETIQUETA_PROPUESTA);
    const p = await sesion.pedir(`${base}/${entradaId}`, { method: 'PATCH', body: { title: b.titulo, content: b.html, labels: etiquetas } });
    await sesion.pedir(`${base}/${borradorId}`, { method: 'DELETE' });
    return { url: p.url, id: p.id };
  }

  return { blogId, listarEntradas, obtener, crearBorrador, publicar };
}

module.exports = { crearBlogger, linkEditor, BLOG_ID, ETIQUETA_PROPUESTA };
