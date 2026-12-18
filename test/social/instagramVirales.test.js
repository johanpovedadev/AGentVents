const test = require('node:test');
const assert = require('node:assert/strict');
const ig = require('../../services/social/connectors/instagramVirales');

function ok(body) {
  return { ok: true, status: 200, json: async () => body };
}
function fail(status, body) {
  return { ok: false, status, json: async () => body };
}

const ENV = { IG_ACCESS_TOKEN: 'tok', IG_BUSINESS_ACCOUNT_ID: '999', META_GRAPH_BASE_URL: 'https://graph.test/v21.0' };

test('instagramVirales: modos apagado, api y simulado', () => {
  assert.equal(ig.mode({}), 'apagado');
  assert.match(ig.disabledReason({}), /Faltan IG_ACCESS_TOKEN/);
  assert.equal(ig.enabled({ FB_PAGE_ACCESS_TOKEN: 't', IG_BUSINESS_ACCOUNT_ID: '1' }), true);
  assert.equal(ig.disabledReason(ENV), null);
  assert.equal(ig.mode({ ...ENV, IG_VIRALES: 'Simulado' }), 'simulado');
  assert.match(ig.disabledReason({ IG_VIRALES: 'simulado' }), /simulado/);
  assert.equal(ig.PLATFORM, 'instagram');
});

test('instagramVirales: reels con vistas por Business Discovery; fotos fuera; cuenta personal se avisa', async () => {
  const urls = [];
  global.fetch = async (url) => {
    urls.push(decodeURIComponent(url));
    if (decodeURIComponent(url).includes('username(personal)')) return fail(400, { error: { message: 'Invalid user id' } });
    if (decodeURIComponent(url).includes('username(vacia)')) return ok({});
    return ok({ business_discovery: { id: '55', followers_count: 61000, media_count: 900, media: { data: [
      { id: 'r1', caption: 'Truco', media_type: 'VIDEO', media_product_type: 'REELS', timestamp: '2026-12-01T00:00:00+0000', permalink: 'https://ig/r1', like_count: 900, comments_count: 40, view_count: 30000 },
      { id: 'f1', media_type: 'IMAGE', media_product_type: 'FEED', like_count: 10 },
      { id: 'v1', media_type: 'VIDEO', media_product_type: 'FEED' }
    ] } } });
  };
  const lista = await ig.searchVideos({ cuentas: ['@CurIosFer', 'curiosfer', 'personal', 'vacia', ''], perTerm: 500 }, { env: ENV });
  assert.equal(lista.length, 2, 'un reel y un video; la foto no');
  const [r1, v1] = lista;
  assert.deepEqual(r1.author, { handle: 'curiosfer', externalId: '55', followers: 61000, videoCount: 900 });
  assert.equal(r1.metrics.views, 30000);
  assert.equal(r1.mediaType, 'REELS');
  assert.equal(v1.metrics.views, null, 'sin view_count = null, nunca 0');
  assert.equal(v1.mediaType, 'VIDEO');
  assert.deepEqual(lista.avisos, ['@personal: Invalid user id', '@vacia: debe ser una cuenta Business o Creator']);
  assert.equal(urls.length, 3, 'cuentas repetidas una sola vez');
  assert.match(urls[0], /^https:\/\/graph\.test\/v21\.0\/999\?fields=business_discovery\.username\(curiosfer\)/);
  assert.match(urls[0], /media\.limit\(50\)\{.*view_count\}/);
  assert.match(urls[0], /access_token=tok/);
});

test('instagramVirales: sin cuentas, apagado, todas fallan y simulado sin red', async () => {
  await assert.rejects(ig.searchVideos({}, { env: ENV }), /al menos una cuenta/);
  await assert.rejects(ig.searchVideos({ cuentas: ['x'] }, { env: {} }), /Faltan IG_ACCESS_TOKEN/);
  global.fetch = async () => fail(400, { error: { message: 'no existe' } });
  await assert.rejects(ig.searchVideos({ cuentas: ['a', 'b'] }, { env: ENV }), /ninguna cuenta se pudo leer \(@a: no existe; @b: no existe\)/);
  global.fetch = async () => { throw new Error('el simulado no debe tocar la red'); };
  const sim = await ig.searchVideos({ cuentas: ['estudio_pilates_demo'] }, { env: { IG_VIRALES: 'simulado' } });
  assert.equal(sim.length, 12);
  assert.deepEqual(sim.avisos, []);
  assert.match(sim[0].permalink, /^https:\/\/www\.instagram\.com\/reel\//);
  assert.ok(sim.every((v) => v.metrics.views > 0 && v.author.handle === 'estudio_pilates_demo'));
  assert.equal(ig.normalizeReel({ id: 1 }, { handle: 'h' }).author.followers, null);
});
