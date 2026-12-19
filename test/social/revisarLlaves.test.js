const test = require('node:test');
const assert = require('node:assert/strict');
const r = require('../../services/social/revisarLlaves');

const env = { IG_ACCESS_TOKEN: 'tok-secreto', IG_BUSINESS_ACCOUNT_ID: '178', YOUTUBE_API_KEY: 'yt-secreto' };

test('revisarLlaves: con llaves vivas dice ✅ y nunca muestra la llave', async () => {
  const urls = [];
  const get = async (url) => { urls.push(url); return /graph/.test(url) ? { username: 'rutadeviajelion' } : { items: [] }; };
  const res = await r.revisarLlaves({ env, get });
  assert.deepEqual(res.map((x) => x.ok), [true, true]);
  assert.match(urls[0], /^https:\/\/graph\.facebook\.com\/v21\.0\/178\?fields=username&access_token=tok-secreto$/);
  assert.match(urls[1], /youtube\/v3\/videos\?part=id&id=.+&key=yt-secreto$/);
  const msg = r.formatLlaves(res);
  assert.match(msg, /✅ Instagram: responde como @rutadeviajelion/);
  assert.match(msg, /✅ YouTube: la llave responde/);
  assert.doesNotMatch(msg, /secreto/);
});

test('revisarLlaves: llave vencida o faltante dice ❌ con el motivo', async () => {
  const get = async () => { throw new Error('Token de Meta vencido o inválido (código 190): hay que generar uno nuevo.'); };
  const ig = await r.revisarInstagram({ env: { ...env, META_GRAPH_BASE_URL: 'http://x' }, get });
  assert.equal(ig.ok, false);
  assert.match(ig.motivo, /código 190/);
  assert.match((await r.revisarInstagram({ env: { FB_PAGE_ACCESS_TOKEN: 't' }, get })).motivo, /falta/);
  const yt = await r.revisarYoutube({ env, get: async () => { throw new Error('API key expired. Please renew the API key.'); } });
  assert.deepEqual([yt.ok, yt.motivo], [false, 'API key expired. Please renew the API key.']);
  assert.match((await r.revisarYoutube({ env: {}, get })).motivo, /falta YOUTUBE_API_KEY/);
  const sinNombre = await r.revisarInstagram({ env, get: async () => ({}) });
  assert.match(sinNombre.motivo, /@¿\?/);
  assert.match(r.formatLlaves([ig]), /❌ Instagram/);
});
