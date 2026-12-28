const tiktokPublisher = require('../publisher/tiktokPublisher');
const youtubePublisher = require('../publisher/youtubePublisher');

/**
 * Subida automática del video de la oficina (20 dic 2026, ADR-027). Johan: "automatizar todo el proceso de subir los
 * videos desde que se crean"; su regla sigue: nada sale en público sin su ✅.
 *
 * En fácil: cuando Lion aprueba el video, la oficina lo deja ella misma donde nadie lo ve todavía: como BORRADOR en tu
 * TikTok (te llega el aviso en la app, le pones la música y lo publicas tú) y como Short PRIVADO en YouTube (lo pasas
 * a público en YouTube Studio). Instagram y Facebook no van aquí: su API publica de una vez, así que siguen esperando
 * tu ✅ en Jarvis. Un video sin voz no se sube.
 *
 * Técnico: OFICINA_SUBIR (vacío = "tiktok,youtube"; "no" la apaga). Solo acepta redes con destino privado
 * (REDES_PRIVADAS). YouTube va con privacidad "private" fija, aunque YOUTUBE_PRIVACIDAD diga otra cosa. Cada red que
 * sale queda anotada en la bandeja (.hecho) para que un ✅ después no la vuelva a subir, y en social.video_job queda
 * "esperando_aprobacion" con sus ids. Truco para recordarlo: "borrador = cajón cerrado; publicar = vitrina".
 */
const REDES_PRIVADAS = ['tiktok', 'youtube'];
const APAGADO = ['no', '0', 'ninguna', 'apagado'];

function redesDeSubida(env = process.env) {
  // Vacío o sin poner = las dos (como dice .env.example); "no" = ninguna.
  const crudo = String(env.OFICINA_SUBIR || '').trim() || 'tiktok,youtube';
  if (APAGADO.includes(crudo.trim().toLowerCase())) return { redes: [], avisos: [] };
  const pedidas = crudo.split(',').map((r) => r.trim().toLowerCase()).filter(Boolean);
  const redes = [...new Set(pedidas.filter((r) => REDES_PRIVADAS.includes(r)))];
  const avisos = pedidas
    .filter((r) => !REDES_PRIVADAS.includes(r))
    .map((r) => `${r} no se sube sola: ahí saldría en público, así que espera tu ✅ en Jarvis.`);
  return { redes, avisos };
}

function hashtagsDe(env) {
  return String(env.VIDEO_HASHTAGS || '').split(',').map((x) => x.trim()).filter(Boolean);
}

async function subirA(red, pieza, d) {
  if (red === 'tiktok') {
    if (d.tiktok.mode(d.env) === 'apagado') return { success: false, sinConectar: true, error: d.tiktok.disabledReason(d.env) };
    return d.tiktok.subirBorrador({ archivo: pieza.archivo }, { env: d.env });
  }
  if (d.youtube.mode(d.env) === 'apagado') return { success: false, sinConectar: true, error: d.youtube.disabledReason(d.env) };
  return d.youtube.subirShort({ archivo: pieza.archivo, titular: pieza.titular, texto: pieza.texto, privacidad: 'private' }, { env: d.env });
}

function idDe(red, r) {
  if (!r || !r.success || !r.data) return null;
  const id = red === 'tiktok' ? r.data.publishId || r.data.id : r.data.id;
  return id ? String(id) : null;
}

/**
 * Sube el video aprobado. `resultado` es lo que devolvió videoDelDia. Devuelve
 * { success, data: { subidas: [{ red, ok, id, error }], avisos } }. Nunca lanza: un fallo se cuenta en el resumen.
 */
async function subirBorradores(resultado, deps = {}) {
  const d = {
    env: deps.env || process.env,
    tiktok: deps.tiktok || tiktokPublisher,
    youtube: deps.youtube || youtubePublisher,
    registrar: deps.registrarBorradores || ((x) => require('../video/jobs').registrarBorradores(x)),
    marcar: deps.marcarRedHecha || ((nombre, red, id) => require('../publisher/queue').marcarRedHecha(nombre, red, id)),
    textoDelPost: deps.textoDelPost || require('../video/bandeja').textoDelPost
  };
  const data = (resultado && resultado.data) || {};
  const video = data.video || {};
  const guion = data.guion || {};
  const { redes, avisos } = redesDeSubida(d.env);
  if (!redes.length) return { success: true, data: { subidas: [], avisos } };
  if (!video.archivo) return { success: false, error: 'No hay video para subir.', data: { subidas: [], avisos } };
  if (video.voz === 'simulada') {
    return { success: true, data: { subidas: [], avisos: [...avisos, 'No lo subí porque salió sin voz: revisa VIDEO_VOZ=google y GOOGLE_TTS_API_KEY.'] } };
  }

  const pieza = {
    archivo: video.archivo,
    titular: guion.titular,
    texto: d.textoDelPost({ titular: guion.titular, texto: guion.texto, descripcion: guion.descripcion, hashtags: hashtagsDe(d.env) })
  };
  const subidas = [];
  for (const red of redes) {
    let r;
    try {
      r = await subirA(red, pieza, d);
    } catch (error) {
      r = { success: false, error: error.message };
    }
    subidas.push({ red, ok: Boolean(r && r.success), sinConectar: Boolean(r && r.sinConectar), id: idDe(red, r), error: r && !r.success ? r.error : null, simulado: Boolean(r && r.data && r.data.simulado) });
  }

  const ok = subidas.filter((s) => s.ok);
  if (ok.length && data.enBandeja) {
    for (const s of ok) {
      try {
        d.marcar(data.enBandeja, s.red, s.id);
      } catch (error) {
        avisos.push(`Subió a ${s.red}, pero no lo anoté en la bandeja: ${error.message}`);
      }
    }
  }
  if (ok.length && video.jobId) {
    try {
      await d.registrar({ jobId: video.jobId, tiktokPublishId: (ok.find((s) => s.red === 'tiktok') || {}).id || null, youtubeVideoId: (ok.find((s) => s.red === 'youtube') || {}).id || null });
    } catch (error) {
      avisos.push(`Subió, pero no lo anoté para el analista: ${error.message}`);
    }
  }
  return { success: subidas.every((s) => s.ok), data: { subidas, avisos } };
}

const NOMBRE_RED = { tiktok: 'TikTok', youtube: 'YouTube' };
const DONDE = { tiktok: 'borrador en tu TikTok', youtube: 'Short privado en YouTube' };

/** Líneas para el resumen de Jarvis. */
function formatSubida(s) {
  if (!s) return '';
  const data = s.data || { subidas: [], avisos: [] };
  // Red sin conectar no es una falla del día: Johan sube los videos a mano (24 dic 2026). Una sola línea, sin variables.
  const sinConectar = data.subidas.filter((x) => x.sinConectar).map((x) => NOMBRE_RED[x.red]);
  const lineas = data.subidas.filter((x) => !x.sinConectar).map((x) => (x.ok
    ? `📤 Quedó como ${DONDE[x.red]}${x.simulado ? ' (simulado)' : ''}.`
    : `⚠️ No subió a ${x.red}: ${x.error}`));
  if (sinConectar.length) lineas.push(`✋ Este lo subes tú a mano: ${sinConectar.join(' y ')} sin conectar.`);
  if (!s.success && s.error) lineas.push(`⚠️ ${s.error}`);
  lineas.push(...data.avisos.map((a) => `⚠️ ${a}`));
  return lineas.join('\n');
}

module.exports = { subirBorradores, formatSubida, redesDeSubida, REDES_PRIVADAS };
