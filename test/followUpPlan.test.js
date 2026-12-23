const test = require('node:test');
const assert = require('node:assert/strict');
const plan = require('../services/followUpPlan');
const { runScheduledReport } = require('../services/scheduledReports');

const TODAY = '2026-11-16';
const P = [
  { id: 1, businessName: 'Javier (API WhatsApp)', phone: '573000001117', temperature: 'HOT', nextActionDate: '2026-11-16', nextStep: 'Recuperar la cuenta y cobrar', stage: 'EN_NEGOCIACION' },
  { id: 2, businessName: 'Gym Campestre', phone: '3000001107', temperature: 'WARM', nextActionDate: '2026-09-07', nextStep: 'Llamar', stage: 'PROPUESTA_ENVIADA' },
  { id: 3, businessName: 'Bri Pilates', phone: '573000001116', temperature: 'WARM', nextActionDate: '2026-11-17', stage: 'CONTACTADO' },
  { id: 4, businessName: 'Perdido SAS', phone: '3000001115', temperature: 'HOT', nextActionDate: '2026-11-01', stage: 'PERDIDO' },
  { id: 5, businessName: 'Sin teléfono', phone: '', temperature: 'HOT', nextActionDate: '2026-11-01' },
  { id: 6, businessName: 'Frío', phone: '3000001112', temperature: 'COLD', nextActionDate: '2026-10-01' },
  { id: 7, businessName: 'Sin temperatura', phone: '3000001111', nextActionDate: '2026-10-01' }
];

test('selectDue: hoy o vencidos, sin cerrados ni sin teléfono, calientes primero y luego los más viejos', () => {
  const due = plan.selectDue(P, TODAY);
  assert.deepEqual(due.map((p) => p.id), [1, 2, 6, 7]);
  assert.deepEqual(plan.selectDue(P, TODAY, 2).map((p) => p.id), [1, 2]);
  assert.deepEqual(plan.selectDue(null, TODAY), []);
});

test('digits y waLink: 10 dígitos se completan con 57', () => {
  assert.equal(plan.digits('300 000 1107'), '573000001107');
  assert.equal(plan.digits('573000001117'), '573000001117');
  assert.equal(plan.digits('123'), '');
  assert.equal(plan.waLink({ phone: '3000001107' }, 'Hola Ana'), 'https://wa.me/573000001107?text=Hola%20Ana');
});

test('writeMessages: usa la IA (simulada) y si falla o no hay, la plantilla con el nombre', async () => {
  const prompts = [];
  const out = await plan.writeMessages([P[0], P[1]], async (prompt) => {
    prompts.push(prompt);
    if (prompt.includes('Gym')) throw new Error('sin cuota');
    return '"Hola Javier, ¿cómo va lo de la cuenta?"';
  });
  assert.equal(out[0].text, 'Hola Javier, ¿cómo va lo de la cuenta?');
  assert.equal(out[0].fromAi, true);
  assert.match(out[1].text, /^Hola Gym, te escribe Johan/);
  assert.doesNotMatch(out[1].text, /Service Store/, 'el bot se vende como Johan, no como la tienda de tecnología');
  assert.match(out[1].text, /video/, 'el seguimiento de respaldo ofrece algo de valor');
  assert.match(prompts[0], /REENGANCHE/);
  assert.equal(out[1].fromAi, false);
  assert.match(prompts[0], /Recuperar la cuenta y cobrar/);
  assert.match(prompts[0], /Sin precios/);
  const noAi = await plan.writeMessages([{ businessName: '' }]);
  assert.match(noAi[0].text, /^Hola, te escribe Johan/);
  const empty = await plan.writeMessages([P[0]], async () => '   ');
  assert.equal(empty[0].fromAi, false);
});

test('formatPlan: numerado, icono, vencido, próximo paso, mensaje y enlace', () => {
  const text = plan.formatPlan([{ p: P[1], text: 'Hola Gym' }, { p: { ...P[6] }, text: 'Hola' }], TODAY);
  assert.match(text, /2 contacto\(s\)/);
  assert.match(text, /S1\. 🟡 Gym Campestre \(vencía 2026-09-07\)/);
  assert.match(text, /👉 Llamar/);
  assert.match(text, /💬 Hola Gym/);
  assert.match(text, /📲 https:\/\/wa\.me\/573000001107\?text=Hola%20Gym/);
  assert.match(text, /S2\. ⚪ Sin temperatura/);
  assert.match(plan.formatPlan([], TODAY), /no hay contactos/);
});

test('generateFollowUpPlan: arma el plan o reporta el error de Lion Platform', async () => {
  const ok = await plan.generateFollowUpPlan({ listProspects: async () => ({ success: true, data: P }) }, { today: TODAY, newLimit: 0 });
  assert.equal(ok.success, true);
  assert.equal(ok.count, 4);
  const bad = await plan.generateFollowUpPlan({ listProspects: async () => ({ success: false, error: 'caído' }) }, { today: TODAY });
  assert.deepEqual(bad, { success: false, error: 'caído' });
});

test('geminiWriter sin clave no usa IA; todayBogota es la fecha de Bogotá', () => {
  const prev = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  assert.equal(plan.geminiWriter(), undefined);
  process.env.GEMINI_API_KEY = 'clave-falsa';
  assert.equal(typeof plan.geminiWriter(), 'function');
  if (prev === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = prev;
  assert.equal(plan.todayBogota(new Date('2026-11-16T04:00:00Z')), '2026-11-15');
  assert.equal(plan.todayBogota(new Date('2026-11-16T12:45:00Z')), '2026-11-16');
});

test('los seguimientos de la mañana mandan también el plan; si el plan falla, se reporta', async () => {
  const agent = { ejecutarAccion: async () => ({ success: true }) };
  let calls = 0;
  assert.deepEqual(await runScheduledReport('seguimientos', agent, { followUpPlan: async () => { calls++; return { success: true }; } }), { success: true });
  assert.equal(calls, 1);
  const r = await runScheduledReport('seguimientos', agent, { followUpPlan: async () => ({ success: false, error: 'x' }) });
  assert.match(r.error, /plan de seguimiento: x/);
  assert.match((await runScheduledReport('seguimientos', agent, { followUpPlan: async () => null })).error, /sin detalle/);
  await runScheduledReport('ventas', agent, { followUpPlan: async () => { calls++; return { success: true }; } });
  assert.equal(calls, 1, 'ventas no manda el plan');
});

// ---- Negocios nuevos y técnica "preguntar antes del precio" (Johan, 27 nov 2026) ----
const memStore = (init = {}) => { const st = { data: { ...init }, saves: 0 }; return { st, load: () => st.data, save: (d) => { st.data = { ...d }; st.saves++; } }; };
const NUEVOS = [
  { id: 101, businessName: 'Heladería La 80', businessType: 'Heladería', phone: '+573000001100', stage: 'POR_CONTACTAR', googleRating: 4.5 },
  { id: 102, businessName: 'Ferretería El Tornillo', businessType: 'Ferretería', phone: '3000001101', stage: 'POR_CONTACTAR', googleRating: 4.9 },
  { id: 103, businessName: "Storia D'Amore Calle 93", businessType: 'Restaurante', phone: '3000001102', stage: 'POR_CONTACTAR', googleRating: 4.7 },
  { id: 104, businessName: "Storia D'Amore Zona T", businessType: 'Restaurante italiano', phone: '3000001103', stage: 'POR_CONTACTAR', googleRating: 4.8 },
  { id: 105, businessName: 'Panadería Fija', businessType: 'Panadería', phone: '6015551234', stage: 'POR_CONTACTAR', googleRating: 5 },
  { id: 106, businessName: 'Ya contactado', businessType: 'Restaurante', phone: '3000001104', stage: 'POR_CONTACTAR', lastOutreachSentAt: '2026-11-23T20:00:00Z' },
  { id: 107, businessName: 'Con seguimiento', businessType: 'Restaurante', phone: '3000001105', stage: 'POR_CONTACTAR', nextActionDate: '2026-12-01' },
  { id: 108, businessName: 'Contactado', businessType: 'Restaurante', phone: '3000001106', stage: 'CONTACTADO' }
];

test('selectNew: comida primero, una sede por cadena, solo celulares, nunca contactados ni ya sugeridos', () => {
  const picked = plan.selectNew(NUEVOS, { today: '2026-11-30' });
  assert.deepEqual(picked.map((p) => p.id), [101, 104, 102], 'heladerías primero (1 dic 2026), luego comida; la cadena va una sola vez (la mejor calificada); el fijo no; los contactados no');
  const again = plan.selectNew(NUEVOS, { today: '2026-11-30', suggested: { 104: '2026-11-28' } });
  assert.deepEqual(again.map((p) => p.id), [101, 103, 102], 'si ya se sugirió hace poco, entra la otra sede');
  const later = plan.selectNew(NUEVOS, { today: '2026-12-30', suggested: { 104: '2026-11-28' } });
  assert.equal(later[1].id, 104, 'después de 3 semanas se puede volver a sugerir');
  assert.deepEqual(plan.selectNew(NUEVOS, { today: '2026-11-30', limit: 1 }).map((p) => p.id), [101]);
  assert.deepEqual(plan.selectNew(null, { today: '2026-11-30' }), []);
  assert.equal(plan.mobile('6015551234'), '');
  assert.equal(plan.mobile('3000001100'), '573000001100');
});

test('primer mensaje: IA simulada con la técnica de preguntas; sin IA, plantilla sin precio que termina en pregunta', async () => {
  const prompts = [];
  const ai = await plan.writeFirstMessages([NUEVOS[0], NUEVOS[1]], async (prompt) => {
    prompts.push(prompt);
    return prompt.includes('Ferretería') ? 'Hola, vale $39.000 al mes' : 'Hola Heladería La 80, soy Johan... ¿quién les contesta cuando están llenos?';
  });
  assert.equal(ai[0].fromAi, true);
  assert.equal(ai[1].fromAi, false, 'si la IA mete un precio, se usa la plantilla');
  assert.match(prompts[0], /sin precios/);
  assert.match(prompts[0], /sin ofertas/);
  assert.doesNotMatch(prompts[0], /primer mes gratis/);
  assert.match(prompts[0], /UNA pregunta sobre SU problema/);
  assert.match(prompts[0], /nunca con "¿les muestro\?"/);
  const tpl = await plan.writeFirstMessages(NUEVOS.slice(0, 4));
  for (const { text } of tpl) {
    assert.doesNotMatch(text, /\$|https?:/);
    assert.match(text, /\?$/);
    assert.doesNotMatch(text, /gratis|cupos|fundador/i, '21 dic 2026: sin oferta en el primer mensaje');
  }
  assert.equal(new Set(tpl.map((t) => t.text.split('.')[0])).size, 4, 'cada negocio con un saludo distinto');
  const failing = await plan.writeFirstMessages([NUEVOS[0]], async () => { throw new Error('sin cuota'); });
  assert.equal(failing[0].fromAi, false);
});

test('seguimientos: los nuevos van con preguntas; los que venían de antes, seguimiento normal', async () => {
  assert.equal(plan.usesQuestions({ lastOutreachSentAt: '2026-11-27T14:00:00Z' }), true);
  assert.equal(plan.usesQuestions({ lastOutreachSentAt: '2026-11-23T20:00:00Z' }), false);
  assert.equal(plan.usesQuestions({}), false);
  const prompts = [];
  await plan.writeMessages([{ businessName: 'Nuevo', lastOutreachSentAt: '2026-11-28' }, { businessName: 'Viejo', lastOutreachSentAt: '2026-11-20' }], async (p) => { prompts.push(p); return 'ok'; });
  assert.match(prompts[0], /PREGUNTAR ANTES DEL PRECIO/);
  assert.match(prompts[0], /llamada de 15 minutos/);
  assert.match(prompts[1], /Seguimiento normal/);
  for (const p of prompts) assert.match(p, /ACUERDO concreto del siguiente paso/, 'regla de Johan: siempre llegar a acuerdos');
});

test('el plan trae los negocios nuevos con enlace, recuerda las 3 preguntas y guarda los sugeridos', async () => {
  const store = memStore();
  const res = await plan.generateFollowUpPlan({ listProspects: async () => ({ success: true, data: [...P, ...NUEVOS] }) }, { today: '2026-11-30', store, newLimit: 2 });
  assert.equal(res.success, true);
  assert.equal(res.newCount, 2);
  assert.match(res.data, /Plan de seguimiento 2026-11-30/);
  assert.match(res.data, /🆕 2 negocios nuevos para hoy/);
  assert.match(res.data, /N1\. Heladería La 80 — Heladería · ⭐ 4\.5/);
  assert.match(res.data, /N2\. Storia D'Amore Zona T — Restaurante italiano · ⭐ 4\.8/);
  assert.match(res.data, /📲 https:\/\/wa\.me\/573000001103\?text=/);
  assert.match(res.data, /no des el precio todavía/);
  assert.match(res.data, /🤝 Regla: cada conversación termina en un ACUERDO concreto/);
  assert.deepEqual(store.st.data, { 104: '2026-11-30', 101: '2026-11-30' });
  const next = await plan.generateFollowUpPlan({ listProspects: async () => ({ success: true, data: NUEVOS }) }, { today: '2026-12-01', store, newLimit: 2 });
  assert.doesNotMatch(next.data, /Zona T/, 'al otro día no se repiten');
  const none = await plan.generateFollowUpPlan({ listProspects: async () => ({ success: true, data: [] }) }, { today: '2026-12-01', store: memStore() });
  assert.match(none.data, /Ya no quedan negocios cargados por contactar. Por ahora no se cargan más/);
});

test('fileStore guarda y lee el registro; si no existe, empieza vacío', () => {
  const os = require('os');
  const path = require('path');
  const file = path.join(os.tmpdir(), `ventas_${process.pid}_${Date.now()}`, 'sugeridos.json');
  const st = plan.fileStore(file);
  assert.deepEqual(st.load(), {});
  st.save({ 1: '2026-11-30' });
  assert.deepEqual(st.load(), { 1: '2026-11-30' });
});

test('cada mensaje del plan queda como nota en el CRM con su código, para que Cowork lo envíe tras el "sí"', async () => {
  const notes = [];
  const client = {
    listProspects: async () => ({ success: true, data: [...P, ...NUEVOS] }),
    addNote: async (id, text) => { notes.push([id, text]); return { success: id !== 101 }; }
  };
  const res = await plan.generateFollowUpPlan(client, { today: '2026-11-30', store: memStore(), newLimit: 2 });
  assert.equal(res.success, true);
  assert.equal(notes.length, res.count + res.newCount);
  assert.match(notes[0][1], /^PLAN 2026-11-30 S1: /);
  assert.ok(notes.some(([, t]) => /^PLAN 2026-11-30 N2: /.test(t)));
  assert.equal(res.logged, notes.length - 1, 'una nota que falla no tumba el plan');
  const boom = await plan.generateFollowUpPlan({ ...client, addNote: async () => { throw new Error('caído'); } }, { today: '2026-11-30', store: memStore(), newLimit: 1 });
  assert.equal(boom.success, true);
  assert.equal(plan.planNote('2026-12-01', 'N3', 'Hola'), 'PLAN 2026-12-01 N3: Hola');
});

// --- Promo de fundadores (1 dic 2026): solo diciembre, máximo 5 cupos, se retoma a los interesados ---
const DIC = '2026-12-02';
const promoMem = (init = {}) => { let d = { ...init }; return { load: () => d, save: (x) => { d = { ...x }; }, get: () => d }; };

const PRENDIDA = { VENTAS_PROMO: '1' };

test('promo: apagada hasta que Johan la prenda (VENTAS_PROMO=1, 21 dic 2026) y solo en diciembre', () => {
  assert.equal(plan.promoActive('2026-12-21', undefined, {}), false, 'apagada por defecto');
  assert.deepEqual(plan.selectPromo(P, { today: DIC, env: {} }), []);
  assert.equal(plan.promoActive('2026-11-30', undefined, PRENDIDA), false);
  assert.equal(plan.promoActive('2026-12-01', undefined, PRENDIDA), true);
  assert.equal(plan.promoActive('2026-12-31', undefined, PRENDIDA), true);
  assert.equal(plan.promoActive('2027-01-01', undefined, PRENDIDA), false);
  assert.deepEqual(plan.selectPromo(P, { today: '2027-01-02', env: PRENDIDA }), []);
});

test('promo: retoma a los interesados (calientes/tibios o en demo/propuesta), sin cerrados, sin teléfono ni repetidos', () => {
  const sel = plan.selectPromo(P, { today: DIC, sent: { 3: '2026-12-01' }, env: PRENDIDA }).map((p) => p.id);
  assert.deepEqual(sel, [1, 2]); // 3 ya la recibió; 4 perdido; 5 sin teléfono; 6 frío; 7 sin temperatura
});

test('promo: máximo 5 cupos — si ya hay 5 clientes que entraron con la promo, no se ofrece más', () => {
  const llenos = [1, 2, 3, 4, 5].map((id) => ({ id: 100 + id, businessName: `Cliente ${id}`, phone: '3001234567', stage: 'CLIENTE_ACTIVO' }));
  const sent = Object.fromEntries(llenos.map((p) => [p.id, '2026-12-01']));
  assert.deepEqual(plan.selectPromo([...llenos, ...P], { today: DIC, sent, env: PRENDIDA }), []);
  const dos = Object.fromEntries(llenos.slice(0, 2).map((p) => [p.id, '2026-12-01']));
  assert.equal(plan.selectPromo([...llenos, ...P, { id: 50, businessName: 'Otro', phone: '3000001109', temperature: 'WARM' }, { id: 51, businessName: 'Otro 2', phone: '3000001108', temperature: 'HOT' }], { today: DIC, sent: dos, limit: 10, env: PRENDIDA }).length, 3, 'quedan 3 cupos');
});

test('promo: mes gratis solo para interesados con requisitos, sin precio (IA simulada y plantilla)', async () => {
  const prompts = [];
  const ok = await plan.writePromoMessages([P[0]], async (pr) => { prompts.push(pr); return 'Hola Javier, abrí cupos de fundador 🦁 ¿Jueves o viernes?'; });
  assert.equal(ok[0].fromAi, true);
  assert.match(prompts[0], /SOLO PARA QUIEN YA MOSTRÓ INTERÉS Y CUMPLE LOS REQUISITOS/);
  assert.doesNotMatch(prompts[0], /\$\s?\d|tinto/, 'el prompt ya no lleva precio');
  assert.match(prompts[0], /Sin precios/);
  assert.match(prompts[0], /No prometas que nunca se equivoca/);
  const conLink = await plan.writePromoMessages([P[0]], async () => 'mira https://x.co');
  assert.equal(conLink[0].fromAi, false, 'sin enlaces: usa la plantilla');
  const conPrecio = await plan.writePromoMessages([P[0]], async () => 'Después queda en $30.000 al mes');
  assert.equal(conPrecio[0].fromAi, false, 'sin precio: usa la plantilla');
  const sinIa = await plan.writePromoMessages([P[1]]);
  assert.match(sinIa[0].text, /primer mes gratis/);
  assert.match(sinIa[0].text, /requisitos/);
  assert.doesNotMatch(sinIa[0].text, /\$|tinto/);
});

test('generateFollowUpPlan: en diciembre la promo va primero (P1…), con requisitos, notas P# en el CRM y sin repetir al día siguiente', async () => {
  const notes = [];
  const client = { listProspects: async () => ({ success: true, data: P }), addNote: async (id, d) => { notes.push([id, d]); return { success: true }; } };
  const promoStore = promoMem();
  const apagada = await plan.generateFollowUpPlan(client, { today: DIC, newLimit: 0, promoStore: promoMem(), env: {}, planDir: false });
  assert.equal(apagada.promoCount, 0, 'sin VENTAS_PROMO=1 no hay promo');
  const r = await plan.generateFollowUpPlan(client, { today: DIC, newLimit: 0, promoStore, env: PRENDIDA });
  assert.equal(r.success, true);
  assert.equal(r.promoCount, 3); // Javier (HOT), Gym (WARM) y Bri Pilates (WARM)
  assert.match(r.data, /^🦁 Promo fundadores \(solo diciembre, máx\. 5 cupos\)/);
  assert.match(r.data, /P1\. 🔥 Javier/);
  assert.match(r.data, /Requisitos para el cupo/);
  assert.ok(!/S\d\. .*Javier/.test(r.data), 'el de la promo no se repite en el seguimiento normal');
  assert.ok(notes.some(([id, d]) => id === 1 && /^PLAN 2026-12-02 P1: /.test(d)));
  assert.deepEqual(Object.keys(promoStore.get()).sort(), ['1', '2', '3']);
  const r2 = await plan.generateFollowUpPlan(client, { today: '2026-12-03', newLimit: 0, promoStore, env: PRENDIDA });
  assert.equal(r2.promoCount, 0, 'al día siguiente no se les vuelve a mandar la promo');
});

test('primer mensaje: sin precio ni oferta (21 dic 2026, Johan: "por ahora el precio no lo vamos a mostrar")', async () => {
  const t = plan.firstTemplate({ id: 3, businessName: 'Heladería X' });
  assert.doesNotMatch(t, /gratis|cupos|fundador/i);
  assert.ok(!/\$\s?\d/.test(t));
  // Si la IA mete la oferta igual (lo que le llegó a Taavá Studio), se descarta y sale la plantilla.
  const out = await plan.writeFirstMessages([{ id: 9, businessName: 'Taava Studio', businessType: 'Salón de belleza', googleRating: 4.8 }],
    async () => 'Hola, soy Johan. Vi que tienen 4.8 estrellas en Taava Studio. Abrí 5 cupos de fundador con el primer mes gratis. ¿Quién les contesta?');
  assert.equal(out[0].fromAi, false);
  assert.doesNotMatch(out[0].text, /gratis|fundador/i);
});

test('seguimiento normal: el prompt ya no ofrece cupos, mes gratis ni prueba sin costo', async () => {
  const prompts = [];
  await plan.writeMessages([{ id: 1, businessName: 'Viejo', createdAt: '2026-11-01' }], async (pr) => { prompts.push(pr); return 'Hola'; });
  assert.doesNotMatch(prompts[0], /primer mes gratis|5 cupos|prueba sin costo/);
  assert.match(prompts[0], /Sin ofertas/);
});

// Fundadores (12 dic 2026): los negocios de citas van primero; VENTAS_NICHO=comida vuelve a poner las heladerías arriba.
test('selectNew: negocios de citas primero, y con VENTAS_NICHO=comida vuelven las heladerías', () => {
  const lista = [
    { id: 201, businessName: 'Heladería Polo', businessType: 'Heladería', phone: '3001000001', stage: 'POR_CONTACTAR', googleRating: 4.9 },
    { id: 202, businessName: 'Spa Uñas Bellas', businessType: 'Centro de estética', phone: '3001000002', stage: 'POR_CONTACTAR', googleRating: 4.2 },
    { id: 203, businessName: 'Ferretería Tornillo', businessType: 'Ferretería', phone: '3001000003', stage: 'POR_CONTACTAR', googleRating: 5 },
    { id: 204, businessName: 'Dental Sonrisa', businessType: 'Odontología', phone: '3001000004', stage: 'POR_CONTACTAR', googleRating: 4.7 }
  ];
  const antes = process.env.VENTAS_NICHO;
  try {
    delete process.env.VENTAS_NICHO;
    assert.deepEqual(plan.selectNew(lista, { today: '2026-12-12' }).map((p) => p.id), [204, 202, 201, 203], 'citas (mejor calificada primero), luego comida, luego el resto');
    process.env.VENTAS_NICHO = 'comida';
    assert.deepEqual(plan.selectNew(lista, { today: '2026-12-12' }).map((p) => p.id), [201, 204, 202, 203], 'modo comida: heladería primero, citas después');
  } finally {
    if (antes === undefined) delete process.env.VENTAS_NICHO; else process.env.VENTAS_NICHO = antes;
  }
});

test('primer mensaje a un negocio de citas habla de citas, no de menú ni domicilios', async () => {
  const spa = { id: 202, businessName: 'Spa Uñas Bellas', businessType: 'Centro de estética', phone: '3001000002', stage: 'POR_CONTACTAR' };
  const [sinIa] = await plan.writeFirstMessages([spa], null);
  assert.match(sinIa.text, /agenda y confirma citas/);
  assert.doesNotMatch(sinIa.text, /domicilios|menú/);
  let prompt = '';
  await plan.writeFirstMessages([spa], async (p) => { prompt = p; return 'Hola, soy Johan. ¿Quién les responde las citas de noche?'; });
  assert.match(prompt, /negocio de citas/);
  assert.match(prompt, /agenda las citas/);
});

// ---- 20 dic 2026: 5 nuevos al día, "para revisar" a quien ya lleva 2 seguimientos y plan guardado para el envío ----
const fsPlan = require('fs');
const osPlan = require('os');
const pathPlan = require('path');

test('nuevos por día: 5 por defecto (antes 10)', () => {
  assert.equal(plan.DEFAULT_NEW_LIMIT, 5);
});

test('plan: quien ya lleva 2 seguimientos enviados no repite; va a "para revisar" con oferta de valor (IA simulada)', async () => {
  const dir = fsPlan.mkdtempSync(pathPlan.join(osPlan.tmpdir(), 'plan-ventas-'));
  const notas = [];
  const client = {
    listProspects: async () => ({ success: true, data: P }),
    addNote: async (id, d) => { notas.push([id, d]); return { success: true }; }
  };
  const enviadosStore = memStore({ 1: { nuevo: '2026-11-01', seguimientos: ['2026-11-05', '2026-11-10'] } });
  const prompts = [];
  const writer = async (prompt) => {
    prompts.push(prompt);
    if (prompt.includes('no están funcionando')) return 'Hola Javier, te propongo instalarlo yo mismo en una videollamada de 20 minutos. ¿Te sirve el jueves en la mañana?';
    return 'Hola, ¿retomamos lo que hablamos esta semana?';
  };
  const r = await plan.generateFollowUpPlan(client, { today: TODAY, newLimit: 0, enviadosStore, planDir: dir, writer, promoStore: memStore() });
  assert.equal(r.reviewCount, 1);
  assert.match(r.data, /🔁 Para revisar 2026-11-16: 1 prospecto\(s\) ya llevan 2 o más seguimientos/);
  assert.match(r.data, /R1\. 🔥 Javier \(API WhatsApp\) · 2 seguimientos/);
  assert.match(r.data, /no se envía solo/);
  assert.ok(prompts.some((p) => p.includes('ya recibió 2 mensajes de seguimiento') && p.includes('videollamada de 20 minutos')));
  assert.ok(notas.some(([id, d]) => id === 1 && d.startsWith('PROPUESTA 2026-11-16: ')));
  assert.ok(!notas.some(([id, d]) => id === 1 && d.startsWith('PLAN ')), 'no le sale otro seguimiento igual');
  const guardado = JSON.parse(fsPlan.readFileSync(r.planGuardado, 'utf8'));
  assert.deepEqual(guardado.map((x) => x.code), ['S1', 'S2', 'S3']);
  assert.ok(!guardado.some((x) => x.prospectId === 1));
  assert.deepEqual(Object.keys(guardado[0]).sort(), ['businessName', 'code', 'lastOutreachSentAt', 'phone', 'prospectId', 'stage', 'text']);
});

test('para revisar sin IA o con IA que trae precio: plantilla con una oferta de valor, sin precio ni enlace', async () => {
  const out = await plan.writeReviewMessages([{ p: P[1], count: 3 }], async () => 'Te lo dejo en $30.000 https://x.co');
  assert.equal(out[0].fromAi, false);
  assert.match(out[0].text, /^Hola Gym, soy Johan 🦁 No te quiero llenar de mensajes/);
  assert.doesNotMatch(out[0].text, /\$|http/);
  const sinIa = await plan.writeReviewMessages([{ p: P[0], count: 2 }]);
  assert.ok(plan.VALUE_OFFERS.some((o) => sinIa[0].text.includes(o)));
  const falla = await plan.writeReviewMessages([{ p: P[0], count: 2 }], async () => { throw new Error('sin cuota'); });
  assert.equal(falla[0].fromAi, false);
  assert.equal(plan.formatReview([], TODAY), '');
});

test('plan: si no se puede guardar el archivo, el plan igual sale; planDir:false no lo guarda', async () => {
  const client = { listProspects: async () => ({ success: true, data: P }) };
  const bloqueado = pathPlan.join(fsPlan.mkdtempSync(pathPlan.join(osPlan.tmpdir(), 'plan-')), 'archivo');
  fsPlan.writeFileSync(bloqueado, 'no soy carpeta');
  const r = await plan.generateFollowUpPlan(client, { today: TODAY, newLimit: 0, enviadosStore: memStore(), planDir: bloqueado, promoStore: memStore() });
  assert.equal(r.success, true);
  assert.equal(r.planGuardado, null);
  const r2 = await plan.generateFollowUpPlan(client, { today: TODAY, newLimit: 0, enviadosStore: memStore(), planDir: false, promoStore: memStore() });
  assert.equal(r2.planGuardado, null);
});

test('el texto del plan dice quién envía: el servidor con VENTAS_ENVIO=1, si no la tarea de Cowork', async () => {
  const client = { listProspects: async () => ({ success: true, data: P }) };
  const antes = process.env.VENTAS_ENVIO;
  try {
    process.env.VENTAS_ENVIO = '1';
    const r = await plan.generateFollowUpPlan(client, { today: TODAY, newLimit: 0, enviadosStore: memStore(), planDir: false, promoStore: memStore() });
    assert.match(r.data, /Se envían solos desde el 313 en el servidor/);
    delete process.env.VENTAS_ENVIO;
    const r2 = await plan.generateFollowUpPlan(client, { today: TODAY, newLimit: 0, enviadosStore: memStore(), planDir: false, promoStore: memStore() });
    assert.match(r2.data, /Los envía la tarea de Cowork/);
  } finally {
    if (antes === undefined) delete process.env.VENTAS_ENVIO; else process.env.VENTAS_ENVIO = antes;
  }
});

test('primer mensaje corto (21 dic 2026): un párrafo de 3 líneas, saludo natural y pregunta de citas para un salón', async () => {
  const salon = { id: 300, businessName: 'Matisse Peluqueria', businessType: 'Peluquería', phone: '3001000003', stage: 'POR_CONTACTAR' };
  const t = plan.firstTemplate(salon);
  assert.match(t, /^Hola, equipo de Matisse Peluqueria 👋 Soy Johan\./);
  assert.equal(plan.cabeEnTresLineas(t), true);
  assert.doesNotMatch(t, /domiciliario|menú/);
  const largo = 'Hola, qué tal el equipo de Matisse. Veo que tienen 4.8 estrellas en Google y me imagino que el flujo es constante.\n\nSoy Johan y estoy ayudando a organizar ese tema. ¿Quién se encarga de contestarles?';
  assert.equal(plan.cabeEnTresLineas(largo), false, 'dos párrafos no');
  assert.equal(plan.cabeEnTresLineas(Array(80).fill('palabra').join(' ')), false, 'muy largo no');
  let prompt = '';
  const [conIa] = await plan.writeFirstMessages([salon], async (p) => { prompt = p; return largo; });
  assert.equal(conIa.fromAi, false, 'si la IA escribe de más, va la plantilla corta');
  assert.match(prompt, /UN solo párrafo de máximo 3 líneas/);
  assert.match(prompt, /nada de "me pregunto"/);
});

// ---- 21 dic 2026: revisión antes del plan (el plan lo arma Oracle y lo puede mandar Cowork) ---------------------------
function juezPlanSimulado() {
  return async (prompt) => JSON.stringify(/NEGOCIO: (Gracias por comunicarte|¡Bienvenida a)/.test(prompt)
    ? { respondio: 'automatico', motivo: 'saludo automático' } : { respondio: 'persona', motivo: 'contestó' });
}

test('revisión antes del plan: fuera quien solo mandó su automático y los "nuevos" con chat de antes', async () => {
  const HOY = '2026-12-21';
  const prospects = [
    { id: 20, businessName: 'Taavá Studio', businessType: 'Salón de belleza', phone: '3020000000', stage: 'POR_CONTACTAR', googleRating: 4.8 },
    { id: 21, businessName: 'Matisse Peluqueria', businessType: 'Peluquería', phone: '3021111111', stage: 'CONTACTADO', nextActionDate: HOY, temperature: 'WARM' },
    { id: 22, businessName: 'Bri Pilates', businessType: 'Pilates', phone: '3022222222', stage: 'CONTACTADO', nextActionDate: HOY, temperature: 'HOT' },
    { id: 23, businessName: 'Uñas Nuevas', businessType: 'Uñas', phone: '3023333333', stage: 'POR_CONTACTAR' },
    { id: 24, businessName: 'Spa Con Chat', businessType: 'Spa', phone: '3024444444', stage: 'POR_CONTACTAR' }
  ];
  const chats = {
    21: [{ direction: 'OUTBOUND', body: '¿Quién les contesta?', sentAt: '2026-12-21T15:07:00Z' }, { direction: 'INBOUND', body: '¡Bienvenida a Matisse Peluquería! ¿Cuál es el servicio de tu interés?', sentAt: '2026-12-21T15:08:00Z' }],
    22: [{ direction: 'OUTBOUND', body: '¿Quién les contesta?', sentAt: '2026-12-15T15:00:00Z' }, { direction: 'INBOUND', body: 'Yo, pero no alcanzo', sentAt: '2026-12-15T18:00:00Z' }],
    24: [{ direction: 'OUTBOUND', body: 'Hola', sentAt: '2026-12-01T15:00:00Z' }]
  };
  const llamadas = [];
  const client = {
    listProspects: async () => ({ success: true, data: prospects }),
    listMessages: async (id) => ({ success: true, data: chats[id] || [] }),
    updateNextAction: async (...a) => { llamadas.push(a); return { success: true }; },
    addNote: async () => ({ success: true })
  };
  const wa = { historial: async (n) => (n === '573020000000' ? 2 : 0) };
  const r = await plan.generateFollowUpPlan(client, { today: HOY, writer: null, planDir: false, store: memStore(), enviadosStore: memStore(), promoStore: memStore(), env: {}, revisar: { wa, juez: juezPlanSimulado() } });
  assert.equal(r.success, true);
  assert.match(r.data, /S1\. .*Bri Pilates/);
  assert.doesNotMatch(r.data, /S\d\. .*Matisse/, 'solo contestó su automático');
  assert.match(r.data, /N1\. Uñas Nuevas/);
  assert.doesNotMatch(r.data, /N\d\. Taavá/, 'ya tenía chat en el 313 (campaña por CSV)');
  assert.doesNotMatch(r.data, /N\d\. Spa Con Chat/, 'ya tenía chat en el CRM');
  assert.match(r.data, /solo contestaron su mensaje automático: Matisse Peluqueria/);
  assert.match(r.data, /ya tenían chat de antes: Taavá Studio, Spa Con Chat/);
  assert.ok(llamadas.some(([id, paso, fecha]) => id === 21 && /automático/.test(paso) && fecha === '2027-12-31'));
  assert.ok(llamadas.some(([id, paso, fecha]) => id === 20 && /no es negocio nuevo/.test(paso) && fecha === '2027-12-31'));
});

test('revisión antes del plan: sin 313 no van nuevos, sin IA no van seguimientos, y lo dice', async () => {
  const HOY = '2026-12-21';
  const prospects = [
    { id: 22, businessName: 'Bri Pilates', businessType: 'Pilates', phone: '3022222222', stage: 'CONTACTADO', nextActionDate: HOY },
    { id: 23, businessName: 'Uñas Nuevas', businessType: 'Uñas', phone: '3023333333', stage: 'POR_CONTACTAR' },
    { id: 25, businessName: 'Sin Respuesta', businessType: 'Spa', phone: '3025555555', stage: 'CONTACTADO', nextActionDate: HOY }
  ];
  const client = {
    listProspects: async () => ({ success: true, data: prospects }),
    listMessages: async (id) => (id === 22 ? { success: true, data: [{ direction: 'INBOUND', body: 'Sí, cuéntame', sentAt: '2026-12-15T18:00:00Z' }] } : { success: true, data: [] }),
    updateNextAction: async () => { throw new Error('CRM caído'); }
  };
  const base = { today: HOY, writer: null, planDir: false, store: memStore(), enviadosStore: memStore(), promoStore: memStore(), env: {} };
  const r = await plan.generateFollowUpPlan(client, { ...base, revisar: { wa: null } });
  assert.doesNotMatch(r.data, /S\d\. /);
  assert.match(r.data, /no pude confirmar si respondió una persona \(sin IA\): Bri Pilates/);
  assert.match(r.data, /no respondieron: Sin Respuesta/);
  assert.match(r.data, /No pude revisar el chat del 313/);
  assert.doesNotMatch(r.data, /N\d\. Uñas/);
  const r2 = await plan.generateFollowUpPlan({ ...client, listMessages: undefined }, { ...base, store: memStore(), revisar: { wa: { historial: async () => { throw new Error('caído'); } } } });
  assert.match(r2.data, /No pude revisar el chat del 313/);
  assert.equal(plan.formatRevision({ soloAutomatico: [], sinRespuesta: [], sinConfirmar: [], yaContactados: [], sin313: false }), '');
});
