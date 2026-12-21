// Analista de los mensajes de ventas (21 dic 2026). Siempre con IA simulada (nunca la real) y un CRM falso.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const A = require('../services/analistaMensajes');

const OUT = (body, sentAt) => ({ direction: 'OUTBOUND', body, sentAt });
const IN = (body, sentAt) => ({ direction: 'INBOUND', body, sentAt });
// El juez simulado decide por el texto que llegó (solo para la prueba: en producción lo decide la IA).
const juez = async (prompt) => (/Gracias por comunicarte/.test(prompt)
  ? '{"respondio":"automatico","motivo":"saludo de bienvenida"}'
  : '{"respondio":"persona","motivo":"contestó la pregunta"}');

const CORTO_PREGUNTA = 'Hola, equipo de X 👋 Soy Johan. ¿Quién les contesta el WhatsApp cuando están llenos?';
const LARGO_OFERTA = `Hola, soy Johan ${'y te cuento que tenemos un asistente con IA '.repeat(10)} con el primer mes gratis y 5 cupos de fundador.`;

function crm(prospectos, chats) {
  return {
    listProspects: async () => ({ success: true, data: prospectos }),
    listMessages: async (id) => (chats[id] instanceof Error ? Promise.reject(chats[id]) : { success: true, data: chats[id] || [] })
  };
}

function muestra() {
  const prospectos = [];
  const chats = {};
  // 6 salones con mensaje corto y pregunta, de mañana: 3 contestan (persona), 1 automático, 2 nada.
  for (let i = 1; i <= 6; i++) {
    const id = `s${i}`;
    prospectos.push({ id, businessName: `Salón ${i}`, businessType: 'salón de belleza', stage: i === 1 ? 'DEMO_AGENDADA' : 'CONTACTADO', tags: ['ab-dolor'], lastOutreachSentAt: '2026-12-10T14:00:00Z' });
    const conv = [OUT(CORTO_PREGUNTA, `2026-12-1${i % 9}T14:00:00Z`)];
    if (i <= 3) conv.push(IN('Yo misma, y no alcanzo', `2026-12-1${i % 9}T15:00:00Z`));
    if (i === 4) conv.push(IN('¡Gracias por comunicarte con Salón 4!', `2026-12-1${i % 9}T14:00:05Z`));
    chats[id] = conv;
  }
  // 10 heladerías con mensaje largo con oferta, de noche: ninguna contesta.
  for (let i = 1; i <= 10; i++) {
    const id = `h${i}`;
    prospectos.push({ id, businessName: `Heladería ${i}`, businessType: 'heladería', stage: 'CONTACTADO', tags: ['ab-deseo'], lastOutreachSentAt: '2026-12-15T01:00:00Z' });
    chats[id] = [OUT(LARGO_OFERTA, `2026-12-15T0${i % 10}:30:00Z`), OUT('¿Pudiste ver mi mensaje?', '2026-12-17T15:00:00Z')];
  }
  return { prospectos, chats };
}

test('cuenta quién respondió de verdad, quién solo mandó su automático y quién nada', async () => {
  const { prospectos, chats } = muestra();
  const a = await A.analizar(crm(prospectos, chats), { juez, hoy: '2026-12-21' });
  assert.equal(a.success, true);
  assert.deepEqual(
    { c: a.total.contactados, r: a.total.respondieron, au: a.total.automaticos, n: a.total.nada, av: a.total.avanzaron },
    { c: 16, r: 3, au: 1, n: 12, av: 1 }
  );
  assert.equal(a.llamadasIa, 4, 'la IA solo se llama para los que escribieron algo');
  const h1 = a.casos.find((c) => c.p.id === 'h1');
  assert.equal(h1.seguimientos, 1);
  assert.equal(h1.rasgos.oferta, 'con oferta o precio');
  assert.equal(h1.rasgos.largo, 'largo (más de 80)');
  assert.equal(h1.rasgos.ab, 'deseo');
});

test('el patrón sale de las cifras: el corto con pregunta gana, el largo con oferta no tiene ninguna respuesta', async () => {
  const { prospectos, chats } = muestra();
  const a = await A.analizar(crm(prospectos, chats), { juez, hoy: '2026-12-21' });
  const mejor = a.patron.hallazgos.filter((h) => h.tipo === 'mejor').map((h) => h.grupo);
  const peor = a.patron.hallazgos.filter((h) => h.tipo === 'peor').map((h) => h.grupo);
  assert.ok(mejor.includes('termina o lleva pregunta') || mejor.includes('corto (hasta 45 palabras)'));
  assert.ok(peor.includes('con oferta o precio'));
  const texto = A.formatInforme(a, { lecturaIa: 'Los que preguntan por su problema responden más.' });
  assert.match(texto, /Le escribimos en frío a 16 negocios\. Respondió una persona en 3 \(19 %\)/);
  assert.match(texto, /Solo su automático: 1/);
  assert.match(texto, /⚠️ Los últimos \d+ primeros mensajes no tuvieron respuesta/);
  assert.match(texto, /Primeros mensajes que SÍ tuvieron respuesta:\n• Salón/);
  assert.match(texto, /❌ con oferta o precio: 0 de 10/);
  assert.match(texto, /Lectura de la IA \(opinión, no cifra\)/);
  assert.match(texto, /Por nicho: /);
});

test('sin IA no adivina: quien escribió queda como "no se sabe" y no cuenta', async () => {
  const { prospectos, chats } = muestra();
  const a = await A.analizar(crm(prospectos, chats), { hoy: '2026-12-21' });
  assert.equal(a.total.respondieron, 0);
  assert.equal(a.total.noSeSabe, 4);
  assert.equal(a.total.conResultado, 12);
  assert.match(A.formatInforme(a), /4 escribieron algo y no se pudo saber/);
  assert.equal(A.porRasgo(a.casos, 'nicho')['Citas (salones, spa, consultorios)'].enviados, 2, 'los "no se sabe" no entran en el detalle');
});

test('la IA tiene tope por corrida', async () => {
  const { prospectos, chats } = muestra();
  const a = await A.analizar(crm(prospectos, chats), { juez, maxIa: 2 });
  assert.equal(a.llamadasIa, 2);
  assert.equal(a.total.noSeSabe, 2);
});

test('fuera: chats que empezó el negocio, sin mensajes nuestros, anteriores a --desde, o que fallan al leer', async () => {
  const prospectos = [
    { id: 'a', businessName: 'Inbound' }, { id: 'b', businessName: 'Sin nada', lastOutreachSentAt: '2026-12-01T00:00:00Z' },
    { id: 'c', businessName: 'Viejo', lastOutreachSentAt: '2026-10-01T00:00:00Z' }, { id: 'd', businessName: 'Falla' },
    { id: 'e', businessName: 'Viejo sin fecha CRM' }, null, { businessName: 'sin id' }
  ];
  const chats = {
    a: [IN('Hola, vi su video', '2026-12-01T10:00:00Z'), OUT('¡Hola!', '2026-12-01T10:01:00Z')],
    c: [OUT('Hola', '2026-10-01T15:00:00Z')],
    d: new Error('caído'),
    e: [OUT('Hola', '2026-09-01T15:00:00Z')]
  };
  const a = await A.analizar(crm(prospectos, chats), { juez, desde: '2026-11-01', hoy: '2026-12-21' });
  assert.equal(a.total.contactados, 0);
  assert.equal(a.total.sinMensajes, 1);
  assert.match(A.formatInforme(a), /No encontré negocios con mensajes del 313 en el CRM \(1 marcados como contactados/);
  const vacio = await A.analizar(crm([], {}), {});
  assert.match(A.formatInforme(vacio), /No encontré negocios/);
});

test('si el CRM no responde, lo dice', async () => {
  assert.deepEqual(await A.analizar({ listProspects: async () => ({ success: false, error: 'login' }) }), { success: false, error: 'login' });
  assert.equal((await A.analizar({ listProspects: async () => null })).error, 'no se pudo leer el CRM');
});

test('sin ganadores: lo dice y no hay lectura de la IA', async () => {
  const prospectos = Array.from({ length: 3 }, (_, i) => ({ id: `n${i}`, businessName: `N${i}` }));
  const chats = Object.fromEntries(prospectos.map((p) => [p.id, [OUT('Hola, ¿cómo están?', '2026-12-20T20:00:00Z')]]));
  const a = await A.analizar(crm(prospectos, chats), { juez, hoy: '2026-12-21' });
  const t = A.formatInforme(a);
  assert.match(t, /Ningún primer mensaje tuvo respuesta/);
  assert.match(t, /todavía no hay un grupo que se separe/);
  assert.equal(await A.lecturaPatron(a, async () => 'x'), null);
});

test('la lectura de la IA: sin cifras inventadas, y si falla no pasa nada', async () => {
  const { prospectos, chats } = muestra();
  const a = await A.analizar(crm(prospectos, chats), { juez });
  let prompt = '';
  assert.equal(await A.lecturaPatron(a, async (p) => { prompt = p; return '  Los que   preguntan responden. '; }), 'Los que preguntan responden.');
  assert.match(prompt, /SÍ RESPONDIERON:\n- \(Citas/);
  assert.match(prompt, /No inventes cifras/);
  assert.equal(await A.lecturaPatron(a, async () => 'Responden el 40 % más'), null, 'con porcentajes inventados no se muestra');
  assert.equal(await A.lecturaPatron(a, async () => { throw new Error('cuota'); }), null);
  assert.equal(await A.lecturaPatron(a, null), null);
});

test('guarda los que funcionaron y el plan se guía por ellos (con 2 o más)', async () => {
  const { prospectos, chats } = muestra();
  const a = await A.analizar(crm(prospectos, chats), { juez, hoy: '2026-12-21' });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'patron-'));
  const file = path.join(dir, 'sub', 'ventas_patron.json');
  const data = A.guardarPatron(a, file);
  assert.equal(data.ejemplos.length, 3);
  assert.equal(data.actualizado, '2026-12-21');
  const guia = A.guiaParaPrimerMensaje(file);
  assert.match(guia, /^GUÍA REAL: estos primeros mensajes SÍ tuvieron respuesta/);
  assert.match(guia, /no los copies/);
  fs.writeFileSync(file, JSON.stringify({ ejemplos: [{ texto: 'uno solo' }] }));
  assert.equal(A.guiaParaPrimerMensaje(file), '', 'con un solo ejemplo no hay de dónde guiarse');
  assert.equal(A.guiaParaPrimerMensaje(path.join(dir, 'no-existe.json')), '');
});

test('franjas, días y racha', () => {
  assert.equal(A.franja(9), 'mañana (antes de 11)');
  assert.equal(A.franja(12), 'mediodía (11 a 2)');
  assert.equal(A.franja(15), 'tarde (2 a 6)');
  assert.equal(A.franja(20), 'noche (después de 6)');
  assert.deepEqual(A.bogota(Date.parse('2026-12-21T03:00:00Z')), { hora: 22, dia: 0, fecha: '2026-12-20' });
  const r = A.rasgos('Hola', Date.parse('2026-12-20T15:00:00Z'), { businessType: 'panadería', tags: [] });
  assert.equal(r.dia, 'fin de semana');
  assert.equal(r.ab, 'sin prueba A/B');
  assert.equal(r.nicho, 'Panaderías');
  assert.equal(A.rasgos('x '.repeat(60), 0, null).largo, 'medio (46 a 80)');
  assert.equal(A.rachaSinRespuesta([{ resultado: 'nada' }, { resultado: 'no-se-sabe' }, { resultado: 'automatico' }, { resultado: 'persona' }, { resultado: 'nada' }]), 2);
});

test('el negocio contesta solo con un mensaje vacío: cuenta como nada', async () => {
  const c = await A.analizarProspecto({ id: 'x' }, [OUT('Hola', '2026-12-20T15:00:00Z'), IN('  ', '2026-12-20T15:01:00Z')], { juez });
  assert.equal(c.resultado, 'nada');
  assert.equal(await A.analizarProspecto({ id: 'y' }, [IN('hola', '2026-12-20T15:00:00Z')], { juez }), null);
  assert.equal(await A.analizarProspecto({ id: 'z' }, null, { juez }), null);
});
