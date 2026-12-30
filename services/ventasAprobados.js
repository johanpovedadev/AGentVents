/**
 * Mensajes de ventas que Johan ya aprobó a mano en el CRM (30 dic 2026).
 *
 * En fácil: el plan de las 6 a. m. escribe mensajes solo. Pero a veces Johan aprueba uno especial para un negocio y ese
 * no está en el plan. Esta pieza mira en Lion Platform a quién dejó aprobado y lo pone de primero en la lista del envío.
 *
 * Cómo se aprueba en el CRM (las dos cosas, para que nada salga por accidente):
 *  1. El próximo paso del prospecto empieza por "Aprobado" o "Johan dijo que sí".
 *  2. Hay una nota "APROBADO: <mensaje>" (gana la más nueva) o, si no hay, una "PLAN <fecha> N<n>: <mensaje>".
 * Si un día no sale (servidor caído, fuera de horario), sigue aprobado y se intenta al día hábil siguiente. Al enviarse
 * cambia el próximo paso, así que no se repite.
 *
 * Técnico: solo lee las notas de los prospectos marcados, no de los cientos del CRM (evita el problema N+1). Devuelve
 * ítems con la misma forma del plan, así que pasan por las mismas validaciones de services/salesSender.js.
 * Para recordarlo: "marca y nota: las dos, o no sale".
 */

const MARCA = /^\s*(aprobado|johan dijo que s[ií])(?![\p{L}])/iu;
const NOTA_APROBADO = /^\s*APROBADO(?:\s+\d{4}-\d{2}-\d{2})?\s*:\s*([\s\S]+)$/;
const NOTA_PLAN = /^\s*PLAN \d{4}-\d{2}-\d{2} N\d+\s*:\s*([\s\S]+)$/;
const MAX_LEER = 20;

function estaMarcado(p) {
  return !!p && MARCA.test(String(p.nextStep || ''));
}

/** El texto aprobado: la nota APROBADO más nueva; si no hay, la nota PLAN … N más nueva. null si no hay ninguna. */
function textoAprobado(notas) {
  const orden = (notas || []).filter(Boolean).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  for (const rx of [NOTA_APROBADO, NOTA_PLAN]) {
    for (const n of orden) {
      const m = rx.exec(String(n.description || ''));
      if (m) return m[1].trim();
    }
  }
  return null;
}

/**
 * @param {object} client lionPlatformClient (listProspects, listActivities)
 * @returns {Promise<{items:Array, avisos:string[]}>} nunca lanza: si el CRM falla, el plan del día igual sale.
 */
async function leerAprobados(client, { max = MAX_LEER } = {}) {
  const items = [];
  const avisos = [];
  let marcados = [];
  try {
    const r = await client.listProspects();
    if (!r || !r.success || !Array.isArray(r.data)) throw new Error((r && r.error) || 'sin datos');
    marcados = r.data.filter(estaMarcado);
  } catch (e) {
    return { items, avisos: [`No pude leer los mensajes aprobados en el CRM (${e.message})`] };
  }
  if (marcados.length > max) avisos.push(`Hay ${marcados.length} aprobados; hoy miro los primeros ${max}`);
  for (const p of marcados.slice(0, max)) {
    let texto = null;
    try {
      const r = await client.listActivities(p.id);
      if (!r || !r.success) throw new Error((r && r.error) || 'sin datos');
      texto = textoAprobado(r.data);
    } catch (e) {
      avisos.push(`No pude leer la nota aprobada del prospecto ${p.id} (${e.message})`);
      continue;
    }
    if (!texto) { avisos.push(`El prospecto ${p.id} está aprobado pero no tiene la nota con el mensaje`); continue; }
    items.push({
      code: `NA${items.length + 1}`,
      aprobado: true,
      prospectId: p.id,
      businessName: p.businessName,
      phone: p.phone,
      stage: p.stage,
      lastOutreachSentAt: p.lastOutreachSentAt || null,
      text: texto
    });
  }
  return { items, avisos };
}

module.exports = { leerAprobados, textoAprobado, estaMarcado, MAX_LEER };
