/**
 * Publica UNA pieza de la bandeja en las redes pedidas (dic 2026). Solo corre cuando Johan da ✅ en Jarvis.
 *
 * Si al menos una red falla, la pieza se queda en "pendientes" (para reintentar) y se informa qué falló en cada red;
 * si todas salen bien, pasa a "publicados".
 */
const queue = require('./queue');
const metaPublisher = require('../metaPublisher');
const { publishToLinkedIn } = require('./linkedinPublisher');

function publicUrl(file, env = process.env) {
  const base = String(env.PUBLIC_MEDIA_BASE_URL || '').replace(/\/+$/, '');
  return base ? `${base}/${encodeURIComponent(file)}` : null;
}

function idDe(resultado) {
  return resultado && resultado.success && resultado.data && resultado.data.id ? String(resultado.data.id) : null;
}

async function publishQueued(name, redesPedidas, { d = queue.dirs(), deps = {} } = {}) {
  const meta = deps.metaPublisher || metaPublisher;
  const linkedin = deps.publishToLinkedIn || publishToLinkedIn;
  const item = queue.get(name, d);
  if (!item) return { success: false, error: 'No está en la bandeja (o el nombre no es válido).' };
  const redes = (redesPedidas && redesPedidas.length ? redesPedidas : item.redes).filter((r) => queue.REDES_VALIDAS.includes(r));
  if (!redes.length) return { success: false, error: 'Ninguna red válida (instagram, facebook, linkedin).' };
  const url = publicUrl(item.archivo, deps.env);
  const resultados = {};
  for (const red of redes) {
    if ((red === 'instagram' || red === 'facebook') && !url) {
      resultados[red] = { success: false, error: 'Falta PUBLIC_MEDIA_BASE_URL (Instagram y Facebook necesitan el archivo en internet).' };
      continue;
    }
    if (red === 'instagram') {
      resultados[red] = item.tipo === 'video'
        ? await meta.publishInstagramReel({ videoUrl: url, texto: item.texto, esperar: deps.esperar })
        : await meta.publishToInstagram({ imagenUrl: url, texto: item.texto });
    } else if (red === 'facebook') {
      resultados[red] = await meta.publishFacebookMedia(item.tipo === 'video' ? { videoUrl: url, texto: item.texto } : { imagenUrl: url, texto: item.texto });
    } else if (red === 'linkedin') {
      resultados[red] = item.tipo === 'video'
        ? { success: false, error: 'Videos a LinkedIn todavía no: sube una imagen o solo texto.' }
        : await linkedin({ texto: item.texto, imagenPath: item.ruta });
    }
  }
  const todoBien = Object.values(resultados).every((r) => r && r.success);
  if (todoBien) {
    queue.markPublished(item.archivo, d);
    if (item.jobId) {
      const registrar = deps.registrarPublicacion || require('../video/jobs').registrarPublicacion;
      try {
        await registrar({ jobId: item.jobId, igMediaId: idDe(resultados.instagram), fbPostId: idDe(resultados.facebook) });
      } catch (error) {
        return { success: true, archivo: item.archivo, resultados, aviso: `Publicado, pero no se pudo registrar para el analista: ${error.message}` };
      }
    }
  }
  return { success: todoBien, archivo: item.archivo, resultados };
}

module.exports = { publishQueued, publicUrl };
