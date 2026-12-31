/**
 * Diagnóstico de los reels de prueba (informe Kaizen, ADR-071, 30 dic 2026).
 *
 * En fácil: es el médico que revisa cada reel por partes, en el orden en que la gente lo vive.
 *   1. ¿Instagram lo repartió? (si casi nadie lo vio, el problema no es el video, es que no lo mostraron)
 *   2. ¿Se quedaron en los primeros 3 s? (tasa de salto: el gancho)
 *   3. ¿Lo vieron hasta el final? (tiempo promedio contra lo que dura: la historia)
 *   4. ¿Lo mandaron, lo guardaron, comentaron? (las señales que hacen que Instagram lo muestre a más gente)
 * Dice dónde se cae cada uno, compara contra referencias públicas y no declara un ganador cuando la diferencia es
 * del tamaño del ruido (el mismo reel subido dos veces puede sacar el triple de vistas en una que en otra).
 *
 * Técnico: funciones puras sobre métricas ya leídas (de la base, de la Graph API o de capturas). Embudo de
 * retención por etapas, tasas por vista, probabilidad de Poisson de ver al menos un comentario y umbral de ruido
 * sacado de duplicados. Dato ausente = null (no se inventa).
 *
 * Para recordarlo: "reparto, gancho, historia, señal": RGHS, como "Revisa Gancho, Historia y Señal".
 */

// Referencias públicas (leídas el 30 dic 2026). Son de otras cuentas: sirven de regla de medir, no de promesa.
const REFERENCIAS = {
  // Socialinsider, 9,7 millones de reels (ene a jun 2026): cuentas de 1.000 a 5.000 seguidores, 65,5 % se va en 3 s.
  salto: 0.655,
  // Dash Social, 3.300 marcas (jul a dic 2025): 1.300 compartidos y 618 guardados por cada 283.000 vistas.
  compartidosPorVista: 1300 / 283000,
  guardadosPorVista: 618 / 283000,
  // Estimado (Kapwing, reel normal: 6 comentarios en 836 vistas; sus reels de prueba sacaron 0). Conservador: 0,3 %.
  comentariosPorVista: 0.003,
  // Meta propia del kit: que en promedio vean al menos 40 % del reel.
  vistoMinimo: 0.4,
  // Buffer: la mayoría de reels de prueba se quedan cerca de 200 vistas (el primer lote de gente que no te sigue).
  lotePrueba: 250,
  // Por debajo de esto, después de 24 h, Instagram casi no lo mostró.
  sinReparto: 30
};

const HORAS_PARA_JUZGAR = 24;

function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function porVista(cuantos, vistas) {
  const c = num(cuantos);
  const v = num(vistas);
  return c === null || !v ? null : c / v;
}

/** Probabilidad de ver al menos un evento (comentario, compartido) con esas vistas y esa tasa. Poisson. */
function probAlMenosUno(vistas, tasa) {
  const v = num(vistas);
  const t = num(tasa);
  if (v === null || t === null || v < 0 || t < 0) return null;
  return 1 - Math.exp(-v * t);
}

/** Texto sin tildes, minúsculas y sin signos, para comparar titulares. */
function normalizar(texto) {
  return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Grupos de reels casi iguales (mismo titular sin tildes ni signos). Instagram reparte poco lo repetido; además
 * sirven para medir el ruido.
 */
function duplicados(reels = []) {
  const grupos = new Map();
  for (const r of reels) {
    const clave = normalizar(r.titular);
    if (!clave) continue;
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(r);
  }
  return [...grupos.values()].filter((g) => g.length > 1);
}

/**
 * Cuánto cambian las vistas solo por azar: la mayor razón entre copias del mismo reel que ya tuvieron reparto.
 * Sin copias, 2 (lo que se vio en las pruebas de Buffer y en las nuestras). Nunca menos de 1,5.
 */
function factorRuido(reels = []) {
  let max = null;
  for (const g of duplicados(reels)) {
    const vistas = g.map((r) => num(r.views)).filter((v) => v !== null && v >= REFERENCIAS.sinReparto);
    if (vistas.length < 2) continue;
    const razon = Math.max(...vistas) / Math.min(...vistas);
    max = max === null ? razon : Math.max(max, razon);
  }
  return Number(Math.max(1.5, max === null ? 2 : max).toFixed(2));
}

function horasDesde(fecha, ahora) {
  const t = new Date(fecha).getTime();
  return Number.isFinite(t) ? (ahora - t) / 3600000 : null;
}

/**
 * Dónde se cae un reel. Devuelve { etapa, razones, tasas }.
 * etapa: 'muy-nuevo' | 'sin-reparto' | 'gancho' | 'historia' | 'senal' | 'rompio' | 'sin-datos'
 */
function diagnosticar(reel, { ahora = Date.now(), repetido = false } = {}) {
  const m = reel || {};
  const vistas = num(m.views);
  const salto = num(m.skipRate);
  const promedio = num(m.avgWatchS);
  const dura = num(m.durationS);
  const tasas = {
    salto,
    visto: promedio !== null && dura ? promedio / dura : null,
    compartidos: porVista(m.shares, vistas),
    guardados: porVista(m.saves, vistas),
    comentarios: porVista(m.comments, vistas),
    meGusta: porVista(m.likes, vistas)
  };
  const razones = [];
  const horas = horasDesde(m.publishedAt, ahora);
  if (horas !== null && horas < HORAS_PARA_JUZGAR) {
    return { etapa: 'muy-nuevo', razones: [`lleva ${Math.round(horas)} h: Instagram da los datos después de 24 h`], tasas };
  }
  if (vistas === null) return { etapa: 'sin-datos', razones: ['no hay vistas leídas'], tasas };
  if (vistas < REFERENCIAS.sinReparto) {
    if (repetido) razones.push('es casi igual a otro reel tuyo: Instagram reparte poco lo repetido');
    if (m.primerCuadroQuieto) razones.push('el primer cuadro es un letrero quieto');
    if (m.fechaEspecial) razones.push('es de fecha especial, sin un problema del día a día');
    if (razones.length === 0) razones.push('Instagram casi no lo mostró; mira si quedó publicado bien (audio, formato)');
    return { etapa: 'sin-reparto', razones, tasas };
  }
  if (salto !== null && salto > REFERENCIAS.salto) {
    razones.push(`se fue el ${Math.round(salto * 100)} % en los primeros 3 s (lo normal en cuentas chicas: ${Math.round(REFERENCIAS.salto * 100)} %)`);
    return { etapa: 'gancho', razones, tasas };
  }
  if (tasas.visto !== null && tasas.visto < REFERENCIAS.vistoMinimo) {
    razones.push(`en promedio vieron ${Math.round(tasas.visto * 100)} % del reel, ${String(promedio).replace('.', ',')} s de ${String(dura).replace('.', ',')} s`);
    return { etapa: 'historia', razones, tasas };
  }
  if (vistas <= REFERENCIAS.lotePrueba) {
    razones.push(`se quedó en el primer lote de prueba (${vistas} vistas): no dio señales para que Instagram lo mostrara a más gente`);
    if (tasas.compartidos !== null && tasas.compartidos < REFERENCIAS.compartidosPorVista) razones.push('nadie o casi nadie lo mandó por mensaje');
    if (salto === null && tasas.visto === null) razones.push('falta la tasa de salto y el tiempo promedio para saber si fue el gancho o la historia');
    return { etapa: 'senal', razones, tasas };
  }
  razones.push(`pasó del primer lote (${vistas} vistas)`);
  return { etapa: 'rompio', razones, tasas };
}

const ORDEN_ETAPA = { rompio: 0, senal: 1, historia: 2, gancho: 3, 'sin-reparto': 4, 'sin-datos': 5, 'muy-nuevo': 6 };

/**
 * Diagnóstico de un lote de reels. Devuelve { filas, mejor, ruido, duplicados, empatados, resumen }.
 * `empatados` son los que no se pueden separar del mejor porque la diferencia es menor que el ruido.
 */
function diagnosticarLote(reels = [], { ahora = Date.now() } = {}) {
  const dups = duplicados(reels);
  const enDuplicado = new Set(dups.flat());
  const filas = reels.map((r) => ({ ...r, ...diagnosticar(r, { ahora, repetido: enDuplicado.has(r) }) }));
  const ruido = factorRuido(reels);
  const juzgables = filas.filter((f) => !['muy-nuevo', 'sin-datos'].includes(f.etapa) && num(f.views) !== null);
  const ordenados = [...juzgables].sort((a, b) => num(b.views) - num(a.views));
  const mejor = ordenados[0] || null;
  const empatados = mejor ? ordenados.slice(1).filter((f) => num(mejor.views) / Math.max(1, num(f.views)) < ruido) : [];
  const resumen = {};
  for (const f of filas) resumen[f.etapa] = (resumen[f.etapa] || 0) + 1;
  filas.sort((a, b) => (ORDEN_ETAPA[a.etapa] - ORDEN_ETAPA[b.etapa]) || ((num(b.views) || 0) - (num(a.views) || 0)));
  return { filas, mejor, ruido, duplicados: dups, empatados, resumen };
}

const ZONA_BOGOTA_H = -5;

/**
 * Mejor franja de 2 horas para compartir un reel, desde online_followers (por día, un mapa hora → seguidores
 * conectados). `zonaFuenteH` es la zona en que Meta da las horas: no está confirmada en su documentación, por eso
 * se puede cambiar con IG_HORA_EN_LINEA_ZONA. Devuelve { franja, desde, fuerza, horas } o null sin datos.
 * fuerza = conectados en la franja / promedio del día (1,3 = 30 % más que una hora normal).
 */
function mejorFranja(enLinea, { zonaFuenteH = -8, zonaDestinoH = ZONA_BOGOTA_H } = {}) {
  const suma = new Array(24).fill(0);
  const cuenta = new Array(24).fill(0);
  for (const dia of enLinea || []) {
    for (const [h, v] of Object.entries(dia || {})) {
      const hora = Number(h);
      const n = num(v);
      if (!Number.isInteger(hora) || hora < 0 || hora > 23 || n === null) continue;
      const local = (((hora + zonaDestinoH - zonaFuenteH) % 24) + 24) % 24;
      suma[local] += n;
      cuenta[local] += 1;
    }
  }
  if (cuenta.every((c) => c === 0)) return null;
  const horas = suma.map((s, i) => (cuenta[i] ? s / cuenta[i] : 0));
  const promedio = horas.reduce((a, b) => a + b, 0) / 24;
  let desde = 0;
  for (let h = 0; h < 24; h += 1) if (horas[h] + horas[(h + 1) % 24] > horas[desde] + horas[(desde + 1) % 24]) desde = h;
  const fuerza = promedio ? (horas[desde] + horas[(desde + 1) % 24]) / 2 / promedio : null;
  return { desde, franja: franjaTexto(desde), fuerza: fuerza === null ? null : Number(fuerza.toFixed(2)), horas };
}

function horaTexto(h) {
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

function franjaTexto(desde) {
  return `${horaTexto(desde)} a ${horaTexto((desde + 2) % 24)}`;
}

/** Qué tan segura es la hora, en palabras, según la fuerza de la franja. */
function confianzaHora(fuerza) {
  const f = num(fuerza);
  if (f === null) return 'sin datos';
  if (f >= 1.5) return 'alta';
  if (f >= 1.2) return 'media';
  return 'baja: tus seguidores se conectan parejo todo el día';
}

/** Seguidores ganados y perdidos en el periodo, con una lectura en fácil. */
function leerSeguidores(seg) {
  if (!seg || num(seg.nuevos) === null || num(seg.perdidos) === null) return null;
  const neto = seg.nuevos - seg.perdidos;
  const lectura = neto < 0
    ? `perdiste ${-neto} en neto: se fueron más de los que llegaron`
    : neto === 0 ? 'quedaste igual: llegaron los mismos que se fueron' : `ganaste ${neto} en neto`;
  return { ...seg, neto, lectura };
}

module.exports = {
  REFERENCIAS, num, porVista, probAlMenosUno, normalizar, duplicados, factorRuido, diagnosticar, diagnosticarLote,
  mejorFranja, franjaTexto, confianzaHora, leerSeguidores
};
