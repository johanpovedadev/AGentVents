const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const s = require('../../services/publisher/selectorReels');
const queue = require('../../services/publisher/queue');
const { main } = require('../../scripts/selectorReels');

// Bogotá es UTC-5: las 6:40 a. m. de allá son las 11:40 UTC.
const manana = (dia = 30) => () => new Date(Date.UTC(2026, 11, dia, 11, 40));

const GUION = (frases, fin = 21) => JSON.stringify(frases.map((voz, i) => ({ inicio: i * 3, fin: i === frases.length - 1 ? fin : i * 3 + 2.8, voz })));
const CIERRE = 'Síguenos para aprender más y comenta CITAS.';

/** Arma una bandeja y una carpeta de contenido falsas. `bandeja`: listos; `voz`: esperando voz. */
function armar({ bandeja = {}, voz = {}, estado = null, ya = [], hechos = null, publicados = [] } = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sel-'));
  const d = queue.dirs(path.join(base, 'publicar'));
  queue.ensure(d);
  const contenido = path.join(base, 'contenido');
  fs.mkdirSync(path.join(contenido, 'voz'), { recursive: true });
  for (const [nombre, p] of Object.entries(bandeja)) {
    fs.writeFileSync(path.join(d.pending, `${nombre}.mp4`), 'video');
    fs.writeFileSync(path.join(d.pending, `${nombre}.txt`), p.txt || `${p.gancho}\nTruco del día. ${CIERRE}`);
    if (p.gancho) fs.writeFileSync(path.join(d.pending, `${nombre}.gancho`), p.gancho);
    if (p.prueba !== null) fs.writeFileSync(path.join(d.pending, `${nombre}.prueba`), p.prueba || 'MANUAL');
    if (p.lote) fs.writeFileSync(path.join(d.pending, `${nombre}.lote`), JSON.stringify({ experimento: 1, estilo: 'a' }));
    if (p.job) fs.writeFileSync(path.join(d.pending, `${nombre}.job`), '7');
    if (p.hecho) fs.writeFileSync(path.join(d.pending, `${nombre}.hecho`), JSON.stringify(p.hecho));
    if (p.guion) fs.writeFileSync(path.join(contenido, 'voz', `${nombre.replace(/^\d{4}-\d{2}-\d{2}_/, '')}.voz.json`), p.guion);
  }
  for (const [nombre, p] of Object.entries(voz)) {
    fs.writeFileSync(path.join(contenido, 'voz', `${nombre}.mp4`), 'video');
    fs.writeFileSync(path.join(contenido, 'voz', `${nombre}.txt`), p.txt || `${p.gancho}\n${CIERRE}`);
    if (p.gancho) fs.writeFileSync(path.join(contenido, 'voz', `${nombre}.gancho`), p.gancho);
    if (p.prueba !== null) fs.writeFileSync(path.join(contenido, 'voz', `${nombre}.prueba`), p.prueba || 'MANUAL');
    if (p.guion) fs.writeFileSync(path.join(contenido, 'voz', `${nombre}.voz.json`), p.guion);
  }
  for (const nombre of publicados) fs.writeFileSync(path.join(d.done, `${nombre}.mp4`), 'video');
  const env = {
    PROGRAMADOS_ESTADO: path.join(base, 'data', 'estado.json'),
    PROGRAMADOS_SELECCION_DIR: path.join(base, 'data', 'seleccion'),
    PROGRAMADOS_YA_PUBLICADOS: path.join(base, 'ya.json'),
    SELECTOR_CONTENIDO_DIR: contenido,
    VOZ_HECHOS_FILE: path.join(base, 'data', 'hechos.json'),
    PROGRAMADOS_PLAN: path.join(base, 'sin-plan.json')
  };
  fs.writeFileSync(env.PROGRAMADOS_YA_PUBLICADOS, JSON.stringify({ videos: ya }));
  if (estado) {
    fs.mkdirSync(path.dirname(env.PROGRAMADOS_ESTADO), { recursive: true });
    fs.writeFileSync(env.PROGRAMADOS_ESTADO, JSON.stringify(estado));
  }
  if (hechos) fs.writeFileSync(env.VOZ_HECHOS_FILE, JSON.stringify(hechos));
  return { base, d, env, contenido };
}

const sinMetricas = async () => ({ views: null });
const licencia = async () => ({ success: true });
const dbCon = (virales = [], ganchos = []) => ({ query: async (sql) => (sql.includes('viral_video') ? virales : ganchos) });

const BUENO = (gancho) => ({ gancho, guion: GUION([gancho, 'Truco: pon tu horario.', 'Perfil, toca Horario.', 'Ella sabe cuándo respondes.', 'Y tú duermes.', CIERRE]) });

test('nombres: fecha adelante, formato y familia del gancho', () => {
  assert.equal(s.stemDe('2026-12-30_tiza-pausa.mp4'), 'tiza-pausa');
  assert.equal(s.formatoDe('tiza-pausa'), 'tiza');
  assert.equal(s.formatoDe('lion3d-en-visto'), 'lion3d');
  assert.equal(s.formatoDe('lion-9-47'), 'lion');
  assert.equal(s.formatoDe('reel-meta-lion'), 'lion');
  assert.equal(s.formatoDe('miedos-bots'), 'otro');
  assert.equal(s.formatoDe('serie-ia-citas-1'), 'serie');
  assert.equal(s.formatoDe('lion-jugamos-parte-2'), 'serie');
  assert.equal(s.formatoDe('dentro-whatsapp-11pm'), 'dentro');
  assert.equal(s.formatoDe('bucle-agente'), 'bucle');
  assert.equal(s.familiaDe('serie-en-visto'), s.familiaDe('tiza-en-visto'));
  assert.equal(s.familiaDe('tiza-en-visto'), s.familiaDe('lion3d-en-visto'));
  assert.equal(s.modoDe({}), 'avisar');
  assert.equal(s.modoDe({ SELECTOR_REELS: ' APLICAR ' }), 'aplicar');
  assert.equal(s.modoDe({ SELECTOR_REELS: 'raro' }), 'avisar');
});

test('palabras clave: sin tildes, sin relleno, por raíz', () => {
  const p = s.palabrasClave('¿Cuántas citas pierdes por no contestar? #pilates @alguien 2026');
  assert.ok(p.has('cuant'));
  assert.ok(p.has('pierd'));
  assert.ok(p.has('conte'));
  assert.ok(!p.has('citas') && !p.has('pilat') && !p.has('2026'));
});

test('candidatos: los listos de la bandeja y los que esperan voz; nunca salón, video del día, sin .prueba ni ya salidos', () => {
  const { d, contenido } = armar({
    bandeja: {
      '2026-12-30_tiza-pausa': { gancho: 'Pausa. No contestes todavía' },
      'salon-a': { gancho: 'Lote', lote: true },
      'video-del-dia': { gancho: 'Del día', job: true },
      'sin-prueba': { gancho: 'Normal', prueba: null },
      'tiza-vieja': { gancho: 'Ya salió' },
      'tiza-medio': { gancho: 'Ya en Instagram', hecho: { instagram: 'ig5' } }
    },
    voz: {
      'tiza-plantada': { gancho: '¿Otra vez plantada?' },
      'tiza-pausa': { gancho: 'repetido' },
      'tiza-con-voz': { gancho: 'Ya tiene voz' },
      'mal-prueba': { gancho: 'x', prueba: 'NADA' }
    }
  });
  const lista = s.candidatos({ d, contenido, publicados: new Set(['tiza-vieja']), vozHechos: { 'tiza-con-voz.mp4': {} } });
  assert.deepEqual(lista.map((c) => [c.video, c.listo]), [['tiza-pausa', true], ['tiza-plantada', false]]);
  assert.equal(lista[0].gancho, 'Pausa. No contestes todavía');
});

test('candidatos: sin fila de voz y sin .gancho toma la primera línea del texto', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sel-'));
  const d = queue.dirs(path.join(base, 'publicar'));
  queue.ensure(d);
  fs.writeFileSync(path.join(d.pending, 'tiza-x.mp4'), 'v');
  fs.writeFileSync(path.join(d.pending, 'tiza-x.txt'), 'Primera línea\nresto');
  fs.writeFileSync(path.join(d.pending, 'tiza-x.prueba'), 'MANUAL');
  const lista = s.candidatos({ d, contenido: path.join(base, 'no-existe') });
  assert.equal(lista[0].gancho, 'Primera línea');
});

test('ya salidos: la agenda, la carpeta de publicados y la lista a mano', () => {
  const { d, env } = armar({ ya: ['tiza-llego-tarde'], publicados: ['2026-12-29_lion-9-47'] });
  const set = s.publicadosConocidos({ estado: { '2026-12-30 07:00 tiza-pausa': { publicado: 'ig1' }, '2026-12-30 13:00 tiza-x': { intentos: 1 }, _malosAvisados: true }, d, archivoYa: env.PROGRAMADOS_YA_PUBLICADOS });
  assert.deepEqual([...set].sort(), ['lion-9-47', 'tiza-llego-tarde', 'tiza-pausa']);
  fs.writeFileSync(env.PROGRAMADOS_YA_PUBLICADOS, '{dañado');
  const sinLista = s.publicadosConocidos({ estado: {}, d: { done: '/no/existe' }, archivoYa: env.PROGRAMADOS_YA_PUBLICADOS });
  assert.equal(sinLista.size, 0);
});

test('guion: texto y duración del .voz.json; null si no está o está dañado', () => {
  const { contenido } = armar({ voz: { 'tiza-a': { gancho: 'a', guion: GUION(['Hola.', CIERRE], 20.5) }, 'tiza-b': { gancho: 'b', guion: '[mal' } } });
  assert.deepEqual(s.leerGuion('tiza-a', { contenido }), { texto: `Hola. ${CIERRE}`, duracionS: 20.5 });
  assert.equal(s.leerGuion('tiza-b', { contenido }), null);
  assert.equal(s.leerGuion('no-hay', { contenido }), null);
});

test('tendencia: mediana del score por tipo de gancho y peso de las palabras de los virales fuertes', () => {
  const t = s.senalTendencia([
    { texto: '¿Te dejaron en visto?', score: 4, caption: '¿Te dejaron en visto?' },
    { texto: '¿Cuántas citas pierdes?', score: 2 },
    { texto: '3 errores al agendar', score: 1 },
    { texto: null, score: 9 },
    { texto: 'sin score', score: null }
  ], [{ tipo: 'error_comun', score: 1.2 }, { tipo: null, score: 3 }]);
  assert.equal(t.tipos.pregunta.mediana, 3);
  assert.equal(t.tipos.pregunta.videos, 2);
  assert.equal(t.mejorTipo.tipo, 'pregunta');
  assert.ok(t.palabras.get('visto') >= 4);
  assert.equal(t.total, 6);
  assert.equal(s.senalTendencia([], []).mejorTipo, null);
});

test('vistas por formato: la semilla del kit más los reels propios medidos', () => {
  const f = s.vistasPorFormato([{ video: 'tiza-pausa', views: 100 }, { video: 'lion3d-en-visto', views: 50 }, { video: 'x', views: null }, null]);
  assert.equal(f.tiza.mediana, 240);
  assert.equal(f.tiza.reels, 2);
  assert.equal(f.lion3d.mediana, 50);
  assert.ok(f.lion.mediana > 0);
});

test('puntaje: el kit descalifica, la tendencia y el formato suben, y sin señal los pesos se reparten', () => {
  const lista = [
    { video: 'tiza-visto', listo: true, gancho: '¿Cuántos dejaste en visto?', post: CIERRE },
    { video: 'lion3d-pausa', listo: true, gancho: 'Pausa. No contestes todavía', post: CIERRE },
    { video: 'navidad-24', listo: true, gancho: 'Mientras tú cenas el 24', post: CIERRE }
  ];
  const guiones = { 'tiza-visto': { texto: `Visto. ${CIERRE}`, duracionS: 20 }, 'lion3d-pausa': { texto: `Pausa. ${CIERRE}`, duracionS: 20 } };
  const senal = s.senalTendencia([{ texto: '¿Te dejaron en visto?', score: 4 }, { texto: '¿Cuántas pierdes?', score: 3 }]);
  const r = s.puntuar(lista, { senal, formatos: s.vistasPorFormato(), guiones });
  assert.equal(r[0].video, 'tiza-visto');
  assert.match(r[0].porque.join(' '), /pregunta directa/);
  assert.match(r[0].porque.join(' '), /formato tiza/);
  assert.equal(r[1].partes.formato, 0.5, 'el 3D sin números queda en la mitad');
  assert.equal(r[2].video, 'navidad-24');
  assert.match(r[2].fuera, /fecha especial/);
  const sinSenal = s.puntuar(lista.slice(0, 1), { guiones });
  assert.deepEqual(Object.keys(sinSenal[0].partes), ['kit']);
  assert.equal(sinSenal[0].total, sinSenal[0].kit.puntaje);
});

test('los 3 del día: listos primero, nunca dos del mismo gancho, el mejor a las 9 a. m.', () => {
  const c = (video, total, listo = true, fuera = null) => ({ video, total, listo, fuera, porque: [] });
  const r = s.escogerDelDia([c('tiza-en-visto', 90), c('lion3d-en-visto', 88), c('tiza-pausa', 70), c('tiza-mala', 99, true, 'veto'), c('tiza-espera', 95, false), c('tiza-otra', 60)]);
  assert.deepEqual(r.map((x) => [x.video, x.hora]), [['tiza-en-visto', '09:00'], ['tiza-pausa', '13:00'], ['tiza-espera', '19:00']]);
});

test('texto: horas en 12 h, avisos de pocos, sin virales y modo avisar', () => {
  const t = s.textoSeleccion({ dia: '2026-12-30', modo: 'avisar', escogidos: [{ video: 'tiza-a', gancho: 'A', total: 80, porque: [], hora: '13:30', listo: true }], senal: { total: 0, mejorTipo: null }, puntuados: [], avisos: ['⚠️ x'] });
  assert.match(t, /1:30 p\. m\. «A» \(tiza-a\), 80\/100\./);
  assert.match(t, /Solo encontré 1/);
  assert.match(t, /No había virales nuevos/);
  assert.match(t, /la agenda no cambió/);
  const vacio = s.textoSeleccion({ dia: '2026-12-30', modo: 'aplicar', escogidos: [], senal: { total: 3, mejorTipo: null }, puntuados: [], respaldoDias: 14 });
  assert.match(vacio, /No hay reels listos/);
  assert.doesNotMatch(vacio, /No había virales/);
  const conTipo = s.textoSeleccion({ dia: 'd', modo: 'aplicar', escogidos: [{ video: 'v', gancho: 'g', total: 1, porque: ['x'], hora: '00:00', listo: true }], senal: { total: 3, mejorTipo: { tipo: 'pregunta', mediana: 3.25, videos: 3 } }, puntuados: [], respaldoDias: 14 });
  assert.match(conTipo, /12 a\. m\./);
  assert.match(conTipo, /últimos 14 días.*pregunta directa, 3,3×/);
});

test('apagado no hace nada', async () => {
  const r = await s.seleccionar({ env: { SELECTOR_REELS: 'apagado' } });
  assert.equal(r.avisar, false);
  assert.match(r.texto, /apagado/);
});

test('avisar (por defecto): recomienda con los virales de la base y NO toca la agenda', async () => {
  const { d, env } = armar({
    bandeja: { 'tiza-en-visto': BUENO('¿Cuántos dejaste en visto?'), 'lion3d-en-visto': BUENO('¿Cuántos dejaste en visto?'), 'tiza-pausa': BUENO('Pausa. No contestes todavía'), 'tiza-once-noche': BUENO('Tu WhatsApp a las 11 de la noche') }
  });
  const consultas = [];
  const db = { query: async (sql, p) => { if (sql.includes('viral_video')) consultas.push(p[1]); return sql.includes('viral_video') ? [{ caption: '¿Te dejaron en visto? Haz esto', score: 4, views: 10 }, { caption: '¿Cuántas pierdes?', score: 3 }, { caption: 'POV: 11 pm', score: 1 }, { caption: 'a', score: 2 }, { caption: 'b', score: 2 }] : []; } };
  const r = await s.seleccionar({ env, d, tenantId: '1', db, requireProduct: licencia, metricasReel: sinMetricas, ahora: manana() });
  assert.equal(r.escogidos.length, 3);
  assert.equal(r.escogidos[0].video, 'tiza-en-visto');
  assert.ok(!r.escogidos.some((x) => x.video === 'lion3d-en-visto'), 'mismo gancho no sale el mismo día');
  assert.match(r.texto, /Lo que pega: ganchos de pregunta directa/);
  assert.match(r.texto, /la agenda no cambió/);
  assert.equal(r.archivo, null);
  assert.equal(fs.existsSync(env.PROGRAMADOS_SELECCION_DIR), false);
  assert.equal(consultas.length, 1, 'con 5 virales recientes no amplía a 14 días');
});

test('aplicar: guarda la selección de hoy, no la rehace sola y --rehacer la vuelve a escoger', async () => {
  const { d, env } = armar({ bandeja: { 'tiza-a': BUENO('¿Te cancelaron hoy?'), 'tiza-b': BUENO('¿Otra vez plantada?') } });
  const e = { ...env, SELECTOR_REELS: 'aplicar' };
  const r = await s.seleccionar({ env: e, d, tenantId: '1', db: dbCon(), requireProduct: licencia, metricasReel: sinMetricas, ahora: manana() });
  const guardado = JSON.parse(fs.readFileSync(r.archivo, 'utf8'));
  assert.equal(guardado.dia, '2026-12-30');
  assert.deepEqual(guardado.reels.map((x) => x.hora), ['09:00', '13:00']);
  assert.match(r.texto, /Solo encontré 2/);
  assert.match(r.texto, /No había virales nuevos/, 'base vacía en 3 y 14 días');
  const otra = await s.seleccionar({ env: e, d, ahora: manana() });
  assert.match(otra.texto, /Ya escogí los reels de hoy/);
  assert.equal(otra.avisar, false);
  const re = await s.seleccionar({ env: e, d, rehacer: true, metricasReel: sinMetricas, ahora: manana() });
  assert.match(re.texto, /Sin base o sin SOCIAL_TENANT_ID/);
  const sim = await s.seleccionar({ env: e, d, rehacer: true, simular: true, metricasReel: sinMetricas, ahora: manana(31) });
  assert.equal(sim.archivo, null);
  assert.equal(fs.existsSync(path.join(env.PROGRAMADOS_SELECCION_DIR, '2026-12-31.json')), false);
});

test('si la licencia o la base fallan, escoge igual con el kit y lo avisa', async () => {
  const { d, env } = armar({ bandeja: { 'tiza-a': BUENO('¿Te cancelaron hoy?') } });
  const sinLic = await s.seleccionar({ env, d, tenantId: '1', db: dbCon(), requireProduct: async () => ({ success: false, error: 'sin licencia' }), metricasReel: sinMetricas, ahora: manana() });
  assert.match(sinLic.texto, /No pude leer los virales \(sin licencia\)/);
  assert.equal(sinLic.escogidos.length, 1);
  const rota = await s.seleccionar({ env, d, tenantId: '1', db: { query: async () => { throw new Error('se cayó Neon'); } }, requireProduct: licencia, metricasReel: sinMetricas, ahora: manana() });
  assert.match(rota.texto, /No pude leer los virales: se cayó Neon/);
  const sinMedir = await s.seleccionar({ env, d, metricasReel: async () => { throw new Error('Meta no responde'); }, ahora: manana() });
  assert.equal(sinMedir.escogidos.length, 1);
});

test('mide tus reels de la agenda de hace más de 24 h y los suma a su formato', async () => {
  const estado = {
    '2026-12-28 07:00 tiza-vieja': { publicado: 'ig1' },
    '2026-12-30 07:00 tiza-hoy': { publicado: 'ig2' },
    '2026-12-28 13:00 lion3d-x': { publicado: 'ok' },
    '2026-12-28 19:00 lion3d-y': { intentos: 1 },
    'mal 25:99 x': { publicado: 'ig9' },
    _malosAvisados: true
  };
  const pedidos = [];
  const medidos = await s.medirPropios({ estado, ahora: manana()(), env: {}, metricasReel: async (id) => { pedidos.push(id); return { views: 500 }; } });
  assert.deepEqual(pedidos, ['ig1']);
  assert.deepEqual(medidos, [{ video: 'tiza-vieja', views: 500 }]);
  const { d, env } = armar({ estado, bandeja: { 'lion3d-z': BUENO('¿Te cancelaron hoy?') } });
  const r = await s.seleccionar({ env, d, metricasReel: async () => ({ views: 1000 }), ahora: manana() });
  assert.equal(r.escogidos[0].video, 'lion3d-z');
  const sinVistas = await s.medirPropios({ estado, ahora: manana()(), env: {}, metricasReel: sinMetricas });
  assert.deepEqual(sinVistas, []);
});

test('selecciones guardadas: una por día; las dañadas o con otro nombre no cuentan', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'selg-'));
  fs.writeFileSync(path.join(dir, '2026-12-30.json'), JSON.stringify({ reels: [{ video: 'tiza-a', hora: '07:00' }] }));
  fs.writeFileSync(path.join(dir, '2026-12-31.json'), '{mal');
  fs.writeFileSync(path.join(dir, 'notas.txt'), 'x');
  fs.writeFileSync(path.join(dir, '2027-01-01.json'), JSON.stringify({}));
  assert.deepEqual(s.leerSelecciones(dir), { '2026-12-30': [{ video: 'tiza-a', dia: '2026-12-30', hora: '07:00' }], '2027-01-01': [] });
  assert.deepEqual(s.leerSelecciones(path.join(dir, 'no-existe')), {});
});

test('leerTendencia amplía a 14 días cuando hay pocos virales recientes', async () => {
  const dias = [];
  const db = { query: async (sql, p) => { if (sql.includes('viral_video')) { dias.push(p[1]); return [{ caption: '¿x?', score: 2 }]; } return [{ tipo: 'pregunta', score: 3, texto: '¿y?', validado: true }]; } };
  const t = await s.leerTendencia({ db, tenantId: '1', ahora: manana()(), requireProduct: licencia });
  assert.equal(dias.length, 2);
  assert.equal(t.respaldoDias, 14);
  assert.equal(t.virales[0].texto, '¿x?');
  assert.equal(t.validados[0].tipo, 'pregunta');
});

test('script: manda a Jarvis solo con --telegram y avisa si se cae', async () => {
  const enviados = [];
  const avisar = async (t) => enviados.push(t);
  const ok = await main(['--telegram', '--simular'], { env: {}, db: null, avisar, seleccionar: async (o) => ({ success: true, texto: `simular=${o.simular}`, avisar: true }) });
  assert.equal(ok.texto, 'simular=true');
  await main([], { env: {}, db: null, avisar, seleccionar: async () => ({ success: true, texto: 'x', avisar: true }) });
  const caido = await main(['--telegram', '--rehacer', '--tenant', '2'], { env: {}, db: null, avisar, seleccionar: async (o) => { assert.equal(o.tenantId, '2'); assert.equal(o.rehacer, true); throw new Error('boom'); } });
  assert.equal(caido.success, false);
  assert.deepEqual(enviados, ['simular=true', '⚠️ El escogedor de reels no pudo correr: boom']);
  const sinDb = await main([], { env: { SOCIAL_TENANT_ID: '1' }, avisar, seleccionar: async (o) => ({ success: true, texto: String(o.db), avisar: false }) });
  assert.equal(sinDb.texto, 'null', 'sin DATABASE_URL no abre la base');
});

test('el escogedor respeta las filas fijas del plan: deja su hora y no escoge ese video ni su familia', async () => {
  const { d, env, base } = armar({ bandeja: { 'ano-nuevo-31': BUENO('¿Te escriben el 31 para pedir cita?'), 'tiza-a': BUENO('¿Te cancelaron hoy?'), 'tiza-b': BUENO('¿Otra vez plantada?'), 'tiza-c': BUENO('Tu WhatsApp a las 11 de la noche') } });
  const plan = path.join(base, 'plan.json');
  fs.writeFileSync(plan, JSON.stringify({ reels: [{ video: 'ano-nuevo-31', dia: '2026-12-30', hora: '19:00', fijo: true }, { video: 'tiza-a', dia: '2026-12-30', hora: '09:00' }] }));
  const r = await s.seleccionar({ env: { ...env, PROGRAMADOS_PLAN: plan, SELECTOR_REELS: 'aplicar' }, d, metricasReel: sinMetricas, ahora: manana() });
  assert.deepEqual(r.escogidos.map((x) => x.hora), ['09:00', '13:00']);
  assert.ok(!r.escogidos.some((x) => x.video === 'ano-nuevo-31'));
  assert.match(r.texto, /Fijo por pedido tuyo: ano-nuevo-31 a las 7 p\. m\./);
  assert.doesNotMatch(r.texto, /Solo encontré/);
  assert.deepEqual(s.fijosDelDia(plan, '2026-12-31'), []);
  fs.writeFileSync(plan, '{mal');
  assert.deepEqual(s.fijosDelDia(plan, '2026-12-30'), []);
});
