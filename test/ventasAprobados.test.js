// Mensajes aprobados a mano en el CRM: con un CRM de mentira. Ni red, ni WhatsApp, ni IA. Datos inventados.
const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../services/ventasAprobados');

const P = (id, extra = {}) => ({ id, businessName: `Negocio ${id}`, phone: '3001234567', stage: 'POR_CONTACTAR', nextStep: 'Aprobado: sale mañana', ...extra });
const crm = (prospects, notas = {}) => {
  const leidos = [];
  return {
    leidos,
    listProspects: async () => ({ success: true, data: prospects }),
    listActivities: async (id) => { leidos.push(id); return { success: true, data: notas[id] || [] }; }
  };
};

test('estaMarcado: solo si el próximo paso EMPIEZA por la aprobación', () => {
  for (const s of ['Aprobado', 'APROBADO: sale el lunes', 'Johan dijo que sí: sale en el plan', 'johan dijo que si']) assert.equal(A.estaMarcado(P(1, { nextStep: s })), true, s);
  for (const s of ['', null, 'No aprobado', 'Falta que esté aprobado', 'Aprobados los planos', 'Johan dijo que siga esperando', 'Johan dijo que síguelo']) assert.equal(A.estaMarcado(P(1, { nextStep: s })), false, String(s));
  assert.equal(A.estaMarcado(null), false);
});

test('textoAprobado: gana la nota APROBADO más nueva; si no hay, la del PLAN; otras notas no cuentan', () => {
  const plan = { description: 'PLAN 2026-12-29 N6: Hola del plan', createdAt: '2026-12-30T10:00:00Z' };
  const viejo = { description: 'APROBADO: Hola viejo', createdAt: '2026-12-28T10:00:00Z' };
  const nuevo = { description: 'APROBADO 2026-12-29: Hola nuevo\nsegunda línea', createdAt: '2026-12-29T10:00:00Z' };
  assert.equal(A.textoAprobado([viejo, plan, nuevo]), 'Hola nuevo\nsegunda línea');
  assert.equal(A.textoAprobado([plan]), 'Hola del plan');
  assert.equal(A.textoAprobado([{ description: 'PLAN 2026-12-29 S1: seguimiento' }, { description: 'PROPUESTA 2026-12-29: idea' }, { description: 'No está APROBADO: ojo' }, null]), null);
  assert.equal(A.textoAprobado(undefined), null);
});

test('leerAprobados: solo lee las notas de los marcados y arma ítems con la forma del plan', async () => {
  const c = crm([P(1, { nextStep: 'Llamar' }), P(2), P(3)], { 2: [{ description: 'APROBADO: Hola, equipo. ¿Quién contesta hoy?', createdAt: '2026-12-29T10:00:00Z' }] });
  const r = await A.leerAprobados(c);
  assert.deepEqual(c.leidos, [2, 3]);
  assert.deepEqual(r.items, [{ code: 'NA1', aprobado: true, prospectId: 2, businessName: 'Negocio 2', phone: '3001234567', stage: 'POR_CONTACTAR', lastOutreachSentAt: null, text: 'Hola, equipo. ¿Quién contesta hoy?' }]);
  assert.match(r.avisos.join('\n'), /prospecto 3 está aprobado pero no tiene la nota/);
});

test('leerAprobados: si el CRM falla avisa y no lanza', async () => {
  const caido = await A.leerAprobados({ listProspects: async () => { throw new Error('caído'); } });
  assert.deepEqual(caido.items, []);
  assert.match(caido.avisos[0], /caído/);
  const sinDatos = await A.leerAprobados({ listProspects: async () => ({ success: false, error: '401' }) });
  assert.match(sinDatos.avisos[0], /401/);
  const sinNotas = await A.leerAprobados({ listProspects: async () => ({ success: true, data: [P(1), P(2)] }), listActivities: async () => ({ success: false, error: '500' }) }, { max: 1 });
  assert.equal(sinNotas.items.length, 0);
  assert.match(sinNotas.avisos.join('\n'), /Hay 2 aprobados[\s\S]*500/);
});
