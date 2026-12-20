const test = require('node:test');
const assert = require('node:assert/strict');
const r = require('../../services/social/revisarLlaves');

const env = { IG_ACCESS_TOKEN: 'tok-secreto', IG_BUSINESS_ACCOUNT_ID: '178', YOUTUBE_API_KEY: 'yt-secreto' };

test('revisarLlaves: con llaves vivas dice ✅ y nunca muestra la llave', async () => {
  const urls = [];
  const get = async (url) => { urls.push(url); return /graph/.test(url) ? { username: 'rutadeviajelion' } : { items: [] }; };
  const res = await r.revisarLlaves({ env, get });
  assert.deepEqual(res.slice(0, 2).map((x) => x.ok), [true, true]);
  assert.deepEqual(res.slice(2).map((x) => x.red), ['Instagram publicar reels', 'Instagram música por API', 'Instagram permisos del token']);
  assert.match(urls[0], /^https:\/\/graph\.facebook\.com\/v21\.0\/178\?fields=username&access_token=tok-secreto$/);
  assert.match(urls[1], /youtube\/v3\/videos\?part=id&id=.+&key=yt-secreto$/);
  const msg = r.formatLlaves(res);
  assert.match(msg, /✅ Instagram: responde como @rutadeviajelion/);
  assert.match(msg, /✅ YouTube: la llave responde/);
  assert.doesNotMatch(msg, /secreto/);
  assert.match(msg, /ℹ️ Instagram permisos del token: pon META_APP_ID/);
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

test('revisarPermisosMeta: pregunta sin publicar si puede publicar reels, poner música y qué permisos tiene', async () => {
  const urls = [];
  const ahora = new Date('2026-12-20T00:00:00Z');
  const conApp = { ...env, META_APP_ID: '55', META_APP_SECRET: 'app-secreta' };
  const get = async (url) => {
    urls.push(url);
    if (/debug_token/.test(url)) return { data: { is_valid: true, scopes: ['instagram_basic', 'instagram_content_publish', 'pages_read_engagement'], expires_at: Date.UTC(2027, 1, 15) / 1000 } };
    if (/ig_audio/.test(url)) return { data: [{ id: 1 }, { id: 2 }] };
    return { data: [{ quota_usage: 0 }] };
  };
  const res = await r.revisarPermisosMeta({ env: conApp, get, ahora });
  assert.deepEqual(res.map((x) => x.ok), [true, true, true]);
  assert.match(urls[0], /\/178\/content_publishing_limit\?access_token=tok-secreto$/);
  assert.match(urls[1], /\/ig_audio\?audio_type=music&search_query=pop&user_id=178/);
  assert.match(urls[2], /debug_token\?input_token=tok-secreto&access_token=55%7Capp-secreta$/);
  const msg = r.formatLlaves(res);
  assert.match(msg, /✅ Instagram publicar reels: el token puede publicar \(también sirve para los reels de prueba\)/);
  assert.match(msg, /2 canciones de prueba/);
  assert.match(msg, /tiene los permisos de publicar; vence el 2027-02-15$/);
  assert.doesNotMatch(msg, /secret/);

  const pronto = await r.revisarPermisosMeta({ env: conApp, ahora, get: async (u) => (/debug_token/.test(u) ? { data: { scopes: r.PERMISOS_PUBLICAR, expires_at: Date.UTC(2026, 11, 22) / 1000 } } : { data: {} }) });
  assert.match(pronto[1].motivo, /\(0 canciones/);
  assert.match(pronto[2].motivo, /en menos de una semana/);
  const eterno = await r.revisarPermisosMeta({ env: conApp, get: async (u) => (/debug_token/.test(u) ? { data: { scopes: r.PERMISOS_PUBLICAR, expires_at: 0 } } : null) });
  assert.match(eterno[2].motivo, /no vence$/);
  assert.match(eterno[1].motivo, /\(0 canciones/);
});

test('revisarPermisosMeta: dice qué falta, token inválido, errores y sin llaves', async () => {
  const conApp = { ...env, META_APP_ID: '55', META_APP_SECRET: 's' };
  const falla = async (u) => {
    if (/debug_token/.test(u)) return { data: { is_valid: true, scopes: ['instagram_basic'], expires_at: 0 } };
    throw new Error('(#10) Application does not have permission for this action');
  };
  const res = await r.revisarPermisosMeta({ env: conApp, get: falla });
  assert.deepEqual(res.map((x) => x.ok), [false, false, false]);
  assert.match(res[0].motivo, /Falta instagram_content_publish/);
  assert.match(res[1].motivo, /salen con el audio del video/);
  assert.match(res[2].motivo, /faltan instagram_content_publish, pages_read_engagement \(no vence\)/);
  const invalido = await r.revisarPermisosMeta({ env: conApp, get: async (u) => (/debug_token/.test(u) ? { data: { is_valid: false } } : {}) });
  assert.match(invalido[2].motivo, /ya no es válido/);
  const sinDatos = await r.revisarPermisosMeta({ env: conApp, get: async (u) => (/debug_token/.test(u) ? {} : {}) });
  assert.match(sinDatos[2].motivo, /faltan instagram_basic/);
  const errorDebug = await r.revisarPermisosMeta({ env: conApp, get: async (u) => { if (/debug_token/.test(u)) throw new Error('app secreta mala'); return {}; } });
  assert.match(errorDebug[2].motivo, /no pude leer los permisos: app secreta mala/);
  assert.deepEqual(await r.revisarPermisosMeta({ env: {} }), []);
  const caido = await r.revisarLlaves({ env, get: async () => { throw new Error('caído'); } });
  assert.equal(caido.length, 2, 'si Instagram no responde no pregunta permisos');
});
