// La tarea programada de envío: apagada por defecto, con interruptor en el servidor y modo de solo revisar. Todo con
// dobles: ni WhatsApp real, ni CRM real, ni IA.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const S = require('../services/salesSender');
const { main } = require('../scripts/enviarPlanVentas');

const HOY = '2026-12-21'; // lunes
const TEXTO = 'Hola, equipo. Soy Johan. ¿Quién contesta hoy los mensajes que llegan después de cerrar?';

async function correr(argv, env, deps) {
  const logs = [];
  const orig = console.log;
  console.log = (m) => logs.push(String(m));
  try { return { code: await main(argv, env, deps), salida: logs.join('\n') }; } finally { console.log = orig; }
}

function montaje({ plan = null, prospects = [], notas = {}, conectado = true, prendido = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ventas-'));
  if (plan) S.guardarPlan(HOY, plan, dir);
  const enviados = [];
  const avisos = [];
  const llamadas = [];
  const ok = (n) => async (...a) => { llamadas.push([n, ...a]); return { success: true, data: {} }; };
  let guardado = {};
  let t = Date.parse('2026-12-21T14:40:00Z'); // 9:40 a. m. en Bogotá
  const interruptor = S.interruptor({}, path.join(dir, 'ventas_envio.json'));
  if (prendido) interruptor.poner(true);
  return {
    enviados, avisos, llamadas, interruptor,
    deps: {
      today: HOY, planDir: dir, interruptor,
      client: {
        listProspects: async () => ({ success: true, data: prospects }),
        listActivities: async (id) => ({ success: true, data: notas[id] || [] }),
        listMessages: async () => ({ success: true, data: [] }),
        markOutreachSent: ok('outreach'), updateNextAction: ok('next'), addNote: ok('nota'), updateStage: ok('stage')
      },
      crearWa: () => ({
        isConnected: async () => { if (conectado === null) throw new Error('sin respuesta'); return conectado; },
        hasWhatsapp: async () => true, historial: async () => 0,
        sendText: async (n, x) => { enviados.push([n, x]); }
      }),
      store: { load: () => guardado, save: (d) => { guardado = d; } },
      now: () => new Date(t), sleep: async (ms) => { t += ms; },
      notify: async (x) => { avisos.push(x); },
      juez: async () => '{}'
    }
  };
}
const aprobado = { id: 7, businessName: 'Negocio 7', phone: '3001234567', stage: 'POR_CONTACTAR', nextStep: 'Johan dijo que sí: sale en el plan' };
const nota = { 7: [{ description: `PLAN 2026-12-18 N6: ${TEXTO}`, createdAt: '2026-12-18T10:00:00Z' }] };
const nuevo = { code: 'N1', prospectId: 1, businessName: 'Negocio 1', phone: '3000000011', stage: 'POR_CONTACTAR', text: `${TEXTO} (1)` };

test('apagada por defecto: no manda nada aunque haya aprobados', async () => {
  const m = montaje({ plan: [nuevo], prospects: [aprobado], notas: nota });
  const r = await correr([], {}, m.deps);
  assert.equal(r.code, 0);
  assert.match(r.salida, /apagado/);
  assert.equal(m.enviados.length, 0);
});

test('--prender y --apagar solo mueven el interruptor; con los dos gana apagar', async () => {
  const m = montaje({ prospects: [aprobado], notas: nota });
  assert.match((await correr(['--prender'], {}, m.deps)).salida, /PRENDIDO/);
  assert.equal(m.interruptor.prendido(), true);
  await correr(['--apagar'], {}, m.deps);
  assert.equal(m.interruptor.prendido(), false);
  await correr(['--prender', '--apagar'], {}, m.deps);
  assert.equal(m.interruptor.prendido(), false);
  assert.equal(m.enviados.length, 0);
});

test('--revisar dice cómo está todo, sin mandar y sin mostrar teléfonos ni nombres', async () => {
  const m = montaje({ plan: [nuevo], prospects: [aprobado], notas: nota, prendido: true });
  const r = await correr(['--revisar'], {}, m.deps);
  assert.match(r.salida, /PRENDIDO[\s\S]*313 conectado[\s\S]*1 mensajes[\s\S]*Aprobados a mano: 1[\s\S]*NA1: pasa la revisión[\s\S]*N1: pasa la revisión/);
  assert.doesNotMatch(r.salida, /3001234567|Negocio/);
  assert.equal(m.enviados.length, 0);
  const sinNada = montaje({ conectado: false });
  assert.match((await correr(['--revisar'], {}, sinNada.deps)).salida, /apagado[\s\S]*NO conectado[\s\S]*No hay plan/);
  assert.match((await correr(['--revisar'], {}, montaje({ conectado: null }).deps)).salida, /No pude revisar el 313/);
});

test('prendida: primero sale el aprobado a mano, con el texto exacto, y después el plan', async () => {
  const m = montaje({ plan: [nuevo], prospects: [aprobado], notas: nota, prendido: true });
  const r = await correr([], {}, m.deps);
  assert.equal(r.code, 0);
  assert.deepEqual(m.enviados, [['573001234567', TEXTO], ['573000000011', nuevo.text]]);
  assert.match(m.avisos[0], /Enviados: 2 \(NA1, N1\)/);
  assert.ok(m.llamadas.some(([n, id, paso]) => n === 'next' && id === 7 && !/dijo que s/.test(paso)), 'el próximo paso cambia: no se repite');
});

test('prendida sin plan del día: el aprobado igual sale y no se manda dos veces', async () => {
  const m = montaje({ prospects: [aprobado], notas: nota, prendido: true });
  await correr([], {}, m.deps);
  assert.equal(m.enviados.length, 1);
  const otra = await correr([], {}, m.deps); // el CRM no alcanzó a cambiar el próximo paso
  assert.equal(m.enviados.length, 1);
  assert.match(otra.salida, /NA1 ya se le envió el 2026-12-21/);
});
