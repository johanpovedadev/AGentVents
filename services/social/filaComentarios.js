/**
 * Fila de comentarios del "timbre" de Meta (29 dic 2026, para cuando un video de Lion se vuelva viral).
 *
 * En fácil: antes, cada aviso de Meta arrancaba a contestar por su cuenta. Con 300 comentarios en un minuto eran 300
 * llamadas a Gemini y a Meta a la vez (Meta frena y Gemini se queda sin cupo), y si el programa se reiniciaba en medio,
 * esos comentarios se perdían. Ahora:
 *   1. Apenas llega el aviso, los comentarios se apuntan en la base (persistir primero).
 *   2. Unos pocos "trabajadores" (2 por defecto) los atienden en orden, con un respiro entre respuestas.
 *   3. Cada minuto un barrido revisa la base: reintenta los que fallaron (cuando les toca) y retoma los que quedaron a
 *      medias por un reinicio.
 *
 * Técnico: productor/consumidor con concurrencia limitada (worker pool) sobre una cola en Postgres. Truco para recordar:
 * "apunto, atiendo de a poquitos, barro lo que quedó".
 */

const { handleBatch } = require('./commentAgent');

function crearFila({ deps, concurrencia = 2, pausaMs = 1000, barridoMs = 60 * 1000, porBarrido = 20, alTerminar = async () => {}, log = console, dormir } = {}) {
  const espera = [];
  const enCola = new Set();
  let activos = 0;
  let turn = 0;
  let barriendo = false;
  let timer = null;
  let vacia = [];

  const clave = (c) => `${c.platform}:${c.commentId}`;

  function avisarVacia() {
    if (activos === 0 && espera.length === 0) { const r = vacia; vacia = []; r.forEach((f) => f()); }
  }

  async function atender(c) {
    try {
      const results = await handleBatch([c], { ...deps, turn: turn++ }, { max: 1, pausaMs, ...(dormir ? { dormir } : {}) });
      await alTerminar(results);
    } catch (e) {
      // Falla de la base o un error raro: el comentario sigue apuntado y el barrido lo retoma.
      log.error(`[fila] ${clave(c)}: ${e.message}`);
    }
  }

  function siguiente() {
    while (activos < concurrencia && espera.length) {
      const c = espera.shift();
      activos++;
      atender(c).finally(() => { activos--; enCola.delete(clave(c)); siguiente(); avisarVacia(); });
    }
  }

  function meter(list) {
    for (const c of list) {
      if (enCola.has(clave(c))) continue;
      enCola.add(clave(c));
      espera.push(c);
    }
    siguiente();
  }

  /** Lo que llega del timbre: primero a la base, después a la fila. */
  async function recibir(list) {
    if (!list || !list.length) return 0;
    try { await deps.store.apuntar(list); } catch (e) { log.error(`[fila] no pude apuntar en la base: ${e.message}`); }
    meter(list);
    return list.length;
  }

  /** Barrido: reintentos que ya tocan y pendientes huérfanos (de un proceso que se cayó). */
  async function barrer() {
    if (barriendo) return 0;
    barriendo = true;
    try {
      const list = await deps.store.pendientes(porBarrido);
      meter(list);
      return list.length;
    } catch (e) {
      log.error(`[fila] barrido falló: ${e.message}`);
      return 0;
    } finally { barriendo = false; }
  }

  function arrancar() {
    if (!timer) { timer = setInterval(() => { barrer(); }, barridoMs); if (timer.unref) timer.unref(); }
    return barrer();
  }
  function parar() { if (timer) clearInterval(timer); timer = null; }

  /** Para pruebas y para el simulacro: espera a que la fila quede vacía. */
  function vaciar() { return new Promise((r) => { vacia.push(r); avisarVacia(); }); }

  function estado() { return { esperando: espera.length, atendiendo: activos }; }

  return { recibir, barrer, arrancar, parar, vaciar, estado };
}

module.exports = { crearFila };
