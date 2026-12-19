const test = require('node:test');
const assert = require('node:assert/strict');
const g = require('../../services/social/ganchos');
const { createFakeDb } = require('./fakeDb');

function v(id, handle, caption, score, extra = {}) {
  return { platformMediaId: id, caption, score, base: 'autor', permalink: `https://x/${id}`, author: { handle, followers: 5000 }, metrics: { views: 1000 }, ...extra };
}

test('textoGancho: primera frase sin hashtags ni menciones, con tope; null si no queda texto', () => {
  assert.equal(g.textoGancho({ caption: 'POV: son las 10 pm y sigues contestando. Segunda frase #pilates' }), 'POV: son las 10 pm y sigues contestando.');
  assert.equal(g.textoGancho({ caption: '#solo @mencion' }), null);
  assert.equal(g.textoGancho({ caption: 'Uno | dos' }), 'Uno');
  assert.equal(g.textoGancho({ caption: `${'a'.repeat(200)}` }).length, 120);
  assert.equal(g.textoGancho(null), null);
});

test('tipoDe: reconoce los tipos de gancho, y "otro" cuando no encaja', () => {
  const casos = {
    'POV: es de noche': 'pov',
    'El error que me hacía perder citas': 'error_comun',
    'El truco que nadie usa en WhatsApp': 'secreto',
    '3 cosas que tu negocio necesita': 'lista',
    'Antes contestaba todo, ahora no': 'antes_despues',
    'Cuando abrí mi estudio no sabía nada': 'historia',
    '¿Cuántas citas pierdes?': 'pregunta',
    'Cómo agendar en 30 segundos': 'como_hacer',
    'Hola a todos': 'otro'
  };
  for (const [texto, tipo] of Object.entries(casos)) assert.equal(g.tipoDe(texto).tipo, tipo, texto);
  assert.equal(g.tipoDe(undefined).tipo, 'otro');
});

test('segmentoDe: lo que diga la búsqueda, la lista de cuentas grandes, o los seguidores', () => {
  assert.equal(g.segmentoDe(v('1', 'x', 'a'), { segmento: 'cuenta_grande' }), 'cuenta_grande');
  assert.equal(g.segmentoDe(v('1', 'VilmaNunez', 'a'), { grandes: ['@vilmanunez'] }), 'cuenta_grande');
  assert.equal(g.segmentoDe(v('1', 'x', 'a', 2, { author: { handle: 'x', followers: 250000 } })), 'cuenta_grande');
  assert.equal(g.segmentoDe(v('1', 'x', 'a')), 'competencia');
  assert.equal(g.segmentoDe({ author: null }), 'competencia');
  assert.equal(g.segmentoDe(v('1', 'x', 'a'), { segmento: 'raro' }), 'competencia');
});

test('extraerGanchos y rankingTipos: solo valida lo que rindió 2× o más de SU creador; una fórmula necesita varios creadores', () => {
  const lista = [
    v('1', 'ana', 'El error que te hace perder citas', 6),
    v('2', 'beto', 'Deja de contestar a mano', 3, { author: { handle: 'beto', followers: 300000 } }),
    v('3', 'ana', '¿Te pasa esto?', 9),
    v('4', 'carla', '¿Cuántas citas pierdes?', 2.5, { base: 'lote' }),
    v('5', 'dani', 'Nunca hagas esto', 1.2),
    v('6', 'eli', '#vacio', 5),
    v('7', null, 'POV: cliente nuevo', null, { author: null, metrics: null, permalink: null })
  ];
  const ganchos = g.extraerGanchos(lista, { plataforma: 'youtube' });
  assert.equal(ganchos.length, 6);
  assert.deepEqual(ganchos.filter((x) => x.validado).map((x) => x.platformMediaId), ['1', '2', '3']);
  const sinDatos = ganchos.find((x) => x.platformMediaId === '7');
  assert.deepEqual([sinDatos.autor, sinDatos.seguidores, sinDatos.vistas, sinDatos.permalink, sinDatos.score], [null, null, null, null, null]);
  const r = g.rankingTipos(ganchos);
  assert.equal(r[0].tipo, 'error_comun', 'gana en 2 creadores aunque la pregunta tenga más score');
  assert.equal(r[0].creadores, 2);
  assert.equal(r[0].medianaScore, 4.5);
  assert.deepEqual(r[0].segmentos, ['competencia', 'cuenta_grande']);
  assert.equal(r[0].ejemplos[0].platformMediaId, '1');
  assert.equal(r[1].tipo, 'pregunta');
  assert.equal(g.mejorTipo(ganchos).tipo, 'error_comun');
  assert.equal(g.mejorTipo([]), null);
  assert.deepEqual(g.extraerGanchos(undefined), []);
  const otro = g.rankingTipos([{ validado: true, tipo: 'otro', autor: null, score: 2, segmento: 'competencia' }]);
  assert.equal(otro[0].descripcion, 'frase directa');
});

test('guardarGanchos y ganchosValidados: con tenant, y convierte los números de la base', async () => {
  const db = createFakeDb();
  await g.guardarGanchos(db, 5, g.extraerGanchos([v('1', 'ana', 'El error', 4)], { plataforma: 'instagram' }));
  const insert = db.calls[0];
  assert.match(insert.sql, /INSERT INTO social\.hook_bank/);
  assert.deepEqual(insert.params.slice(0, 3), [5, 'instagram', '1']);
  const lee = { query: async (sql, params) => { lee.args = { sql, params }; return [
    { platform: 'youtube', platform_media_id: 'a', author_handle: 'ana', author_followers: '900', segmento: 'competencia', texto: 'El error', tipo: 'error_comun', score: '4.50', base: 'autor', views: '1200', permalink: null },
    { platform: 'youtube', platform_media_id: 'b', author_handle: null, author_followers: null, segmento: 'competencia', texto: 'x', tipo: 'nuevo', score: null, base: 'autor', views: null, permalink: null }
  ]; } };
  const filas = await g.ganchosValidados(lee, 5, { ahora: new Date('2026-12-19T00:00:00Z') });
  assert.equal(lee.args.params[0], 5);
  assert.equal(lee.args.params[1], '2026-11-19T00:00:00.000Z');
  assert.match(lee.args.sql, /WHERE tenant_id = \$1 AND validado/);
  assert.deepEqual([filas[0].score, filas[0].vistas, filas[0].seguidores, filas[0].descripcion], [4.5, 1200, 900, 'error común que el que mira comete']);
  assert.deepEqual([filas[1].score, filas[1].vistas, filas[1].seguidores, filas[1].descripcion], [null, null, null, 'frase directa']);
});

test('formatBanco: resumen por tipo con ejemplo, vacío y avisos', () => {
  const ganchos = g.extraerGanchos([v('1', 'ana', 'El error que te hace perder citas', 6), v('2', 'beto', 'Nunca hagas esto', 3, { author: { handle: 'beto', followers: 300000 } })]);
  const t = g.formatBanco({ ganchos, simulado: true, avisos: ['ojo'] });
  assert.match(t, /SIMULADO/);
  assert.match(t, /2 validados de 2/);
  assert.match(t, /1\. error común que el que mira comete: 2 ganchos en 2 creadores, mediana 4\.5× \(competencia y cuentas grandes\)/);
  assert.match(t, /Ej\.: "El error que te hace perder citas" \(@ana, 6×\)/);
  assert.match(t, /⚠️ ojo/);
  const uno = g.formatBanco({ ganchos: g.extraerGanchos([v('1', null, 'Hola', 3, { author: null })]) });
  assert.match(uno, /1 gancho en 1 creador/);
  assert.match(uno, /@\?/);
  assert.match(g.formatBanco({ ganchos: [] }), /Todavía no hay ganchos validados/);
  assert.match(g.formatBanco({}), /0 validados de 0/);
});
