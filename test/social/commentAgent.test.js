const test = require('node:test');
const assert = require('node:assert/strict');
const { decide, handleComment, handleBatch, summarize, detectKeyword, skipReason, invalidReply, firstName, dbStore, buildPrompt, MAX_INTENTOS, esperaReintento } = require('../../services/social/commentAgent');

const { memoryStore, fakeApi, aiSays, IG } = require('./fakeCommentStore');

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

test('handleComment: si falla la respuesta pública queda FAILED con su reintento; si falla solo el privado, queda respondido', async () => {
  const s1 = memoryStore();
  const r1 = await handleComment(IG('GUIA'), { store: s1, api: fakeApi({ failPublic: true }), ai: aiSays({}), now: () => 1000 });
  assert.equal(r1.status, 'reintento');
  assert.equal(r1.intento, 1);
  assert.equal(s1.rows.get('instagram:c1').action, 'FAILED');
  assert.equal(s1.rows.get('instagram:c1').nextTryAt.getTime(), 1000 + 60 * 1000);
  const s2 = memoryStore();
  const r2 = await handleComment(IG('GUIA'), { store: s2, api: fakeApi({ failPrivate: true }), ai: aiSays({}) });
  assert.equal(r2.status, 'respondido');
  assert.equal(r2.privateSent, false);
  assert.match(r2.reason, /privado falló/);
});

test('un comentario que falló se reintenta cuando le toca (antes quedaba sin respuesta para siempre)', async () => {
  let t = 0;
  const store = memoryStore({ clock: () => t });
  let falla = true;
  const calls = [];
  const api = { async replyPublic(c, x) { if (falla) throw new Error('Meta: demasiadas solicitudes'); calls.push(x); }, async replyPrivate() {} };
  const deps = { store, api, ai: aiSays({}), now: () => t };
  assert.equal((await handleComment(IG('GUIA'), deps)).status, 'reintento');
  // Antes de la hora del reintento: nadie lo toca (ni un aviso repetido de Meta).
  t = 30 * 1000;
  assert.equal((await handleComment(IG('GUIA'), deps)).status, 'ya-atendido');
  assert.equal((await store.pendientes()).length, 0);
  // Ya le tocó: el barrido lo devuelve y esta vez Meta contesta.
  t = 61 * 1000;
  falla = false;
  assert.equal((await store.pendientes()).length, 1);
  const r = await handleComment(IG('GUIA'), deps);
  assert.equal(r.status, 'respondido');
  assert.equal(calls.length, 1);
  assert.equal(store.rows.get('instagram:c1').attempts, 2);
});

test(`después de ${MAX_INTENTOS} fallos el comentario va a la bandeja de fallidos y se avisa`, async () => {
  let t = 0;
  const store = memoryStore({ clock: () => t });
  const deps = { store, api: fakeApi({ failPublic: true }), ai: aiSays({}), now: () => t };
  const estados = [];
  for (let i = 0; i < MAX_INTENTOS; i++) {
    const r = await handleComment(IG('GUIA'), deps);
    estados.push(r.status);
    t += 10 * 60 * 1000;
  }
  assert.deepEqual(estados, ['reintento', 'reintento', 'perdido']);
  assert.equal(store.rows.get('instagram:c1').action, 'DEAD');
  assert.equal((await handleComment(IG('GUIA'), deps)).status, 'ya-atendido');
  const aviso = summarize([{ comment: IG('GUIA'), status: 'perdido', keyword: 'GUIA', reason: 'token vencido' }]);
  assert.match(aviso, /no pude responderle a isabelcristina \(pidió GUIA\) después de 3 intentos: token vencido/);
  assert.equal(esperaReintento(1), 60 * 1000);
  assert.equal(esperaReintento(2), 5 * 60 * 1000);
  assert.equal(esperaReintento(9), 5 * 60 * 1000);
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
  // En modo prueba no queda apuntado: una corrida real sí le contesta.
  assert.equal(store.rows.has('instagram:c2'), false);
});

test('handleBatch deja un respiro entre respuestas (para no pasarse del límite de Meta)', async () => {
  const pausas = [];
  const list = [1, 2].map((n) => ({ ...IG('GUIA'), commentId: `c${n}` }));
  await handleBatch(list, { store: memoryStore(), api: fakeApi(), ai: aiSays({}) }, { pausaMs: 500, dormir: async (ms) => { pausas.push(ms); } });
  assert.deepEqual(pausas, [500, 500]);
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

test('dbStore: SQL parametrizado; tomar reclama de forma atómica y record actualiza el resultado', async () => {
  const queries = [];
  let tomarDevuelve = [{ attempts: 2 }];
  const db = { query: async (sql, params) => {
    queries.push([sql, params]);
    if (sql.includes('RETURNING attempts')) return tomarDevuelve;
    if (sql.startsWith('SELECT platform')) return [{ platform: 'facebook', comment_id: 'f1', post_id: 'p1', author: 'Ana', comment_text: 'MAC' }];
    return sql.startsWith('SELECT') ? [{}] : [];
  } };
  const store = dbStore(db);
  assert.equal(await store.seen('instagram', 'c1'), true);
  assert.match(queries[0][0], /action IN \('REPLIED', 'SKIPPED', 'DEAD'\)/);
  await store.apuntar([IG('GUIA')]);
  assert.match(queries[1][0], /'PENDING',0,now\(\)\) ON CONFLICT \(platform, comment_id\) DO NOTHING/);
  assert.equal(await store.tomar(IG('GUIA')), 2);
  assert.match(queries[2][0], /DO UPDATE SET action = 'PENDING', attempts = social.comment_reply.attempts \+ 1/);
  assert.match(queries[2][0], /next_try_at <= now\(\)/);
  tomarDevuelve = [];
  assert.equal(await store.tomar(IG('GUIA')), null);
  const when = new Date(5000);
  await store.record(IG('GUIA'), { action: 'FAILED', keyword: 'GUIA', replyText: 'hola', nextTryAt: when });
  const rec = queries[queries.length - 1];
  assert.match(rec[0], /ON CONFLICT \(platform, comment_id\) DO UPDATE SET action = EXCLUDED.action/);
  assert.deepEqual(rec[1].slice(0, 2), ['instagram', 'c1']);
  assert.equal(rec[1][10], when);
  await store.soltar(IG('GUIA'));
  assert.match(queries[queries.length - 1][0], /DELETE FROM social.comment_reply .* action = 'PENDING'/);
  const pend = await store.pendientes(5);
  assert.deepEqual(pend, [{ platform: 'facebook', commentId: 'f1', postId: 'p1', postText: '', author: 'Ana', text: 'MAC' }]);
  assert.deepEqual(queries[queries.length - 1][1], [5, 5]);
});


test('CITAS (cierre de los videos desde el 29 dic) sigue el flujo de GUÍA, pero "citas" dentro de una frase normal no', async () => {
  for (const t of ['CITAS', 'citas', 'Citas 🙌', 'citas!!', 'Cita', 'Quiero los mensajes CITAS']) assert.equal(detectKeyword(t), 'GUIA', t);
  for (const t of ['yo manejo mis citas en papel', 'tengo muchas citas hoy', 'excitas', 'citación']) assert.equal(detectKeyword(t), null, t);
  const d = await decide(IG('CITAS'), { ai: aiSays({}) });
  assert.match(d.publicText, /Te envié la guía por privado/);
  assert.match(d.privateText, /wa\.me\/573138777115\?text=GU%C3%8DA/, 'al 313 llega GUÍA: el agente de prospectos no cambia');
});

test('"Citas por favor", "info citas": la IA (simulada) entiende que piden lo del video y sale el flujo GUÍA con el WhatsApp', async () => {
  for (const t of ['Citas por favor', 'quiero citas', 'citas porfa', 'Info citas', 'Me pasas lo de las citas?']) {
    const d = await decide(IG(t), { ai: aiSays({ accion: 'PIDE_GUIA' }) });
    assert.equal(d.keyword, 'GUIA', t);
    assert.match(d.privateText, /wa\.me\/573138777115\?text=GU%C3%8DA/, t);
    assert.equal(d.reason, 'IA: pide lo de CITAS');
  }
});

test('si la IA dice PIDE_GUIA en un comentario que no menciona citas, no se manda privado (nadie lo pidió)', async () => {
  const d = await decide(IG('Me encantó el video'), { ai: aiSays({ accion: 'PIDE_GUIA' }) });
  assert.equal(d.keyword, undefined);
  assert.equal(d.privateText, null);
});

test('"manejo mis citas en papel": si la IA responde normal, no hay flujo GUÍA', async () => {
  const d = await decide(IG('manejo mis citas en papel'), { ai: aiSays({ accion: 'RESPONDER', respuesta: '¡Qué bien! ¿Y cuántas se te cruzan a la semana?' }) });
  assert.equal(d.keyword, undefined);
  assert.equal(d.privateText, null);
});

test('mencionaCitas detecta cita(s) con tildes y signos, pero no palabras que solo la contienen', () => {
  const { mencionaCitas } = require('../../services/social/commentAgent');
  for (const t of ['Citas por favor', 'info CÍTAS', 'lo de la cita?']) assert.equal(mencionaCitas(t), true, t);
  for (const t of ['excitas', 'citación', 'hola']) assert.equal(mencionaCitas(t), false, t);
});

test('el prompt le explica a la IA el pedido de CITAS y la opción PIDE_GUIA', () => {
  const p = buildPrompt(IG('Citas por favor'));
  assert.match(p, /comenta CITAS/);
  assert.match(p, /PIDE_GUIA/);
});
