const nodeFs = require('node:fs');
const path = require('node:path');
const licenseService = require('../licenseService');
const queue = require('../publisher/queue');
const ffmpeg = require('../video/ffmpeg');
const { enviarABandeja } = require('../video/bandeja');
const estilos = require('./estilos');
const lecciones = require('../video/lecciones');
const { metricasReel } = require('./metricas');

/**
 * Salón de pruebas de Instagram (20 dic 2026, ADR-028).
 *
 * En fácil: el salón toma tu último video de Lion y saca varias versiones del MISMO video. En la ronda de ESTILOS
 * cambia solo cómo se ve (los 6 estilos, mismo gancho); en la ronda de GANCHOS deja el estilo que ganó y cambia solo
 * la frase de los primeros 3 segundos. Las versiones llegan a tu bandeja de Jarvis como UN lote: con un solo ✅ salen
 * todas como reels de prueba (solo las ve gente que no te sigue). A las 72 horas el salón le pregunta a Instagram
 * cuántas vistas sacó cada una, te dice cuál ganó y, si la ronda de estilos tuvo ganador, arma sola la de ganchos.
 *
 * Lo único que no hace solo es publicar: un reel de prueba es público para quien no te sigue, así que cada lote
 * espera tu ✅ (aunque AUTO_APPROVE_ACTIONS esté prendido).
 *
 * Técnico: experimento A/B secuencial (primero una variable, luego la otra) con tabla social.experimento y una fila
 * de social.video_job por versión (es_prueba_de = el maestro, así el analista no las cuenta como videos normales).
 * Lo corre PM2 cada 15 minutos (ciclo): sube lotes aprobados, mide los que cumplieron 72 h y arma el siguiente.
 * Para recordarlo: "una variable a la vez, como en el colegio con las plantas y la luz".
 */

// Ganchos del salón: los que el Doc "Ideas de Dan Martell y Alex Hormozi" validó (promesa, dos opciones, problema
// real del dueño, nicho). El de la prueba con número se deja por fuera hasta tener la cifra real (regla 5).
const GANCHOS = [
  { id: 'original', tipo: 'original', texto: null },
  { id: 'problema', tipo: 'problema_dueno', texto: 'Si tu estudio contesta el WhatsApp después de las 8 de la noche, estás perdiendo clientas.' },
  { id: 'dos-opciones', tipo: 'dos_opciones', texto: 'O tienes la agenda llena, o el WhatsApp lleno de mensajes sin responder.' },
  { id: 'promesa', tipo: 'promesa', texto: 'En 30 segundos te muestro cómo una clienta reserva sin que toques el celular.' },
  { id: 'nicho', tipo: 'nicho', texto: 'Tu recepcionista no puede contestar a las 11 de la noche. Esto sí.' }
];

const RONDAS = ['estilos', 'ganchos'];
const ACTIVOS = ['armando', 'esperando_aprobacion', 'aprobado', 'publicado'];
const DIA_MS = 24 * 3600 * 1000;

function opcionesEnv(env = process.env) {
  const n = (v, def) => (Number(v) > 0 ? Number(v) : def);
  return {
    auto: env.SALON_AUTO !== '0',
    horasMedir: n(env.SALON_HORAS_MEDIR, 72),
    cadaDias: n(env.SALON_CADA_DIAS, 3),
    minVistas: n(env.SALON_MIN_VISTAS, 100),
    graduacion: String(env.SALON_GRADUACION || 'MANUAL').toUpperCase(),
    dir: env.SALON_DIR || path.join(__dirname, '..', '..', 'data', 'salon')
  };
}

function gancho(id) {
  return GANCHOS.find((g) => g.id === id) || null;
}

/**
 * Las versiones de una ronda. Puro.
 *   estilos: los 6 estilos con el mismo gancho (el original del video, o el que digas).
 *   ganchos: un estilo (el ganador) con los 5 ganchos, incluido el original como punto de comparación.
 */
function planearVersiones({ ronda, estilo, ganchoId } = {}) {
  if (!RONDAS.includes(ronda)) throw new Error(`La ronda es "estilos" o "ganchos" (llegó "${ronda}").`);
  if (ronda === 'estilos') {
    const g = gancho(ganchoId || 'original');
    if (!g) throw new Error(`No conozco el gancho "${ganchoId}". Puedo: ${GANCHOS.map((x) => x.id).join(', ')}.`);
    return estilos.ESTILOS.map((e) => ({ estilo: e, gancho: g.id }));
  }
  if (!estilos.ESTILOS.includes(estilo)) throw new Error(`Para la ronda de ganchos falta el estilo (uno de ${estilos.ESTILOS.join(', ')}).`);
  return GANCHOS.map((g) => ({ estilo, gancho: g.id }));
}

function mediana(nums) {
  const s = [...nums].sort((a, b) => a - b);
  if (!s.length) return null;
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * ¿Quién ganó? Puro. Gana la versión con más vistas si llega al mínimo de vistas y saca 20 % más que la segunda.
 * Si no, la ronda queda "sin ganador claro" (empate o muy pocas vistas): mejor decir "no sé" que inventar.
 */
function decidirGanador(filas, { minVistas = 100, ventaja = 1.2 } = {}) {
  const conVistas = (filas || []).filter((f) => f.metricas && f.metricas.views !== null && f.metricas.views !== undefined);
  if (conVistas.length < 2) return { ganador: null, motivo: 'Instagram no dio las vistas de al menos 2 versiones.' };
  const orden = [...conVistas].sort((a, b) => (b.metricas.views - a.metricas.views)
    || ((b.metricas.avgWatchS || 0) - (a.metricas.avgWatchS || 0)));
  const [primero, segundo] = orden;
  const m = mediana(conVistas.map((f) => f.metricas.views));
  if (primero.metricas.views < minVistas) {
    return { ganador: null, orden, mediana: m, motivo: `La mejor sacó ${primero.metricas.views} vistas; con menos de ${minVistas} no se puede saber.` };
  }
  if (primero.metricas.views < segundo.metricas.views * ventaja) {
    return { ganador: null, orden, mediana: m, motivo: `Empate: la primera no le saca ni 20 % a la segunda (${primero.metricas.views} contra ${segundo.metricas.views}).` };
  }
  return { ganador: primero, orden, mediana: m, motivo: null };
}

function etiqueta(v) {
  const g = gancho(v.gancho);
  return `${estilos.NOMBRES[v.estilo] || v.estilo} · ${g && g.texto ? `"${g.texto}"` : 'gancho original'}`;
}

/**
 * Agrupa la bandeja para Jarvis: las piezas de un mismo lote salen como UNA sola tarjeta con un ✅ para todas. Puro.
 */
function agruparLotes(items) {
  const sueltos = [];
  const lotes = new Map();
  for (const it of items || []) {
    if (!it.lote) {
      sueltos.push(it);
      continue;
    }
    const id = Number(it.lote.experimento);
    if (!lotes.has(id)) lotes.set(id, []);
    lotes.get(id).push(it);
  }
  const tarjetas = [...lotes.entries()].map(([id, piezas]) => {
    const ronda = piezas[0].lote.ronda;
    const lineas = [
      `🧪 Salón de pruebas #${id}: ${piezas.length} versiones del mismo video de Lion (ronda de ${ronda === 'ganchos' ? 'ganchos' : 'estilos'}).`,
      ...piezas.map((p, i) => `${i + 1}. ${etiqueta(p.lote)}`),
      '',
      piezas.every((p) => p.aprobado)
        ? 'Ya tiene tu ✅: el salón las está subiendo.'
        : 'Con ✅ salen TODAS como reels de prueba de Instagram: solo las ve gente que no te sigue. Con ❌ se descartan todas.'
    ];
    return {
      archivo: piezas[0].archivo,
      tipo: 'lote',
      redes: ['instagram'],
      texto: lineas.join('\n'),
      lote: { experimento: id, ronda, piezas: piezas.map((p) => p.archivo) },
      aprobado: piezas.every((p) => p.aprobado),
      prueba: piezas[0].prueba,
      bytes: piezas.reduce((s, p) => s + (p.bytes || 0), 0)
    };
  });
  return [...tarjetas, ...sueltos];
}

function piezasDelLote(experimentoId, d) {
  return queue.list(d).filter((it) => it.lote && Number(it.lote.experimento) === Number(experimentoId));
}

async function anotar(db, sql, params) {
  if (!db) return null;
  try {
    return await db.query(sql, params);
  } catch (_) {
    return null; // la bandeja (archivos) manda; la base es el registro para medir.
  }
}

/**
 * Tu ✅ en Jarvis a cualquier pieza del lote = ✅ al lote entero. Solo marca: el salón las sube en su siguiente
 * vuelta (máx. 15 min), porque subir 6 reels tarda más de lo que Jarvis espera una respuesta.
 */
async function aprobarLote(experimentoId, { d = queue.dirs(), db = null, now = () => new Date() } = {}) {
  const piezas = piezasDelLote(experimentoId, d);
  if (!piezas.length) return { success: false, error: `El lote #${experimentoId} ya no está en la bandeja.` };
  for (const p of piezas) queue.marcarAprobado(p.archivo, d);
  await anotar(db, `UPDATE social.experimento SET estado = 'aprobado', aprobado_at = $2, updated_at = now()
     WHERE id = $1 AND estado = 'esperando_aprobacion'`, [experimentoId, now().toISOString()]);
  return {
    success: true,
    mensaje: `✅ Lote #${experimentoId} aprobado: el salón sube las ${piezas.length} versiones como reels de prueba en los próximos 15 minutos y te avisa por aquí.`
  };
}

/** ❌ a cualquier pieza del lote = se descarta el lote entero. */
async function descartarLote(experimentoId, { d = queue.dirs(), db = null } = {}) {
  const piezas = piezasDelLote(experimentoId, d);
  for (const p of piezas) queue.reject(p.archivo, d);
  await anotar(db, `UPDATE social.experimento SET estado = 'descartado', updated_at = now() WHERE id = $1`, [experimentoId]);
  return { success: piezas.length > 0, descartadas: piezas.length };
}

const SQL_MAESTRO = `
SELECT id, titular, texto, tema, archivo, formato
  FROM social.video_job
 WHERE tenant_id = $1 AND es_prueba_de IS NULL AND experimento_id IS NULL AND archivo IS NOT NULL
   AND estado IN ('esperando_aprobacion', 'publicado', 'medido')
 ORDER BY created_at DESC LIMIT 10`;

/** El video maestro: el último video tuyo (no una prueba) cuyo archivo está en este equipo. */
async function elegirMaestro(db, tenantId, fs, jobId) {
  const filas = jobId
    ? await db.query('SELECT id, titular, texto, tema, archivo, formato FROM social.video_job WHERE tenant_id = $1 AND id = $2', [tenantId, jobId])
    : await db.query(SQL_MAESTRO, [tenantId]);
  return filas.find((f) => f.archivo && f.texto && fs.existsSync(f.archivo)) || null;
}

/** Qué ronda sigue: después de una ronda de estilos con ganador, la de ganchos con ese estilo. Si no, estilos. */
async function siguienteRonda(db, tenantId) {
  const [ultimo] = await db.query(
    `SELECT ronda, ganador_estilo FROM social.experimento WHERE tenant_id = $1 AND estado = 'medido' ORDER BY medido_at DESC LIMIT 1`,
    [tenantId]
  );
  if (ultimo && ultimo.ronda === 'estilos' && ultimo.ganador_estilo) return { ronda: 'ganchos', estilo: ultimo.ganador_estilo };
  return { ronda: 'estilos' };
}

function defaults(deps) {
  return {
    requireProduct: licenseService.requireProduct,
    db: null,
    fs: nodeFs,
    run: ffmpeg.run,
    probe: ffmpeg.probeDuration,
    enviarABandeja,
    d: queue.dirs(),
    env: process.env,
    now: () => new Date(),
    ...deps
  };
}

/**
 * Arma un lote: elige el maestro, saca las versiones con FFmpeg, las deja en la bandeja como UN lote y te manda a
 * Telegram un mosaico de 8 segundos con todas, para que des ✅ o ❌. Nunca publica.
 * Opciones: tenantId, ronda, estilo, gancho, jobId, forzar (armar aunque haya otro lote activo).
 */
async function armarLote(opts = {}, deps = {}) {
  const d = defaults(deps);
  const cfg = opcionesEnv(d.env);
  const { tenantId } = opts;
  if (!tenantId) return { success: false, error: 'Falta el tenant.' };
  const license = await d.requireProduct(tenantId, licenseService.PRODUCTS.SOCIAL);
  if (!license.success) return license;
  if (!['MANUAL', 'SS_PERFORMANCE'].includes(cfg.graduacion)) return { success: false, error: 'SALON_GRADUACION es MANUAL o SS_PERFORMANCE.' };

  if (!opts.forzar) {
    const activos = await d.db.query(`SELECT id, estado FROM social.experimento WHERE tenant_id = $1 AND estado = ANY($2)`, [tenantId, ACTIVOS]);
    if (activos.length) return { success: true, data: { armado: false, motivo: `Ya hay un lote en curso (#${activos[0].id}, ${activos[0].estado}).` } };
  }
  const maestro = await elegirMaestro(d.db, tenantId, d.fs, opts.jobId);
  if (!maestro) return { success: true, data: { armado: false, motivo: 'No encontré en este equipo un video tuyo con su archivo y su texto para usar de maestro.' } };
  const siguiente = opts.ronda ? { ronda: opts.ronda, estilo: opts.estilo } : await siguienteRonda(d.db, tenantId);
  // Lección del primer video (ADR-030): si el gancho del maestro es una historia en primera persona, la ronda de
  // estilos usa el gancho sobre el dolor del que mira; así no se mide el estilo con un gancho que ya sabemos flojo.
  const avisos = [];
  let ganchoId = opts.gancho;
  if (!ganchoId && siguiente.ronda === 'estilos' && lecciones.esHistoria(maestro.titular)) {
    ganchoId = 'problema';
    avisos.push(`El gancho del video ("${maestro.titular}") es una historia en primera persona; por la lección del primer video los 6 estilos van con el gancho del problema.`);
  }
  let versiones;
  try {
    versiones = planearVersiones({ ronda: siguiente.ronda, estilo: siguiente.estilo, ganchoId });
  } catch (error) {
    return { success: false, error: error.message };
  }
  const duracionS = await d.probe(maestro.archivo);
  if (!duracionS) return { success: false, error: `No pude leer la duración de ${path.basename(maestro.archivo)} (¿está FFmpeg?).` };
  if (duracionS > lecciones.DURACION.topeS) {
    avisos.push(`El video dura ${Math.round(duracionS)} s; la lección del primer video dice ${lecciones.DURACION.minS} a ${lecciones.DURACION.maxS} s, así que el siguiente video de la oficina sale más corto.`);
  }

  const [exp] = await d.db.query(
    `INSERT INTO social.experimento (tenant_id, ronda, maestro_job_id, estado) VALUES ($1, $2, $3, 'armando') RETURNING id`,
    [tenantId, siguiente.ronda, maestro.id]
  );
  const carpeta = path.join(cfg.dir, String(exp.id));
  d.fs.mkdirSync(carpeta, { recursive: true });
  const listas = [];
  const fallos = [];
  for (const [i, v] of versiones.entries()) {
    const g = gancho(v.gancho);
    const ganchoTexto = g.texto || maestro.titular || '';
    const archivo = path.join(carpeta, estilos.nombreVersion(exp.id, i + 1, v.estilo, g.id));
    const assPath = archivo.replace(/\.mp4$/, '.ass');
    try {
      d.fs.writeFileSync(assPath, estilos.assPara({ estilo: v.estilo, texto: maestro.texto, duracionS, gancho: ganchoTexto }));
      await d.run(estilos.buildEstiloArgs({ estilo: v.estilo, maestro: maestro.archivo, assPath, salida: archivo, duracionS, avatar: estilos.avatarPorDefecto() }));
      const [job] = await d.db.query(
        `INSERT INTO social.video_job (tenant_id, estado, formato, titular, texto, archivo, tema, es_prueba_de, experimento_id, estilo, gancho_id)
         VALUES ($1, 'esperando_aprobacion', $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id`,
        [tenantId, maestro.formato || null, ganchoTexto.slice(0, 200), maestro.texto, archivo, maestro.tema || null, maestro.id, exp.id, v.estilo, g.id]
      );
      const lote = { experimento: exp.id, estilo: v.estilo, gancho: g.id, ronda: siguiente.ronda };
      d.enviarABandeja({ archivo, titular: ganchoTexto, texto: maestro.texto, jobId: job.id, redes: ['instagram'], prueba: cfg.graduacion, lote }, { d: d.d, env: d.env, fs: d.fs });
      listas.push({ ...v, jobId: job.id, archivo });
    } catch (error) {
      fallos.push(`No pude armar ${estilos.NOMBRES[v.estilo]} con el gancho ${g.id}: ${error.message}`);
    }
  }
  avisos.push(...fallos);
  if (listas.length < 2) {
    for (const l of listas) queue.reject(path.basename(l.archivo), d.d);
    await d.db.query(`UPDATE social.experimento SET estado = 'error', error = $2, updated_at = now() WHERE id = $1`, [exp.id, (fallos[0] || 'Sin versiones').slice(0, 500)]);
    return { success: false, error: `El salón no pudo armar el lote #${exp.id}. ${fallos.join(' ')}` };
  }
  await d.db.query(
    `UPDATE social.experimento SET estado = 'esperando_aprobacion', versiones = $2, updated_at = now() WHERE id = $1`,
    [exp.id, JSON.stringify(listas.map(({ estilo, gancho: gid, jobId }) => ({ estilo, gancho: gid, jobId })))]
  );
  let mosaico = null;
  try {
    mosaico = path.join(carpeta, `mosaico-${exp.id}.mp4`);
    await d.run(estilos.buildMosaicoArgs({ videos: listas.map((l) => l.archivo), salida: mosaico }));
  } catch (error) {
    avisos.push(`El mosaico de vista previa no salió: ${error.message}`);
    mosaico = null;
  }
  return { success: true, data: { armado: true, experimentoId: exp.id, ronda: siguiente.ronda, maestro: { id: maestro.id, titular: maestro.titular }, versiones: listas, mosaico, avisos } };
}

/** Sube los lotes que ya tienen tu ✅. Cada pieza recuerda en qué red ya salió, así un reintento no la duplica. */
async function subirAprobados(deps = {}) {
  const d = defaults(deps);
  const publicar = d.publishQueued || require('../publisher/publishQueued').publishQueued;
  const aprobadas = queue.list(d.d).filter((it) => it.lote && it.aprobado);
  const porLote = new Map();
  for (const it of aprobadas) {
    const id = Number(it.lote.experimento);
    if (!porLote.has(id)) porLote.set(id, []);
    porLote.get(id).push(it);
  }
  const informes = [];
  for (const [id, piezas] of porLote) {
    const fallas = [];
    for (const p of piezas) {
      const r = await publicar(p.archivo, ['instagram'], { d: d.d });
      if (!r.success) {
        const res = (r.resultados && r.resultados.instagram) || {};
        fallas.push(`${p.archivo}: ${r.error || res.error || 'no se publicó'}`);
      }
    }
    if (!piezasDelLote(id, d.d).length) {
      await anotar(d.db, `UPDATE social.experimento SET estado = 'publicado', publicado_at = $2, error = NULL, updated_at = now() WHERE id = $1`, [id, d.now().toISOString()]);
      informes.push({ experimentoId: id, publicado: true, piezas: piezas.length });
    } else {
      const error = fallas.join(' | ').slice(0, 500);
      // Solo se avisa si el error cambió: el salón reintenta cada 15 minutos y no debe llenarte Telegram.
      const prev = await anotar(d.db, 'SELECT error FROM social.experimento WHERE id = $1', [id]);
      const repetido = prev && prev[0] && prev[0].error === error;
      await anotar(d.db, `UPDATE social.experimento SET error = $2, updated_at = now() WHERE id = $1`, [id, error]);
      informes.push({ experimentoId: id, publicado: false, fallas, repetido });
    }
  }
  return informes;
}

/** Mide los lotes que cumplieron sus horas y decide el ganador. */
async function medir(tenantId, deps = {}) {
  const d = defaults(deps);
  const cfg = opcionesEnv(d.env);
  const leer = d.metricasReel || ((id) => metricasReel(id, { env: d.env }));
  const corte = new Date(d.now().getTime() - cfg.horasMedir * 3600 * 1000).toISOString();
  const listos = await d.db.query(
    `SELECT id, ronda FROM social.experimento WHERE tenant_id = $1 AND estado = 'publicado' AND publicado_at <= $2 ORDER BY id`,
    [tenantId, corte]
  );
  const informes = [];
  for (const exp of listos) {
    const versiones = await d.db.query(
      'SELECT id, estilo, gancho_id, ig_media_id FROM social.video_job WHERE tenant_id = $1 AND experimento_id = $2 ORDER BY id',
      [tenantId, exp.id]
    );
    const filas = [];
    for (const v of versiones) filas.push({ jobId: v.id, estilo: v.estilo, gancho: v.gancho_id, metricas: await leer(v.ig_media_id) });
    const decision = decidirGanador(filas, { minVistas: cfg.minVistas });
    const g = decision.ganador;
    const veredicto = g ? `Ganó ${etiqueta(g)} con ${g.metricas.views} vistas.` : `Sin ganador claro. ${decision.motivo}`;
    await d.db.query(
      `UPDATE social.experimento SET estado = 'medido', medido_at = now(), resultados = $2, ganador_estilo = $3, ganador_gancho = $4,
         veredicto = $5, updated_at = now() WHERE id = $1`,
      [exp.id, JSON.stringify(filas), g && exp.ronda === 'estilos' ? g.estilo : null, g && exp.ronda === 'ganchos' ? g.gancho : null, veredicto.slice(0, 500)]
    );
    await d.db.query(`UPDATE social.video_job SET estado = 'medido', medido_at = now(), updated_at = now() WHERE tenant_id = $1 AND experimento_id = $2 AND estado = 'publicado'`, [tenantId, exp.id]);
    informes.push({ experimentoId: exp.id, ronda: exp.ronda, filas, decision, veredicto });
  }
  return informes;
}

/**
 * La vuelta de PM2 (cada 15 min): 1) sube lo aprobado, 2) mide lo que cumplió 72 h, 3) si no hay lote en curso y ya
 * pasaron los días entre rondas, arma el siguiente. Devuelve las líneas para Telegram (vacío si no pasó nada).
 */
async function ciclo(opts = {}, deps = {}) {
  const d = defaults(deps);
  const cfg = opcionesEnv(d.env);
  const { tenantId } = opts;
  if (!tenantId) return { success: false, error: 'Falta el tenant.' };
  const license = await d.requireProduct(tenantId, licenseService.PRODUCTS.SOCIAL);
  if (!license.success) return license;
  const subidas = await subirAprobados(d);
  const medidas = await medir(tenantId, d);
  let armado = null;
  if (cfg.auto) {
    const [ultimo] = await d.db.query('SELECT created_at FROM social.experimento WHERE tenant_id = $1 ORDER BY created_at DESC LIMIT 1', [tenantId]);
    const toca = !ultimo || d.now().getTime() - new Date(ultimo.created_at).getTime() >= cfg.cadaDias * DIA_MS;
    if (toca) armado = await armarLote({ tenantId }, d);
  }
  return { success: true, data: { subidas, medidas, armado } };
}

/** Mensaje para Telegram. Vacío cuando la vuelta no hizo nada que te importe. */
function formatCiclo(result) {
  if (!result.success) return `🧪 Salón de pruebas: ${result.error}`;
  const { subidas = [], medidas = [], armado = null } = result.data;
  const lineas = [];
  for (const s of subidas) {
    if (s.publicado) lineas.push(`🧪 Lote #${s.experimentoId}: las ${s.piezas} versiones ya salieron como reels de prueba. En 72 horas te digo cuál ganó.`);
    else if (!s.repetido) lineas.push(`⚠️ Lote #${s.experimentoId}: no salió todo; lo reintento en 15 min. ${s.fallas.join(' | ')}`);
  }
  for (const m of medidas) {
    lineas.push(`🏆 Lote #${m.experimentoId} (ronda de ${m.ronda}): ${m.veredicto}`);
    for (const [i, f] of (m.decision.orden || m.filas).entries()) {
      const x = f.metricas || {};
      const fmt = (v) => (v === null || v === undefined ? 'sin dato' : v);
      lineas.push(`${i + 1}. ${etiqueta(f)}: ${fmt(x.views)} vistas, ${fmt(x.reach)} personas, ${fmt(x.saves)} guardados, ${fmt(x.shares)} compartidos, ${fmt(x.avgWatchS)} s vistos en promedio`);
    }
    if (m.ronda === 'estilos' && m.decision.ganador) lineas.push('Siguiente: la ronda de ganchos en ese estilo (la armo sola).');
  }
  if (armado && armado.success && armado.data.armado) lineas.push(...formatLote(armado).split('\n'));
  else if (armado && !armado.success) lineas.push(`⚠️ Salón: ${armado.error}`);
  return lineas.join('\n');
}

/** Mensaje de un lote recién armado. */
function formatLote(result) {
  if (!result.success) return `🧪 Salón de pruebas: ${result.error}`;
  const r = result.data;
  if (!r.armado) return `🧪 Salón de pruebas: ${r.motivo}`;
  const lineas = [
    `🧪 Salón de pruebas #${r.experimentoId}: armé ${r.versiones.length} versiones de "${r.maestro.titular}" (ronda de ${r.ronda}).`,
    ...r.versiones.map((v, i) => `${i + 1}. ${etiqueta(v)}`),
    'Abre /publicar en Jarvis: es UNA tarjeta. Con ✅ salen todas como reels de prueba (solo las ve gente que no te sigue); con ❌ se descartan.'
  ];
  for (const a of r.avisos) lineas.push(`⚠️ ${a}`);
  return lineas.join('\n');
}

module.exports = {
  GANCHOS, RONDAS, planearVersiones, decidirGanador, agruparLotes, aprobarLote, descartarLote,
  armarLote, subirAprobados, medir, ciclo, formatCiclo, formatLote, siguienteRonda, opcionesEnv, etiqueta
};
