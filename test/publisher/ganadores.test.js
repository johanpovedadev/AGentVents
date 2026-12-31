const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const queue = require('../../services/publisher/queue');
const g = require('../../services/publisher/ganadores');
const { main } = require('../../scripts/ganadores');

// Todo con Instagram simulado: medir y publicar son funciones falsas (nunca se toca Meta ni se gastan tokens).
const AHORA = () => new Date('2027-01-02T01:30:00Z'); // 1 ene 2027, 8:30 p. m. en Bogotá

function armar({ estado = {}, publicados = {}, contenido = {}, env = {} } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'ganadores-'));
  const d = queue.dirs(path.join(base, 'publicar'));
  queue.ensure(d);
  const estadoFile = path.join(base, 'data', 'estado.json');
  fs.mkdirSync(path.dirname(estadoFile), { recursive: true });
  fs.writeFileSync(estadoFile, JSON.stringify(estado));
  // publicados: { 'AAAA-MM-DD_nombre.mp4': { txt, gancho, prueba, hecho } }
  for (const [archivo, p] of Object.entries(publicados)) {
    const m = /^(\d{4}-\d{2}-\d{2})_(.+)\.mp4$/.exec(archivo);
    const [, stamp, stem] = m;
    fs.writeFileSync(path.join(d.done, archivo), 'video');
    if (p.txt) fs.writeFileSync(path.join(d.done, `${stamp}_${stem}.txt`), p.txt);
    if (p.gancho) fs.writeFileSync(path.join(d.done, `${stamp}_${stem}.gancho`), p.gancho);
    if (p.prueba) fs.writeFileSync(path.join(d.done, `${stamp}_${stem}.prueba`), p.prueba);
    if (p.hecho) fs.writeFileSync(path.join(d.done, `${stamp}_${stem}.hecho`), JSON.stringify(p.hecho));
  }
  const contenidoDir = path.join(base, 'contenido');
  for (const [rel, texto] of Object.entries(contenido)) {
    fs.mkdirSync(path.dirname(path.join(contenidoDir, rel)), { recursive: true });
    fs.writeFileSync(path.join(contenidoDir, rel), texto);
  }
  return {
    d,
    base,
    env: { GANADORES_REELS: 'avisar', PROGRAMADOS_ESTADO: estadoFile, GANADORES_ARCHIVO: path.join(base, 'data', 'ganadores.json'), SELECTOR_CONTENIDO_DIR: contenidoDir, ...env }
  };
}

function medirFalso(vistas) {
  const llamadas = [];
  const fn = async (id) => {
    llamadas.push(id);
    const v = vistas[id];
    if (v === undefined) return { views: null, reach: null, error: 'sin datos' };
    return { views: v, reach: v === null ? null : Math.round(v * 0.8) };
  };
  fn.llamadas = llamadas;
  return fn;
}

function publicarFalso(respuesta) {
  const llamadas = [];
  const fn = async (archivo, redes) => {
    llamadas.push({ archivo, redes });
    if (respuesta) return respuesta;
    return { success: true, resultados: Object.fromEntries(redes.map((r) => [r, { success: true, data: { id: `${r}-1` } }])) };
  };
  fn.llamadas = llamadas;
  return fn;
}

const ESTADO = {
  '2026-12-29 07:00 tiza-en-visto': { publicado: 'ig-tiza', archivo: 'tiza-en-visto.mp4' },
  '2026-12-29 13:00 miedos-bots': { publicado: 'ig-miedos', archivo: 'miedos-bots.mp4' },
  '2026-12-29 19:00 la-escena': { publicado: 'ig-escena', archivo: 'la-escena.mp4' },
  '2026-12-31 07:00 lion-9-47': { publicado: 'ig-947', archivo: 'lion-9-47.mp4' },
  '2026-12-31 13:00 sin-id': { publicado: 'ok' },
  _malosAvisados: true
};

const CONTENIDO = {
  'voz/tiza-en-visto.gancho': '¿Cuántos dejaste en visto?',
  'voz/tiza-en-visto.txt': 'Truco. Síguenos para aprender más y comenta CITAS.',
  'voz/miedos-bots.gancho': 'Lo que te dicen de los bots',
  'voz/miedos-bots.txt': '¿Te pasaba alguno? Comenta GUÍA y te muestro cómo funciona.',
  'voz/la-escena.txt': 'Tu negocio cambia cuando entiendes esto'
};

test('apagado por defecto: no mide ni publica nada', async () => {
  const { env, d } = armar({ estado: ESTADO });
  const medir = medirFalso({});
  const r = await g.vuelta({ env: { ...env, GANADORES_REELS: undefined }, d, medir, ahora: AHORA });
  assert.equal(r.avisar, false);
  assert.match(r.texto, /apagado/);
  assert.equal(medir.llamadas.length, 0);
});

test('config: la vara es 100 vistas a las 48 h y solo redes conocidas', () => {
  const c = g.config({});
  assert.equal(c.modo, 'apagado');
  assert.equal(c.minVistas, 100);
  assert.equal(c.horas, 48);
  assert.deepEqual(c.redes, ['tiktok', 'youtube']);
  const otra = g.config({ GANADORES_REELS: 'PUBLICAR', GANADORES_MIN_VISTAS: '150', GANADORES_REDES: 'facebook, instagram,tiktok,tiktok', GANADORES_HORAS: 'x' });
  assert.equal(otra.modo, 'publicar');
  assert.equal(otra.minVistas, 150);
  assert.equal(otra.horas, 48);
  assert.deepEqual(otra.redes, ['facebook', 'tiktok']);
  assert.equal(g.config({ GANADORES_REELS: 'raro' }).modo, 'apagado');
});

test('ctaDe: GUÍA (regla vieja), CITAS o nada', () => {
  assert.equal(g.ctaDe('Comenta GUÍA y te mando'), 'guia');
  assert.equal(g.ctaDe('comenta GUIA'), 'guia');
  assert.equal(g.ctaDe('Te envié la guía por privado. Comenta CITAS'), 'citas');
  assert.equal(g.ctaDe('nada'), 'ninguno');
  assert.equal(g.ctaDe(''), 'ninguno');
});

test('tocaMedir y esGanador: ventana de 48 h a 14 días; dato ausente nunca gana', () => {
  const cfg = g.config({});
  const ahora = new Date('2027-01-02T00:00:00Z');
  assert.equal(g.tocaMedir({ publicadoEn: '2026-12-31T00:00:00Z' }, ahora, cfg), true);
  assert.equal(g.tocaMedir({ publicadoEn: '2027-01-01T00:00:00Z' }, ahora, cfg), false);
  assert.equal(g.tocaMedir({ publicadoEn: '2026-12-01T00:00:00Z' }, ahora, cfg), false);
  assert.equal(g.esGanador({ views: 100 }, cfg), true);
  assert.equal(g.esGanador({ views: 99 }, cfg), false);
  assert.equal(g.esGanador({ views: null }, cfg), false);
  assert.equal(g.esGanador(null, cfg), false);
});

test('reelsPublicados junta la agenda y los publicados con .prueba, sin repetir ni contar los sin id', () => {
  const { d } = armar({
    publicados: {
      '2026-12-28_2026-12-28_lion-a-mano.mp4': { prueba: 'MANUAL', hecho: { instagram: 'ig-mano' } },
      '2026-12-29_tiza-en-visto.mp4': { prueba: 'MANUAL', hecho: { instagram: 'ig-tiza' } },
      '2026-12-27_normal.mp4': { hecho: { instagram: 'ig-normal' } },
      '2026-12-26_sin-instagram.mp4': { prueba: 'MANUAL', hecho: { tiktok: 'x' } },
      '2026-12-25_roto.mp4': { prueba: 'MANUAL' }
    }
  });
  fs.writeFileSync(path.join(d.done, '2026-12-25_roto.hecho'), '{no es json');
  fs.writeFileSync(path.join(d.done, 'sin-fecha.hecho'), '{}');
  const reels = g.reelsPublicados({ estado: ESTADO, d });
  const ids = reels.map((r) => r.igId).sort();
  assert.deepEqual(ids, ['ig-947', 'ig-escena', 'ig-mano', 'ig-miedos', 'ig-tiza']);
  const mano = reels.find((r) => r.igId === 'ig-mano');
  assert.equal(mano.video, 'lion-a-mano');
  assert.equal(mano.publicadoEn, '2026-12-29T04:59:00.000Z');
  assert.equal(reels.find((r) => r.igId === 'ig-tiza').publicadoEn, '2026-12-29T12:00:00.000Z');
  assert.deepEqual(g.reelsPublicados({ estado: {}, d: queue.dirs(path.join(os.tmpdir(), 'no-existe-ganadores')) }), []);
});

test('avisar: guarda los que pasan 100 vistas, dice con qué cierran y cómo compartirlos; no vuelve a avisar', async () => {
  const { env, d } = armar({ estado: ESTADO, contenido: CONTENIDO });
  const medir = medirFalso({ 'ig-tiza': 129, 'ig-miedos': 219, 'ig-escena': 9, 'ig-947': 500 });
  const r = await g.vuelta({ env, d, medir, ahora: AHORA });
  assert.equal(r.success, true);
  assert.equal(r.avisar, true);
  // lion-9-47 salió hace menos de 48 h: todavía no se mide.
  assert.deepEqual(medir.llamadas.sort(), ['ig-escena', 'ig-miedos', 'ig-tiza']);
  assert.deepEqual(r.nuevos.map((x) => x.video), ['miedos-bots', 'tiza-en-visto']);
  assert.match(r.texto, /2 reels de prueba pasaron la meta de 100 vistas/);
  assert.match(r.texto, /"Lo que te dicen de los bots": 219 vistas en 3 días/);
  assert.match(r.texto, /GUÍA/);
  assert.match(r.texto, /compártelo con tus seguidores desde la app/);
  const datos = g.leerGanadores(env.GANADORES_ARCHIVO);
  assert.equal(datos.ganadores.length, 2);
  assert.equal(datos.ganadores.find((x) => x.video === 'tiza-en-visto').cta, 'citas');
  assert.equal(datos.medidos['ig-escena'].vistas, 9);

  const otra = await g.vuelta({ env, d, medir, ahora: AHORA });
  assert.equal(otra.avisar, false);
  assert.deepEqual(otra.nuevos, []);
  assert.match(otra.texto, /ninguno nuevo pasó 100 vistas/);
});

test('avisar: un ganador sin cierre conocido se marca; si Instagram no responde se dice', async () => {
  const { env, d } = armar({ estado: { '2026-12-29 07:00 misterio': { publicado: 'ig-m' } } });
  const r = await g.vuelta({ env, d, medir: medirFalso({ 'ig-m': 150 }), ahora: AHORA });
  assert.match(r.texto, /Un reel de prueba pasó/);
  assert.match(r.texto, /"misterio"/);
  assert.match(r.texto, /No encontré con qué cierra/);

  const sinDatos = armar({ estado: { '2026-12-29 07:00 x': { publicado: 'ig-x' } } });
  const r2 = await g.vuelta({ env: sinDatos.env, d: sinDatos.d, medir: medirFalso({}), ahora: AHORA });
  assert.equal(r2.avisar, true);
  assert.match(r2.texto, /No pude medir 1 reel/);
});

test('el gancho se toma del .gancho de publicados o del .txt si no está en contenido', async () => {
  const { env, d } = armar({
    publicados: {
      '2026-12-29_uno.mp4': { prueba: 'MANUAL', hecho: { instagram: 'ig-1' }, gancho: 'Gancho guardado', txt: 'x CITAS' },
      '2026-12-29_dos.mp4': { prueba: 'MANUAL', hecho: { instagram: 'ig-2' }, txt: 'Primera línea\nComenta CITAS' }
    }
  });
  const r = await g.vuelta({ env, d, medir: medirFalso({ 'ig-1': 300, 'ig-2': 200 }), ahora: AHORA });
  assert.deepEqual(r.nuevos.map((x) => x.gancho), ['Gancho guardado', 'Primera línea']);
  assert.ok(r.nuevos.every((x) => x.cta === 'citas'));
});

test('publicar: sube UN ganador con CITAS a las otras redes, sin Instagram, y no lo repite', async () => {
  const { env, d } = armar({
    estado: ESTADO,
    contenido: CONTENIDO,
    publicados: {
      '2026-12-29_tiza-en-visto.mp4': { txt: 'Truco. Comenta CITAS', gancho: '¿Cuántos dejaste en visto?', prueba: 'MANUAL', hecho: { instagram: 'ig-tiza' } },
      '2026-12-29_miedos-bots.mp4': { txt: 'Comenta GUÍA', prueba: 'MANUAL', hecho: { instagram: 'ig-miedos' } }
    },
    env: { GANADORES_REELS: 'publicar' }
  });
  const medir = medirFalso({ 'ig-tiza': 129, 'ig-miedos': 219, 'ig-escena': 9 });
  const publicar = publicarFalso();
  const r = await g.vuelta({ env, d, medir, publicar, ahora: AHORA });
  assert.deepEqual(publicar.llamadas, [{ archivo: 'tiza-en-visto.mp4', redes: ['tiktok', 'youtube'] }]);
  assert.match(r.texto, /"Lo que te dicen de los bots" no lo subo a otras redes: cierra con GUÍA/);
  assert.match(r.texto, /ya está en TikTok \(borrador\) y YouTube \(Short privado\)/);
  // La pieza vuelve a la bandeja con Instagram ya marcado: nunca se sube allá de nuevo.
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(d.pending, 'tiza-en-visto.hecho'), 'utf8')), { instagram: 'ig-tiza' });
  assert.equal(fs.readFileSync(path.join(d.pending, 'tiza-en-visto.redes'), 'utf8'), 'tiktok,youtube');
  assert.equal(fs.existsSync(path.join(d.pending, 'tiza-en-visto.prueba')), false);
  const datos = g.leerGanadores(env.GANADORES_ARCHIVO);
  assert.deepEqual(datos.ganadores.find((x) => x.video === 'tiza-en-visto').otrasRedes, { tiktok: 'tiktok-1', youtube: 'youtube-1' });

  const otra = await g.vuelta({ env, d, medir, publicar, ahora: AHORA });
  assert.equal(publicar.llamadas.length, 1);
  assert.equal(otra.avisar, false);
});

test('publicar: si una red falla se dice y mañana solo se reintenta esa', async () => {
  const { env, d } = armar({
    estado: { '2026-12-29 07:00 tiza-en-visto': { publicado: 'ig-tiza', archivo: 'tiza-en-visto.mp4' } },
    contenido: CONTENIDO,
    publicados: { '2026-12-29_tiza-en-visto.mp4': { txt: 'Comenta CITAS', prueba: 'MANUAL', hecho: { instagram: 'ig-tiza' } } },
    env: { GANADORES_REELS: 'publicar' }
  });
  const medir = medirFalso({ 'ig-tiza': 129 });
  const mitad = publicarFalso({ success: false, resultados: { tiktok: { success: true, data: { id: 'tt' } }, youtube: { success: false, error: 'sin llaves' } } });
  const r = await g.vuelta({ env, d, medir, publicar: mitad, ahora: AHORA });
  assert.match(r.texto, /no salió en YouTube \(Short privado\): sin llaves/);
  const despues = publicarFalso();
  await g.vuelta({ env, d, medir, publicar: despues, ahora: AHORA });
  assert.deepEqual(despues.llamadas, [{ archivo: 'tiza-en-visto.mp4', redes: ['youtube'] }]);

  const caida = armar({
    estado: { '2026-12-29 07:00 tiza-en-visto': { publicado: 'ig-t' } },
    contenido: CONTENIDO,
    publicados: { '2026-12-29_tiza-en-visto.mp4': { txt: 'CITAS' } },
    env: { GANADORES_REELS: 'publicar' }
  });
  const r3 = await g.vuelta({ env: caida.env, d: caida.d, medir: medirFalso({ 'ig-t': 300 }), publicar: publicarFalso({ success: false, error: 'se cayó' }), ahora: AHORA });
  assert.match(r3.texto, /TikTok \(borrador\): se cayó; YouTube \(Short privado\): se cayó/);
});

test('publicar: sin el video maestro en publicados avisa una sola vez', async () => {
  const { env, d } = armar({ estado: { '2026-12-29 07:00 tiza-en-visto': { publicado: 'ig-t' } }, contenido: CONTENIDO, env: { GANADORES_REELS: 'publicar', GANADORES_REDES: 'facebook' } });
  const publicar = publicarFalso();
  const r = await g.vuelta({ env, d, medir: medirFalso({ 'ig-t': 300 }), publicar, ahora: AHORA });
  assert.match(r.texto, /no encontré su video en \/publicar\/publicados/);
  const r2 = await g.vuelta({ env, d, medir: medirFalso({}), publicar, ahora: AHORA });
  assert.doesNotMatch(r2.texto, /no encontré su video/);
  assert.equal(publicar.llamadas.length, 0);
});

test('devolverABandeja no pisa una pieza que ya está en la bandeja', () => {
  const { d } = armar({ publicados: { '2026-12-29_a.mp4': { txt: 'CITAS' } } });
  fs.writeFileSync(path.join(d.pending, 'a.mp4'), 'otro');
  const maestro = g.maestroEnPublicados({ video: 'a', archivo: null }, { d });
  assert.equal(g.devolverABandeja({ igId: 'x', otrasRedes: {} }, maestro, ['tiktok'], { d }), 'a.mp4');
  assert.equal(fs.readFileSync(path.join(d.pending, 'a.mp4'), 'utf8'), 'otro');
  assert.equal(g.maestroEnPublicados({ video: 'a' }, { d: queue.dirs(path.join(os.tmpdir(), 'no-existe-gan-2')) }), null);
});

test('un archivo de ganadores dañado no se toma como vacío', async () => {
  const { env, d } = armar({ estado: ESTADO });
  fs.mkdirSync(path.dirname(env.GANADORES_ARCHIVO), { recursive: true });
  fs.writeFileSync(env.GANADORES_ARCHIVO, '{dañado');
  await assert.rejects(() => g.vuelta({ env, d, medir: medirFalso({}), ahora: AHORA }));
  fs.writeFileSync(env.GANADORES_ARCHIVO, JSON.stringify({ otra: 1 }));
  assert.deepEqual(g.leerGanadores(env.GANADORES_ARCHIVO), { ganadores: [], medidos: {} });
});

test('semilla: el ganador con más vistas da hasta 3 videos nuevos; apagada no da nada', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'semilla-'));
  const archivo = path.join(base, 'ganadores.json');
  fs.writeFileSync(archivo, JSON.stringify({ ganadores: [
    { video: 'tiza-en-visto', igId: 'a', gancho: '¿Cuántos dejaste en visto?', vistas: 129 },
    { video: 'miedos-bots', igId: 'b', gancho: 'Lo que te dicen de los bots', vistas: 219, semillas: 2 }
  ] }));
  const env = { GANADORES_ARCHIVO: archivo, GANADORES_SEMILLA: '1' };
  assert.equal(g.siguienteSemilla({ env: { GANADORES_ARCHIVO: archivo } }), null);
  const s = g.siguienteSemilla({ env });
  assert.equal(s.ganador.video, 'miedos-bots');
  assert.equal(s.viral.ganadorDe, 'miedos-bots');
  assert.match(s.viral.explicacion.comoAdaptarlo, /No lo copies/);
  assert.deepEqual(s.gancho.ejemplos, [{ texto: 'Lo que te dicen de los bots' }]);
  assert.equal(g.anotarSemilla('b', { env }), true);
  assert.equal(g.siguienteSemilla({ env }).ganador.video, 'tiza-en-visto');
  assert.equal(g.anotarSemilla('no-existe', { env }), false);
  for (let i = 0; i < 3; i += 1) g.anotarSemilla('a', { env });
  assert.equal(g.siguienteSemilla({ env }), null);
  fs.writeFileSync(archivo, '{dañado');
  assert.equal(g.siguienteSemilla({ env }), null);
});

test('script: avisa por Jarvis solo con --telegram y con algo que decir; un error también avisa', async () => {
  const mensajes = [];
  const avisar = async (t) => mensajes.push(t);
  await main(['--telegram'], { correr: async () => ({ success: true, texto: 'nada', avisar: false }), avisar });
  await main([], { correr: async () => ({ success: true, texto: 'hay', avisar: true }), avisar });
  await main(['--telegram'], { correr: async () => ({ success: true, texto: '🏆 hay', avisar: true }), avisar });
  const r = await main(['--telegram'], { correr: async () => { throw new Error('boom'); }, avisar });
  assert.equal(r.success, false);
  assert.deepEqual(mensajes, ['🏆 hay', '⚠️ El buscador de reels ganadores no pudo correr: boom']);
});

test('confirmarSubido: Johan dice cuál subió y va a las otras redes una sola vez, aunque no pase la meta', async () => {
  const { env, d } = armar({
    estado: ESTADO,
    contenido: CONTENIDO,
    publicados: { '2026-12-29_tiza-en-visto.mp4': { txt: 'Comenta CITAS', gancho: '¿Cuántos dejaste en visto?' } }
  });
  const publicar = publicarFalso();
  const r = await g.confirmarSubido('cuantos dejaste', { env, d, publicar, ahora: AHORA });
  assert.equal(r.success, true);
  assert.match(r.texto, /ya está en TikTok \(borrador\) y YouTube \(Short privado\)/);
  assert.deepEqual(publicar.llamadas[0].redes, ['tiktok', 'youtube']);
  const guardado = JSON.parse(fs.readFileSync(env.GANADORES_ARCHIVO, 'utf8')).ganadores[0];
  assert.equal(guardado.igId, 'ig-tiza');
  assert.ok(guardado.confirmadoPorJohan);
  const otra = await g.confirmarSubido('TIZA-EN-VISTO', { env, d, publicar, ahora: AHORA });
  assert.match(otra.texto, /ya estaba en/);
  assert.equal(publicar.llamadas.length, 1, 'no se sube dos veces');
});

test('confirmarSubido: sin texto lista, si no hay o hay varios pregunta, y GUÍA no se sube', async () => {
  const { env, d } = armar({ estado: ESTADO, contenido: CONTENIDO });
  const publicar = publicarFalso();
  assert.match((await g.confirmarSubido('', { env, d, publicar })).texto, /Dime cuál subiste[\s\S]*lion-9-47/);
  assert.match((await g.confirmarSubido('no existe nada', { env, d, publicar })).texto, /No encontré/);
  assert.match((await g.confirmarSubido('e', { env, d, publicar })).texto, /¿Cuál subiste\?/);
  const guia = await g.confirmarSubido('bots', { env, d, publicar });
  assert.equal(guia.success, false);
  assert.match(guia.texto, /GUÍA/);
  assert.equal(publicar.llamadas.length, 0);
  assert.match((await g.confirmarSubido('bots', { env: { ...env, GANADORES_REDES: 'instagram' }, d, publicar })).texto, /vacío/);
});

test('script --subi: pasa las palabras y siempre avisa en Jarvis', async () => {
  const avisos = [];
  let pedido = null;
  const r = await main(['--subi', 'llegó', '30', '--telegram'], { subi: async (q) => { pedido = q; return { success: true, texto: 'listo' }; }, avisar: async (t) => avisos.push(t) });
  assert.equal(pedido, 'llegó 30');
  assert.equal(r.texto, 'listo');
  assert.deepEqual(avisos, ['listo']);
});
