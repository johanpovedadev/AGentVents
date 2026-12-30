const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { armarInforme, cargarDesdeBase, QUE_CAMBIAR, NOMBRE_ETAPA } = require('../../services/social/informeKaizen');
const { createFakeDb } = require('./fakeDb');
const { main } = require('../../scripts/informeKaizen');

const AHORA = Date.parse('2026-12-30T17:00:00Z');
const REELS = [
  { titular: 'Llegó 30', views: 385, durationS: 21.7, avgWatchS: 8.36, saves: 3 },
  { titular: 'Pintabas', views: 221 },
  { titular: 'Vivía', views: 188 },
  { titular: 'vivía', views: 58 },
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
  assert.match(t, /El mejor: "Llegó 30" con 385 vistas\. Dónde se cae: no lo ven hasta el final \(en promedio vieron 39 %/);
  assert.match(t, /no le ganó de verdad a "Pintabas" \(221 vistas\)/);
  assert.match(t, /3,2 veces/);
  assert.match(t, /Sin comentarios es lo esperado.*68 %/);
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

  const sinBase = await main([], { ...deps, db: null });
  assert.equal(sinBase.success, false);
  assert.match(sinBase.texto, /falta la base/);

  const db = createFakeDb([[/FROM social\.video_job/, [{ titular: 'X', views: '120' }]]]);
  let avisado = null;
  const conBase = await main(['--tenant', '1', '--telegram', '--guardar'], { ...deps, db, env: { IG_HORA_EN_LINEA_ZONA: '0' }, fetchAudiencia: async () => ({ enLinea: [{ 2: 50, 3: 50 }], seguidores: null }), avisar: async (t) => { avisado = t; } });
  assert.match(conBase.texto, /9 p\. m\. a 11 p\. m\./);
  assert.equal(avisado, conBase.texto);
  assert.match(fs.archivos['/reg.json'], /"E1"/);
  const audienciaFalla = await main(['--tenant', '1'], { ...deps, db, env: { IG_HORA_EN_LINEA_ZONA: 'x' }, fetchAudiencia: async () => { throw new Error('sin llaves'); } });
  assert.match(audienciaFalla.texto, /Mejor hora: no se leyó/);

  const an = await main(['--anotar', 'E1', '--lado', 'prueba', '--reel', 'tiza-en-visto', '--valor', '129'], deps);
  assert.equal(an.texto, 'Anotado en E1.');
  assert.match(fs.archivos['/reg.json'], /"tiza-en-visto"/);
  await main(['--anotar', 'E1', '--lado', 'control', '--reel', '--valor', '5'], deps);
  assert.match(fs.archivos['/reg.json'], /"reel": null/);
});

test('las capturas del 30 dic dan el informe esperado', async () => {
  const archivo = path.join(__dirname, '..', '..', 'contenido', 'experimentos', 'capturas-2026-12-30.json');
  const r = await main(['--capturas', archivo], { env: {}, ahora: AHORA });
  assert.match(r.texto, /El mejor: "Llegó 30 minutos tarde" con 385 vistas/);
  assert.match(r.texto, /"Configura esto hoy en tu WhatsApp Business" ×6/);
  assert.match(r.texto, /Hoy encontré 5 virales/);
});
