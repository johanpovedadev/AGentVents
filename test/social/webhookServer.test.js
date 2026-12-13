const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { createWebhookServer, validSignature, commentsFromPayload } = require('../../services/social/webhookServer');

const SECRET = 'secreto-de-prueba';
const sign = (body) => 'sha256=' + crypto.createHmac('sha256', SECRET).update(body).digest('hex');
const quiet = { warn() {}, error() {} };

async function withServer(onComments, fn) {
  const server = createWebhookServer({ verifyToken: 'tok', appSecret: SECRET, pageId: 'PAGE', igId: 'IG', onComments, log: quiet });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await fn(base); } finally { await new Promise((r) => server.close(r)); }
}

const IG_PAYLOAD = { object: 'instagram', entry: [{ changes: [{ field: 'comments', value: { id: 'c9', text: 'Guia', from: { id: 'u1', username: 'isa' }, media: { id: 'm1' } } }] }] };

test('validSignature acepta solo la firma correcta', () => {
  const body = Buffer.from('{"a":1}');
  assert.equal(validSignature(body, sign(body), SECRET), true);
  assert.equal(validSignature(body, 'sha256=000', SECRET), false);
  assert.equal(validSignature(body, undefined, SECRET), false);
  assert.equal(validSignature(body, sign(body), ''), false);
});

test('commentsFromPayload: Instagram y Facebook; ignora los propios y lo que no es comentario nuevo', () => {
  const ig = commentsFromPayload(IG_PAYLOAD, { igId: 'IG' });
  assert.deepEqual(ig[0], { platform: 'instagram', commentId: 'c9', postId: 'm1', postText: '', author: 'isa', text: 'Guia' });
  const own = commentsFromPayload({ object: 'instagram', entry: [{ changes: [{ field: 'comments', value: { id: 'c1', from: { id: 'IG' } } }] }] }, { igId: 'IG' });
  assert.equal(own.length, 0);
  const fb = commentsFromPayload({ object: 'page', entry: [{ changes: [
    { field: 'feed', value: { item: 'comment', verb: 'add', comment_id: 'f1', post_id: 'p1', message: 'MAC', from: { id: 'u2', name: 'Ana Ruiz' } } },
    { field: 'feed', value: { item: 'comment', verb: 'edited', comment_id: 'f2' } },
    { field: 'feed', value: { item: 'reaction', verb: 'add' } },
    { field: 'feed', value: { item: 'comment', verb: 'add', comment_id: 'f3', from: { id: 'PAGE' } } }
  ] }] }, { pageId: 'PAGE' });
  assert.equal(fb.length, 1);
  assert.equal(fb[0].author, 'Ana Ruiz');
  assert.equal(commentsFromPayload(null).length, 0);
});

test('GET /hooks/meta: devuelve el challenge solo con el token correcto', async () => {
  await withServer(() => {}, async (base) => {
    const ok = await fetch(`${base}/hooks/meta?hub.mode=subscribe&hub.verify_token=tok&hub.challenge=123`);
    assert.equal(ok.status, 200);
    assert.equal(await ok.text(), '123');
    const bad = await fetch(`${base}/hooks/meta?hub.mode=subscribe&hub.verify_token=otro&hub.challenge=123`);
    assert.equal(bad.status, 403);
    const other = await fetch(`${base}/otra`);
    assert.equal(other.status, 404);
  });
});

test('POST /hooks/meta: con firma válida responde 200 y pasa el comentario al agente; sin firma, 401', async () => {
  const received = [];
  await withServer(async (list) => { received.push(...list); }, async (base) => {
    const body = JSON.stringify(IG_PAYLOAD);
    const ok = await fetch(`${base}/hooks/meta`, { method: 'POST', body, headers: { 'X-Hub-Signature-256': sign(Buffer.from(body)) } });
    assert.equal(ok.status, 200);
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(received.length, 1);
    assert.equal(received[0].commentId, 'c9');
    const bad = await fetch(`${base}/hooks/meta`, { method: 'POST', body, headers: { 'X-Hub-Signature-256': 'sha256=falsa' } });
    assert.equal(bad.status, 401);
    const put = await fetch(`${base}/hooks/meta`, { method: 'PUT' });
    assert.equal(put.status, 405);
  });
});

test('POST con JSON roto o sin comentarios: responde 200 y no llama al agente', async () => {
  let calls = 0;
  await withServer(async () => { calls++; }, async (base) => {
    const body = 'no-json';
    const r = await fetch(`${base}/hooks/meta`, { method: 'POST', body, headers: { 'X-Hub-Signature-256': sign(Buffer.from(body)) } });
    assert.equal(r.status, 200);
    await new Promise((res) => setTimeout(res, 30));
    assert.equal(calls, 0);
  });
});
