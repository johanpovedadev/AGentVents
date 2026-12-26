/**
 * Gancho del video en los estados del WhatsApp 313 (23 dic 2026, ADR-039).
 *
 * En fácil: cuando das ✅ a un video en Jarvis y sale en Facebook, este paso deja en la cola de estados del 313 una
 * FOTO del video (su portada) con un texto corto: el gancho y el link para verlo completo en Facebook. Nunca manda el
 * video completo (tu regla: en WhatsApp va el gancho y el link, para que la vista y el like cuenten en la red). El
 * publicador de estados del 313 (saas-bot, escucha-313 en Oracle) lo sube en su próxima franja al azar del día.
 * No escribe en chats: mandarle algo a tus contactos uno por uno es otra cosa y la decides tú.
 *
 * En técnico: productor de una cola en disco que consume `whatsappStatusPoster` de saas-bot (patrón
 * productor/consumidor, igual que blogStatusFeeder). Portada con FFmpeg (`-ss 1 -frames:v 1`), texto en un .txt con el
 * mismo nombre. Carpeta: WA_ESTADOS_DIR (en Oracle: ~/lion-stack/saas-bot/bot-wasap/data/estados/service_store_vip/pendientes).
 * Truco para recordarlo: "al estado va la vitrina, no la tienda".
 */
const nodeFs = require('node:fs');
const path = require('node:path');

const MAX_GANCHO = 140;

/** Link público del video: Facebook (sale en público con tu ✅). YouTube solo si lo subes público. */
function linkPublico({ resultados = {}, hecho = {}, env = process.env } = {}) {
  const idDe = (red) => {
    const r = resultados[red];
    if (r && r.success && r.data && r.data.id) return String(r.data.id);
    return hecho[red] && hecho[red] !== true ? String(hecho[red]) : null;
  };
  const fb = idDe('facebook');
  if (fb) return fb.includes('_') ? `https://www.facebook.com/${fb}` : `https://www.facebook.com/watch/?v=${fb}`;
  const yt = idDe('youtube');
  if (yt && String(env.YOUTUBE_PRIVACIDAD || 'private').toLowerCase() === 'public') return `https://youtube.com/shorts/${yt}`;
  return null;
}

/** El gancho: el .gancho de la pieza o la primera línea del post, sin hashtags y corto. */
function ganchoDe(item) {
  const base = String(item.gancho || '').trim() || String(item.texto || '').split('\n').map((l) => l.trim()).find(Boolean) || '';
  const limpio = base.replace(/(^|\s)#[\p{L}\p{N}_]+/gu, '').replace(/\s+/g, ' ').trim();
  return limpio.length > MAX_GANCHO ? `${limpio.slice(0, MAX_GANCHO - 1).replace(/\s+\S*$/, '')}…` : limpio;
}

/** Texto del estado: gancho + link. Nada más (ni precio ni oferta: lo que diga el post ya pasó tu ✅). */
function textoDelEstado(item, link) {
  const gancho = ganchoDe(item);
  return [gancho, `Míralo completo aquí 👉 ${link}`].filter(Boolean).join('\n\n');
}

/** Argumentos de FFmpeg para sacar la portada (un cuadro del segundo 1) en JPG. */
function argsPortada(video, salida) {
  return ['-y', '-loglevel', 'error', '-ss', '1', '-i', video, '-frames:v', '1', '-q:v', '3', '-f', 'mjpeg', salida];
}

function sello(fecha) {
  const p = (n) => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}${p(fecha.getMonth() + 1)}${p(fecha.getDate())}-${p(fecha.getHours())}${p(fecha.getMinutes())}`;
}

/**
 * Deja la portada y el texto en la cola de estados. Devuelve { success, data: { id, link } } o { success: false, error }.
 * Nunca lanza.
 */
async function dejarEnEstados(item, { resultados, env = process.env, fs = nodeFs, run, ahora = new Date() } = {}) {
  const carpeta = String(env.WA_ESTADOS_DIR || '').trim();
  if (!carpeta) return { success: false, error: 'Falta WA_ESTADOS_DIR (la carpeta de estados pendientes del 313).' };
  if (!fs.existsSync(carpeta)) return { success: false, error: `No encuentro la carpeta de estados del 313: ${carpeta}` };
  const link = linkPublico({ resultados, hecho: item.hecho, env });
  if (!link) return { success: false, error: 'Sin link público del video: publícalo primero en Facebook (o en YouTube público) para que el estado lleve el link.' };
  const stem = `${sello(ahora)}_${item.archivo.replace(/\.[^.]+$/, '')}`;
  const ext = item.tipo === 'video' ? '.jpg' : path.extname(item.archivo).toLowerCase();
  const foto = path.join(carpeta, `${stem}${ext}`);
  const parcial = `${foto}.parcial`;
  const texto = path.join(carpeta, `${stem}.txt`);
  // Orden a prueba del publicador (revisa la carpeta cada 30 s y solo toma fotos): primero el texto, luego la foto con
  // un nombre que no toma (.parcial) y al final se renombra de una vez. Así nunca sube una foto a medias o sin texto.
  try {
    fs.writeFileSync(texto, textoDelEstado(item, link));
    if (item.tipo === 'video') {
      if (!run) throw new Error('no hay FFmpeg para sacar la portada');
      await run(argsPortada(item.ruta, parcial));
    } else {
      fs.copyFileSync(item.ruta, parcial);
    }
    if (!fs.existsSync(parcial)) throw new Error('FFmpeg no dejó la portada');
    fs.renameSync(parcial, foto);
    return { success: true, data: { id: path.basename(foto), link } };
  } catch (error) {
    for (const f of [parcial, texto]) {
      try { fs.rmSync(f, { force: true }); } catch (_) { /* nada que limpiar */ }
    }
    return { success: false, error: `No pude dejar el estado: ${error.message}` };
  }
}

module.exports = { linkPublico, ganchoDe, textoDelEstado, argsPortada, dejarEnEstados, MAX_GANCHO };
