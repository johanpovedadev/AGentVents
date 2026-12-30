const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { listar, subirElDeHoy, diaBogota, MAX_INTENTOS } = require('../../services/publisher/carruseles');
const { main } = require('../../scripts/carruselDelDia');

function armar(carpetas) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'carr-'));
  const dir = path.join(base, 'contenido');
  for (const [nombre, c] of Object.entries(carpetas)) {
    fs.mkdirSync(path.join(dir, nombre), { recursive: true });
    for (let i = 1; i <= (c.laminas ?? 3); i += 1) fs.writeFileSync(path.join(dir, nombre, `${String(i).padStart(2, '0')}.jpg`), 'x');
    if (c.texto !== null) fs.writeFileSync(path.join(dir, nombre, 'texto.txt'), c.texto || `Texto de ${nombre}`);
    fs.writeFileSync(path.join(dir, nombre, 'redes'), c.redes ?? 'instagram,facebook');
    if (c.aprobado !== false) fs.writeFileSync(path.join(dir, nombre, 'aprobado.txt'), 'sí');
  }
  const env = { CARRUSELES_DIR: dir, CARRUSELES_ESTADO: path.join(base, 'data', 'estado.json'), PUBLICAR_DIR: path.join(base, 'publicar'), PUBLIC_MEDIA_BASE_URL: 'https://lion/m/' };
  return { base, env };
}

function metaFalso({ ig = [], fb = [] } = {}) {
  const llamadas = [];
  const ok = (id) => ({ success: true, data: { id } });
  return {
    llamadas,
    publishInstagramCarousel: async (d) => { llamadas.push(['instagram', d]); return ig.shift() || ok(`ig${llamadas.length}`); },
    publishFacebookCarousel: async (d) => { llamadas.push(['facebook', d]); return fb.shift() || ok(`fb${llamadas.length}`); }
  };
}
const dia = (d, h = 17) => () => new Date(Date.UTC(2026, 11, d, h, 30));

test('sale uno por día, en orden, y solo los aprobados', async () => {
  const { env, base } = armar({ '1-a': {}, '2-sin-firma': { aprobado: false }, '3-c': { redes: 'instagram' } });
  const meta = metaFalso();
  const r1 = await subirElDeHoy({ env, meta, ahora: dia(29) });
  assert.equal(r1.success, true);
  assert.match(r1.texto, /1-a.*instagram y facebook.*Quedan 1/);
  assert.deepEqual(meta.llamadas[0][1].imagenes, ['01', '02', '03'].map((n) => `https://lion/m/carruseles/1-a/${n}.jpg`));
  assert.equal(meta.llamadas[0][1].texto, 'Texto de 1-a');
  assert.equal(fs.existsSync(path.join(base, 'publicar', 'pendientes', 'carruseles', '1-a')), false, 'las láminas no se quedan en internet');

  const otra = await subirElDeHoy({ env, meta, ahora: dia(29, 18) });
  assert.equal(otra.avisar, false);
  assert.equal(meta.llamadas.length, 2, 'la vuelta de la 1:30 no sube otro');

  const r2 = await subirElDeHoy({ env, meta, ahora: dia(30) });
  assert.match(r2.texto, /3-c.*último/);
  assert.equal(meta.llamadas.length, 3);
  const r3 = await subirElDeHoy({ env, meta, ahora: dia(31) });
  assert.match(r3.texto, /No hay carruseles aprobados/);
  assert.equal(meta.llamadas.length, 3, 'nunca sube el que no tiene firma ni repite');
});

test('si falla al preparar, reintenta el mismo día solo en la red que falta', async () => {
  const { env } = armar({ '1-a': {}, '2-b': {} });
  const meta = metaFalso({ fb: [{ success: false, error: 'Facebook (crear foto del carrusel) respondió 500: x' }] });
  const r1 = await subirElDeHoy({ env, meta, ahora: dia(29) });
  assert.equal(r1.success, false);
  assert.equal(r1.avisar, false, 'no molesta mientras puede reintentar');
  const r2 = await subirElDeHoy({ env, meta, ahora: dia(29, 18) });
  assert.equal(r2.success, true);
  assert.deepEqual(meta.llamadas.map((l) => l[0]), ['instagram', 'facebook', 'facebook'], 'Instagram no se repite');
});

test('si falla justo al publicar, se frena y avisa; al otro día sigue el siguiente', async () => {
  const { env } = armar({ '1-a': { redes: 'instagram' }, '2-b': { redes: 'instagram' } });
  const meta = metaFalso({ ig: [{ success: false, error: 'Instagram (publicar) respondió 500: x' }] });
  const r1 = await subirElDeHoy({ env, meta, ahora: dia(29) });
  assert.equal(r1.avisar, true);
  assert.match(r1.texto, /No lo reintento solo/);
  await subirElDeHoy({ env, meta, ahora: dia(29, 18) });
  assert.equal(meta.llamadas.length, 1);
  const r2 = await subirElDeHoy({ env, meta, ahora: dia(30) });
  assert.match(r2.texto, /2-b/);
});

test('se cansa después del máximo de intentos', async () => {
  const { env } = armar({ '1-a': { redes: 'instagram' } });
  const falla = { success: false, error: 'Instagram (crear carrusel) respondió 400: x' };
  const meta = metaFalso({ ig: Array(9).fill(falla) });
  let r;
  for (let i = 0; i < MAX_INTENTOS; i += 1) r = await subirElDeHoy({ env, meta, ahora: dia(29) });
  assert.equal(r.avisar, true);
  await subirElDeHoy({ env, meta, ahora: dia(29, 21) });
  assert.equal(meta.llamadas.length, MAX_INTENTOS, 'ese día no insiste más');
});

const SIN_PERMISO = { success: false, error: 'Facebook (crear foto del carrusel) respondió 403: (#200) pages_manage_posts' };

test('la red que quedó debiendo por un permiso se recupera al final, sin repetir la otra ni correr la fila', async () => {
  const { env } = armar({ '1-a': {}, '2-b': {} });
  const meta = metaFalso({ fb: Array(MAX_INTENTOS).fill(SIN_PERMISO) });
  let r;
  for (let i = 0; i < MAX_INTENTOS; i += 1) r = await subirElDeHoy({ env, meta, ahora: dia(29, 17 + i) });
  assert.match(r.texto, /no lo subas a mano/);
  assert.match((await subirElDeHoy({ env, meta, ahora: dia(30) })).texto, /2-b.*instagram y facebook/, 'el nuevo sale en su día');
  assert.equal((await subirElDeHoy({ env, meta, ahora: dia(30, 18) })).avisar, false, 'sigue siendo uno por día');
  const antes = meta.llamadas.length;
  r = await subirElDeHoy({ env, meta, ahora: dia(31) });
  assert.equal(r.success, true);
  assert.deepEqual(meta.llamadas.slice(antes).map((l) => [l[0], l[1].texto]), [['facebook', 'Texto de 1-a']]);
  assert.equal(JSON.parse(fs.readFileSync(env.CARRUSELES_ESTADO, 'utf8'))['1-a'].frenado, undefined);
  assert.match((await subirElDeHoy({ env, meta, ahora: () => new Date('2027-01-01T17:30:00Z') })).texto, /No hay carruseles/);
});

test('recupera el estado que ya dejó el servidor el 29 dic, por turnos y con tope', async () => {
  const { env } = armar({ '1-a': {}, '2-b': {} });
  const deuda = (d) => ({ redes: { instagram: 'ig' }, intentos: 4, dia: d, frenado: `facebook: ${SIN_PERMISO.error}` });
  fs.mkdirSync(path.dirname(env.CARRUSELES_ESTADO), { recursive: true });
  fs.writeFileSync(env.CARRUSELES_ESTADO, JSON.stringify({ '1-a': deuda('2026-12-29'), '2-b': deuda('2026-12-30') }));
  const meta = metaFalso({ fb: Array(99).fill(SIN_PERMISO) });
  for (let i = 0; i < 30; i += 1) await subirElDeHoy({ env, meta, ahora: () => new Date(Date.UTC(2027, 0, 1 + i, 17, 30)) });
  assert.deepEqual(meta.llamadas.slice(0, 4).map((l) => l[1].texto), ['Texto de 1-a', 'Texto de 2-b', 'Texto de 1-a', 'Texto de 2-b']);
  assert.equal(meta.llamadas.length, 14, 'siete vueltas por carrusel y para');
  assert.equal(meta.llamadas.some((l) => l[0] === 'instagram'), false);
});

test('un fallo dudoso no se recupera nunca, aunque la otra red haya fallado antes de publicar', async () => {
  const { env } = armar({ '1-a': {} });
  const meta = metaFalso({ ig: [{ success: false, error: 'Instagram (publicar) respondió 500: x' }], fb: [SIN_PERMISO] });
  await subirElDeHoy({ env, meta, ahora: dia(29) });
  assert.match((await subirElDeHoy({ env, meta, ahora: dia(30) })).texto, /No hay carruseles/);
  assert.equal(meta.llamadas.length, 2);
});

test('si el servidor corta la vuelta mientras publica, no lo sube dos veces', async () => {
  const { env } = armar({ '1-a': {} });
  const meta = metaFalso();
  let visto;
  const cortado = { ...meta, publishInstagramCarousel: async () => { visto = fs.readFileSync(env.CARRUSELES_ESTADO, 'utf8'); throw new Error('x'); } };
  await subirElDeHoy({ env, meta: cortado, ahora: dia(29) });
  assert.equal(JSON.parse(visto)['1-a'].enCurso, 'instagram', 'queda anotado antes de llamar a Meta');
  fs.writeFileSync(env.CARRUSELES_ESTADO, visto); // así queda el disco si el proceso muere ahí
  const r = await subirElDeHoy({ env, meta, ahora: dia(29, 18) });
  assert.deepEqual(meta.llamadas.map((l) => l[0]), ['facebook'], 'Instagram no se toca; Facebook sí sale');
  assert.equal(r.avisar, true);
  assert.match(r.texto, /mira primero si salió/);
});

test('pausa, simulación, sin dirección pública y estado dañado', async () => {
  const { env } = armar({ '1-a': {} });
  const meta = metaFalso();
  assert.match((await subirElDeHoy({ env: { ...env, CARRUSELES_AUTO: '0' }, meta })).texto, /pausa/);
  assert.match((await subirElDeHoy({ env, meta, simular: true })).texto, /hoy saldría "1-a" \(3 láminas\)/);
  assert.equal(fs.existsSync(env.CARRUSELES_ESTADO), false, 'simular no anota nada');
  const sinUrl = await subirElDeHoy({ env: { ...env, PUBLIC_MEDIA_BASE_URL: '' }, meta, ahora: dia(29) });
  assert.match(sinUrl.texto, /PUBLIC_MEDIA_BASE_URL/);
  assert.equal(meta.llamadas.length, 0);
  fs.writeFileSync(env.CARRUSELES_ESTADO, '{roto');
  await assert.rejects(subirElDeHoy({ env, meta }), 'no toma un estado roto como vacío: repetiría todo');
});

test('revisa cada carpeta y cuenta el día en Bogotá', () => {
  const { env } = armar({ a: { laminas: 1 }, b: { laminas: 11 }, c: { texto: null }, d: { texto: 'x'.repeat(2201) }, e: { redes: 'tiktok' }, f: {} });
  assert.deepEqual(listar(env.CARRUSELES_DIR).map((c) => Boolean(c.problema)), [true, true, true, true, true, false]);
  assert.deepEqual(listar('/no/existe'), []);
  assert.equal(diaBogota(new Date('2026-12-30T03:00:00Z')), '2026-12-29');
});

test('los carruseles de Lion que están en la fila cumplen las reglas', () => {
  const lista = listar(path.join(__dirname, '..', '..', 'contenido', 'carruseles'));
  assert.deepEqual(lista.map((c) => c.nombre).slice(0, 3), ['1-tres-mensajes', '2-cuantas-llegan', '3-llego-tarde']);
  for (const c of lista) {
    assert.equal(c.problema, null, c.nombre);
    assert.doesNotMatch(c.texto, /\$\s?\d/, 'sin precio');
  }
});

test('el script avisa en Jarvis solo con --telegram y cuando hay algo que contar', async () => {
  const avisos = [];
  const avisar = async (t) => { avisos.push(t); };
  await main(['--telegram'], { subir: async () => ({ success: true, texto: 'nada', avisar: false }), avisar });
  await main([], { subir: async () => ({ success: true, texto: 'salió', avisar: true }), avisar });
  assert.deepEqual(avisos, []);
  await main(['--telegram'], { subir: async () => ({ success: true, texto: 'salió', avisar: true }), avisar });
  const r = await main(['--telegram'], { subir: async () => { throw new Error('disco lleno'); }, avisar });
  assert.equal(r.success, false);
  assert.match(avisos[1], /disco lleno/);
});
