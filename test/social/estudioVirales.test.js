const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const e = require('../../services/social/estudioVirales');
const { main } = require('../../scripts/estudioVirales');
const { createFakeDb } = require('./fakeDb');

const licensed = async () => ({ success: true });
const now = () => new Date('2026-12-21T12:00:00Z');

// 12 virales inventados: los cortos de la noche con "error común" son los que más rinden.
const filas = [
  { platform: 'youtube', author_handle: 'a', caption: 'El error que te hace perder citas #citas', permalink: 'https://y/1', published_at: '2026-12-15T00:30:00Z', duration_s: 14, views: '90000', score: '12', explicacion: { tema: 'agenda y citas' } },
  { platform: 'youtube', author_handle: 'b', caption: 'Deja de contestar a mano', permalink: 'https://y/2', published_at: '2026-12-16T01:00:00Z', duration_s: 12, views: '40000', score: '8', explicacion: '{"tema":"agenda y citas"}' },
  { platform: 'instagram', author_handle: 'c', caption: 'Nunca hagas esto en WhatsApp', permalink: null, published_at: '2026-12-17T23:30:00Z', duration_s: 15, views: '30000', score: '6', explicacion: { tema: 'contestar WhatsApp' } },
  { platform: 'instagram', author_handle: 'd', caption: '¿Cuántos mensajes contestas al día?', permalink: 'https://i/4', published_at: '2026-12-15T15:00:00Z', duration_s: 40, views: '9000', score: '3', explicacion: { tema: 'contestar WhatsApp' } },
  { platform: 'instagram', author_handle: 'e', caption: '¿Te pasa esto?', permalink: 'https://i/5', published_at: '2026-12-16T16:00:00Z', duration_s: 45, views: '8000', score: '2.5', explicacion: null },
  { platform: 'youtube', author_handle: 'f', caption: 'Cómo poner mensaje de ausencia', permalink: 'https://y/6', published_at: '2026-12-14T14:00:00Z', duration_s: 55, views: '7000', score: '2', explicacion: 'no es json' },
  { platform: 'youtube', author_handle: 'g', caption: 'Así contesto 50 mensajes', permalink: 'https://y/7', published_at: '2026-12-13T13:00:00Z', duration_s: 80, views: '5000', score: '1.5', explicacion: { tema: '  ' } },
  { platform: 'tiktok', author_handle: '@h', caption: 'Mi día como dueña', permalink: 'https://t/8', published_at: '2026-12-12T09:00:00Z', duration_s: 90, views: null, score: '1.2', explicacion: { tema: 'un día en mi vida' } },
  { platform: 'tiktok', author_handle: null, caption: '#solohashtags', permalink: null, published_at: null, duration_s: null, views: null, score: '1.1', explicacion: null },
  { platform: 'youtube', author_handle: 'j', caption: 'Mi recepcionista es un bot', permalink: 'https://y/10', published_at: '2026-12-11T08:00:00Z', duration_s: 0, views: '3000', score: '1', explicacion: null },
  { platform: 'youtube', author_handle: 'k', caption: 'Truco para WhatsApp Business', permalink: 'https://y/11', published_at: 'basura', duration_s: 20, views: '3000', score: null, explicacion: null },
  { platform: 'otra', author_handle: 'l', caption: 'algo', permalink: null, published_at: '2026-12-11T08:00:00Z', duration_s: 20, views: '1', score: '0.9', explicacion: null }
];

test('duracionDe, franjaDe y temaDe: lo que no se sabe queda null', () => {
  assert.equal(e.duracionDe(15), 'hasta 15 s');
  assert.equal(e.duracionDe('30'), '16 a 30 s');
  assert.equal(e.duracionDe(60), '31 a 60 s');
  assert.equal(e.duracionDe(61), 'más de 60 s');
  assert.equal(e.duracionDe(0), null);
  assert.equal(e.duracionDe(null), null);
  assert.equal(e.duracionDe(''), null);
  assert.equal(e.duracionDe('x'), null);
  assert.equal(e.franjaDe('2026-12-15T00:30:00Z'), 'noche (6 a 11 p. m.)', '00:30 UTC = 7:30 p. m. en Bogotá');
  assert.equal(e.franjaDe('2026-12-15T10:00:00Z'), 'madrugada (0 a 5 a. m.)');
  assert.equal(e.franjaDe('2026-12-15T14:00:00Z'), 'mañana (6 a 11 a. m.)');
  assert.equal(e.franjaDe('2026-12-15T20:00:00Z'), 'tarde (12 a 5 p. m.)');
  assert.equal(e.franjaDe(null), null);
  assert.equal(e.franjaDe('basura'), null);
  assert.equal(e.temaDe('{"tema":"x"}'), 'x');
  assert.equal(e.temaDe('roto'), null);
  assert.equal(e.temaDe({ tema: 3 }), null);
});

test('analizar: medianas por grupo, mejores con al menos 2 videos y 3 recomendaciones con su número', () => {
  const r = e.analizar(filas.map(e.normalizar));
  assert.equal(r.total, 12);
  assert.deepEqual(r.tablas.duracion[0], { nombre: 'hasta 15 s', videos: 3, medianaScore: 8 });
  assert.equal(r.tablas.franja[0].nombre, 'noche (6 a 11 p. m.)');
  assert.equal(r.tablas.gancho[0].nombre, 'error común que el que mira comete');
  assert.equal(r.tablas.gancho[0].videos, 3);
  assert.deepEqual(r.tablas.tema[0], { nombre: 'agenda y citas', videos: 2, medianaScore: 10 });
  assert.ok(r.tablas.red.some((g) => g.nombre === 'YouTube Shorts'));
  assert.ok(r.tablas.red.some((g) => g.nombre === 'otra'), 'una red desconocida se muestra con su nombre');
  assert.deepEqual(r.top.map((v) => v.score), [12, 8, 6, 3, 2.5]);
  assert.equal(r.recomendaciones.length, 3);
  assert.match(r.recomendaciones[0], /hasta 15 s.*8×.*mediana de 3/);
  assert.match(r.recomendaciones[1], /error común.*8× en 3 virales/);
  assert.match(r.recomendaciones[2], /Publica en la noche:.*8×, 3 videos/);
  assert.deepEqual(r.avisos, []);
});

test('analizar: pocos virales avisa; un grupo de 1 se muestra pero no se recomienda', () => {
  const r = e.analizar([e.normalizar(filas[0])]);
  assert.equal(r.recomendaciones.length, 0);
  assert.equal(r.tablas.duracion.length, 1);
  assert.match(r.avisos[0], /Solo hay 1 viral guardados: con menos de 10/);
  assert.equal(e.mejor([{ nombre: 'x', videos: 1, medianaScore: 50 }]), null);
  assert.match(e.analizar([]).avisos[0], /Solo hay 0 virales/);
});

test('estudioVirales: tenant, licencia (falla cerrado) y consulta filtrada por tenant y fecha', async () => {
  assert.match((await e.estudioVirales({})).error, /Falta el tenant/);
  const sin = await e.estudioVirales({ tenantId: 1 }, { requireProduct: async () => ({ success: false, error: 'sin SOCIAL' }), db: createFakeDb() });
  assert.equal(sin.error, 'sin SOCIAL');
  const db = createFakeDb([[/FROM social\.viral_video/, filas]]);
  const r = await e.estudioVirales({ tenantId: 7, dias: 7 }, { db, requireProduct: licensed, now });
  assert.equal(r.success, true);
  assert.equal(r.data.fecha, '2026-12-21');
  assert.deepEqual(db.calls[0].params, [7, '2026-12-14T12:00:00.000Z']);
  assert.match(db.calls[0].sql, /tenant_id = \$1/);
  assert.equal(db.count(/INSERT|UPDATE|DELETE/), 0, 'el estudio solo lee');
});

test('formatEstudio y markdownEstudio: resumen corto y estudio completo', async () => {
  const r = await e.estudioVirales({ tenantId: 1 }, { db: createFakeDb([[/viral_video/, filas]]), requireProduct: licensed, now });
  const t = e.formatEstudio(r);
  assert.match(t, /🔬 Estudio de virales de los últimos 14 días: 12 virales/);
  assert.match(t, /• Duración: gana hasta 15 s: 8× \(3 videos\)/);
  assert.match(t, /1\. Haz el próximo video de hasta 15 s/);
  assert.match(t, /nunca republiques/);
  const md = e.markdownEstudio(r);
  assert.match(md, /^# Estudio de virales del nicho — 2026-12-21/);
  assert.match(md, /\| hasta 15 s \| 3 \| 8× \|/);
  assert.match(md, /- 12× · YouTube Shorts · @a · "El error que te hace perder citas" · https:\/\/y\/1/);
  assert.match(md, /- 2\.5× · Instagram · @e · "¿Te pasa esto\?" · https:\/\/i\/5/);
  assert.equal(e.formatEstudio({ success: false, error: 'x' }), '🔬 Estudio de virales: x');
  assert.match(e.markdownEstudio({ success: false, error: 'x' }), /No se pudo hacer: x/);
  const vacio = await e.estudioVirales({ tenantId: 1 }, { db: createFakeDb(), requireProduct: licensed, now });
  assert.match(e.formatEstudio(vacio), /no hay virales guardados todavía/);
  const mdVacio = e.markdownEstudio(vacio);
  assert.match(mdVacio, /Sin datos\./);
  assert.match(mdVacio, /Todavía no hay grupos/);
  const uno = await e.estudioVirales({ tenantId: 1 }, { db: createFakeDb([[/viral_video/, [filas[8]]]]), requireProduct: licensed, now });
  assert.match(e.markdownEstudio(uno), /1\.1× · TikTok · sin autor\n/);
  assert.doesNotMatch(e.formatEstudio(uno), /Para el próximo video/);
});

test('script: guarda el estudio en data/estudios y avisa la ruta; --sin-archivo no escribe', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'estudio-'));
  const deps = { db: createFakeDb([[/viral_video/, filas]]), requireProduct: licensed, now, dir };
  const r = await main(['--tenant', '1', '--dias', '7'], deps);
  assert.equal(r.ok, true);
  assert.equal(r.archivo, path.join(dir, '2026-12-21.md'));
  assert.match(fs.readFileSync(r.archivo, 'utf8'), /Últimos 7 días/);
  assert.match(r.texto, /📄 Estudio completo:/);
  const sinArchivo = await main(['--tenant', '1', '--sin-archivo', '--dias', 'x'], { ...deps, dir: path.join(dir, 'no') });
  assert.equal(sinArchivo.archivo, null);
  assert.equal(sinArchivo.resultado.data.dias, 14);
  assert.equal(fs.existsSync(path.join(dir, 'no')), false);
  const malo = await main([], { estudioVirales: async () => ({ success: false, error: 'Falta el tenant.' }) });
  assert.equal(malo.ok, false);
  assert.equal(malo.archivo, null);
});

test('estudio: con buscador sale a buscar antes de contar; si la búsqueda falla sigue y dice por qué', async () => {
  const orden = [];
  const db = createFakeDb([[/viral_video/, () => { orden.push('contar'); return []; }]]);
  const r = await e.estudioVirales({ tenantId: 1 }, {
    db, requireProduct: licensed, now, buscar: async ({ tenantId }) => { orden.push(`buscar ${tenantId}`); return { avisos: ['youtube (competencia): llave rechazada'] }; }
  });
  assert.equal(orden[0], 'buscar 1');
  assert.match(e.formatEstudio(r), /no hay virales guardados todavía\.\n⚠️ No pude buscar en youtube \(competencia\): llave rechazada/);
  const roto = await e.estudioVirales({ tenantId: 1 }, { db: createFakeDb([[/viral_video/, filas]]), requireProduct: licensed, now, buscar: async () => { throw new Error('sin red'); } });
  assert.equal(roto.success, true);
  assert.match(e.formatEstudio(roto), /⚠️ No pude buscar en sin red/);
});
