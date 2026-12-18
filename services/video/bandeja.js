const nodeFs = require('node:fs');
const path = require('node:path');
const queue = require('../publisher/queue');

/**
 * Publicador del video del día: deja el video en la bandeja de Jarvis (/publicar) con su texto, para que Johan dé ✅.
 *
 * En fácil: el video ya armado se copia a data/publicar/pendientes con el mismo nombre y un .txt con el texto del
 * post. En Jarvis aparece con ✅ / ❌. Si das ✅ sale como reel en Instagram y video en Facebook. Nada se publica
 * solo. TikTok queda fuera hasta que TikTok apruebe la app (sin eso, sus videos salen privados).
 *
 * Técnico: reutiliza la cola de archivos de services/publisher/queue.js; el .job lleva el id de social.video_job.
 */

const REDES_DEFECTO = ['instagram', 'facebook'];

/** El texto del post: titular, el guion y la llamada a la acción (el guion ya la trae). */
function textoDelPost({ titular, texto, hashtags = [] }) {
  const tags = hashtags.map((h) => `#${String(h).replace(/^#/, '').replace(/\s+/g, '')}`).filter((h) => h.length > 1);
  return [String(titular || '').trim(), String(texto || '').trim(), tags.join(' ')].filter(Boolean).join('\n\n');
}

function enviarABandeja({ archivo, titular, texto, hashtags, jobId, redes = REDES_DEFECTO }, { fs = nodeFs, d = queue.dirs() } = {}) {
  queue.ensure(d);
  const nombre = path.basename(archivo);
  if (!queue.safeName(nombre)) throw new Error(`El archivo ${nombre} no es un video que la bandeja acepte.`);
  const stem = nombre.replace(/\.[^.]+$/, '');
  fs.copyFileSync(archivo, path.join(d.pending, nombre));
  fs.writeFileSync(path.join(d.pending, `${stem}.txt`), textoDelPost({ titular, texto, hashtags }));
  fs.writeFileSync(path.join(d.pending, `${stem}.redes`), redes.join(','));
  if (jobId) fs.writeFileSync(path.join(d.pending, `${stem}.job`), String(jobId));
  return nombre;
}

module.exports = { enviarABandeja, textoDelPost, REDES_DEFECTO };
