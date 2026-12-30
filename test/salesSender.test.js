// Envío del plan de ventas por el 313 (Evolution): todo con dobles. Ni WhatsApp real, ni CRM real, ni IA.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const S = require('../services/salesSender');

// Lunes 21 dic 2026, 9:40 a. m. en Bogotá (14:40 UTC).
const LUNES_940 = new Date('2026-12-21T14:40:00Z');
const HOY = '2026-12-21';

function reloj(inicio = LUNES_940) {
  let t = inicio.getTime();
  return { now: () => new Date(t), sleep: async (ms) => { t += ms; } , avanzar: (ms) => { t += ms; } };
}

function memStore(data = {}) {
  let d = JSON.parse(JSON.stringify(data));
  return { load: () => d, save: (x) => { d = JSON.parse(JSON.stringify(x)); }, get: () => d };
}

function waFalso({ conectado = true, sinWhatsapp = [], fallaCon = null, conChat = [], historialFalla = false } = {}) {
  const enviados = [];
  return {
    enviados,
    isConnected: async () => conectado,
    hasWhatsapp: async (n) => !sinWhatsapp.includes(n),
    historial: async (n) => {
      if (historialFalla) throw new Error('Evolution no respondió');
      return conChat.includes(n) ? 2 : 0;
    },
    sendText: async (n, t) => {
      if (fallaCon) throw Object.assign(new Error(fallaCon.message), fallaCon);
      enviados.push([n, t]);
      return { key: { id: 'x' } };
    }
  };
}

function crmFalso(mensajes = {}) {
  const llamadas = [];
  const ok = (nombre) => async (...a) => { llamadas.push([nombre, ...a]); return { success: true, data: {} }; };
  return {
    llamadas,
    listMessages: async (id) => ({ success: true, data: mensajes[id] || [] }),
    markOutreachSent: ok('outreach'),
    updateNextAction: ok('next'),
    addNote: ok('nota'),
    updateStage: ok('stage')
  };
}

// IA simulada (nunca la real): decide "persona" o "automatico" según lo que el negocio escribió en la conversación.
function juezSimulado() {
  const prompts = [];
  const juez = async (prompt) => {
    prompts.push(prompt);
    const automatico = /NEGOCIO: (Gracias por comunicarte|¡Bienvenida a)/.test(prompt);
    return JSON.stringify({ respondio: automatico ? 'automatico' : 'persona', motivo: automatico ? 'saludo automático de WhatsApp Business' : 'contestó la pregunta' });
  };
  juez.prompts = prompts;
  return juez;
}
const PERSONA = [{ direction: 'OUTBOUND', body: '¿Quién les contesta?', sentAt: '2026-12-15T15:00:00Z' }, { direction: 'INBOUND', body: 'Yo misma, a veces no alcanzo', sentAt: '2026-12-15T18:00:00Z' }];

const TXT = (n) => `Hola, soy Johan 🦁 ¿quién les contesta el WhatsApp cuando están llenos? (${n})`;
const item = (code, id, phone, extra = {}) => ({ code, prospectId: id, businessName: `Negocio ${id}`, phone, stage: 'POR_CONTACTAR', lastOutreachSentAt: null, text: TXT(code), ...extra });

test('ventana: lunes 9:40 se puede, 12:00 espera la tarde, 18:00 ya no, sábado no', () => {
  assert.equal(S.ventana(LUNES_940).ahora, true);
  assert.equal(S.ventana(new Date('2026-12-21T17:00:00Z')).esperaMs, 150 * 60000); // 12:00 -> 14:30
  assert.equal(S.ventana(new Date('2026-12-21T23:00:00Z')).esperaMs, null); // 18:00
  assert.equal(S.ventana(new Date('2026-12-19T15:00:00Z')).esperaMs, null); // sábado
  assert.equal(S.ventana(new Date('2026-12-21T13:00:00Z')).esperaMs, 90 * 60000); // 8:00 -> 9:30
});

test('ventana: en los festivos de fecha fija no se le escribe a nadie', () => {
  assert.equal(S.ventana(new Date('2027-01-01T14:40:00Z')).esperaMs, null); // viernes 1 de enero
  assert.equal(S.ventana(new Date('2026-12-25T14:40:00Z')).ahora, false);
  assert.equal(S.ventana(new Date('2026-12-31T14:40:00Z')).ahora, true);
});

test('interruptor: apagado por defecto, manda el archivo del servidor y un archivo dañado cuenta como apagado', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'interruptor-')), 'data', 'ventas_envio.json');
  assert.equal(S.interruptor({}, file).prendido(), false);
  assert.equal(S.interruptor({ VENTAS_ENVIO: '1' }, file).prendido(), true, 'sin archivo vale el .env');
  S.interruptor({}, file).poner(true);
  assert.equal(S.interruptor({ VENTAS_ENVIO: '0' }, file).prendido(), true);
  S.interruptor({}, file).poner(false);
  assert.equal(S.interruptor({ VENTAS_ENVIO: '1' }, file).prendido(), false);
  fs.writeFileSync(file, '{dañado');
  assert.equal(S.interruptor({ VENTAS_ENVIO: '1' }, file).prendido(), false);
});

test('motivoDeSalto: mismas reglas de la tarea del PC', () => {
  const ok = item('N1', 1, '3001234567');
  assert.equal(S.motivoDeSalto(ok, HOY), null);
  assert.match(S.motivoDeSalto({ ...ok, phone: '6011234567' }, HOY), /teléfono/);
  assert.match(S.motivoDeSalto({ ...ok, text: 'Hola' }, HOY), /corto/);
  assert.match(S.motivoDeSalto({ ...ok, text: 'x'.repeat(701) }, HOY), /largo/);
  assert.match(S.motivoDeSalto({ ...ok, text: 'Hola [Nombre], te escribo por lo del bot que hablamos' }, HOY), /plantilla/);
  assert.match(S.motivoDeSalto({ ...ok, text: 'Hola, el plan queda en $39.000 al mes para tu negocio' }, HOY), /precio/);
  assert.match(S.motivoDeSalto({ ...ok, text: 'Hola, mira el demo en https://x.co cuando puedas por favor' }, HOY), /enlace/);
  assert.match(S.motivoDeSalto({ ...ok, text: 'Hola, te escribe Service Store VIP por lo del asistente' }, HOY), /firma/);
  // 21 dic 2026: ni ofertas ni "primer mes gratis" hasta que Johan decida (el mensaje que le llegó a Taavá Studio).
  const taava = 'Hola, soy Johan. Vi que tienen 4.8 estrellas en Taava Studio. Abrí 5 cupos de fundador con el primer mes gratis para implementar esto en el salón. ¿Quién se encarga de responderles?';
  assert.match(S.motivoDeSalto({ ...ok, text: taava }, HOY), /oferta/);
  assert.match(S.motivoDeSalto({ ...ok, text: 'Hola, tenemos una promoción de lanzamiento para salones esta semana' }, HOY), /oferta/);
  assert.match(S.motivoDeSalto({ ...ok, text: 'Hola, te doy 7 días de prueba sin costo en tu WhatsApp, ¿te sirve?' }, HOY), /oferta/);
  assert.equal(S.motivoDeSalto({ ...ok, code: 'P1', text: 'Hola, abrí cupos de fundador con el primer mes gratis, ¿te cuento?' }, HOY), null, 'la promo sí puede hablar de la oferta');
  assert.equal(S.motivoDeSalto({ ...ok, text: 'Hola, hay todo listo para que lo pruebes esta semana' }, HOY), null, '"todo" en minúscula es español');
});

test('fechaQueNoCuadra: día de la semana contra el calendario', () => {
  assert.match(S.fechaQueNoCuadra('nos vemos el sábado 21?', HOY), /no cuadra/); // el 21 es lunes
  assert.equal(S.fechaQueNoCuadra('nos vemos el lunes 21?', HOY), null);
  assert.equal(S.fechaQueNoCuadra('¿el miércoles 23 te sirve?', HOY), null);
  assert.match(S.fechaQueNoCuadra('te escribo mañana miércoles', HOY), /mañana miercoles/); // mañana es martes
  assert.equal(S.fechaQueNoCuadra('te escribo mañana martes', HOY), null);
  assert.equal(S.fechaQueNoCuadra('el lunes 40 no existe', HOY), null);
});

test('enviarPlan: seguimientos primero, máximo de nuevos, pausas de 4 a 9 min y todo anotado en el CRM', async () => {
  const r = reloj();
  const wa = waFalso();
  const crm = crmFalso({ 10: PERSONA });
  const store = memStore();
  const items = [
    item('N1', 1, '3001111111'), item('N2', 2, '3002222222'), item('N3', 3, '3003333333'),
    item('S1', 10, '3010000000', { stage: 'CONTACTADO', lastOutreachSentAt: '2026-12-15T15:00:00Z' })
  ];
  const pausas = [];
  const res = await S.enviarPlan({ items, today: HOY, client: crm, wa, store, now: r.now,
    sleep: async (ms) => { pausas.push(ms); await r.sleep(ms); }, random: () => 0.5, maxNuevos: 2, notify: async () => {}, juez: juezSimulado() });
  assert.deepEqual(res.enviados, ['S1', 'N1', 'N2']);
  assert.deepEqual(wa.enviados.map(([n]) => n), ['573010000000', '573001111111', '573002222222']);
  assert.equal(wa.enviados[0][1], items[3].text, 'sale el texto exacto del plan');
  assert.ok(res.saltados.some((s) => /N3 ya van 2 nuevos/.test(s)));
  assert.equal(pausas.length, 2);
  for (const p of pausas) assert.ok(p >= 4 * 60000 && p <= 9 * 60000);
  assert.deepEqual(store.get()['10'].seguimientos, [HOY]);
  assert.equal(store.get()['1'].nuevo, HOY);
  const nombres = crm.llamadas.map((l) => l[0]);
  assert.equal(nombres.filter((n) => n === 'outreach').length, 3);
  assert.ok(crm.llamadas.some(([n, , texto]) => n === 'nota' && /^ENVIADO 2026-12-21 S1: /.test(texto)));
  assert.ok(crm.llamadas.some(([n, , paso, fecha]) => n === 'next' && /pregunta 1/.test(paso) && fecha === '2026-12-23'));
  assert.match(res.texto, /Enviados: 3 \(S1, N1, N2\)/);
});

test('enviarPlan: seguimiento a quien nunca respondió no sale y queda sin seguimiento', async () => {
  const r = reloj();
  const crm = crmFalso({ 10: [{ direction: 'OUTBOUND' }] });
  const res = await S.enviarPlan({ items: [item('S1', 10, '3010000000', { stage: 'CONTACTADO' })], today: HOY,
    client: crm, wa: waFalso(), store: memStore(), now: r.now, sleep: r.sleep });
  assert.deepEqual(res.enviados, []);
  assert.deepEqual(res.sinRespuesta, ['S1']);
  assert.ok(crm.llamadas.some(([n, id, paso, fecha]) => n === 'next' && id === 10 && /no respondió/.test(paso) && fecha === '2027-12-31'));
});

test('enviarPlan: con 2 seguimientos ya enviados no repite: queda para revisar', async () => {
  const r = reloj();
  const crm = crmFalso({ 10: PERSONA });
  const store = memStore({ 10: { nuevo: '2026-12-01', seguimientos: ['2026-12-08', '2026-12-15'] } });
  const wa = waFalso();
  const res = await S.enviarPlan({ items: [item('S1', 10, '3010000000', { stage: 'CONTACTADO' })], today: HOY,
    client: crm, wa, store, now: r.now, sleep: r.sleep, juez: juezSimulado() });
  assert.equal(wa.enviados.length, 0);
  assert.deepEqual(res.paraRevisar, ['S1 Negocio 10']);
  assert.match(res.texto, /Para revisar/);
});

test('enviarPlan: nuevo con chat de antes, cerrado o ya contactado no sale; repetidos tampoco', async () => {
  const r = reloj();
  const crm = crmFalso({ 2: [{ direction: 'INBOUND', body: 'hola' }] });
  const items = [
    item('N1', 1, '3001111111', { stage: 'CLIENTE_ACTIVO' }),
    item('N2', 2, '3002222222'),
    item('N3', 3, '3003333333', { lastOutreachSentAt: '2026-12-01T10:00:00Z' }),
    item('N4', 4, '3004444444'),
    { ...item('N5', 5, '3004444444'), text: TXT('otro') },
    { ...item('N6', 6, '3006666666'), text: TXT('N4') }
  ];
  const wa = waFalso();
  const res = await S.enviarPlan({ items, today: HOY, client: crm, wa, store: memStore(), now: r.now, sleep: r.sleep });
  assert.deepEqual(res.enviados, ['N4']);
  const s = res.saltados.join(' | ');
  assert.match(s, /N1 ya contactado o cerrado/);
  assert.match(s, /N2 ya tiene chat de antes/);
  assert.match(s, /N3 ya contactado o cerrado/);
  assert.match(s, /N5 teléfono repetido/);
  assert.match(s, /N6 mensaje repetido/);
});

test('enviarPlan: número sin WhatsApp pasa a SIN_WHATSAPP sin mandar', async () => {
  const r = reloj();
  const crm = crmFalso();
  const wa = waFalso({ sinWhatsapp: ['573001111111'] });
  const res = await S.enviarPlan({ items: [item('N1', 1, '3001111111')], today: HOY, client: crm, wa, store: memStore(), now: r.now, sleep: r.sleep });
  assert.deepEqual(res.sinWhatsapp, ['N1']);
  assert.ok(crm.llamadas.some(([n, id, st]) => n === 'stage' && id === 1 && st === 'SIN_WHATSAPP'));
  assert.equal(wa.enviados.length, 0);
});

test('enviarPlan: 313 desconectado o Evolution caído no manda nada y avisa', async () => {
  const avisos = [];
  const r = await S.enviarPlan({ items: [item('N1', 1, '3001111111')], today: HOY, client: crmFalso(),
    wa: waFalso({ conectado: false }), store: memStore(), sleep: async () => {}, notify: async (t) => avisos.push(t) });
  assert.equal(r.enviados.length, 0);
  assert.match(avisos[0], /no está conectado.*\/vincular johan313/);
  const caido = await S.enviarPlan({ items: [item('N1', 1, '3001111111')], today: HOY, client: crmFalso(),
    wa: { isConnected: async () => { throw new Error('ECONNREFUSED'); } }, store: memStore(), sleep: async () => {} });
  assert.match(caido.parado, /ECONNREFUSED/);
});

test('enviarPlan: aviso de bloqueo o límite de WhatsApp para todo de inmediato', async () => {
  const r = reloj();
  const wa = waFalso({ fallaCon: { message: 'Evolution message respondió 429', status: 429 } });
  const res = await S.enviarPlan({ items: [item('N1', 1, '3001111111'), item('N2', 2, '3002222222')], today: HOY,
    client: crmFalso(), wa, store: memStore(), now: r.now, sleep: r.sleep });
  assert.match(res.parado, /bloqueo o límite/);
  assert.equal(res.errores.length, 1, 'no intenta el segundo');
  assert.match(res.texto, /⛔ Paré/);
});

test('enviarPlan: un error suelto sigue con el siguiente', async () => {
  const r = reloj();
  let n = 0;
  const wa = waFalso();
  wa.sendText = async (num) => { n++; if (n === 1) throw new Error('timeout'); return { key: {} }; };
  const res = await S.enviarPlan({ items: [item('N1', 1, '3001111111'), item('N2', 2, '3002222222')], today: HOY,
    client: crmFalso(), wa, store: memStore(), now: r.now, sleep: r.sleep });
  assert.deepEqual(res.enviados, ['N2']);
  assert.deepEqual(res.errores, ['N1 timeout']);
});

test('enviarPlan: si se acaba el horario, para y dice cuáles faltaron', async () => {
  const r = reloj(new Date('2026-12-21T22:25:00Z')); // 5:25 p. m.
  const wa = waFalso();
  const res = await S.enviarPlan({ items: [item('N1', 1, '3001111111'), item('N2', 2, '3002222222')], today: HOY,
    client: crmFalso(), wa, store: memStore(), now: r.now, sleep: r.sleep, random: () => 0.9 });
  assert.deepEqual(res.enviados, ['N1']);
  assert.match(res.saltados.join(), /N2 fuera de horario/);
  const tarde = reloj(new Date('2026-12-21T23:30:00Z')); // 6:30 p. m.
  const nada = await S.enviarPlan({ items: [item('N1', 1, '3001111111')], today: HOY, client: crmFalso(), wa: waFalso(),
    store: memStore(), now: tarde.now, sleep: tarde.sleep });
  assert.equal(nada.enviados.length, 0);
});

test('enviarPlan: antes de las 9:30 espera la franja', async () => {
  const r = reloj(new Date('2026-12-21T13:00:00Z')); // 8:00 a. m.
  const esperas = [];
  const res = await S.enviarPlan({ items: [item('N1', 1, '3001111111')], today: HOY, client: crmFalso(), wa: waFalso(),
    store: memStore(), now: r.now, sleep: async (ms) => { esperas.push(ms); await r.sleep(ms); } });
  assert.deepEqual(res.enviados, ['N1']);
  assert.equal(esperas[0], 90 * 60000);
});

test('enviarPlan: errores del CRM al anotar se reportan, el envío cuenta', async () => {
  const r = reloj();
  const crm = crmFalso();
  crm.markOutreachSent = async () => ({ success: false });
  crm.addNote = async () => { throw new Error('caído'); };
  crm.listMessages = async () => { throw new Error('caído'); };
  const res = await S.enviarPlan({ items: [item('N1', 1, '3001111111')], today: HOY, client: crm, wa: waFalso(), store: memStore(), now: r.now, sleep: r.sleep,
    notify: async () => { throw new Error('telegram caído'); } });
  assert.deepEqual(res.enviados, ['N1']);
  assert.deepEqual(res.errores, ['N1 CRM outreach-sent', 'N1 CRM nota']);
});

test('enviarPlan: sin plan de hoy no manda nada', async () => {
  const res = await S.enviarPlan({ items: null, today: HOY, client: crmFalso(), wa: waFalso(), store: memStore(), sleep: async () => {} });
  assert.match(res.texto, /No hay plan de ventas de hoy/);
});

test('plan y almacén en archivo: guardar, leer y seguimientos enviados', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'plan-'));
  const f = S.guardarPlan(HOY, [item('N1', 1, '3001111111')], dir);
  assert.equal(path.basename(f), `${HOY}.json`);
  assert.equal(S.leerPlan(HOY, dir)[0].code, 'N1');
  assert.equal(S.leerPlan('2026-01-01', dir), null);
  const store = S.fileStore(path.join(dir, 'enviados.json'));
  assert.deepEqual(store.load(), {});
  store.save({ 7: { seguimientos: ['a', 'b'] } });
  assert.equal(S.seguimientosEnviados(store.load(), 7), 2);
  assert.equal(S.seguimientosEnviados({}, 7), 0);
  assert.equal(S.dosDiasHabiles('2026-12-25'), '2026-12-29'); // viernes -> martes
  assert.equal(S.celularColombiano('+57 300 111 1111'), '573001111111');
});

// ---- 21 dic 2026: Taavá Studio y Matisse Peluquería ------------------------------------------------------------------

const TAAVA = [
  { direction: 'OUTBOUND', body: 'Hola Taavá Studio, ¿les ha pasado que un cliente escribe por WhatsApp para pedir cita y nadie le responde?', sentAt: '2026-08-05T20:54:00Z' },
  { direction: 'INBOUND', body: 'Gracias por comunicarte con Taavá Studio. Por favor, haznos saber cómo podemos ayudarte.', sentAt: '2026-08-05T21:19:00Z' }
];
const MATISSE = [
  { direction: 'OUTBOUND', body: 'Hola, qué tal el equipo de Matisse. ¿Quién se encarga de contestarles cuando el salón está lleno?', sentAt: '2026-12-21T15:07:00Z' },
  { direction: 'INBOUND', body: '¡Bienvenida a Matisse Peluquería! 🫶 Cuéntanos, ¿Cuál es el servicio de tu interés? Ó deseas agendar cita 👍🏻 Especificando de que plataforma vienes', sentAt: '2026-12-21T15:08:00Z' }
];

test('enviarPlan: quien solo contestó con su saludo automático no recibe seguimiento (la IA lo entiende)', async () => {
  const r = reloj();
  const crm = crmFalso({ 20: TAAVA, 21: MATISSE, 22: PERSONA });
  const wa = waFalso();
  const juez = juezSimulado();
  const items = [
    item('S1', 20, '3020000000', { stage: 'CONTACTADO' }),
    item('S2', 21, '3021111111', { stage: 'CONTACTADO' }),
    item('S3', 22, '3022222222', { stage: 'CONTACTADO' })
  ];
  const res = await S.enviarPlan({ items, today: HOY, client: crm, wa, store: memStore(), now: r.now, sleep: r.sleep, random: () => 0, juez });
  assert.deepEqual(res.enviados, ['S3'], 'solo a quien respondió una persona');
  assert.deepEqual(res.soloAutomatico, ['S1', 'S2']);
  assert.ok(crm.llamadas.some(([n, id, paso, fecha]) => n === 'next' && id === 20 && /solo contestó su mensaje automático/.test(paso) && fecha === '2027-12-31'));
  assert.match(res.texto, /solo contestó su mensaje automático: S1, S2/);
  assert.ok(juez.prompts[0].includes('NEGOCIO: Gracias por comunicarte con Taavá Studio'), 'la IA ve la conversación completa');
  assert.ok(juez.prompts[0].indexOf('JOHAN:') < juez.prompts[0].indexOf('NEGOCIO:'), 'en orden de tiempo');
});

test('enviarPlan: sin IA o con una IA que no contesta claro, el seguimiento no sale (falla cerrado)', async () => {
  for (const juez of [undefined, async () => 'no sé', async () => { throw new Error('cuota'); }]) {
    const r = reloj();
    const wa = waFalso();
    const res = await S.enviarPlan({ items: [item('S1', 22, '3022222222', { stage: 'CONTACTADO' })], today: HOY,
      client: crmFalso({ 22: PERSONA }), wa, store: memStore(), now: r.now, sleep: r.sleep, juez });
    assert.equal(wa.enviados.length, 0);
    assert.match(res.saltados.join(' '), /S1 no sé si respondió una persona/);
  }
});

test('enviarPlan: un "nuevo" que ya tenía chat en el 313 (fuera del CRM) no sale y queda para revisar', async () => {
  const r = reloj();
  const crm = crmFalso();
  const wa = waFalso({ conChat: ['573020000000'] });
  const res = await S.enviarPlan({ items: [item('N1', 20, '3020000000'), item('N2', 23, '3023333333')], today: HOY,
    client: crm, wa, store: memStore(), now: r.now, sleep: r.sleep, random: () => 0 });
  assert.deepEqual(res.enviados, ['N2']);
  assert.match(res.saltados.join(' '), /N1 ya le habíamos escrito por el 313/);
  assert.ok(crm.llamadas.some(([n, id, paso]) => n === 'next' && id === 20 && /no es negocio nuevo/.test(paso)));
  assert.ok(crm.llamadas.some(([n, id, nota]) => n === 'nota' && id === 20 && /^NO ENVIADO 2026-12-21 N1/.test(nota)));
});

test('enviarPlan: si no se puede revisar el chat del 313, el nuevo no sale', async () => {
  for (const wa of [waFalso({ historialFalla: true }), { ...waFalso(), historial: undefined }]) {
    const r = reloj();
    const res = await S.enviarPlan({ items: [item('N1', 1, '3001111111')], today: HOY, client: crmFalso(), wa, store: memStore(), now: r.now, sleep: r.sleep });
    assert.deepEqual(res.enviados, []);
    assert.match(res.saltados.join(' '), /N1 no pude revisar si ya hay chat en el 313/);
  }
});

test('enviarPlan: la promo solo sale si Johan la prende (VENTAS_PROMO=1)', async () => {
  const promo = { ...item('P1', 22, '3022222222', { stage: 'EN_NEGOCIACION' }), text: 'Hola, abrí cupos de fundador con el primer mes gratis, ¿te cuento los requisitos?' };
  let r = reloj();
  let wa = waFalso();
  let res = await S.enviarPlan({ items: [promo], today: HOY, client: crmFalso({ 22: PERSONA }), wa, store: memStore(), now: r.now, sleep: r.sleep, juez: juezSimulado(), env: {} });
  assert.equal(wa.enviados.length, 0);
  assert.match(res.saltados.join(' '), /P1 la promo está apagada/);
  r = reloj();
  wa = waFalso();
  res = await S.enviarPlan({ items: [promo], today: HOY, client: crmFalso({ 22: PERSONA }), wa, store: memStore(), now: r.now, sleep: r.sleep, juez: juezSimulado(), env: { VENTAS_PROMO: '1' } });
  assert.deepEqual(res.enviados, ['P1']);
});
