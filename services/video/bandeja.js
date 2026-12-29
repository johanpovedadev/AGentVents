const nodeFs = require('node:fs');
const path = require('node:path');
const queue = require('../publisher/queue');

/**
 * Publicador del video del día: deja el video en la bandeja de Jarvis (/publicar) con su texto, para que Johan dé ✅.
 *
 * En fácil: el video ya armado se copia a data/publicar/pendientes con el mismo nombre y un .txt con el texto del
 * post. En Jarvis aparece con ✅ / ❌. Si das ✅ el mismo video maestro va a cada red conectada: borrador en TikTok
 * (le pones la música allá), reel en Instagram, Short privado en YouTube y video en Facebook (ADR-017). Nada se
 * publica solo.
 *
 * Técnico: reutiliza la cola de archivos de services/publisher/queue.js; el .job lleva el id de social.video_job.
 */

const REDES_DEFECTO = ['instagram', 'facebook'];

/** Redes del video del día: TikTok y YouTube solo si ya están conectados (ADR-017). */
function redesDelDia(env = process.env) {
  return require('../publisher/publishQueued').redesPorDefecto(env);
}

/**
 * El texto del post. Si la marca ya escribió la descripción (titular, firma de Lion y "Síguenos y comenta CITAS"), esa es la que
 * sale: es la puerta del embudo (OFI-RF-06, docs/requisitos-contenido.md). Sin descripción, como antes: titular y guion.
 * Siempre con los hashtags al final.
 */
function textoDelPost({ titular, texto, descripcion, hashtags = [] }) {
  const tags = hashtags.map((h) => `#${String(h).replace(/^#/, '').replace(/\s+/g, '')}`).filter((h) => h.length > 1);
  const cuerpo = String(descripcion || '').trim()
    ? [String(descripcion).trim()]
    : [String(titular || '').trim(), String(texto || '').trim()];
  return [...cuerpo, tags.join(' ')].filter(Boolean).join('\n\n');
}

/**
 * prueba: 'MANUAL' o 'SS_PERFORMANCE' deja la pieza como reel de prueba de Instagram (solo para no seguidores).
 * lote: { experimento, estilo, gancho, ronda } la marca como versión del salón de pruebas (un ✅ para todo el lote).
 * Sin redes, van las conectadas (redesDelDia).
 */
function enviarABandeja({ archivo, titular, texto, descripcion, hashtags, jobId, redes, prueba, lote }, { fs = nodeFs, d = queue.dirs(), env = process.env } = {}) {
  const destino = redes && redes.length ? redes : redesDelDia(env);
  queue.ensure(d);
  const nombre = path.basename(archivo);
  if (!queue.safeName(nombre)) throw new Error(`El archivo ${nombre} no es un video que la bandeja acepte.`);
  const stem = nombre.replace(/\.[^.]+$/, '');
  fs.copyFileSync(archivo, path.join(d.pending, nombre));
  fs.writeFileSync(path.join(d.pending, `${stem}.txt`), textoDelPost({ titular, texto, descripcion, hashtags }));
  fs.writeFileSync(path.join(d.pending, `${stem}.redes`), destino.join(','));
  // El titular es el gancho del estado del 313 (ADR-039): corto y sin hashtags.
  if (String(titular || '').trim()) fs.writeFileSync(path.join(d.pending, `${stem}.gancho`), String(titular).trim());
  if (jobId) fs.writeFileSync(path.join(d.pending, `${stem}.job`), String(jobId));
  if (prueba) {
    if (!queue.GRADUACIONES.includes(prueba)) throw new Error(`Reel de prueba: usa MANUAL o SS_PERFORMANCE (llegó ${prueba}).`);
    fs.writeFileSync(path.join(d.pending, `${stem}.prueba`), prueba);
  }
  if (lote) fs.writeFileSync(path.join(d.pending, `${stem}.lote`), JSON.stringify(lote));
  return nombre;
}

module.exports = { enviarABandeja, textoDelPost, redesDelDia, REDES_DEFECTO };
