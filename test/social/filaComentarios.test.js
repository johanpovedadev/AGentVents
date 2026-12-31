const test = require('node:test');
const assert = require('node:assert/strict');
const { crearFila } = require('../../services/social/filaComentarios');
const { memoryStore, aiSays, IG } = require('./fakeCommentStore');

const quiet = { error() {} };
const sinPausa = async () => {};

/** Meta falsa que cuenta cuántas respuestas van a la vez (para ver que la fila no la ahoga). */
function metaContadora({ fallaPrimeras = 0, demoraMs = 1 } = {}) {
  const st = { enVuelo: 0, maxEnVuelo: 0, respondidos: new Set(), dobles: 0, intentos: 0 };
  return {
    st,
    async replyPublic(c) {
      const intento = ++st.intentos;
      st.enVuelo++; st.maxEnVuelo = Math.max(st.maxEnVuelo, st.enVuelo);
      await new Promise((r) => setTimeout(r, demoraMs));
      st.enVuelo--;
      if (intento <= fallaPrimeras) throw new Error('Meta: demasiadas solicitudes');
      if (st.respondidos.has(c.commentId)) st.dobles++;
      st.respondidos.add(c.commentId);
    },
    async replyPrivate() {}
  };
}

test('simulacro de video viral: 1.000 comentarios, ninguno se pierde, ninguno doble y nunca más de 2 a la vez', async () => {
  const store = memoryStore();
  const api = metaContadora();
  const fila = crearFila({ deps: { store, api, ai: aiSays({ accion: 'RESPONDER', respuesta: '¡Gracias! ¿De qué ciudad nos ves?' }) }, concurrencia: 2, pausaMs: 0, dormir: sinPausa, log: quiet });
  const lista = Array.from({ length: 1000 }, (_, i) => ({ ...IG(i % 3 ? 'Qué buen video' : 'GUIA'), commentId: `c${i}`, author: `persona${i}` }));
  // Meta manda los avisos en tandas de 25 y repite algunos (pasa de verdad).
  for (let i = 0; i < lista.length; i += 25) await fila.recibir(lista.slice(i, i + 25));
  await fila.recibir(lista.slice(0, 50));
  await fila.vaciar();
  assert.equal(api.st.respondidos.size, 1000);
  assert.equal(api.st.dobles, 0);
  assert.ok(api.st.maxEnVuelo <= 2, `hubo ${api.st.maxEnVuelo} a la vez`);
  assert.equal([...store.rows.values()].filter((r) => r.action === 'REPLIED').length, 1000);
});

test('persistir primero: lo que llega queda apuntado aunque nadie lo haya atendido todavía', async () => {
  const store = memoryStore();
  let soltar;
  const bloqueada = { async replyPublic() { await new Promise((r) => { soltar = r; }); }, async replyPrivate() {} };
  const fila = crearFila({ deps: { store, api: bloqueada, ai: aiSays({}) }, concurrencia: 1, pausaMs: 0, log: quiet });
  await fila.recibir([1, 2, 3].map((n) => ({ ...IG('GUIA'), commentId: `c${n}` })));
  assert.equal(store.rows.size, 3);
  assert.deepEqual(fila.estado(), { esperando: 2, atendiendo: 1 });
  while (!soltar) await new Promise((r) => setImmediate(r));
  soltar();
  fila.parar();
});

test('Meta frena: los que fallan se reintentan en el barrido y al final todos quedan respondidos', async () => {
  let t = 0;
  const store = memoryStore({ clock: () => t });
  const api = metaContadora({ fallaPrimeras: 5 });
  const terminados = [];
  const fila = crearFila({ deps: { store, api, ai: aiSays({}), now: () => t }, concurrencia: 2, pausaMs: 0, log: quiet, alTerminar: async (r) => { terminados.push(...r); } });
  await fila.recibir(Array.from({ length: 10 }, (_, i) => ({ ...IG('GUIA'), commentId: `c${i}` })));
  await fila.vaciar();
  assert.equal(terminados.filter((r) => r.status === 'reintento').length, 5);
  assert.equal(await fila.barrer(), 0, 'antes del minuto no toca reintentar');
  t = 2 * 60 * 1000;
  assert.equal(await fila.barrer(), 5);
  await fila.vaciar();
  assert.equal(api.st.respondidos.size, 10);
  assert.equal(api.st.dobles, 0);
});

test('si la base falla al apuntar o en el barrido, la fila sigue y lo deja en el log', async () => {
  const errores = [];
  const log = { error: (m) => errores.push(m) };
  const store = memoryStore();
  store.apuntar = async () => { throw new Error('Neon dormido'); };
  store.pendientes = async () => { throw new Error('Neon dormido'); };
  const api = metaContadora();
  const fila = crearFila({ deps: { store, api, ai: aiSays({}) }, pausaMs: 0, log });
  assert.equal(await fila.recibir([IG('GUIA')]), 1);
  await fila.vaciar();
  assert.equal(api.st.respondidos.size, 1);
  assert.equal(await fila.barrer(), 0);
  assert.equal(await fila.recibir([]), 0);
  assert.equal(errores.length, 2);
  // Un error raro al atender (la base se cae a la mitad) no tumba la fila: queda para el barrido.
  store.tomar = async () => { throw new Error('conexión perdida'); };
  await fila.recibir([{ ...IG('GUIA'), commentId: 'c2' }]);
  await fila.vaciar();
  assert.match(errores[errores.length - 1], /instagram:c2: conexión perdida/);
});

test('arrancar hace un barrido de una vez y deja el reloj prendido hasta parar', async () => {
  let barridos = 0;
  const store = memoryStore();
  store.pendientes = async () => { barridos++; return []; };
  const fila = crearFila({ deps: { store, api: metaContadora(), ai: aiSays({}) }, barridoMs: 5, log: quiet });
  await fila.arrancar();
  await new Promise((r) => setTimeout(r, 30));
  fila.parar();
  fila.parar();
  const vistos = barridos;
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(vistos >= 2);
  assert.equal(barridos, vistos);
});
