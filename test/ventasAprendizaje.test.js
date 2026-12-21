// Qué mensajes de ventas funcionan: con IA simulada (nunca la real) y conversaciones de mentira.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const A = require('../services/ventasAprendizaje');
const plan = require('../services/followUpPlan');
const { main } = require('../scripts/estadisticasVentas');

const juez = async (prompt) => JSON.stringify(/NEGOCIO: (Gracias por comunicarte|¡Bienvenida a)/.test(prompt)
  ? { respondio: 'automatico', motivo: 'saludo automático' } : { respondio: 'persona', motivo: 'contestó' });
const mem = (init = null) => { let d = init; return { load: () => d, save: (x) => { d = JSON.parse(JSON.stringify(x)); return 'mem'; }, get: () => d }; };
const out = (body, sentAt) => ({ direction: 'OUTBOUND', body, sentAt });
const inn = (body, sentAt) => ({ direction: 'INBOUND', body, sentAt });

const CORTO_QUE_SI = 'Hola, equipo de Bri 👋 Soy Johan. ¿Quién les contesta cuando el estudio está lleno?';
const LARGO_CON_OFERTA = `Hola, soy Johan. ${'Les cuento del asistente que agenda citas. '.repeat(10)}Abrí 5 cupos de fundador con el primer mes gratis. ¿Quién les contesta?`;

const PROSPECTOS = [
  { id: 1, businessName: 'Bri Pilates', businessType: 'Pilates', stage: 'DEMO_REALIZADA', tags: ['ab-deseo'], lastOutreachSentAt: '2026-11-28T15:00:00Z' },
  { id: 2, businessName: 'Gym Norte', businessType: 'Gimnasio', stage: 'CONTACTADO', tags: ['ab-dolor'], lastOutreachSentAt: '2026-11-28T15:00:00Z' },
  { id: 3, businessName: 'Taavá Studio', businessType: 'Salón', stage: 'CONTACTADO', tags: ['ab-deseo'], lastOutreachSentAt: '2026-12-21T14:44:00Z' },
  { id: 4, businessName: 'Matisse Peluqueria', businessType: 'Peluquería', stage: 'CONTACTADO', tags: ['ab-dolor'], lastOutreachSentAt: '2026-12-21T15:07:00Z' },
  { id: 5, businessName: 'Sin Chat', businessType: 'Spa', stage: 'POR_CONTACTAR' },
  { id: 6, businessName: 'Spa Silencio', businessType: 'Spa', stage: 'CONTACTADO', lastOutreachSentAt: '2026-12-20T15:00:00Z' }
];
const CHATS = {
  1: [out(CORTO_QUE_SI, '2026-11-28T15:00:00Z'), inn('Hola Johan, sí, cuéntame', '2026-11-28T16:00:00Z')],
  2: [out(CORTO_QUE_SI.replace('Bri', 'Gym Norte'), '2026-11-28T15:00:00Z'), inn('Yo misma, y no alcanzo', '2026-11-28T18:00:00Z')],
  3: [out(LARGO_CON_OFERTA, '2026-12-21T14:44:00Z'), inn('Gracias por comunicarte con Taavá Studio.', '2026-12-21T14:45:00Z')],
  4: [out(LARGO_CON_OFERTA, '2026-12-21T15:07:00Z'), inn('¡Bienvenida a Matisse Peluquería! ¿Cuál es el servicio de tu interés?', '2026-12-21T15:08:00Z')],
  6: [out('Hola, https://wa.me/57313 escríbele BOT', '2026-12-20T15:00:00Z')]
};
const client = { listProspects: async () => ({ success: true, data: PROSPECTOS }), listMessages: async (id) => ({ success: true, data: CHATS[id] || [] }) };

test('cada conversación: primer mensaje nuestro, qué pasó después y sus rasgos', async () => {
  assert.equal(await A.analizarUno(PROSPECTOS[4], []), null, 'sin mensaje nuestro no cuenta');
  const bri = await A.analizarUno(PROSPECTOS[0], CHATS[1], { juez });
  assert.equal(bri.resultado, 'demo o más');
  assert.equal(bri.variante, 'deseo');
  assert.equal(bri.mes, '2026-11');
  const taava = await A.analizarUno(PROSPECTOS[2], CHATS[3], { juez });
  assert.equal(taava.resultado, 'solo automático');
  assert.equal(taava.oferta, 'con oferta');
  assert.equal(taava.largo, 'largo (>60 palabras)');
  assert.equal((await A.analizarUno(PROSPECTOS[5], CHATS[6], { juez })).resultado, 'no respondió');
  assert.equal((await A.analizarUno(PROSPECTOS[1], CHATS[2], {})).resultado, 'sin confirmar', 'sin IA no se adivina');
  assert.deepEqual(A.rasgos('Hola, vale $39.000 https://x.co'), { largo: 'corto (≤60 palabras)', oferta: 'sin oferta', precio: 'con precio', enlace: 'con enlace', pregunta: 'no termina en pregunta', firma: 'firma Johan' });
  assert.equal(A.rasgos('Te escribe Service Store VIP ¿Les muestro?').firma, 'firma Service Store VIP');
});

test('la caché no vuelve a gastar IA en una conversación que no cambió', async () => {
  let llamadas = 0;
  const cuenta = async (p) => { llamadas++; return juez(p); };
  const cache = {};
  await A.analizarUno(PROSPECTOS[1], CHATS[2], { juez: cuenta, cache });
  await A.analizarUno(PROSPECTOS[1], CHATS[2], { juez: cuenta, cache });
  assert.equal(llamadas, 1);
  await A.analizarUno(PROSPECTOS[1], [...CHATS[2], inn('¿cuándo hablamos?', '2026-11-29T10:00:00Z')], { juez: cuenta, cache });
  assert.equal(llamadas, 2, 'si llegó algo nuevo, se vuelve a leer');
});

test('estadísticas y reporte: cifras de las conversaciones, ejemplos que sí y que no', async () => {
  const store = mem();
  const cache = mem({});
  const r = await A.analizarVentas(client, { today: '2026-12-21', juez, writer: async () => 'Los cortos con pregunta funcionan.', store, cache });
  assert.equal(r.success, true);
  const e = r.estadisticas;
  assert.equal(e.total, 5);
  assert.deepEqual(e.resultados, { 'demo o más': 1, 'respondió una persona': 1, 'solo automático': 2, 'no respondió': 1 });
  assert.deepEqual(e.por.oferta['con oferta'], { enviados: 2, respondieron: 0, automatico: 2 });
  assert.deepEqual(e.por.mes['2026-11'], { enviados: 2, respondieron: 2, automatico: 0 });
  assert.equal(e.ejemplos.length, 2);
  assert.match(r.data, /Respondió una persona: 2 \(40 %\), de ellos 1 llegaron a demo/);
  assert.match(r.data, /con oferta: 0\/2 respondieron \(0 %\), 2 solo automático/);
  assert.match(r.data, /Mensajes que SÍ recibieron respuesta/);
  assert.match(r.data, /Lo que veo \(escrito por la IA a partir de estas cifras\): Los cortos con pregunta funcionan\./);
  const guardado = store.get();
  assert.equal(guardado.fecha, '2026-12-21');
  assert.equal(guardado.ejemplos.length, 2);
  assert.ok(Object.keys(cache.get()).length >= 4, 'guarda la caché');
});

test('reporte sin datos, sin ejemplos que funcionaron, sin IA y con el CRM caído', async () => {
  assert.match(A.formatReporte(A.estadisticas([])), /todavía no hay conversaciones/);
  const solo = A.estadisticas([{ id: 3, negocio: 'T', tipo: 'Salón', variante: 'deseo', mes: '2026-12', mensaje: 'x', resultado: 'solo automático', ...A.rasgos('x') },
    { id: 9, negocio: 'S', tipo: 'Salón', variante: 'deseo', mes: '2026-12', mensaje: 'y', resultado: 'sin confirmar', ...A.rasgos('y') }]);
  const t = A.formatReporte(solo);
  assert.match(t, /Ningún primer mensaje ha recibido respuesta/);
  assert.match(t, /Sin confirmar .*: 1/);
  assert.equal(await A.lecturaIa(solo), '');
  assert.equal(await A.lecturaIa(solo, async () => { throw new Error('cuota'); }), '');
  assert.equal((await A.analizarVentas({ listProspects: async () => ({ success: false, error: 'Lion caído' }) }, { today: '2026-12-21' })).error, 'Lion caído');
  assert.equal((await A.analizarVentas({ listProspects: async () => null }, { today: '2026-12-21' })).success, false);
  const r = await A.analizarVentas({ listProspects: client.listProspects, listMessages: async () => { throw new Error('x'); } }, { today: '2026-12-21', store: mem(), cache: mem() });
  assert.equal(r.estadisticas.total, 0, 'si no se pueden leer los chats, no inventa nada');
});

test('el plan escribe los nuevos guiándose por los que sí funcionaron', async () => {
  const aprendizaje = { ejemplos: [{ tipo: 'Pilates', mensaje: CORTO_QUE_SI }], noFuncionaron: [{ mensaje: LARGO_CON_OFERTA, resultado: 'solo automático' }], resumen: 'Los cortos con pregunta funcionan.' };
  const guia = plan.guiaAprendizaje(aprendizaje);
  assert.match(guia, /SÍ RECIBIERON RESPUESTA/);
  assert.match(guia, /no tomes de ellos precios, ofertas ni enlaces/);
  assert.match(guia, /NO RECIBIERON RESPUESTA/);
  assert.match(guia, /LO QUE SE HA VISTO: Los cortos/);
  assert.equal(plan.guiaAprendizaje(null), '');
  assert.equal(plan.guiaAprendizaje({}), '');
  let prompt = '';
  await plan.writeFirstMessages([{ id: 7, businessName: 'Spa Luna', businessType: 'Spa' }], async (p) => { prompt = p; return 'Hola, equipo de Spa Luna 👋 Soy Johan. ¿Quién les contesta de noche?'; }, aprendizaje);
  assert.ok(prompt.includes(CORTO_QUE_SI), 'la IA ve el ejemplo que funcionó');
});

test('archivos del aprendizaje y script a pedido', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aprendizaje-'));
  const st = A.aprendizajeStore(dir);
  assert.equal(st.load(), null);
  st.save({ fecha: 'x' });
  assert.deepEqual(st.load(), { fecha: 'x' });
  assert.equal(A.cacheStore(dir).load(), null);
  const avisos = [];
  const orig = console.log;
  const origErr = console.error;
  console.log = () => {};
  console.error = () => {};
  try {
    assert.equal(await main(['--telegram'], { client, juez, writer: null, store: mem(), cache: mem(), notify: async (t) => avisos.push(t) }), 0);
    assert.equal(await main([], { client: { listProspects: async () => ({ success: false, error: 'no' }) }, juez: null, writer: null, store: mem(), cache: mem() }), 1);
  } finally {
    console.log = orig;
    console.error = origErr;
  }
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /Qué mensajes de ventas funcionan/);
});
