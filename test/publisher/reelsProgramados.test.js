const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { vuelta, elegir, buscarEnBandeja, horaBogota, leerPlan, agendaEfectiva } = require('../../services/publisher/reelsProgramados');
const queue = require('../../services/publisher/queue');
const { main } = require('../../scripts/reelsProgramados');

// Bogotá es UTC-5: las 7:00 a. m. de allá son las 12:00 UTC.
const bogota = (dia, hh, mm = 0) => () => new Date(Date.UTC(2026, 11, dia, hh + 5, mm));

function armar({ reels, piezas = {} }) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'prog-'));
  const plan = path.join(base, 'plan.json');
  fs.writeFileSync(plan, JSON.stringify({ reels }));
  const d = queue.dirs(path.join(base, 'publicar'));
  queue.ensure(d);
  for (const [nombre, p] of Object.entries(piezas)) {
    fs.writeFileSync(path.join(d.pending, `${nombre}.mp4`), 'video');
    fs.writeFileSync(path.join(d.pending, `${nombre}.txt`), 'Comenta GUÍA');
    fs.writeFileSync(path.join(d.pending, `${nombre}.redes`), 'instagram,tiktok,youtube');
    if (p.prueba !== null) fs.writeFileSync(path.join(d.pending, `${nombre}.prueba`), p.prueba || 'MANUAL');
  }
  const env = { PROGRAMADOS_PLAN: plan, PROGRAMADOS_ESTADO: path.join(base, 'data', 'estado.json') };
  return { env, d, base };
}

function publicarFalso(respuestas = []) {
  const llamadas = [];
  const fn = async (archivo, redes) => {
    llamadas.push({ archivo, redes });
    return respuestas.shift() || { success: true, resultados: { instagram: { success: true, data: { id: `ig${llamadas.length}` } } } };
  };
  fn.llamadas = llamadas;
  return fn;
}

const AGENDA = [
  { video: 'tiza-once-noche', dia: '2026-12-30', hora: '07:00' },
  { video: 'lion3d-silla-vacia', dia: '2026-12-30', hora: '13:00' },
  { video: 'tiza-pausa', dia: '2026-12-30', hora: '19:00' }
];

test('la hora de Bogotá no depende de la hora del servidor', () => {
  assert.equal(horaBogota(bogota(30, 7, 5)()), '07:05');
  assert.equal(horaBogota(bogota(30, 19)()), '19:00');
});

test('antes de su hora no sale nada; a su hora sale SOLO en Instagram y una vez', async () => {
  const { env, d } = armar({ reels: AGENDA, piezas: { 'tiza-once-noche': {}, 'lion3d-silla-vacia': {} } });
  const publicar = publicarFalso();
  const antes = await vuelta({ env, d, publicar, ahora: bogota(30, 6, 45) });
  assert.equal(publicar.llamadas.length, 0);
  assert.equal(antes.avisar, false);
  const r = await vuelta({ env, d, publicar, ahora: bogota(30, 7, 0) });
  assert.equal(r.success, true);
  assert.deepEqual(publicar.llamadas, [{ archivo: 'tiza-once-noche.mp4', redes: ['instagram'] }]);
  assert.match(r.texto, /tiza-once-noche.*reel de prueba.*Hoy quedan 2/);
  await vuelta({ env, d, publicar, ahora: bogota(30, 7, 15) });
  assert.equal(publicar.llamadas.length, 1, 'no se repite en la vuelta siguiente');
});

test('si se juntan dos, sale uno por vuelta (el más temprano)', () => {
  const r = elegir(AGENDA, {}, '2026-12-30', '19:30');
  assert.equal(r.reel.video, 'tiza-once-noche');
  const r2 = elegir(AGENDA, { '2026-12-30 07:00 tiza-once-noche': { publicado: 'ig1' } }, '2026-12-30', '19:30');
  assert.equal(r2.reel.video, 'lion3d-silla-vacia');
});

test('nunca sube un video sin la marca de reel de prueba', async () => {
  const { env, d } = armar({ reels: AGENDA, piezas: { 'tiza-once-noche': { prueba: null } } });
  const publicar = publicarFalso();
  const r = await vuelta({ env, d, publicar, ahora: bogota(30, 7, 0) });
  assert.equal(publicar.llamadas.length, 0);
  assert.equal(r.success, false);
  assert.match(r.texto, /saldría como reel normal/);
});

test('encuentra la pieza aunque la bandeja le ponga la fecha adelante', () => {
  const lista = [{ archivo: '2026-12-29_tiza-pausa.mp4' }, { archivo: 'tiza-pausa-larga.mp4' }];
  assert.equal(buscarEnBandeja('tiza-pausa', lista).archivo, '2026-12-29_tiza-pausa.mp4');
  assert.equal(buscarEnBandeja('tiza-nosotros', lista), null);
});

test('si el video todavía no tiene voz, espera y avisa una sola vez', async () => {
  const { env, d } = armar({ reels: AGENDA, piezas: {} });
  const publicar = publicarFalso();
  const r1 = await vuelta({ env, d, publicar, ahora: bogota(30, 7, 0) });
  assert.equal(r1.avisar, true);
  assert.match(r1.texto, /todavía no está en \/publicar/);
  const r2 = await vuelta({ env, d, publicar, ahora: bogota(30, 7, 15) });
  assert.equal(r2.avisar, false);
  assert.equal(publicar.llamadas.length, 0);
});

test('un día que se pasó no se recupera solo: avisa una vez', async () => {
  const { env, d } = armar({ reels: AGENDA, piezas: { 'tiza-once-noche': {} } });
  const publicar = publicarFalso();
  const r = await vuelta({ env, d, publicar, ahora: bogota(31, 8, 0) });
  assert.equal(publicar.llamadas.length, 0);
  assert.match(r.texto, /No salieron a su hora: tiza-once-noche/);
  const r2 = await vuelta({ env, d, publicar, ahora: bogota(31, 8, 15) });
  assert.doesNotMatch(r2.texto, /No salieron/);
});

test('falla al crear el reel: reintenta; falla al publicar: se frena para no duplicar', async () => {
  const { env, d } = armar({ reels: AGENDA, piezas: { 'tiza-once-noche': {} } });
  const crear = { success: false, resultados: { instagram: { success: false, error: 'Instagram (crear reel de prueba) respondió 500: x' } } };
  const publicarError = { success: false, resultados: { instagram: { success: false, error: 'Instagram (publicar reel) respondió 500: x' } } };
  const publicar = publicarFalso([crear, publicarError]);
  const r1 = await vuelta({ env, d, publicar, ahora: bogota(30, 7, 0) });
  assert.match(r1.texto, /Lo intento otra vez/);
  const r2 = await vuelta({ env, d, publicar, ahora: bogota(30, 7, 15) });
  assert.match(r2.texto, /No lo reintento solo/);
  await vuelta({ env, d, publicar, ahora: bogota(30, 7, 30) });
  assert.equal(publicar.llamadas.length, 2);
});

test('pausa con REELS_PROGRAMADOS_AUTO=0 y simulación sin publicar', async () => {
  const { env, d } = armar({ reels: AGENDA, piezas: { 'tiza-once-noche': {} } });
  const publicar = publicarFalso();
  const pausa = await vuelta({ env: { ...env, REELS_PROGRAMADOS_AUTO: '0' }, d, publicar, ahora: bogota(30, 7, 0) });
  assert.match(pausa.texto, /en pausa/);
  const sim = await vuelta({ env, d, publicar, ahora: bogota(30, 7, 0), simular: true });
  assert.match(sim.texto, /Simulación: ahora saldría "tiza-once-noche.mp4" como reel de prueba \(MANUAL\)/);
  assert.equal(publicar.llamadas.length, 0);
});

test('filas mal escritas no se publican', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'prog-'));
  const plan = path.join(base, 'plan.json');
  fs.writeFileSync(plan, JSON.stringify({ reels: [{ video: '../.env', dia: '2026-12-30', hora: '07:00' }, { video: 'ok', dia: '30 dic', hora: '7' }, AGENDA[0]] }));
  const { reels, malos } = leerPlan(plan);
  assert.equal(reels.length, 1);
  assert.equal(malos.length, 2);
});

test('la agenda que aprobó Johan: 9 reels, 3 por día (la fija toma una hora), y cada video existe con su marca de prueba', () => {
  const raiz = path.join(__dirname, '..', '..');
  const { reels, malos } = leerPlan(path.join(raiz, 'contenido', 'programados', 'plan.json'));
  assert.equal(malos.length, 0);
  assert.equal(reels.filter((r) => !r.fijo).length, 9);
  const efectiva = agendaEfectiva(reels);
  const porDia = {};
  for (const r of efectiva) porDia[r.dia] = (porDia[r.dia] || 0) + 1;
  assert.deepEqual(Object.values(porDia), [3, 3, 3]);
  for (const r of reels) {
    const prueba = fs.readFileSync(path.join(raiz, 'contenido', 'voz', `${r.video}.prueba`), 'utf8').trim();
    assert.equal(prueba, 'MANUAL', r.video);
    assert.ok(!fs.existsSync(path.join(raiz, 'contenido', 'descartados', `${r.video}.mp4`)), `${r.video} no está apartado`);
  }
});

test('el script avisa en Jarvis solo cuando hay algo que contar', async () => {
  const avisos = [];
  await main(['--telegram'], { correr: async () => ({ success: true, texto: 'Salió', avisar: true }), avisar: async (t) => avisos.push(t) });
  await main(['--telegram'], { correr: async () => ({ success: true, texto: 'Nada', avisar: false }), avisar: async (t) => avisos.push(t) });
  await main(['--telegram'], { correr: async () => { throw new Error('se cayó'); }, avisar: async (t) => avisos.push(t) });
  assert.deepEqual(avisos, ['Salió', '⚠️ Los reels programados no pudieron correr: se cayó']);
});

test('agenda efectiva: el día con selección del escogedor usa la selección; un video ya salido no se vuelve a pedir', () => {
  const plan = [...AGENDA, { video: 'tiza-en-visto', dia: '2026-12-31', hora: '07:00' }, { video: 'tiza-pausa', dia: '2026-12-31', hora: '13:00' }];
  const selecciones = { '2026-12-30': [{ video: 'tiza-en-visto', dia: '2026-12-30', hora: '07:00' }, { video: 'MAL nombre', dia: '2026-12-30', hora: '13:00' }] };
  const estado = { '2026-12-30 07:00 tiza-en-visto': { publicado: 'ig1' }, _malosAvisados: true };
  const r = agendaEfectiva(plan, selecciones, estado);
  assert.deepEqual(r.map((x) => `${x.dia} ${x.hora} ${x.video}`), ['2026-12-31 13:00 tiza-pausa', '2026-12-30 07:00 tiza-en-visto']);
  assert.deepEqual(agendaEfectiva(AGENDA), AGENDA, 'sin selección manda el plan');
});

test('con la selección de hoy guardada, sale el escogido y no el del plan', async () => {
  const { env, d, base } = armar({ reels: AGENDA, piezas: { 'tiza-once-noche': {}, 'tiza-en-visto': {} } });
  const dir = path.join(base, 'data', 'seleccion');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '2026-12-30.json'), JSON.stringify({ reels: [{ video: 'tiza-en-visto', hora: '07:00' }] }));
  const publicar = publicarFalso();
  const r = await vuelta({ env: { ...env, PROGRAMADOS_SELECCION_DIR: dir }, d, publicar, ahora: bogota(30, 7, 0) });
  assert.deepEqual(publicar.llamadas, [{ archivo: 'tiza-en-visto.mp4', redes: ['instagram'] }]);
  assert.match(r.texto, /tiza-en-visto.*Era el último de hoy/);
});

test('REELS_PRUEBA_GRADUACION se le pasa al publicador; sin la variable va vacía (vale el .prueba)', async () => {
  const pedidos = [];
  const publicar = async (archivo, redes, opts) => { pedidos.push(opts.prueba); return { success: true, resultados: { instagram: { success: true, data: { id: 'ig' } } } }; };
  const a = armar({ reels: AGENDA, piezas: { 'tiza-once-noche': {} } });
  await vuelta({ env: { ...a.env, REELS_PRUEBA_GRADUACION: 'SS_PERFORMANCE' }, d: a.d, publicar, ahora: bogota(30, 7, 0) });
  const b = armar({ reels: AGENDA, piezas: { 'tiza-once-noche': {} } });
  await vuelta({ env: b.env, d: b.d, publicar, ahora: bogota(30, 7, 0) });
  assert.deepEqual(pedidos, ['SS_PERFORMANCE', undefined]);
});

test('fila fija: sale aunque el día tenga selección y toma la hora del que tocaba (el día sigue con 3)', async () => {
  const plan = [...AGENDA, { video: 'ano-nuevo-31', dia: '2026-12-30', hora: '19:00', fijo: true }];
  const selecciones = { '2026-12-30': [{ video: 'tiza-a', dia: '2026-12-30', hora: '09:00' }, { video: 'tiza-b', dia: '2026-12-30', hora: '19:00' }] };
  const r = agendaEfectiva(plan, selecciones, {});
  assert.deepEqual(r.map((x) => `${x.hora} ${x.video}`), ['09:00 tiza-a', '19:00 ano-nuevo-31']);
  const yaSalio = agendaEfectiva(plan, selecciones, { '2026-12-30 19:00 tiza-b': { publicado: 'ig1' } });
  assert.ok(yaSalio.some((x) => x.video === 'tiza-b'), 'lo ya publicado no se borra');
  const { env, d, base } = armar({ reels: plan, piezas: { 'ano-nuevo-31': {}, 'tiza-b': {} } });
  const dir = path.join(base, 'data', 'seleccion');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, '2026-12-30.json'), JSON.stringify({ reels: [{ video: 'tiza-b', hora: '19:00' }] }));
  const publicar = publicarFalso();
  await vuelta({ env: { ...env, PROGRAMADOS_SELECCION_DIR: dir }, d, publicar, ahora: bogota(30, 19, 0) });
  assert.deepEqual(publicar.llamadas, [{ archivo: 'ano-nuevo-31.mp4', redes: ['instagram'] }]);
  await vuelta({ env: { ...env, PROGRAMADOS_SELECCION_DIR: dir }, d, publicar, ahora: bogota(30, 19, 15) });
  assert.equal(publicar.llamadas.length, 1, 'el reemplazado no sale después');
});
