const test = require('node:test');
const assert = require('node:assert/strict');
const { outreachStats, formatOutreachReport, generateOutreachReport, answered, daysBetween } = require('../services/outreachResults');

const TODAY = '2026-12-07';
// 15:00 UTC = 10:00 a. m. en Bogotá del mismo día.
const sent = (ymd) => `${ymd}T15:00:00Z`;

const prospects = [
  { id: 1, businessName: 'Heladería A', businessType: 'Heladería', stage: 'CONTACTADO', lastOutreachSentAt: sent('2026-12-05') },
  { id: 2, businessName: 'Heladería B', businessType: 'Heladería', stage: 'DEMO_AGENDADA', lastOutreachSentAt: sent('2026-12-04') },
  { id: 3, businessName: 'Asadero C', businessType: 'Asadero', stage: 'CONTACTADO', temperature: 'WARM', lastOutreachSentAt: sent('2026-11-20') },
  { id: 4, businessName: 'Spa D', businessType: 'Peluquería canina', stage: 'CONTACTADO', lastOutreachSentAt: sent('2026-10-01'), nextActionDate: '2026-11-23' },
  { id: 5, businessName: 'Sin wasap', stage: 'SIN_WHATSAPP' },
  { id: 6, businessName: 'Nuevo', stage: 'POR_CONTACTAR', nextActionDate: '2026-11-01' },
  { id: 7, businessName: 'Cliente', stage: 'CLIENTE_ACTIVO', lastOutreachSentAt: 'no es fecha' },
  { id: 8, businessName: 'Contactado hoy', stage: 'CONTACTADO', lastOutreachSentAt: sent(TODAY), nextActionDate: '2026-12-09' },
  null
];

test('cuenta por ventana de 7 y 28 días según el último envío (fecha de Bogotá)', () => {
  const s = outreachStats(prospects, TODAY);
  assert.deepEqual(s.week, { sent: 3, answered: 1, demos: 1 });
  assert.deepEqual(s.month, { sent: 4, answered: 2, demos: 1 });
});

test('agrupa por nicho, cuenta sin WhatsApp, atrasados y clientes', () => {
  const s = outreachStats(prospects, TODAY);
  assert.deepEqual(s.byNiche, [
    { name: 'Heladerías', sent: 2, answered: 1 },
    { name: 'Comida rápida y asaderos', sent: 1, answered: 1 },
    { name: 'Otros', sent: 1, answered: 0 }
  ]);
  assert.equal(s.noWhatsapp, 1);
  assert.equal(s.tried, 6);
  // Solo cuentan las etapas abiertas: el POR_CONTACTAR con fecha vieja no es un seguimiento atrasado.
  assert.equal(s.late, 1);
  assert.equal(s.oldestLateDays, 14);
  assert.equal(s.clients, 1);
});

test('respondió = demo o más, o temperatura HOT/WARM', () => {
  assert.equal(answered({ stage: 'PROPUESTA_ENVIADA' }), true);
  assert.equal(answered({ stage: 'CONTACTADO', temperature: 'HOT' }), true);
  assert.equal(answered({ stage: 'CONTACTADO', temperature: 'COLD' }), false);
  assert.equal(daysBetween('2026-12-01', '2026-12-07'), 6);
});

test('el texto trae los números y la advertencia sobre las respuestas', () => {
  const text = formatOutreachReport(outreachStats(prospects, TODAY), TODAY);
  assert.match(text, /Últimos 7 días: 3 negocios contactados · 1 respondieron \(33 %\) · 1 pasaron a demo/);
  assert.match(text, /Por nicho \(28 días\): Heladerías 1\/2 · Comida rápida y asaderos 1\/1 · Otros 0\/1/);
  assert.match(text, /Sin WhatsApp: 1 de 6 números intentados \(17 %\)/);
  assert.match(text, /Seguimientos atrasados: 1 \(el más viejo, hace 14 días\)/);
  assert.match(text, /chat que no se pasó al CRM no cuenta/);
  assert.doesNotMatch(text, /👉/);
});

test('sin envíos en la semana lo dice, y con pocas respuestas y atrasos sugiere qué hacer', () => {
  const empty = formatOutreachReport(outreachStats([], TODAY), TODAY);
  assert.match(empty, /Últimos 7 días: no salió ningún mensaje/);
  assert.match(empty, /el plan se quedó sin enviar/);
  assert.match(empty, /Seguimientos atrasados: ninguno/);
  assert.doesNotMatch(empty, /Por nicho|Sin WhatsApp/);

  const many = Array.from({ length: 25 }, (_, i) => ({
    stage: 'CONTACTADO', lastOutreachSentAt: sent('2026-12-03'), nextActionDate: '2026-12-01', businessName: `N${i}`
  }));
  const text = formatOutreachReport(outreachStats(many, TODAY), TODAY);
  assert.match(text, /menos de 1 de cada 10/);
  assert.match(text, /seguimientos represados/);
});

test('generateOutreachReport lee el CRM y devuelve el texto, o el error', async () => {
  const ok = await generateOutreachReport({ listProspects: async () => ({ success: true, data: prospects }) }, { today: TODAY });
  assert.equal(ok.success, true);
  assert.match(ok.data, /Resultados de los mensajes \(al 2026-12-07\)/);
  assert.equal(ok.stats.month.sent, 4);

  assert.deepEqual(await generateOutreachReport({ listProspects: async () => ({ success: false, error: 'Lion caído' }) }, { today: TODAY }),
    { success: false, error: 'Lion caído' });
  assert.deepEqual(await generateOutreachReport({ listProspects: async () => undefined }, { today: TODAY }),
    { success: false, error: 'sin detalle' });
  const sinData = await generateOutreachReport({ listProspects: async () => ({ success: true, data: null }) });
  assert.equal(sinData.success, true);
});
