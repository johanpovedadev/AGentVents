const test = require('node:test');
const assert = require('node:assert/strict');
const tiktok = require('../../services/social/connectors/tiktok');
const simulado = require('../../services/social/connectors/tiktokSimulado');

const APROBADO = { TIKTOK_SOURCE: 'apify', TIKTOK_APIFY_APROBADO: '1', APIFY_TOKEN: 'tok' };

const ITEM = {
  id: '7300', text: 'POV: contestas a las 10 pm', createTimeISO: '2026-12-10T15:00:00.000Z', webVideoUrl: 'https://www.tiktok.com/@a/video/7300',
  playCount: 50000, diggCount: 4000, commentCount: 120, shareCount: 300, collectCount: 500,
  videoMeta: { duration: 21 }, authorMeta: { name: '@Estudio', fans: 3000, id: '99', video: 80 }
};

test('modo: apagado por defecto; solo lee real con apify + aprobación + token', () => {
  assert.equal(tiktok.mode({}), 'apagado');
  assert.equal(tiktok.mode({ TIKTOK_SOURCE: 'raro' }), 'apagado');
  assert.equal(tiktok.mode({ TIKTOK_SOURCE: ' Simulado ' }), 'simulado');
  assert.equal(tiktok.enabled({}), false);
  assert.equal(tiktok.enabled({ TIKTOK_SOURCE: 'simulado' }), false, 'lo simulado nunca se guarda');
  assert.equal(tiktok.enabled({ TIKTOK_SOURCE: 'apify', APIFY_TOKEN: 'x' }), false, 'sin aprobación no corre');
  assert.equal(tiktok.enabled(APROBADO), true);
  assert.match(tiktok.disabledReason({}), /apagado/);
  assert.match(tiktok.disabledReason({ TIKTOK_SOURCE: 'simulado' }), /simulado/);
  assert.match(tiktok.disabledReason({ TIKTOK_SOURCE: 'apify' }), /aprobación de Johan/);
  assert.match(tiktok.disabledReason({ TIKTOK_SOURCE: 'apify', TIKTOK_APIFY_APROBADO: '1' }), /APIFY_TOKEN/);
  assert.equal(tiktok.disabledReason(APROBADO), null);
});

test('normalizeItem: mismo formato de los otros conectores, faltantes en null', () => {
  const v = tiktok.normalizeItem(ITEM);
  assert.equal(v.platformMediaId, '7300');
  assert.equal(v.durationS, 21);
  assert.deepEqual(v.author, { handle: 'estudio', followers: 3000, externalId: '99', videoCount: 80 });
  assert.equal(v.metrics.views, 50000);
  assert.equal(v.metrics.saves, 500);
  assert.equal(v.metrics.reach, null);
  const vacio = tiktok.normalizeItem({ id: 1, createTime: 1765378800 });
  assert.equal(vacio.caption, null);
  assert.equal(vacio.metrics.views, null, 'dato ausente = null, nunca 0');
  assert.equal(vacio.author.handle, null);
  assert.equal(vacio.publishedAt, new Date(1765378800 * 1000).toISOString());
  assert.equal(tiktok.normalizeItem({ id: 2 }).publishedAt, null);
});

test('searchVideos con Apify: manda términos y hashtags limpios y normaliza', async () => {
  let llamada;
  const fetchImpl = async (url, init) => { llamada = { url, body: JSON.parse(init.body) }; return { ok: true, json: async () => [ITEM] }; };
  const videos = await tiktok.searchVideos({ terms: [' citas pilates '], hashtags: ['#uñas', ''] }, { env: APROBADO, fetchImpl });
  assert.match(llamada.url, /clockworks~tiktok-scraper\/run-sync-get-dataset-items\?token=tok/);
  assert.deepEqual(llamada.body.searchQueries, ['citas pilates']);
  assert.deepEqual(llamada.body.hashtags, ['uñas']);
  assert.equal(llamada.body.shouldDownloadVideos, false);
  assert.equal(videos[0].metrics.views, 50000);
});

test('searchVideos: sin términos, sin aprobación o con error de Apify da un error claro', async () => {
  await assert.rejects(tiktok.searchVideos({}, { env: APROBADO }), /al menos una palabra/);
  await assert.rejects(tiktok.searchVideos({ terms: ['x'] }, { env: { TIKTOK_SOURCE: 'apify' } }), /aprobación de Johan/);
  const falla = async () => ({ ok: false, status: 402, json: async () => ({ error: { message: 'sin saldo' } }) });
  await assert.rejects(tiktok.searchVideos({ terms: ['x'] }, { env: APROBADO, fetchImpl: falla }), /Apify \(TikTok\): sin saldo/);
  const rara = async () => ({ ok: false, status: 500, json: async () => { throw new Error('no json'); } });
  await assert.rejects(tiktok.searchVideos({ terms: ['x'] }, { env: APROBADO, fetchImpl: rara }), /HTTP 500/);
  const noLista = async () => ({ ok: true, json: async () => ({ raro: true }) });
  assert.deepEqual(await tiktok.searchVideos({ terms: ['x'] }, { env: APROBADO, fetchImpl: noLista }), []);
});

test('fetchAccount: perfil con Apify y en modo simulado (sin red)', async () => {
  let body;
  const fetchImpl = async (_u, init) => { body = JSON.parse(init.body); return { ok: true, json: async () => [ITEM] }; };
  const data = await tiktok.fetchAccount({ handle: '@Estudio' }, { env: APROBADO, fetchImpl });
  assert.deepEqual(body.profiles, ['estudio']);
  assert.deepEqual(data.account, { externalId: '99', followers: 3000, mediaCount: 80 });
  const vacio = await tiktok.fetchAccount({ handle: 'nadie' }, { env: APROBADO, fetchImpl: async () => ({ ok: true, json: async () => [] }) });
  assert.deepEqual(vacio.account, { externalId: null, followers: null, mediaCount: null });

  const sim = await tiktok.fetchAccount({ handle: 'barberia_demo' }, { env: { TIKTOK_SOURCE: 'simulado' } });
  assert.equal(sim.media.length, 12);
  assert.equal(sim.account.followers, 900);
  const otro = await tiktok.fetchAccount({ handle: 'otra' }, { env: { TIKTOK_SOURCE: 'simulado' } });
  assert.equal(otro.media[0].author.handle, 'otra');
});

test('datos simulados: siempre iguales y con virales claros', async () => {
  const a = await tiktok.searchVideos({ terms: ['citas'] }, { env: { TIKTOK_SOURCE: 'simulado' } });
  const b = await tiktok.searchVideos({ terms: ['citas'] }, { env: { TIKTOK_SOURCE: 'simulado' } });
  assert.deepEqual(a, b);
  assert.equal(a.length, 12);
  assert.equal(new Set(simulado.searchItems(['a', 'b']).map((i) => i.id)).size, 24, 'sin ids repetidos entre búsquedas');
});
