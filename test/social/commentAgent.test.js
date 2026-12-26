const test = require('node:test');
const assert = require('node:assert/strict');
const { decide, handleComment, handleBatch, summarize, detectKeyword, skipReason, invalidReply, firstName, dbStore, buildPrompt } = require('../../services/social/commentAgent');

// IA simulada: nunca se gastan tokens reales en pruebas.
const aiSays = (obj) => async () => (typeof obj === 'string' ? obj : JSON.stringify(obj));
const IG = (text, extra = {}) => ({ platform: 'instagram', commentId: 'c1', postId: 'p1', postText: 'Punch', author: 'isabelcristina', text, ...extra });

function memoryStore() {
  const rows = new Map();
  return {
    rows,
    async seen(p, id) { return rows.has(`${p}:${id}`); },
    async record(c, r) { if (!rows.has(`${c.platform}:${c.commentId}`)) rows.set(`${c.platform}:${c.commentId}`, r); }
  };
}
function fakeApi({ failPublic = false, failPrivate = false } = {}) {
  const calls = { public: [], private: [] };
  return {
    calls,
    async replyPublic(c, t) { if (failPublic) throw new Error('token vencido'); calls.public.push([c.commentId, t]); },
    async replyPrivate(c, t) { if (failPrivate) throw new Error('fuera de la ventana'); calls.private.push([c.commentId, t]); }
  };
}

test('detecta GUÍA, MAC y FUNDADOR con o sin tilde, y no confunde "macarrones"', () => {
  assert.equal(detectKeyword('Guia'), 'GUIA');
  assert.equal(detectKeyword('quiero la guía porfa'), 'GUIA');
  assert.equal(detectKeyword('MAC'), 'MAC');
  assert.equal(detectKeyword('tengo un macbook 2015'), 'MAC');
  assert.equal(detectKeyword('FUNDADOR'), 'FUNDADOR');
  assert.equal(detectKeyword('me gustan los macarrones'), null);
  assert.equal(detectKeyword('guiado por la fe'), null);
});

test('salta comentarios vacíos, con links o con pinta de spam', () => {
  assert.equal(skipReason(''), 'vacío o solo sticker');
  assert.equal(skipReason('mira www.oferta.com'), 'trae un link');
  assert.equal(skipReason('Gana dinero desde casa'), 'parece spam');
  assert.equal(skipReason('Qué lindo 😢'), null);
});

test('la respuesta de la IA debe ser corta, con pregunta, sin precio ni link', () => {
  assert.equal(invalidReply('¡Gracias! ¿Y tú qué opinas?'), null);
  assert.equal(invalidReply('Gracias'), 'sin pregunta abierta');
  assert.equal(invalidReply('Vale $50.000, ¿te sirve?'), 'trae precio');
  assert.equal(invalidReply('Mira wa.me/57 ¿sí?'), 'trae link');
  assert.equal(invalidReply('x'.repeat(230) + '?'), 'muy larga');
});

test('firstName saca el nombre del usuario', () => {
  assert.equal(firstName('isabelcristinamontoya'), 'Isabelcristinamontoya');
  assert.equal(firstName('@juan.perez'), 'Juan');
  assert.equal(firstName('María López'), 'María');
  assert.equal(firstName(''), '');
});

test('GUÍA en Instagram: respuesta pública con pregunta abierta + privado con el WhatsApp, sin llamar a la IA', async () => {
  let aiCalled = false;
  const d = await decide(IG('Guia'), { ai: async () => { aiCalled = true; return '{}'; } });
  assert.equal(aiCalled, false);
  assert.equal(d.keyword, 'GUIA');
  assert.match(d.publicText, /Te envié la guía por privado/);
  assert.match(d.publicText, /\?/);
  assert.match(d.privateText, /313 877 7115/);
  assert.match(d.privateText, /wa\.me\/573138777115\?text=GU%C3%8DA/);
  assert.match(d.privateText, /Allá te llega/);
  // La pregunta del negocio ya no va en el privado: la hace el agente del 313 cuando llega a WhatsApp.
  assert.doesNotMatch(d.privateText, /qué negocio/);
  assert.doesNotMatch(d.privateText, /\.pdf/i);
});

test('Flujo GUÍA en Facebook: igual que Instagram (público "te envié la guía por privado" + privado con el enlace)', async () => {
  const d = await decide({ ...IG('quiero la guía'), platform: 'facebook', author: 'Ana Ruiz' }, { ai: aiSays({}) });
  assert.match(d.publicText, /^¡Listo, Ana! Te envié la guía por privado/);
  assert.match(d.privateText, /^Hola Ana 👋 soy Johan/);
  assert.match(d.privateText, /wa\.me\/573138777115/);
});

test('Flujo GUÍA en TikTok: sin API, quedan los textos para pegar a mano, sin precios', () => {
  const { TEXTOS_TIKTOK_GUIA } = require('../../services/social/commentAgent');
  assert.match(TEXTOS_TIKTOK_GUIA.respuestaPublica, /GUÍA al 313 877 7115/);
  assert.match(TEXTOS_TIKTOK_GUIA.privado, /313 877 7115/);
  for (const t of Object.values(TEXTOS_TIKTOK_GUIA)) assert.equal(invalidReply(`${t} ?`), null);
});

test('GUÍA en YouTube: no hay privado, el WhatsApp va en la respuesta pública', async () => {
  const d = await decide({ ...IG('guía'), platform: 'youtube' }, { ai: aiSays({}) });
  assert.equal(d.privateText, null);
  assert.match(d.publicText, /313 877 7115/);
  assert.match(d.publicText, /Escríbeme GUÍA al 313 877 7115 y allá te llega/);
});

test('MAC en Facebook: privado de revisión gratis; MAC en YouTube: pide el año en público', async () => {
  const fb = await decide({ ...IG('MAC'), platform: 'facebook' }, { ai: aiSays({}) });
  assert.match(fb.privateText, /revisión gratis/);
  const yt = await decide({ ...IG('mac'), platform: 'youtube' }, { ai: aiSays({}) });
  assert.match(yt.publicText, /año de tu Mac/);
});

test('comentario normal: usa la respuesta de la IA si cumple las reglas', async () => {
  const d = await decide(IG('Hasta los animales son pailas'), { ai: aiSays({ accion: 'RESPONDER', respuesta: 'Jajaja 😅 ¿Te ha pasado que un negocio no te conteste?' }) });
  assert.equal(d.action, 'REPLY');
  assert.match(d.publicText, /negocio no te conteste/);
});

test('si la IA se sale de las reglas o falla, usa una respuesta segura de respaldo', async () => {
  const conPrecio = await decide(IG('¿cuánto cuesta?'), { ai: aiSays({ accion: 'RESPONDER', respuesta: 'Cuesta $39.000 ¿te sirve?' }) });
  assert.match(conPrecio.reason, /respaldo/);
  assert.doesNotMatch(conPrecio.publicText, /\$/);
  const rota = await decide(IG('hola'), { ai: async () => { throw new Error('sin cuota'); } });
  assert.equal(rota.action, 'REPLY');
  assert.match(rota.reason, /respaldo/);
  const basura = await decide(IG('hola'), { ai: aiSays('no es json') });
  assert.match(basura.reason, /respaldo/);
});

test('si la IA dice SALTAR (tema delicado), no responde', async () => {
  const d = await decide(IG('comentario delicado'), { ai: aiSays({ accion: 'SALTAR', motivo: 'tema personal' }) });
  assert.equal(d.action, 'SKIP');
  assert.match(d.reason, /tema personal/);
});

test('el prompt lleva las reglas y el comentario', () => {
  const p = buildPrompt(IG('Qué lindo'));
  assert.match(p, /Nunca des precios/);
  assert.match(p, /pregunta abierta/);
  assert.match(p, /Qué lindo/);
});

test('handleComment responde, manda el privado y lo anota; la segunda vez no repite (idempotencia)', async () => {
  const store = memoryStore();
  const api = fakeApi();
  const deps = { store, api, ai: aiSays({}) };
  const r1 = await handleComment(IG('GUIA'), deps);
  assert.equal(r1.status, 'respondido');
  assert.equal(r1.privateSent, true);
  assert.equal(api.calls.public.length, 1);
  assert.equal(api.calls.private.length, 1);
  const r2 = await handleComment(IG('GUIA'), deps);
  assert.equal(r2.status, 'ya-atendido');
  assert.equal(api.calls.public.length, 1);
});

test('handleComment: si falla la respuesta pública lo anota como FAILED; si falla solo el privado, queda respondido', async () => {
  const s1 = memoryStore();
  const r1 = await handleComment(IG('GUIA'), { store: s1, api: fakeApi({ failPublic: true }), ai: aiSays({}) });
  assert.equal(r1.status, 'error');
  assert.equal(s1.rows.get('instagram:c1').action, 'FAILED');
  const s2 = memoryStore();
  const r2 = await handleComment(IG('GUIA'), { store: s2, api: fakeApi({ failPrivate: true }), ai: aiSays({}) });
  assert.equal(r2.status, 'respondido');
  assert.equal(r2.privateSent, false);
  assert.match(r2.reason, /privado falló/);
});

test('handleComment: saltados se anotan; en modo prueba no responde nada', async () => {
  const store = memoryStore();
  const api = fakeApi();
  const s = await handleComment(IG('mira www.x.com'), { store, api, ai: aiSays({}) });
  assert.equal(s.status, 'saltado');
  assert.equal(store.rows.get('instagram:c1').action, 'SKIPPED');
  const p = await handleComment({ ...IG('GUIA'), commentId: 'c2' }, { store, api, ai: aiSays({}), dryRun: true });
  assert.equal(p.status, 'prueba');
  assert.equal(api.calls.public.length, 0);
});

test('handleBatch respeta el tope y turna las preguntas; summarize avisa leads y errores', async () => {
  const store = memoryStore();
  const api = fakeApi();
  const list = [1, 2, 3].map((n) => ({ ...IG('GUIA'), commentId: `c${n}`, author: `user${n}` }));
  const res = await handleBatch(list, { store, api, ai: aiSays({}) }, { max: 2 });
  assert.equal(res.length, 2);
  assert.notEqual(api.calls.public[0][1], api.calls.public[1][1]);
  const text = summarize(res);
  assert.match(text, /2 respondidos/);
  assert.match(text, /User1 pidió GUIA|user1 pidió GUIA/);
  assert.equal(summarize([]), null);
  const err = summarize([{ status: 'error', reason: 'token vencido', comment: IG('x') }]);
  assert.match(err, /token vencido/);
});

test('dbStore usa SQL parametrizado e idempotente (ON CONFLICT)', async () => {
  const queries = [];
  const db = { query: async (sql, params) => { queries.push([sql, params]); return sql.startsWith('SELECT') ? [{}] : []; } };
  const store = dbStore(db);
  assert.equal(await store.seen('instagram', 'c1'), true);
  await store.record(IG('GUIA'), { action: 'REPLIED', keyword: 'GUIA', replyText: 'hola', privateSent: true });
  assert.match(queries[1][0], /ON CONFLICT \(platform, comment_id\) DO NOTHING/);
  assert.deepEqual(queries[1][1].slice(0, 2), ['instagram', 'c1']);
});
