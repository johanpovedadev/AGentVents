const test = require('node:test');
const assert = require('node:assert/strict');
const tp = require('../../services/social/connectors/tiktokPropio');
const tiktok = require('../../services/publisher/tiktokPublisher');
const { connectorFor } = require('../../services/social/collector');

const API_ENV = { TIKTOK_PROPIO: 'api', TIKTOK_REFRESH_TOKEN: 'rt', TIKTOK_CLIENT_KEY: 'ck', TIKTOK_CLIENT_SECRET: 'cs' };
const ok = (body) => ({ ok: true, status: 200, json: async () => body });

test('modos: apagado por defecto, simulado no se guarda, api necesita el token del publicador', () => {
  assert.equal(tp.mode({}), 'apagado');
  assert.equal(tp.mode({ TIKTOK_PROPIO: ' SIMULADO ' }), 'simulado');
  assert.equal(tp.mode({ TIKTOK_PROPIO: 'otra' }), 'apagado');
  assert.equal(tp.enabled({}), false);
  assert.equal(tp.enabled({ TIKTOK_PROPIO: 'simulado' }), false, 'lo simulado nunca se guarda');
  assert.equal(tp.enabled({ TIKTOK_PROPIO: 'api' }), false);
  assert.equal(tp.enabled(API_ENV), true);
  assert.match(tp.disabledReason({}), /apagada/);
  assert.match(tp.disabledReason({ TIKTOK_PROPIO: 'simulado' }), /simulado/);
  assert.match(tp.disabledReason({ TIKTOK_PROPIO: 'api' }), /TIKTOK_REFRESH_TOKEN/);
  assert.equal(tp.disabledReason(API_ENV), null);
});

test('normalizeVideo: lo que TikTok no da queda null, nunca 0', () => {
  const v = tp.normalizeVideo({ id: 7, create_time: 1766242800, duration: 45, share_url: 'https://www.tiktok.com/@lion/video/7', video_description: 'Hola', view_count: 0, like_count: 3 });
  assert.equal(v.platformMediaId, '7');
  assert.equal(v.publishedAt, '2025-12-20T15:00:00.000Z');
  assert.equal(v.metrics.views, 0, 'un 0 real de TikTok se respeta');
  assert.equal(v.metrics.comments, null);
  assert.equal(v.metrics.saves, null);
  assert.equal(v.caption, 'Hola');
  const sinNada = tp.normalizeVideo({ id: 'x', title: 'Solo título' });
  assert.equal(sinNada.publishedAt, null);
  assert.equal(sinNada.caption, 'Solo título');
  assert.equal(sinNada.permalink, null);
  assert.equal(tp.normalizeVideo({ id: 'y' }).caption, null);
});

test('fetchAccount simulado: datos fijos sin tocar la red', async () => {
  const r = await tp.fetchAccount({ handle: 'lion' }, { env: { TIKTOK_PROPIO: 'simulado' }, fetchImpl: () => { throw new Error('no debe llamar'); } });
  assert.equal(r.simulado, true);
  assert.equal(r.media.length, 3);
  assert.equal(r.media[2].metrics.views, null);
});

test('fetchAccount apagado: error claro sin llamar a TikTok', async () => {
  await assert.rejects(tp.fetchAccount({}, { env: {}, fetchImpl: () => { throw new Error('no'); } }), /apagada/);
});

test('fetchAccount api: usuario + video.list paginado (máx 3 páginas de 20) con el token del publicador', async () => {
  const llamadas = [];
  let pagina = 0;
  const fetchImpl = async (url, o = {}) => {
    llamadas.push({ url, o });
    if (url.includes('/v2/user/info/')) return ok({ data: { user: { open_id: 'oid', follower_count: 412, video_count: 30 } }, error: { code: 'ok' } });
    pagina += 1;
    return ok({ data: { videos: [{ id: `v${pagina}`, view_count: pagina * 100 }], cursor: 1766000000000 - pagina, has_more: true }, error: { code: 'ok' } });
  };
  const r = await tp.fetchAccount({ handle: 'lion' }, { env: API_ENV, fetchImpl, tokenDeAcceso: async () => 'tok' });
  assert.deepEqual(r.account, { externalId: 'oid', followers: 412, mediaCount: 30 });
  assert.deepEqual(r.media.map((m) => m.platformMediaId), ['v1', 'v2', 'v3'], 'se detiene en 3 páginas');
  assert.equal(llamadas[0].o.headers.Authorization, 'Bearer tok');
  assert.match(llamadas[0].url, /fields=open_id,follower_count,video_count/);
  const lista = llamadas.filter((l) => l.url.includes('/v2/video/list/'));
  assert.equal(lista[0].o.method, 'POST');
  assert.match(lista[0].url, /view_count,like_count,comment_count,share_count/);
  assert.deepEqual(JSON.parse(lista[0].o.body), { max_count: 20 });
  assert.deepEqual(JSON.parse(lista[1].o.body), { max_count: 20, cursor: 1765999999999 });
});

test('fetchAccount api: para cuando no hay más; usuario sin datos queda null', async () => {
  const fetchImpl = async (url) => (url.includes('/user/info/')
    ? ok({ data: {}, error: { code: 'ok' } })
    : ok({ data: { has_more: false }, error: { code: 'ok' } }));
  const r = await tp.fetchAccount({}, { env: API_ENV, fetchImpl, tokenDeAcceso: async () => 't' });
  assert.deepEqual(r.account, { externalId: null, followers: null, mediaCount: null });
  assert.deepEqual(r.media, []);
  const sinCursor = async (url) => (url.includes('/user/info/') ? ok({ data: { user: {} } }) : ok({ data: { videos: [{ id: 1 }], has_more: true } }));
  assert.equal((await tp.fetchAccount({}, { env: API_ENV, fetchImpl: sinCursor, tokenDeAcceso: async () => 't' })).media.length, 1);
});

test('fetchAccount api: sin permisos de lectura explica qué hacer', async () => {
  const fetchImpl = async () => ({ ok: false, status: 401, json: async () => ({ error: { code: 'scope_not_authorized', message: 'no' } }) });
  await assert.rejects(tp.fetchAccount({}, { env: API_ENV, fetchImpl, tokenDeAcceso: async () => 't' }), /TIKTOK_SCOPES.*user\.info\.stats/);
  const roto = async () => ({ ok: false, status: 500, json: async () => { throw new Error('no json'); } });
  await assert.rejects(tp.fetchAccount({}, { env: API_ENV, fetchImpl: roto, tokenDeAcceso: async () => 't' }), /HTTP 500: sin detalle/);
});

test('recolector: tu TikTok va por la API oficial; la competencia de TikTok sigue con Apify', () => {
  const c = { tiktok: 'apify', tiktokPropio: 'oficial', instagram: 'ig' };
  assert.equal(connectorFor({ platform: 'tiktok', is_competitor: false }, c), 'oficial');
  assert.equal(connectorFor({ platform: 'tiktok', is_competitor: true }, c), 'apify');
  assert.equal(connectorFor({ platform: 'instagram', is_competitor: false }, c), 'ig');
  assert.equal(connectorFor({ platform: 'tiktok', is_competitor: false }, { tiktok: 'apify' }), 'apify');
});

test('autorización: por defecto solo video.upload; TIKTOK_SCOPES agrega los de lectura sin repetir', () => {
  assert.equal(tiktok.scopes({}), 'video.upload');
  assert.equal(tiktok.scopes({ TIKTOK_SCOPES: ' , ' }), 'video.upload');
  assert.equal(tiktok.scopes({ TIKTOK_SCOPES: 'video.upload, user.info.basic,user.info.stats,video.list,video.list' }), 'video.upload,user.info.basic,user.info.stats,video.list');
  const url = new URL(tiktok.urlAutorizacion({ env: { TIKTOK_CLIENT_KEY: 'ck', TIKTOK_REDIRECT_URI: 'https://mi.sitio/t', TIKTOK_SCOPES: 'video.upload,video.list' }, state: 's' }));
  assert.equal(url.searchParams.get('scope'), 'video.upload,video.list');
});
