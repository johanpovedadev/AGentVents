/**
 * Registro de cada corrida de un agente en social.job_run, para que Lion Platform muestre cómo trabajan (ADR-025).
 *
 * En fácil: como un reloj de entrada y salida. Al empezar anota "corriendo"; al terminar, "bien" o "falló", con una
 * frase corta de qué pasó y si dejó algo esperando tu ✅. Si la base no responde, el agente trabaja igual: anotar
 * nunca le impide hacer su trabajo.
 *
 * Técnico: INSERT ... RETURNING id con status RUNNING; UPDATE con OK/FAILED, resumen (máx. 300 letras, la primera
 * línea del mensaje del agente, nunca textos de clientes), espera_aprobacion y la revisión de Lion (opciones.revision).
 */
const MAX_RESUMEN = 300;

/** La primera línea del mensaje del agente, sin emojis de adorno al inicio, recortada. */
function resumir(texto) {
  const primera = String(texto || '').split('\n').map((l) => l.trim()).find(Boolean) || '';
  const limpia = primera.replace(/^[^\p{L}\p{N}¿¡]+/u, '').trim();
  return limpia.length > MAX_RESUMEN ? `${limpia.slice(0, MAX_RESUMEN - 1)}…` : limpia;
}

/**
 * Corre `trabajo()` anotando la corrida. `opciones.resumen(r)` da el texto y `opciones.esperaAprobacion(r)` dice si
 * quedó algo para tu ✅. Devuelve lo mismo que el trabajo; si el trabajo lanza, se anota FAILED y se relanza.
 */
async function conRegistro({ db, job, tenantId = null }, trabajo, opciones = {}) {
  let id = null;
  if (db) {
    try {
      const [fila] = await db.query('INSERT INTO social.job_run (job, tenant_id) VALUES ($1, $2) RETURNING id', [job, tenantId]);
      id = fila ? fila.id : null;
    } catch (_) {
      id = null;
    }
  }
  const cerrar = async (status, resumen, espera, rev = null) => {
    if (!id) return;
    const motivo = rev ? resumir([...rev.motivos, ...rev.notas].join('; ')) || null : null;
    try {
      await db.query(
        `UPDATE social.job_run SET finished_at = now(), status = $2, resumen = $3, espera_aprobacion = $4, revision = $5, revision_motivo = $6
         WHERE id = $1`,
        [id, status, resumir(resumen), Boolean(espera), rev ? rev.veredicto : null, motivo]);
    } catch (_) { /* anotar nunca tumba al agente */ }
  };
  try {
    const r = await trabajo();
    const ok = Boolean(r && r.success);
    const texto = opciones.resumen ? opciones.resumen(r) : (r && r.error) || '';
    const rev = opciones.revision ? opciones.revision(r) : null;
    // Solo espera tu ✅ lo que salió bien y Lion aprobó.
    const espera = ok && (!rev || rev.veredicto === 'aprobado') && opciones.esperaAprobacion ? opciones.esperaAprobacion(r) : false;
    await cerrar(ok ? 'OK' : 'FAILED', texto, espera, rev);
    return r;
  } catch (error) {
    await cerrar('FAILED', `Error: ${error.message}`, false);
    throw error;
  }
}

module.exports = { conRegistro, resumir, MAX_RESUMEN };
