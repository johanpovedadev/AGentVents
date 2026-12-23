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
// TikTok y YouTube reciben el MISMO video maestro (sin marca de agua de ninguna red); ver ADR-017.
// whatsapp = el gancho con el link en los estados del 313 (ADR-039): va de último, cuando ya hay link público.
const REDES_VALIDAS = ['tiktok', 'instagram', 'youtube', 'facebook', 'linkedin', 'whatsapp'];
const GRADUACIONES = ['MANUAL', 'SS_PERFORMANCE'];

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
    // .gancho opcional: la frase corta que va en el estado del 313 con el link (si falta, la primera línea del post).
    gancho: readOpt(path.join(d.pending, `${stem}.gancho`)),
    redes: redes.length ? redes : ['instagram', 'facebook'],
    jobId: Number(readOpt(path.join(d.pending, `${stem}.job`))) || null,
    // .prueba con MANUAL o SS_PERFORMANCE = reel de prueba de Instagram (solo para quien no te sigue).
    prueba: graduacion(readOpt(path.join(d.pending, `${stem}.prueba`))),
    hecho: leerHecho(d, stem),
    // .lote = esta pieza es una versión del salón de pruebas (ADR-028); .aprobado = el lote ya tiene tu ✅.
    lote: leerLote(d, stem),
    aprobado: fs.existsSync(path.join(d.pending, `${stem}.aprobado`)),
    bytes: fs.statSync(path.join(d.pending, file)).size
  };
}

function graduacion(valor) {
  const v = String(valor || '').trim().toUpperCase();
  return GRADUACIONES.includes(v) ? v : null;
}

/** El lote del salón de pruebas al que pertenece la pieza: { experimento, estilo, gancho, ronda } o null. */
function leerLote(d, stem) {
  try {
    const l = JSON.parse(readOpt(path.join(d.pending, `${stem}.lote`)) || 'null');
    return l && typeof l === 'object' && Number(l.experimento) > 0 ? l : null;
  } catch (_) {
    return null;
  }
}

/** Marca una pieza como aprobada (tu ✅ al lote completo). El salón la sube en su siguiente vuelta. */
function marcarAprobado(name, d = dirs()) {
  const n = safeName(name);
  if (!n || !fs.existsSync(path.join(d.pending, n))) return false;
  fs.writeFileSync(path.join(d.pending, `${n.replace(MEDIA, '')}.aprobado`), new Date().toISOString());
  return true;
}

/** Redes donde esta pieza ya salió (para que un reintento no la publique dos veces): { red: id }. */
function leerHecho(d, stem) {
  try {
    const h = JSON.parse(readOpt(path.join(d.pending, `${stem}.hecho`)) || '{}');
    return h && typeof h === 'object' && !Array.isArray(h) ? h : {};
  } catch (_) {
    return {};
  }
}

function marcarRedHecha(name, red, id, d = dirs()) {
  const n = safeName(name);
  if (!n) return;
  const stem = n.replace(MEDIA, '');
  const hecho = { ...leerHecho(d, stem), [red]: id === null || id === undefined ? true : String(id) };
  fs.writeFileSync(path.join(d.pending, `${stem}.hecho`), JSON.stringify(hecho));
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
  for (const f of [name, `${stem}.txt`, `${stem}.gancho`, `${stem}.redes`, `${stem}.job`, `${stem}.prueba`, `${stem}.hecho`, `${stem}.lote`, `${stem}.aprobado`]) {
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

module.exports = { dirs, ensure, list, get, markPublished, reject, safeName, marcarRedHecha, marcarAprobado, REDES_VALIDAS, GRADUACIONES };
