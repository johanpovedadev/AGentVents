const test = require('node:test');
const assert = require('node:assert/strict');
const { armarInforme, cargarDesdeBase, cargarDelServidor, guardarInforme, titularDe, QUE_CAMBIAR, NOMBRE_ETAPA } = require('../../services/social/informeKaizen');
const { createFakeDb } = require('./fakeDb');
const { main } = require('../../scripts/informeKaizen');

const AHORA = Date.parse('2026-12-30T17:00:00Z');
const REELS = [
  { titular: 'Llegó 30', views: 400, durationS: 20, avgWatchS: 7, saves: 3 },
  { titular: 'Pintabas', views: 230 },
  { titular: 'Vivía', views: 150 },
  { titular: 'vivía', views: 50 },
  { titular: 'Configura', views: 1, primerCuadroQuieto: true },
  { titular: 'Configura', views: 0, primerCuadroQuieto: true }
];

test('armarInforme: el mejor, el ruido, los comentarios esperados, lo que no sirvió y lo que aplicamos (ADR-071)', () => {
  const dia = {};
  for (let h = 0; h < 24; h += 1) dia[h] = h === 14 || h === 15 ? 50 : 10;
  const r = armarInforme({
    reels: REELS,
    virales: [{ autor: '@divinestudiop1', plataforma: 'tiktok', views: 3300000, explicacion: { gancho: 'Llegó tarde', formato: 'pelea', comoAdaptarlo: 'cerrar con ¿tú qué harías?' } }, { views: null }],
    experimentos: [{ id: 'E1', tecnica: 'Una por día', estado: 'pendiente', probabilidad: 0.7 }],
    audiencia: { enLinea: [dia], seguidores: { nuevos: 2, perdidos: 5, dias: 28 } },
    ahora: AHORA
  });
  const t = r.texto;
  assert.match(t, /Informe Kaizen de reels, 2026-12-30/);
  assert.match(t, /El mejor: "Llegó 30" con 400 vistas\. Dónde se cae: no lo ven hasta el final \(en promedio vieron 35 %/);
  assert.match(t, /no le ganó de verdad a "Pintabas" \(230 vistas\)/);
  assert.match(t, /3 veces/);
  assert.match(t, /Sin comentarios es lo esperado.*70 %/);
  assert.match(t, new RegExp(`Qué aplicamos en el próximo: ${QUE_CAMBIAR.historia.slice(0, 20)}`));
  assert.match(t, /No sirvieron \(2\)/);
  assert.match(t, /Repetidos: "Vivía" ×2, "Configura" ×2/);
  assert.match(t, /Hoy encontré 2 virales/);
  assert.match(t, /@divinestudiop1 \(tiktok, 3\.300\.000 vistas\): engancha con "Llegó tarde" en formato pelea/);
  assert.match(t, /sin autor \(red, sin dato de vistas\): sin explicación guardada\. Para nosotros: pendiente de adaptar/);
  assert.match(t, /E1 Una por día: pendiente \(le doy 70 %\)/);
  assert.match(t, /Mejor hora .*: 5 p\. m\. a 7 p\. m\. .*Confianza: alta/, 'hora 14 del Pacífico = 5 p. m. en Bogotá');
  assert.match(t, /llegaron 2 y se fueron 5; perdiste 3/);
  assert.equal(r.lote.mejor.titular, 'Llegó 30');
  for (const etapa of Object.keys(NOMBRE_ETAPA)) assert.ok(QUE_CAMBIAR[etapa], etapa);
});

test('armarInforme: sin datos no inventa nada; con comentarios no dice que eran esperados; hora en UTC si se pide', () => {
  const vacio = armarInforme({ ahora: AHORA });
  assert.match(vacio.texto, /Reels de prueba medidos: 0\./);
  assert.match(vacio.texto, /no se encontró ninguno/);
  assert.match(vacio.texto, /Mejor hora: no se leyó/);
  assert.match(vacio.texto, /Seguidores: sin datos/);
  const conComentarios = armarInforme({ reels: [{ titular: 'A', views: 300, comments: 2 }, { titular: 'B', views: 10, publishedAt: '2026-12-30T16:00:00Z' }], ahora: AHORA });
  assert.doesNotMatch(conComentarios.texto, /Sin comentarios/);
  assert.doesNotMatch(conComentarios.texto, /no le ganó/);
  assert.match(conComentarios.texto, /medidos: 1 \(y 1 muy nuevos o sin datos\)/);
  const dia = { 2: 90, 3: 90 };
  const utc = armarInforme({ audiencia: { enLinea: [dia] }, ahora: AHORA, zonaFuenteH: 0 });
  assert.match(utc.texto, /9 p\. m\. a 11 p\. m\./);
});

test('cargarDesdeBase: reels del tenant con su última foto y virales del último día', async () => {
  const db = createFakeDb([
    [/FROM social\.video_job/, [{ titular: 'T', ig_media_id: '9', publicado_at: '2026-12-29T12:00:00Z', duracion_s: '20.5', views: '150', likes: '4', comments: null, shares: '1', saves: '0', reach: '140', avg_watch_s: '7.2', skip_rate: '0.7' }]],
    [/FROM social\.viral_video/, [{ author_handle: 'x', platform: 'youtube', views: '9000', explicacion: null }]]
  ]);
  const r = await cargarDesdeBase(db, 1, { dias: 3, ahora: AHORA });
  assert.deepEqual(r.reels[0], { titular: 'T', mediaId: '9', publishedAt: '2026-12-29T12:00:00Z', durationS: 20.5, views: 150, likes: 4, comments: null, shares: 1, saves: 0, reach: 140, avgWatchS: 7.2, skipRate: 0.7 });
  assert.deepEqual(r.virales[0], { autor: 'x', plataforma: 'youtube', views: 9000, explicacion: null });
  assert.equal(db.calls[0].params[0], 1, 'filtra por tenant');
  assert.equal(db.calls[0].params[1], '2026-12-27T17:00:00.000Z');
  assert.match(db.calls[1].sql, /WHERE tenant_id = \$1/);
  assert.deepEqual(await cargarDesdeBase(createFakeDb(), 1), { reels: [], virales: [] });
});

function memFs(archivos) {
  return { archivos, readFileSync: (p) => { if (!(p in archivos)) throw new Error(`no existe ${p}`); return archivos[p]; }, writeFileSync: (p, t) => { archivos[p] = t; } };
}

test('script kaizen: capturas, base, anotar, guardar y Telegram (sin publicar nada)', async () => {
  const reg = JSON.stringify({ experimentos: [{ id: 'E1', tecnica: 'T', hipotesis: 'H', metrica: 'vistas', estado: 'pendiente', control: [], prueba: [] }] });
  const fs = memFs({ '/reg.json': reg, '/cap.json': JSON.stringify({ reels: REELS, virales: [], audiencia: null }) });
  const deps = { fs, archivoRegistro: '/reg.json', env: {}, ahora: AHORA };
  const cap = await main(['--capturas', '/cap.json'], deps);
  assert.equal(cap.success, true);
  assert.match(cap.texto, /El mejor: "Llegó 30"/);
  const sinCampos = memFs({ '/reg.json': reg, '/c.json': '{}' });
  assert.match((await main(['--capturas', '/c.json'], { ...deps, fs: sinCampos })).texto, /medidos: 0/);

  let avisado = null;
  const servidor = async () => ({ reels: [{ titular: 'X', views: 120 }], normales: [] });
  const conTelegram = await main(['--telegram', '--guardar'], { ...deps, db: null, cargarDelServidor: servidor, guardarInforme: () => {}, env: { IG_HORA_EN_LINEA_ZONA: '0' }, fetchAudiencia: async () => ({ enLinea: [{ 2: 50, 3: 50 }], seguidores: null }), avisar: async (t) => { avisado = t; } });
  assert.match(conTelegram.texto, /9 p\. m\. a 11 p\. m\./);
  assert.equal(avisado, conTelegram.texto);
  assert.match(fs.archivos['/reg.json'], /"E1"/);
  const audienciaFalla = await main([], { ...deps, db: null, cargarDelServidor: servidor, env: { IG_HORA_EN_LINEA_ZONA: 'x' }, fetchAudiencia: async () => { throw new Error('sin llaves'); } });
  assert.match(audienciaFalla.texto, /Mejor hora: no se leyó/);

  const an = await main(['--anotar', 'E1', '--lado', 'prueba', '--reel', 'tiza-en-visto', '--valor', '130'], deps);
  assert.equal(an.texto, 'Anotado en E1.');
  assert.match(fs.archivos['/reg.json'], /"tiza-en-visto"/);
  await main(['--anotar', 'E1', '--lado', 'control', '--reel', '--valor', '5'], deps);
  assert.match(fs.archivos['/reg.json'], /"reel": null/);
});

test('script kaizen sin capturas: mide en el servidor, guarda el informe y avisa los reels que no pudo medir (ADR-072)', async () => {
  const reg = JSON.stringify({ experimentos: [] });
  const fs = memFs({ '/reg.json': reg });
  let guardado = null;
  const deps = {
    fs, archivoRegistro: '/reg.json', env: {}, ahora: AHORA, db: null,
    cargarDelServidor: async () => ({ reels: [{ titular: 'tiza-a', video: 'tiza-a', views: 200, publicadoEn: '2026-12-27T14:00:00Z' }], normales: [{ titular: 'Viaje', views: 900, reach: 700 }], errores: ['tiza-b'] }),
    fetchAudiencia: async () => ({ enLinea: null, seguidores: { nuevos: 7, perdidos: 21, dias: 14 } }),
    guardarInforme: (t) => { guardado = t; }
  };
  const r = await main(['--guardar'], deps);
  assert.match(r.texto, /Formatos \(reels de prueba con 2 días o más\)/);
  assert.match(r.texto, /Publicaciones normales .*: \n?|Publicaciones normales/);
  assert.match(r.texto, /1\. "Viaje": 900 vistas \(700 personas\)/);
  assert.match(r.texto, /llegaron 7 y se fueron 21/);
  assert.match(r.texto, /No pude medir 1 reel\(s\): tiza-b/);
  assert.equal(guardado, r.texto);
  const db = createFakeDb([[/FROM social\.viral_video/, [{ author_handle: 'v', platform: 'youtube', views: '5000', explicacion: null }]]]);
  const conBase = await main(['--tenant', '1'], { ...deps, db, cargarDelServidor: async () => ({ reels: [], normales: [] }) });
  assert.match(conBase.texto, /@v \(youtube, 5\.000 vistas\)/);
  const baseRota = { query: async () => { throw new Error('caída'); } };
  const sinVirales = await main(['--tenant', '1'], { ...deps, db: baseRota, cargarDelServidor: async () => ({ reels: [], normales: [] }), fetchAudiencia: async () => { throw new Error('x'); } });
  assert.match(sinVirales.texto, /no se encontró ninguno/);
  assert.match(sinVirales.texto, /Seguidores: sin datos/);
});

test('cargarDelServidor: reels de la agenda medidos por id y publicaciones normales sin repetir los de prueba', async () => {
  const estado = {
    '2026-12-29 09:00 tiza-en-visto': { publicado: '111', archivo: 'x.mp4' },
    '2026-12-29 13:00 lion-a-mano': { publicado: '222' },
    '2026-12-01 09:00 viejo': { publicado: '333' },
    '2026-12-29 19:00 sin-subir': { publicado: 'ok' }
  };
  const fs = memFs({ '/estado.json': JSON.stringify(estado) });
  fs.readdirSync = () => { throw new Error('sin carpeta'); };
  fs.existsSync = (p) => p in fs.archivos;
  const medir = async (id) => (id === '222' ? { views: null, error: 'caído' } : { views: 200, reach: 150, skipRate: 0.249, avgWatchS: 9 });
  const propias = async () => [
    { platformMediaId: '111', caption: 'es de prueba', publishedAt: '2026-12-29T14:00:00Z', metrics: { views: 1 } },
    { platformMediaId: '900', caption: 'Mi viaje a Cartagena\ncon detalles', publishedAt: '2026-12-28T14:00:00Z', metrics: { views: 900, reach: 700 } },
    { platformMediaId: '901', caption: 'viejo', publishedAt: '2026-11-01T14:00:00Z', metrics: { views: 5 } }
  ];
  const r = await cargarDelServidor({ env: { PROGRAMADOS_ESTADO: '/estado.json' }, fs, ahora: AHORA, d: { done: '/no' }, medir, propias });
  assert.deepEqual(r.reels.map((x) => x.video).sort(), ['lion-a-mano', 'tiza-en-visto']);
  assert.equal(r.reels.find((x) => x.video === 'tiza-en-visto').skipRate, 0.249);
  assert.deepEqual(r.errores, ['lion-a-mano']);
  assert.deepEqual(r.normales.map((n) => n.titular), ['Mi viaje a Cartagena']);
  assert.equal(r.normales[0].reach, 700);
  const sinLlaves = await cargarDelServidor({ env: { PROGRAMADOS_ESTADO: '/estado.json' }, fs, ahora: AHORA, d: { done: '/no' }, medir, propias: async () => { throw new Error('sin token'); } });
  assert.deepEqual(sinLlaves.normales, []);
  assert.equal(titularDe(''), 'sin texto');
  assert.equal(titularDe('a'.repeat(80)).length, 60);
});

test('guardarInforme: texto liviano en el servidor y borra los de más de 30 días', () => {
  const archivos = { 'kaizen-2026-11-20.txt': 'viejo', 'kaizen-2026-12-15.txt': 'nuevo', 'otro.txt': 'x' };
  const escritos = {};
  const borrados = [];
  const fs = {
    mkdirSync: () => {},
    writeFileSync: (p, t) => { escritos[p] = t; },
    readdirSync: () => [...Object.keys(archivos), 'kaizen-2026-12-30.txt'],
    unlinkSync: (p) => borrados.push(p)
  };
  const ruta = guardarInforme('hola', { dir: '/inf', fs, ahora: AHORA });
  assert.equal(ruta, '/inf/kaizen-2026-12-30.txt');
  assert.equal(escritos[ruta], 'hola\n');
  assert.deepEqual(borrados, ['/inf/kaizen-2026-11-20.txt']);
});
