const test = require('node:test');
const assert = require('node:assert/strict');

function fresh() {
  delete require.cache[require.resolve('../services/metaPublisher')];
  return require('../services/metaPublisher');
}

test('reel de Instagram: crea, espera a que esté listo y publica', async () => {
  process.env.IG_BUSINESS_ACCOUNT_ID = '17'; process.env.FB_PAGE_ACCESS_TOKEN = 'tk';
  const m = fresh();
  const calls = [];
  let estado = 0;
  global.fetch = async (url, opts = {}) => {
    calls.push(url);
    if (url.endsWith('/17/media')) { assert.equal(opts.body.get('media_type'), 'REELS'); return { ok: true, status: 200, json: async () => ({ id: 'c1' }) }; }
    if (url.includes('/c1?fields=status_code')) { estado += 1; return { ok: true, status: 200, json: async () => ({ status_code: estado < 2 ? 'IN_PROGRESS' : 'FINISHED' }) }; }
    return { ok: true, status: 200, json: async () => ({ id: 'p1' }) };
  };
  const r = await m.publishInstagramReel({ videoUrl: 'https://x/v.mp4', texto: 'hola', esperar: { tries: 5, delayMs: 0, sleep: async () => {} } });
  assert.deepEqual(r, { success: true, data: { id: 'p1' } });
  assert.ok(calls.some((u) => u.endsWith('/media_publish')));
});

test('reel que no termina de procesar: no publica', async () => {
  process.env.IG_BUSINESS_ACCOUNT_ID = '17'; process.env.FB_PAGE_ACCESS_TOKEN = 'tk';
  const m = fresh();
  global.fetch = async (url) => (url.endsWith('/media')
    ? { ok: true, status: 200, json: async () => ({ id: 'c1' }) }
    : { ok: true, status: 200, json: async () => ({ status_code: 'ERROR' }) });
  const r = await m.publishInstagramReel({ videoUrl: 'https://x/v.mp4', esperar: { tries: 2, delayMs: 0, sleep: async () => {} } });
  assert.equal(r.success, false);
  assert.match(r.error, /ERROR/);
});

test('Facebook: foto va a /photos y video a /videos', async () => {
  process.env.FB_PAGE_ID = '9'; process.env.FB_PAGE_ACCESS_TOKEN = 'tk';
  const m = fresh();
  const urls = [];
  global.fetch = async (url, opts) => { urls.push([url, opts.body]); return { ok: true, status: 200, json: async () => ({ id: 'x', post_id: 'px' }) }; };
  assert.equal((await m.publishFacebookMedia({ imagenUrl: 'https://x/a.jpg', texto: 't' })).data.id, 'px');
  await m.publishFacebookMedia({ videoUrl: 'https://x/v.mp4', texto: 't' });
  assert.ok(urls[0][0].endsWith('/9/photos') && urls[0][1].get('url') === 'https://x/a.jpg');
  assert.ok(urls[1][0].endsWith('/9/videos') && urls[1][1].get('file_url') === 'https://x/v.mp4');
  assert.equal((await m.publishFacebookMedia({ texto: 'sin archivo' })).success, false);
});
