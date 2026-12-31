const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { activate, setEnv } = require('../../scripts/activarComentarios');

function fakeFetch(map) {
  const calls = [];
  const impl = async (url, opts = {}) => {
    calls.push({ url, opts });
    const key = Object.keys(map).find((k) => url.includes(k));
    const r = key ? map[key] : { status: 404, body: { error: { message: 'no' } } };
    return { ok: (r.status || 200) < 400, status: r.status || 200, json: async () => r.body };
  };
  impl.calls = calls;
  return impl;
}

test('setEnv reemplaza o agrega la clave', () => {
  assert.equal(setEnv('A=1\nB=2\n', 'B', '3'), 'A=1\nB=3\n');
  assert.equal(setEnv('A=1', 'C', '9'), 'A=1\nC=9\n');
  assert.equal(setEnv('', 'C', '9'), '\nC=9\n'.replace(/^\n/, '\n'));
});

test('activate: token largo → token de página → Instagram → suscripción → .env (sin mostrar llaves)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-'));
  const envPath = path.join(dir, '.env');
  fs.writeFileSync(envPath, 'GEMINI_API_KEY=x\nFB_PAGE_ID=viejo\n');
  const f = fakeFetch({
    'oauth/access_token': { body: { access_token: 'LARGO' } },
    '/me/accounts': { body: { data: [{ id: '575993766076127', name: 'Ruta De Viaje Lion', access_token: 'PAGINA' }] } },
    'instagram_business_account': { body: { instagram_business_account: { id: 'IG1', username: 'rutadeviajelion' } } },
    '/subscribed_apps': { body: { success: true } }
  });
  const r = await activate({ appSecret: 'S', userToken: 'U', verifyToken: 'V', pageId: '575993766076127' }, { fetchImpl: f, envPath });
  assert.deepEqual(r, { page: 'Ruta De Viaje Lion', instagram: '@rutadeviajelion', pageSubscribed: true, subscribeError: null });
  const env = fs.readFileSync(envPath, 'utf8');
  assert.match(env, /^GEMINI_API_KEY=x$/m);
  assert.match(env, /^FB_PAGE_ID=575993766076127$/m);
  assert.match(env, /^FB_PAGE_ACCESS_TOKEN=PAGINA$/m);
  assert.match(env, /^IG_BUSINESS_ACCOUNT_ID=IG1$/m);
  assert.match(env, /^META_WEBHOOK_VERIFY_TOKEN=V$/m);
  assert.match(f.calls[3].opts.body, /subscribed_fields=feed/);
});

test('activate: falla clara si faltan datos o el token no ve la página', async () => {
  await assert.rejects(activate({}), /Faltan datos/);
  const f = fakeFetch({ 'oauth/access_token': { body: { access_token: 'L' } }, '/me/accounts': { body: { data: [] } } });
  await assert.rejects(activate({ appSecret: 'S', userToken: 'U', verifyToken: 'V', pageId: '1' }, { fetchImpl: f, envPath: '/tmp/no' }), /no tiene acceso a la página/);
  const bad = fakeFetch({ 'oauth/access_token': { status: 400, body: { error: { message: 'token inválido' } } } });
  await assert.rejects(activate({ appSecret: 'S', userToken: 'U', verifyToken: 'V', pageId: '1' }, { fetchImpl: bad }), /token inválido/);
});

test('activate: si la suscripción falla, lo informa pero guarda las llaves', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-'));
  const envPath = path.join(dir, '.env');
  const f = fakeFetch({
    'oauth/access_token': { body: { access_token: 'L' } },
    '/me/accounts': { body: { data: [{ id: '9', name: 'P', access_token: 'PT' }] } },
    'instagram_business_account': { body: {} },
    '/subscribed_apps': { status: 403, body: { error: { message: 'falta pages_manage_metadata' } } }
  });
  const r = await activate({ appSecret: 'S', userToken: 'U', verifyToken: 'V', pageId: '9' }, { fetchImpl: f, envPath });
  assert.equal(r.pageSubscribed, false);
  assert.match(r.subscribeError, /pages_manage_metadata/);
  assert.equal(r.instagram, null);
  assert.match(fs.readFileSync(envPath, 'utf8'), /FB_PAGE_ACCESS_TOKEN=PT/);
});

test('restartAndCheck reinicia el receptor y prueba el timbre con la frase guardada', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av-'));
  const envPath = path.join(dir, '.env');
  fs.writeFileSync(envPath, 'META_WEBHOOK_VERIFY_TOKEN=lion-abc\n');
  const cmds = [];
  const run = (c) => { cmds.push(c); if (c.includes('restart')) throw new Error('no existe'); return ''; };
  let asked = '';
  const fetchImpl = async (u) => { asked = u; return { status: 200 }; };
  const status = await (require('../../scripts/activarComentarios').restartAndCheck)({ envPath, run, fetchImpl, wait: 0 });
  assert.equal(status, 200);
  assert.ok(cmds.some((c) => c.includes('pm2 start')), 'si restart falla, lo arranca');
  assert.match(asked, /hub\.verify_token=lion-abc/);
  const down = await (require('../../scripts/activarComentarios').restartAndCheck)({ envPath, run: () => '', fetchImpl: async () => { throw new Error('x'); }, wait: 0 });
  assert.equal(down, 0);
});

test('subscribeInstagram suscribe la app a comments de Instagram con token de app', async () => {
  const { subscribeInstagram } = require('../../scripts/activarComentarios');
  const f = fakeFetch({ '/subscriptions': { body: { success: true } } });
  const r = await subscribeInstagram({ appSecret: 'S', verifyToken: 'V', callbackUrl: 'https://x.test/hooks/meta' }, { fetchImpl: f });
  assert.deepEqual(r, { ok: true, error: null });
  const body = f.calls[0].opts.body;
  assert.match(body, /object=instagram/);
  assert.match(body, /fields=comments/);
  assert.match(body, /verify_token=V/);
  assert.match(body, /callback_url=https%3A%2F%2Fx.test%2Fhooks%2Fmeta/);
  assert.match(body, /access_token=\d+%7CS/);
  const bad = fakeFetch({ '/subscriptions': { status: 400, body: { error: { message: 'callback no verificó' } } } });
  const r2 = await subscribeInstagram({ appSecret: 'S', verifyToken: 'V', callbackUrl: 'https://x' }, { fetchImpl: bad });
  assert.deepEqual(r2, { ok: false, error: 'callback no verificó' });
});

test('subscribeFacebook suscribe la app a feed de la página', async () => {
  const { subscribeFacebook } = require('../../scripts/activarComentarios');
  const f = fakeFetch({ '/subscriptions': { body: { success: true } } });
  const r = await subscribeFacebook({ appSecret: 'S', verifyToken: 'V', callbackUrl: 'https://x.test/hooks/meta' }, { fetchImpl: f });
  assert.deepEqual(r, { ok: true, error: null });
  assert.match(f.calls[0].opts.body, /object=page/);
  assert.match(f.calls[0].opts.body, /fields=feed/);
});
