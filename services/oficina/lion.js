/**
 * Lion, el jefe de la oficina: revisa el trabajo de cada agente antes de que te llegue (20 dic 2026, ADR-025).
 *
 * En fácil: Lion es el que firma. Cuando un agente termina, Lion mira su trabajo con una lista de chequeo fija y
 * dice "aprobado" o "devuelto" con el motivo. Si devuelve el video, no te llega el archivo: te llega por qué. Tú
 * sigues dando el ✅ final antes de publicar. No usa IA: son reglas, así que no gasta tokens.
 *
 * Técnico: funciones puras por tarea que devuelven { veredicto: 'aprobado' | 'devuelto', motivos: [], notas: [] }.
 * `motivos` bloquea; `notas` solo avisa. El video reusa la revisión de la ficha de marca (agenteBranding.revisarGuion).
 * Truco para recordarlo: "control de calidad = el que revisa antes de que salga de la fábrica".
 */
const MIN_SEGUNDOS = 5;
const MAX_SEGUNDOS = 90;
const MIN_VIRALES = 10;

const aprobado = (notas = []) => ({ veredicto: 'aprobado', motivos: [], notas });
const veredicto = (motivos, notas = []) => (motivos.length ? { veredicto: 'devuelto', motivos, notas } : aprobado(notas));

function revisarVideo(r) {
  if (!r || !r.success) return veredicto([`no se armó el video: ${(r && r.error) || 'sin respuesta'}`]);
  const { guion = {}, video = {} } = r.data || {};
  const motivos = [];
  const notas = [];
  if (!video.archivo) motivos.push('no hay archivo de video');
  if (guion.revision && !guion.revision.ok) motivos.push(`el guion no sigue la ficha de Lion: ${guion.revision.problemas.join(', ')}`);
  if (!/GUÍA/.test(String(guion.descripcion || ''))) motivos.push('la descripción no invita a escribir GUÍA');
  const s = Number(video.duracionS);
  if (Number.isFinite(s) && s < MIN_SEGUNDOS) motivos.push(`dura muy poco (${s} s)`);
  if (Number.isFinite(s) && s > MAX_SEGUNDOS) motivos.push(`dura más de ${MAX_SEGUNDOS} s (${Math.round(s)} s)`);
  if (video.voz === 'simulada') notas.push('va sin voz');
  return veredicto(motivos, notas);
}

function revisarEstudio(r) {
  if (!r || !r.success) return veredicto([`no se hizo el estudio: ${(r && r.error) || 'sin respuesta'}`]);
  const e = r.data || {};
  const motivos = [];
  if ((e.total || 0) < MIN_VIRALES) motivos.push(`solo hay ${e.total || 0} virales guardados (mínimo ${MIN_VIRALES}): las conclusiones serían débiles`);
  else if (!(e.recomendaciones || []).length) motivos.push('no sacó ninguna recomendación con 2 o más videos');
  return veredicto(motivos);
}

function revisarAnalista(r) {
  if (!r || !r.success) return veredicto([`no se hizo el análisis: ${(r && r.error) || 'sin respuesta'}`]);
  const videos = (r.data && r.data.videos) || [];
  return aprobado(videos.length ? [] : ['no hubo videos publicados para medir esta semana']);
}

const REVISORES = { video: revisarVideo, estudio: revisarEstudio, analista: revisarAnalista };

function revisar(tarea, r) {
  const fn = REVISORES[tarea];
  return fn ? fn(r) : aprobado();
}

/** Una línea para el resumen: "🦁 Lion aprobó" o "🦁 Lion lo devolvió: motivo; motivo". */
function lineaLion(rev) {
  if (!rev) return '';
  const notas = rev.notas.length ? ` (${rev.notas.join('; ')})` : '';
  return rev.veredicto === 'aprobado' ? `🦁 Lion aprobó${notas}.` : `🦁 Lion lo devolvió: ${rev.motivos.join('; ')}.`;
}

module.exports = { revisar, revisarVideo, revisarEstudio, revisarAnalista, lineaLion, MIN_SEGUNDOS, MAX_SEGUNDOS, MIN_VIRALES };
