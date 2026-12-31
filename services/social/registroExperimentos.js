const nodeFs = require('node:fs');
const path = require('node:path');
const { median } = require('./analytics');

/**
 * Registro de experimentos de los reels (ADR-071, 30 dic 2026).
 *
 * En fácil: es la libreta del laboratorio. Cada técnica que probamos (un gancho, un formato, una hora) queda escrita
 * con lo que esperábamos, en qué reels se probó, los números de antes y de después, y el veredicto: sirve, no sirve
 * o todavía no se sabe, con el porqué. Así no repetimos lo que ya falló y subimos a regla lo que funcionó.
 *
 * Técnico: archivo JSON en el servidor (`data/kaizen/registro.json`, fuera del repo porque trae las cifras de Johan,
 * ADR-072). La primera vez se copia de `contenido/experimentos/registro.ejemplo.json`, que solo trae las técnicas. El veredicto compara medianas de control y prueba y exige que la
 * diferencia pase el ruido (en conteos, una razón mayor que el factor de ruido; en tasas, una diferencia en puntos),
 * con al menos 2 reels por lado. Es una prueba A/B pequeña: no es estadística fuerte, es para no engañarnos.
 *
 * Para recordarlo: "sin dos de cada lado no hay veredicto".
 */

const RAIZ = path.join(__dirname, '..', '..');
// Las cifras de Johan no van al repo público (30 dic 2026): el registro de verdad vive en el servidor.
const ARCHIVO = process.env.KAIZEN_REGISTRO || path.join(RAIZ, 'data', 'kaizen', 'registro.json');
const EJEMPLO = path.join(RAIZ, 'contenido', 'experimentos', 'registro.ejemplo.json');
const MIN_POR_LADO = 2;
const PUNTOS_TASA = 0.1; // 10 puntos de diferencia en una tasa (por ejemplo, salto de 75 % a 65 %).
const ESTADOS = ['pendiente', 'en curso', 'sirve', 'no sirve', 'no se sabe'];

/** Lee el registro; si todavía no existe en el servidor, arranca con las técnicas del ejemplo. */
function cargar({ archivo = ARCHIVO, fs = nodeFs, ejemplo = EJEMPLO } = {}) {
  let texto;
  try {
    texto = fs.readFileSync(archivo, 'utf8');
  } catch (_) {
    texto = null;
  }
  let base = null;
  try { base = JSON.parse(fs.readFileSync(ejemplo, 'utf8')); } catch (_) { base = null; }
  if (!texto) return base && Array.isArray(base.experimentos) ? base : { ...(base || {}), experimentos: [] };
  const datos = JSON.parse(texto);
  const lista = Array.isArray(datos.experimentos) ? datos.experimentos : [];
  // Los experimentos nuevos del ejemplo (los que el registro del servidor todavía no tiene) se suman al final, sin
  // tocar los que ya tienen números.
  const ya = new Set(lista.map((e) => e && e.id));
  const nuevos = base && Array.isArray(base.experimentos) ? base.experimentos.filter((e) => e && !ya.has(e.id)) : [];
  return { ...datos, experimentos: [...lista, ...nuevos] };
}

function guardar(datos, { archivo = ARCHIVO, fs = nodeFs } = {}) {
  if (fs.mkdirSync) fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(archivo, `${JSON.stringify(datos, null, 2)}\n`);
}

function numeros(lista) {
  return (lista || []).map((x) => (x && typeof x === 'object' ? x.valor : x))
    .map(Number).filter((n) => Number.isFinite(n));
}

function pct(x) {
  return `${Math.round(x * 100)} %`;
}

/**
 * Veredicto de un experimento. exp: { metrica, tipo: 'conteo' | 'tasa', mejorSi: 'sube' | 'baja', control, prueba }
 * (control y prueba: números o { reel, valor }). Devuelve { veredicto, porque, control, prueba }.
 */
function veredicto(exp, { ruido = 2 } = {}) {
  const c = numeros(exp && exp.control);
  const p = numeros(exp && exp.prueba);
  if (c.length < MIN_POR_LADO || p.length < MIN_POR_LADO) {
    return { veredicto: 'no se sabe', porque: `faltan datos: hacen falta ${MIN_POR_LADO} reels de cada lado (hay ${c.length} de control y ${p.length} de prueba)`, control: null, prueba: null };
  }
  const mc = median(c);
  const mp = median(p);
  const sube = (exp.mejorSi || 'sube') === 'sube';
  let mejora;
  let empeora;
  let detalle;
  if (exp.tipo === 'tasa') {
    const dif = mp - mc;
    mejora = sube ? dif >= PUNTOS_TASA : -dif >= PUNTOS_TASA;
    empeora = sube ? -dif >= PUNTOS_TASA : dif >= PUNTOS_TASA;
    detalle = `${exp.metrica}: ${pct(mc)} antes y ${pct(mp)} con la técnica (hace falta una diferencia de ${Math.round(PUNTOS_TASA * 100)} puntos)`;
  } else {
    // a supera a b si es al menos `ruido` veces más grande (de 0 a algo también cuenta).
    const supera = (x, y) => (y === 0 ? x > 0 : x / y >= ruido);
    mejora = sube ? supera(mp, mc) : supera(mc, mp);
    empeora = sube ? supera(mc, mp) : supera(mp, mc);
    detalle = `${exp.metrica}: mediana ${String(mc).replace('.', ',')} antes y ${String(mp).replace('.', ',')} con la técnica (el ruido es ${String(ruido).replace('.', ',')} veces)`;
  }
  if (mejora) return { veredicto: 'sirve', porque: `${detalle}; la diferencia es más grande que el ruido`, control: mc, prueba: mp };
  if (empeora) return { veredicto: 'no sirve', porque: `${detalle}; con la técnica salió peor`, control: mc, prueba: mp };
  return { veredicto: 'no se sabe', porque: `${detalle}; la diferencia cabe en el ruido, hay que repetirlo`, control: mc, prueba: mp };
}

/** Recalcula el veredicto de los experimentos con datos y devuelve la lista actualizada (no toca los pendientes). */
function recalcular(experimentos = [], { ruido = 2 } = {}) {
  return experimentos.map((e) => {
    if (e.estado === 'pendiente' || e.cerradoAMano) return e;
    const v = veredicto(e, { ruido });
    return { ...e, estado: v.veredicto === 'no se sabe' && numeros(e.prueba).length === 0 ? 'en curso' : v.veredicto, porque: v.porque };
  });
}

/** Agrega un experimento nuevo con id único. Falla si faltan los campos que hacen falta para juzgarlo. */
function agregar(datos, exp) {
  for (const campo of ['tecnica', 'hipotesis', 'metrica']) {
    if (!exp || !String(exp[campo] || '').trim()) throw new Error(`Al experimento le falta "${campo}".`);
  }
  const usados = new Set(datos.experimentos.map((e) => e.id));
  let n = datos.experimentos.length + 1;
  while (usados.has(`E${n}`)) n += 1;
  const nuevo = { id: `E${n}`, estado: 'pendiente', tipo: 'conteo', mejorSi: 'sube', control: [], prueba: [], ...exp };
  if (!ESTADOS.includes(nuevo.estado)) throw new Error(`Estado no válido: ${nuevo.estado}`);
  return { ...datos, experimentos: [...datos.experimentos, nuevo] };
}

/** Anota un reel en un experimento (lado 'control' o 'prueba'). */
function anotar(datos, id, { lado, reel, valor }) {
  if (!['control', 'prueba'].includes(lado)) throw new Error('El lado es control o prueba.');
  const v = Number(valor);
  if (!Number.isFinite(v)) throw new Error('El valor tiene que ser un número.');
  let hallado = false;
  const experimentos = datos.experimentos.map((e) => {
    if (e.id !== id) return e;
    hallado = true;
    return { ...e, estado: e.estado === 'pendiente' ? 'en curso' : e.estado, [lado]: [...(e[lado] || []), { reel, valor: v }] };
  });
  if (!hallado) throw new Error(`No existe el experimento ${id}.`);
  return { ...datos, experimentos };
}

/** Líneas cortas para el informe: los que tienen veredicto primero, luego los que siguen en prueba. */
function resumen(experimentos = []) {
  const orden = { sirve: 0, 'no sirve': 1, 'en curso': 2, 'no se sabe': 3, pendiente: 4 };
  return [...experimentos]
    .sort((a, b) => (orden[a.estado] ?? 9) - (orden[b.estado] ?? 9))
    .map((e) => {
      const prob = e.probabilidad !== undefined && e.estado === 'pendiente' ? ` (le doy ${Math.round(e.probabilidad * 100)} %)` : '';
      return `${e.id} ${e.tecnica}: ${e.estado}${prob}${e.porque ? `. ${e.porque}` : ''}`;
    });
}

module.exports = { ARCHIVO, EJEMPLO, MIN_POR_LADO, ESTADOS, cargar, guardar, veredicto, recalcular, agregar, anotar, resumen };
