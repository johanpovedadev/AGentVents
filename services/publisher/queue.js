/**
 * Bandeja de publicaciones (dic 2026): lo que Johan quiere subir a redes, esperando su ✅ en Jarvis.
 *
 * En fácil: en data/publicar/pendientes se deja una foto o un video y, con el mismo nombre, un .txt con el texto del
 * post (y opcionalmente un .redes con "instagram,facebook,linkedin"). Jarvis muestra la lista; con ✅ se publica en las
 * redes marcadas y pasa a "publicados"; con ❌ pasa a "descartados". Nada se publica solo.
 *
 * Instagram y Facebook necesitan que el archivo esté en internet: se sirve desde el mismo servidor por una ruta secreta
 * (PUBLIC_MEDIA_BASE_URL, Caddy). LinkedIn sube el archivo directo.
 *
 * Un .job opcional guarda el id del video del día en social.video_job, para que al publicarlo quede registrado.
 *
 * Técnico: cola en el sistema de archivos ("file-based queue"). Para recordarlo: una bandeja de "por firmar".
 */
const fs = require('fs');
const path = require('path');

const MEDIA = /\.(jpe?g|png|mp4|mov)$/i;
const VIDEO = /\.(mp4|mov)$/i;
const REDES_VALIDAS = ['instagram', 'facebook', 'linkedin'];

function dirs(base = process.env.PUBLICAR_DIR || path.join(__dirname, '..', '..', 'data', 'publicar')) {
  return { base, pending: path.join(base, 'pendientes'), done: path.join(base, 'publicados'), rejected: path.join(base, 'descartados') };
}

function ensure(d) {
  for (const p of [d.pending, d.done, d.rejected]) fs.mkdirSync(p, { recursive: true });
}

function readOpt(file) {
  try { return fs.readFileSync(file, 'utf8').trim(); } catch (_) { return ''; }
}

/** Nombre seguro (sin rutas): evita que alguien pida publicar "../../.env". */
function safeName(name) {
  const n = path.basename(String(name || ''));
  return MEDIA.test(n) && n === String(name) ? n : null;
}

function describe(d, file) {
  const stem = file.replace(MEDIA, '');
  const redes = readOpt(path.join(d.pending, `${stem}.redes`)).split(/[,\s]+/).map((r) => r.toLowerCase()).filter((r) => REDES_VALIDAS.includes(r));
  return {
    archivo: file,
    tipo: VIDEO.test(file) ? 'video' : 'imagen',
    texto: readOpt(path.join(d.pending, `${stem}.txt`)),
    redes: redes.length ? redes : ['instagram', 'facebook'],
    jobId: Number(readOpt(path.join(d.pending, `${stem}.job`))) || null,
    bytes: fs.statSync(path.join(d.pending, file)).size
  };
}

function list(d = dirs()) {
  ensure(d);
  return fs.readdirSync(d.pending).filter((f) => MEDIA.test(f)).sort().map((f) => describe(d, f));
}

function get(name, d = dirs()) {
  const n = safeName(name);
  if (!n || !fs.existsSync(path.join(d.pending, n))) return null;
  return { ...describe(d, n), ruta: path.join(d.pending, n) };
}

function moveAll(d, name, toDir) {
  const stem = name.replace(MEDIA, '');
  const stamp = new Date().toISOString().slice(0, 10);
  for (const f of [name, `${stem}.txt`, `${stem}.redes`, `${stem}.job`]) {
    const from = path.join(d.pending, f);
    if (fs.existsSync(from)) fs.renameSync(from, path.join(toDir, `${stamp}_${f}`));
  }
}

function markPublished(name, d = dirs()) { moveAll(d, name, d.done); }
function reject(name, d = dirs()) {
  const n = safeName(name);
  if (!n || !fs.existsSync(path.join(d.pending, n))) return false;
  moveAll(d, n, d.rejected);
  return true;
}

module.exports = { dirs, ensure, list, get, markPublished, reject, safeName, REDES_VALIDAS };
