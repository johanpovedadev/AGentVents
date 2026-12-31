/**
 * Un carrusel por día, solo (29 dic 2026, ADR-064). Johan: "ponlos para que se suban automáticos uno por día".
 *
 * En contenido/carruseles hay una carpeta por carrusel, con sus láminas numeradas (01.jpg, 02.jpg...), su texto.txt y
 * sus redes. Cada día, a la hora fijada, sube el siguiente y lo anota para no repetirlo. Solo toca los que tienen
 * aprobado.txt, la aprobación de ESE carrusel; una carpeta sin aprobado.txt se queda quieta.
 *
 * Técnico: cola en archivos ordenada por nombre de carpeta, con estado en data/carruseles/estado.json (data/ sobrevive
 * a las actualizaciones). Es idempotente por red: lo que ya salió en Instagram no se vuelve a subir porque falle
 * Facebook. Las láminas se copian un momento a la carpeta que sirve Caddy, porque Meta las descarga por URL.
 * Si Meta falla ANTES de publicar se reintenta a la hora siguiente (máx. MAX_INTENTOS); si falla justo al publicar no
 * se sabe si salió, así que se frena y se avisa: mejor preguntar que publicar dos veces.
 * Una red que quedó debiendo por un fallo seguro (p. ej. un permiso que faltaba) se recupera después, cuando ya no
 * queda ninguno nuevo en la fila: una vuelta por día, sin correr a los demás ni repetir la red donde sí salió.
 */
const nodeFs = require('node:fs');
const path = require('node:path');
const queue = require('./queue');
const metaPublisher = require('../metaPublisher');

const RAIZ = path.join(__dirname, '..', '..');
const LAMINA = /^\d{2}\.jpe?g$/i;
const REDES = ['instagram', 'facebook'];
const MAX_INTENTOS = 4;
const MAX_RECUPERAR = 7;
const SEGURO_REINTENTAR = /\((crear|preparar)[^)]*\)|PUBLIC_MEDIA_BASE_URL|Falta la variable/i;

function rutas(env = process.env) {
  return {
    contenido: env.CARRUSELES_DIR || path.join(RAIZ, 'contenido', 'carruseles'),
    estado: env.CARRUSELES_ESTADO || path.join(RAIZ, 'data', 'carruseles', 'estado.json'),
    publico: path.join(queue.dirs(env.PUBLICAR_DIR || undefined).pending, 'carruseles')
  };
}

/** El día en Bogotá (YYYY-MM-DD), sin depender de la hora del servidor. */
function diaBogota(fecha) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(fecha);
}

function leer(fs, archivo) {
  try { return fs.readFileSync(archivo, 'utf8').trim(); } catch (_) { return ''; }
}

/** Los carruseles en orden. `problema` dice qué le falta al que no se puede subir. */
function listar(dir, fs = nodeFs) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort().map((nombre) => {
    const base = path.join(dir, nombre);
    const laminas = fs.readdirSync(base).filter((f) => LAMINA.test(f)).sort();
    const texto = leer(fs, path.join(base, 'texto.txt'));
    const redes = leer(fs, path.join(base, 'redes')).toLowerCase().split(/[,\s]+/).filter((r) => REDES.includes(r));
    let problema = null;
    if (laminas.length < 2 || laminas.length > 10) problema = `tiene ${laminas.length} láminas y van de 2 a 10`;
    else if (!texto) problema = 'no tiene texto.txt';
    else if (texto.length > 2200) problema = 'el texto pasa de 2.200 letras';
    else if (!redes.length) problema = 'no dice en qué redes va';
    return { nombre, base, laminas, texto, redes, problema, aprobado: Boolean(leer(fs, path.join(base, 'aprobado.txt'))) };
  });
}

function leerEstado(archivo, fs = nodeFs) {
  if (!fs.existsSync(archivo)) return {};
  // Un estado dañado NO se toma como vacío: volvería a publicar todo. Mejor fallar y avisar.
  return JSON.parse(fs.readFileSync(archivo, 'utf8'));
}

function guardarEstado(archivo, estado, fs = nodeFs) {
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(`${archivo}.tmp`, JSON.stringify(estado, null, 2));
  fs.renameSync(`${archivo}.tmp`, archivo);
}

const terminado = (c, e = {}) => Boolean(e.frenado) || c.redes.every((r) => (e.redes || {})[r]);

/** Frenado, pero solo por fallos de ANTES de publicar: es seguro intentar otra vez la red que falta. */
function recuperable(c, e) {
  return Boolean(c.aprobado && !c.problema && e && e.frenado && !e.dudoso && e.intentos < MAX_INTENTOS + MAX_RECUPERAR
    && c.redes.some((r) => !(e.redes || {})[r]) && e.frenado.split(' | ').every((x) => SEGURO_REINTENTAR.test(x)));
}

/** Cuál toca hoy. Puro: { carrusel } o { motivo }. */
function elegir(lista, estado, hoy) {
  const aMedias = lista.find((c) => c.aprobado && !c.problema && estado[c.nombre] && !terminado(c, estado[c.nombre]) && estado[c.nombre].dia === hoy);
  if (aMedias) return { carrusel: aMedias };
  if (Object.values(estado).some((e) => e.dia === hoy)) return { motivo: 'El carrusel de hoy ya salió.' };
  const carrusel = lista.find((c) => c.aprobado && !c.problema && !terminado(c, estado[c.nombre]));
  if (carrusel) return { carrusel };
  // El que lleva más días sin intentarse va primero, para que uno que siga fallando no tape a los demás.
  const [deuda] = lista.filter((c) => recuperable(c, estado[c.nombre])).sort((a, b) => estado[a.nombre].dia.localeCompare(estado[b.nombre].dia));
  if (deuda) return { carrusel: deuda };
  return { motivo: 'No hay carruseles aprobados en espera.' };
}

/** Copia las láminas a la carpeta pública y devuelve sus URL. */
function ponerEnLinea(c, publico, env, fs) {
  const base = String(env.PUBLIC_MEDIA_BASE_URL || '').replace(/\/+$/, '');
  if (!base) throw new Error('Falta PUBLIC_MEDIA_BASE_URL (Instagram y Facebook necesitan las láminas en internet).');
  const destino = path.join(publico, c.nombre);
  fs.mkdirSync(destino, { recursive: true });
  return c.laminas.map((f) => {
    fs.copyFileSync(path.join(c.base, f), path.join(destino, f));
    return `${base}/carruseles/${encodeURIComponent(c.nombre)}/${encodeURIComponent(f)}`;
  });
}

/** La vuelta del día. Devuelve { success, texto, avisar }. */
async function subirElDeHoy({ env = process.env, fs = nodeFs, meta = metaPublisher, ahora = () => new Date(), esperar = {}, simular = false } = {}) {
  if (env.CARRUSELES_AUTO === '0') return { success: true, texto: 'Carruseles en pausa (CARRUSELES_AUTO=0).', avisar: false };
  const r = rutas(env);
  const lista = listar(r.contenido, fs);
  const estado = leerEstado(r.estado, fs);
  const hoy = diaBogota(ahora());
  const { carrusel: c, motivo } = elegir(lista, estado, hoy);
  if (!c) return { success: true, texto: motivo, avisar: false };
  const e = { redes: {}, intentos: 0, ...estado[c.nombre] };
  const faltan = c.redes.filter((red) => !e.redes[red]);
  if (simular) return { success: true, texto: `Simulación: hoy saldría "${c.nombre}" (${c.laminas.length} láminas) en ${faltan.join(' y ')}.`, avisar: false };

  e.dia = hoy;
  e.intentos += 1;
  const guardar = () => guardarEstado(r.estado, { ...estado, [c.nombre]: e }, fs);
  guardar(); // se anota el día antes de publicar: si el proceso se cae, mañana no salen dos.
  const errores = [];
  // Si la vuelta anterior se cortó mientras publicaba en una red, no se sabe si salió: esa red no se intenta otra vez.
  const cortada = e.enCurso;
  if (cortada) errores.push({ red: cortada, error: `${cortada} (publicar): la vuelta anterior se cortó a la mitad` });
  try {
    const imagenes = ponerEnLinea(c, r.publico, env, fs);
    for (const red of faltan.filter((x) => x !== cortada)) {
      e.enCurso = red;
      guardar();
      const res = red === 'instagram'
        ? await meta.publishInstagramCarousel({ imagenes, texto: c.texto, esperar })
        : await meta.publishFacebookCarousel({ imagenes, texto: c.texto });
      delete e.enCurso;
      if (res.success) {
        e.redes[red] = String((res.data && res.data.id) || 'ok');
        guardar();
      } else errores.push({ red, error: res.error });
    }
  } catch (error) {
    errores.push({ red: e.enCurso || faltan.join(' y '), error: error.message });
  } finally {
    delete e.enCurso;
    fs.rmSync(path.join(r.publico, c.nombre), { recursive: true, force: true });
  }
  const dudoso = errores.some((x) => !SEGURO_REINTENTAR.test(x.error));
  delete e.frenado;
  if (dudoso) e.dudoso = true;
  if (errores.length && (dudoso || e.intentos >= MAX_INTENTOS)) e.frenado = errores.map((x) => `${x.red}: ${x.error}`).join(' | ');
  guardar();

  const salio = Object.keys(e.redes);
  const quedan = lista.filter((x) => x.aprobado && !x.problema && x.nombre !== c.nombre && !terminado(x, estado[x.nombre])).length;
  const lineas = [];
  if (!errores.length) lineas.push(`🎠 Ya salió el carrusel "${c.nombre}" en ${salio.join(' y ')}. ${quedan ? `Quedan ${quedan}, uno por día.` : 'Era el último de la fila.'}`);
  else {
    lineas.push(`⚠️ El carrusel "${c.nombre}" no salió en ${errores.map((x) => x.red).join(' y ')}.`);
    if (salio.length) lineas.push(`En ${salio.join(' y ')} sí salió.`);
    lineas.push(...errores.map((x) => x.error));
    if (!e.frenado) lineas.push('Lo intento otra vez en una hora.');
    else if (recuperable(c, e)) lineas.push('No alcanzó a publicarse nada ahí. Lo intento otra vez cuando terminen los nuevos; no lo subas a mano, para no repetirlo.');
    else lineas.push('No lo reintento solo: mira primero si salió, para no publicarlo dos veces.');
  }
  return { success: !errores.length, texto: lineas.join('\n'), avisar: !errores.length || Boolean(e.frenado) };
}

module.exports = { listar, elegir, subirElDeHoy, diaBogota, leerEstado, rutas, MAX_INTENTOS };
