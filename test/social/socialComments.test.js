const test = require('node:test');
const assert = require('node:assert/strict');
const sc = require('../../services/social/connectors/socialComments');

const NOW = Date.parse('2026-12-12T22:00:00Z');
const RECENT = '2026-12-12T20:00:00+0000';
const OLD = '2026-11-01T20:00:00+0000';
const ENV = { FB_PAGE_ACCESS_TOKEN: 't', FB_PAGE_ID: 'PAGE', IG_BUSINESS_ACCOUNT_ID: 'IG' };

function router(map) {
  return async (url) => {
    const key = Object.keys(map).find((k) => url.includes(k));
    if (!key) throw new Error(`URL inesperada ${url}`);
    return map[key];
  };
}
function fakeFetch(responses) {
  const calls = [];
  const impl = async (url, opts = {}) => {
    calls.push({ url, opts });
    const r = responses.shift() || { ok: true, body: {} };
    return { ok: r.ok !== false, status: r.status || 200, json: async () => r.body };
  };
  impl.calls = calls;
  return impl;
}

test('sin token o sin ids: no consulta y dice qué falta', async () => {
  assert.match((await sc.instagramComments({ env: {} })).skipped, /IG_BUSINESS_ACCOUNT_ID/);
  assert.match((await sc.facebookComments({ env: {} })).skipped, /FB_PAGE_ID/);
  assert.match((await sc.youtubeComments({ env: {} })).skipped, /OAuth de YouTube/);
});

test('Instagram: trae solo comentarios recientes de otros y sin respuesta de la cuenta', async () => {
  const get = router({
    '/IG?fields=username': { username: 'rutadeviajelion' },
    '/IG/media': { data: [{ id: 'm1', caption: 'Punch', timestamp: RECENT }, { id: 'm0', caption: 'viejo', timestamp: OLD }] },
    '/m1/comments': { data: [
      { id: 'c1', text: 'Guia', username: 'isa', timestamp: RECENT },
      { id: 'c2', text: 'ya respondido', username: 'ana', timestamp: RECENT, replies: { data: [{ username: 'rutadeviajelion' }] } },
      { id: 'c3', text: 'mío', username: 'rutadeviajelion', timestamp: RECENT },
      { id: 'c4', text: 'viejo', username: 'leo', timestamp: OLD }
    ] }
  });
  const r = await sc.instagramComments({ env: ENV, get, now: NOW });
  assert.deepEqual(r.comments.map((c) => c.commentId), ['c1']);
  assert.equal(r.comments[0].postText, 'Punch');
});

test('Facebook: publicaciones y reels; ignora los de la página y los ya respondidos', async () => {
  const get = router({
    '/PAGE/posts': { data: [{ id: 'p1', message: 'post', created_time: RECENT }] },
    '/PAGE/video_reels': { data: [{ id: 'r1', description: 'reel', created_time: RECENT }] },
    '/p1/comments': { data: [{ id: 'f1', message: 'MAC', from: { id: 'u', name: 'Ana' }, created_time: RECENT }] },
    '/r1/comments': { data: [
      { id: 'f2', message: 'hola', from: { id: 'PAGE' }, created_time: RECENT },
      { id: 'f3', message: 'otra', from: { id: 'u2', name: 'Leo' }, created_time: RECENT, comments: { data: [{ from: { id: 'PAGE' } }] } }
    ] }
  });
  const r = await sc.facebookComments({ env: ENV, get, now: NOW });
  assert.deepEqual(r.comments.map((c) => c.commentId), ['f1']);
});

test('Facebook: si los reels fallan, sigue con las publicaciones', async () => {
  const get = async (url) => {
    if (url.includes('video_reels')) throw new Error('sin permiso');
    if (url.includes('/PAGE/posts')) return { data: [] };
    return { data: [] };
  };
  const r = await sc.facebookComments({ env: ENV, get, now: NOW });
  assert.deepEqual(r.comments, []);
});

test('YouTube: renueva el token y trae hilos recientes sin respuesta del canal', async () => {
  const env = { YOUTUBE_CLIENT_ID: 'a', YOUTUBE_CLIENT_SECRET: 'b', YOUTUBE_REFRESH_TOKEN: 'c', YOUTUBE_CHANNEL_ID: 'CH' };
  const thread = (id, author, extra = {}) => ({ snippet: { videoId: 'v1', topLevelComment: { id, snippet: { publishedAt: '2026-12-12T20:00:00Z', authorDisplayName: `@${author}`, authorChannelId: { value: author }, textOriginal: 'Hasta los animales son pailas' } } }, ...extra });
  const fetchImpl = fakeFetch([
    { body: { access_token: 'AT' } },
    { body: { items: [thread('y1', 'nanda'), thread('y2', 'CH'), thread('y3', 'leo', { replies: { comments: [{ snippet: { authorChannelId: { value: 'CH' } } }] } })] } }
  ]);
  const r = await sc.youtubeComments({ env, fetchImpl, now: NOW });
  assert.equal(r.accessToken, 'AT');
  assert.deepEqual(r.comments.map((c) => c.commentId), ['y1']);
  assert.equal(r.comments[0].author, 'nanda');
  assert.equal(fetchImpl.calls[1].opts.headers.Authorization, 'Bearer AT');
});

test('YouTube: si la API falla, lanza el mensaje de error', async () => {
  const env = { YOUTUBE_CLIENT_ID: 'a', YOUTUBE_CLIENT_SECRET: 'b', YOUTUBE_REFRESH_TOKEN: 'c', YOUTUBE_CHANNEL_ID: 'CH' };
  const fetchImpl = fakeFetch([{ ok: false, status: 403, body: { error: { message: 'cuota agotada' } } }]);
  await assert.rejects(sc.youtubeComments({ env, fetchImpl, accessToken: 'AT', now: NOW }), /cuota agotada/);
});

test('replyPublic llama al endpoint correcto de cada red', async () => {
  const f = fakeFetch([{}, {}, {}]);
  await sc.replyPublic({ platform: 'instagram', commentId: 'c1' }, 'hola', { env: ENV, fetchImpl: f });
  await sc.replyPublic({ platform: 'facebook', commentId: 'f1' }, 'hola', { env: ENV, fetchImpl: f });
  await sc.replyPublic({ platform: 'youtube', commentId: 'y1' }, 'hola', { env: ENV, fetchImpl: f, youtubeToken: 'AT' });
  assert.match(f.calls[0].url, /\/c1\/replies$/);
  assert.match(f.calls[1].url, /\/f1\/comments$/);
  assert.match(f.calls[2].url, /youtube\/v3\/comments/);
  assert.equal(JSON.parse(f.calls[2].opts.body).snippet.parentId, 'y1');
  await assert.rejects(sc.replyPublic({ platform: 'tiktok', commentId: 'x' }, 'hola', { env: ENV, fetchImpl: f }), /tiktok/);
});

test('replyPrivate usa "private reply" de Meta y no hace nada en YouTube', async () => {
  const f = fakeFetch([{}, {}]);
  await sc.replyPrivate({ platform: 'instagram', commentId: 'c1' }, 'hola', { env: ENV, fetchImpl: f });
  await sc.replyPrivate({ platform: 'facebook', commentId: 'f1' }, 'hola', { env: ENV, fetchImpl: f });
  assert.match(f.calls[0].url, /\/IG\/messages/);
  assert.deepEqual(JSON.parse(f.calls[0].opts.body).recipient, { comment_id: 'c1' });
  assert.match(f.calls[1].url, /\/PAGE\/messages/);
  assert.equal(await sc.replyPrivate({ platform: 'youtube', commentId: 'y' }, 'x', { env: ENV, fetchImpl: f }), null);
});

test('errores de Meta al responder suben con su mensaje', async () => {
  const f = fakeFetch([{ ok: false, status: 400, body: { error: { message: 'permiso faltante' } } }, { ok: false, status: 400, body: { error: { message: 'fuera de la ventana' } } }]);
  await assert.rejects(sc.replyPublic({ platform: 'instagram', commentId: 'c1' }, 'x', { env: ENV, fetchImpl: f }), /permiso faltante/);
  await assert.rejects(sc.replyPrivate({ platform: 'facebook', commentId: 'c1' }, 'x', { env: ENV, fetchImpl: f }), /fuera de la ventana/);
});
