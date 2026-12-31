/**
 * Reels de prueba a su hora (29 dic 2026, ADR-065). Johan: "publicar 3 por día de los que quedan como de prueba".
 *
 * En fácil: contenido/programados/plan.json es la agenda: qué video sale, qué día y a qué hora (hora de Bogotá).
 * Cada 15 minutos esta tarea mira la agenda; cuando llega la hora de un video, lo busca en la bandeja de /publicar
 * (ya con la voz de Lion) y lo sube a Instagram SOLO como reel de prueba: lo ven personas que no te siguen.
 *
 * Técnico: cola programada en archivos ("scheduler"), con estado en data/programados/estado.json (data/ sobrevive a las
 * actualizaciones). Truco: "el cartero tiene horario".
 *   - Nunca publica un video que no traiga su .prueba (MANUAL o SS_PERFORMANCE): no sale como reel normal.
 *   - Solo sale lo de HOY. Si el servidor estuvo apagado y se pasó un día, no lo recupera solo: avisa.
 *   - Uno por vuelta, para que no salgan varios juntos (Instagram toma como repetidos los que salen seguidos).
 *   - Se anota antes de publicar. Si Meta falla al crear el reel se reintenta en la vuelta siguiente (máx.
 *     MAX_INTENTOS); si falla al publicar no se sabe si salió, así que se frena y se avisa.
 *   - Pausa: REELS_PROGRAMADOS_AUTO=0 en el .env.
 *   - REELS_PRUEBA_GRADUACION=SS_PERFORMANCE (ADR-070, apagado: sin la variable vale lo que diga el .prueba, MANUAL):
 *     Instagram pasa SOLO a tus seguidores el reel de prueba al que le va bien, conservando sus vistas.
 *   - Escogedor del día (ADR-067): si existe data/programados/seleccion/AAAA-MM-DD.json, ESE día salen los 3 que escogió
 *     el escogedor (selectorReels.js) en vez de los del plan. Un video del plan que ya salió otro día no se vuelve a pedir.
 */
const nodeFs = require('node:fs');
const path = require('node:path');
const queue = require('./queue');
const { publishQueued } = require('./publishQueued');
const { diaBogota, leerEstado } = require('./carruseles');
const { leerSelecciones } = require('./selectorReels');

const RAIZ = path.join(__dirname, '..', '..');
const MAX_INTENTOS = 4;
const SEGURO_REINTENTAR = /\((crear|preparar)[^)]*\)|PUBLIC_MEDIA_BASE_URL|Falta la variable|no terminó de procesar/i;
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const DIA = /^\d{4}-\d{2}-\d{2}$/;

function rutas(env = process.env) {
  return {
    plan: env.PROGRAMADOS_PLAN || path.join(RAIZ, 'contenido', 'programados', 'plan.json'),
    estado: env.PROGRAMADOS_ESTADO || path.join(RAIZ, 'data', 'programados', 'estado.json'),
    seleccion: env.PROGRAMADOS_SELECCION_DIR || path.join(RAIZ, 'data', 'programados', 'seleccion')
  };
}

/** La hora en Bogotá (HH:MM), sin depender de la hora del servidor. */
function horaBogota(fecha) {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Bogota', hour: '2-digit', minute: '2-digit', hour12: false }).format(fecha);
}

/** Lee la agenda y descarta las filas mal escritas (las devuelve aparte para avisar). */
function leerPlan(archivo, fs = nodeFs) {
  if (!fs.existsSync(archivo)) return { reels: [], malos: [] };
  const crudo = JSON.parse(fs.readFileSync(archivo, 'utf8'));
  const reels = [];
  const malos = [];
  for (const r of crudo.reels || []) {
    if (r && /^[a-z0-9-]+$/.test(r.video || '') && DIA.test(r.dia || '') && HORA.test(r.hora || '')) reels.push(r);
    else malos.push(r);
  }
  return { reels, malos };
}

const clave = (r) => `${r.dia} ${r.hora} ${r.video}`;

/**
 * La agenda que vale: el día que tiene selección del escogedor usa esa selección; los demás días, el plan. Además, una
 * fila del plan cuyo video ya salió en otra fecha (porque el escogedor lo adelantó) se quita, para no esperarlo por
 * siempre ni avisar que "no salió".
 * Fila fija (`"fijo": true` en el plan, 30 dic 2026): un video que Johan pidió para un día y una hora exactos (el de Año
 * Nuevo). Sale aunque ese día tenga selección, y toma el lugar del que tocaba a esa misma hora (si ese ya salió, se
 * respeta: no se borra lo publicado). Así el día sigue con 3. Puro.
 */
function agendaEfectiva(planReels, selecciones = {}, estado = {}) {
  const yaSalieron = new Set(Object.entries(estado).filter(([k, e]) => !k.startsWith('_') && e && e.publicado).map(([k]) => k.split(' ').pop()));
  const fijos = planReels.filter((r) => r.fijo === true);
  const ocupada = (r) => fijos.some((f) => f.dia === r.dia && f.hora === r.hora && f.video !== r.video) && !(estado[clave(r)] || {}).publicado;
  const delPlan = planReels.filter((r) => r.fijo !== true && !selecciones[r.dia]).filter((r) => !(yaSalieron.has(r.video) && !(estado[clave(r)] || {}).publicado));
  const escogidos = Object.values(selecciones).flat().filter((r) => /^[a-z0-9-]+$/.test(r.video || '') && DIA.test(r.dia || '') && HORA.test(r.hora || ''));
  return [...delPlan, ...escogidos].filter((r) => !ocupada(r)).concat(fijos);
}

/** La pieza de la bandeja que corresponde a un video (puede traer la fecha adelante: 2026-12-30_tiza-pausa.mp4). */
function buscarEnBandeja(video, lista) {
  return lista.find((it) => {
    const stem = it.archivo.replace(/\.[^.]+$/, '');
    return stem === video || stem.endsWith(`_${video}`);
  }) || null;
}

/** Cuál toca ahora. Puro: { reel } o { motivo }. Solo HOY y con la hora ya cumplida; el más temprano primero. */
function elegir(reels, estado, hoy, ahora) {
  const pendientes = reels
    .filter((r) => r.dia === hoy && r.hora <= ahora)
    .filter((r) => { const e = estado[clave(r)]; return !e || (!e.publicado && !e.frenado); })
    .sort((a, b) => a.hora.localeCompare(b.hora));
  if (pendientes.length) return { reel: pendientes[0] };
  return { motivo: 'No hay reel programado para esta hora.' };
}

/** Los de días pasados que nunca salieron (para avisar una sola vez). */
function perdidos(reels, estado, hoy) {
  return reels.filter((r) => r.dia < hoy && !(estado[clave(r)] || {}).publicado && !(estado[clave(r)] || {}).avisadoPerdido);
}

function guardarEstado(archivo, estado, fs = nodeFs) {
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(`${archivo}.tmp`, JSON.stringify(estado, null, 2));
  fs.renameSync(`${archivo}.tmp`, archivo);
}

/** Una vuelta. Devuelve { success, texto, avisar }. */
async function vuelta({ env = process.env, fs = nodeFs, ahora = () => new Date(), d = queue.dirs(env.PUBLICAR_DIR || undefined), publicar = publishQueued, simular = false } = {}) {
  if (env.REELS_PROGRAMADOS_AUTO === '0') return { success: true, texto: 'Reels programados en pausa (REELS_PROGRAMADOS_AUTO=0).', avisar: false };
  const r = rutas(env);
  const plan = leerPlan(r.plan, fs);
  const malos = plan.malos;
  const estado = leerEstado(r.estado, fs);
  const reels = agendaEfectiva(plan.reels, leerSelecciones(r.seleccion, fs), estado);
  const ya = ahora();
  const hoy = diaBogota(ya);
  const lineas = [];
  if (malos.length && !estado._malosAvisados) {
    lineas.push(`⚠️ La agenda de reels tiene ${malos.length} fila(s) mal escritas que no voy a publicar.`);
    estado._malosAvisados = true;
  }
  const atrasados = perdidos(reels, estado, hoy);
  if (atrasados.length) {
    lineas.push(`⚠️ No salieron a su hora: ${atrasados.map((x) => `${x.video} (${x.dia} ${x.hora})`).join(', ')}. No los subo solos; dime si los reprogramo.`);
    for (const x of atrasados) estado[clave(x)] = { ...estado[clave(x)], avisadoPerdido: true };
  }
  const { reel, motivo } = elegir(reels, estado, hoy, horaBogota(ya));
  if (!reel) {
    if (lineas.length && !simular) guardarEstado(r.estado, estado, fs);
    return { success: true, texto: [...lineas, motivo].join('\n'), avisar: lineas.length > 0 };
  }
  const k = clave(reel);
  const e = { intentos: 0, ...estado[k] };
  const item = buscarEnBandeja(reel.video, queue.list(d));
  if (!item) {
    if (!e.sinVozAvisado) lineas.push(`⏳ Le toca a "${reel.video}" (${reel.hora}), pero todavía no está en /publicar con la voz de Lion. Lo subo apenas llegue.`);
    if (!simular) guardarEstado(r.estado, { ...estado, [k]: { ...e, sinVozAvisado: true } }, fs);
    return { success: true, texto: lineas.join('\n') || `Esperando la voz de "${reel.video}".`, avisar: !e.sinVozAvisado };
  }
  if (!item.prueba) {
    const texto = `⚠️ "${reel.video}" no trae la marca de reel de prueba (.prueba): no lo subo, porque saldría como reel normal.`;
    if (!simular) guardarEstado(r.estado, { ...estado, [k]: { ...e, frenado: texto } }, fs);
    return { success: false, texto: [...lineas, texto].join('\n'), avisar: true };
  }
  if (simular) return { success: true, texto: `Simulación: ahora saldría "${item.archivo}" como reel de prueba (${item.prueba}) en Instagram.`, avisar: false };

  e.intentos += 1;
  e.archivo = item.archivo;
  guardarEstado(r.estado, { ...estado, [k]: e }, fs); // se anota antes: si el proceso se cae, no sale dos veces.
  const res = await publicar(item.archivo, ['instagram'], { d, prueba: env.REELS_PRUEBA_GRADUACION });
  const ig = (res.resultados && res.resultados.instagram) || {};
  if (res.success || ig.success) {
    e.publicado = String((ig.data && ig.data.id) || 'ok');
    guardarEstado(r.estado, { ...estado, [k]: e }, fs);
    const quedanHoy = reels.filter((x) => x.dia === hoy && x.hora > reel.hora).length;
    lineas.push(`🧪 Salió "${reel.video}" como reel de prueba en Instagram (${reel.hora}). ${quedanHoy ? `Hoy quedan ${quedanHoy}.` : 'Era el último de hoy.'}`);
    return { success: true, texto: lineas.join('\n'), avisar: true };
  }
  const error = res.error || ig.error || 'no se publicó';
  if (!SEGURO_REINTENTAR.test(error) || e.intentos >= MAX_INTENTOS) e.frenado = error;
  guardarEstado(r.estado, { ...estado, [k]: e }, fs);
  lineas.push(`⚠️ "${reel.video}" no salió: ${error}`);
  lineas.push(e.frenado ? 'No lo reintento solo: mira primero si salió, para no publicarlo dos veces.' : 'Lo intento otra vez en 15 minutos.');
  return { success: false, texto: lineas.join('\n'), avisar: true };
}

module.exports = { vuelta, leerPlan, agendaEfectiva, elegir, buscarEnBandeja, perdidos, horaBogota, rutas, MAX_INTENTOS };
