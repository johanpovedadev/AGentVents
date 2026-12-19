const test = require('node:test');
const assert = require('node:assert/strict');
const g = require('../../services/video/guion');

const viral = (tema) => ({ explicacion: { tema, gancho: 'POV: tu clienta te escribe a las 10 pm', formato: 'POV', comoAdaptarlo: 'x' } });

test('guionSimulado: una plantilla por tema, siempre con GUÍA y solo con las cifras del caso real', async () => {
  const permitidos = require('../../services/video/pruebaSocial').numerosPermitidos();
  for (const tema of Object.keys(g.PLANTILLAS)) {
    const r = await g.guionSimulado(viral(tema));
    assert.equal(r.tema, tema);
    assert.match(r.texto, /GUÍA/);
    for (const n of (r.titular + r.texto).match(/\d+/g) || []) assert.ok(permitidos.has(n), `cifra ${n}`);
    assert.doesNotMatch(r.texto, /Bri/, 'el nombre del estudio no sale sin su permiso');
  }
  assert.match((await g.guionSimulado(viral('contestar WhatsApp'))).texto, /contestó 96 mensajes en 15 chats en una semana/);
  const base = await g.guionSimulado(null);
  assert.equal(base.tema, null);
  assert.equal(base.fuente, 'plantilla');
});

test('validarGuion: rechaza cifras, vacíos y textos largos; agrega la llamada a la acción', () => {
  assert.throws(() => g.validarGuion({ titular: 'Pierdes 5 citas', texto: 'hola' }), /cifras que no son del caso real \(5\)/);
  assert.throws(() => g.validarGuion({ titular: 'Hola', texto: 'Contestó 96 mensajes y 1.500 más' }), /\(1\.500\)/);
  assert.equal(g.validarGuion({ titular: 'Hola', texto: 'Contestó 96 mensajes en 15 chats.' }).titular, 'Hola');
  assert.throws(() => g.validarGuion({ titular: '', texto: 'hola' }), /sin titular/);
  assert.throws(() => g.validarGuion(null), /sin titular/);
  assert.throws(() => g.validarGuion({ titular: 'Hola', texto: 'palabra '.repeat(60) }), /pasa de 50/);
  assert.equal(g.validarGuion({ titular: 'Hola', texto: 'Mi agente agenda.' }).texto, `Mi agente agenda. ${g.CTA}`);
  assert.equal(g.validarGuion({ titular: 'Hola', texto: 'Escribe GUÍA ya.' }).texto, 'Escribe GUÍA ya.');
});

function fakeGemini(respuesta, capturar = {}) {
  return class {
    constructor(key) { capturar.key = key; }
    getGenerativeModel(cfg) {
      capturar.cfg = cfg;
      return { generateContent: async (prompt) => { capturar.prompt = prompt; return { response: { text: () => respuesta } }; } };
    }
  };
}

test('geminiGuionista (simulado): pide JSON sin cifras y valida la respuesta', async () => {
  const cap = {};
  const escribir = g.geminiGuionista({ apiKey: 'k', personalidad: { texto: 'Eres el León de Lion, clon de Johan.' }, Gemini: fakeGemini(JSON.stringify({ titular: '¿Contestas tarde?', texto: 'Mi agente contesta por ti.' }), cap) });
  const r = await escribir(viral('contestar WhatsApp'));
  assert.equal(r.fuente, 'gemini');
  assert.equal(r.tema, 'contestar WhatsApp');
  assert.match(r.texto, /GUÍA/);
  assert.equal(cap.key, 'k');
  assert.match(cap.prompt, /No pongas otras cifras/);
  assert.match(cap.prompt, /96 mensajes en 15 chats en los últimos 7 días, y 41 mensajes en 10 chats/);
  assert.match(cap.prompt, /^Eres el León de Lion, clon de Johan\./, 'la personalidad va primero');
  assert.match(cap.prompt, /con tu forma de ser/);
  assert.equal(cap.cfg.generationConfig.responseMimeType, 'application/json');
  const sinExplicacion = await escribir({});
  assert.equal(sinExplicacion.tema, null);
});

test('escribirGuion: si la IA inventa cifras o falla, usa la plantilla y avisa', async () => {
  const mala = g.geminiGuionista({ apiKey: 'k', Gemini: fakeGemini(JSON.stringify({ titular: 'Gana 300% más', texto: 'x' })) });
  const r = await g.escribirGuion(viral('clientes que faltan'), { guionista: mala });
  assert.equal(r.fuente, 'plantilla');
  assert.match(r.aviso, /cifras/);
  const r2 = await g.escribirGuion(viral('x'), { guionista: async () => { throw new Error('sin red'); } });
  assert.match(r2.aviso, /sin red/);
});

test('defaultGuionista: Gemini solo con ALLOW_REAL_AI=1 y llave', () => {
  assert.equal(g.defaultGuionista({}), g.guionSimulado);
  assert.equal(g.defaultGuionista({ ALLOW_REAL_AI: '1' }), g.guionSimulado);
  assert.notEqual(g.defaultGuionista({ ALLOW_REAL_AI: '1', GEMINI_API_KEY: 'k' }), g.guionSimulado);
});

test('geminiGuionista: recibe la ficha del personaje y si se sale de ella se usa la plantilla', async () => {
  const { agenteBranding } = require('../../services/branding/agenteBranding');
  const { FICHA_BASE } = require('../../services/branding/ficha');
  const marca = agenteBranding({ ficha: FICHA_BASE });
  const cap = {};
  const buena = g.geminiGuionista({ apiKey: 'k', marca, personalidad: { texto: 'P.' }, Gemini: fakeGemini(JSON.stringify({ titular: '¿Contestas tarde?', texto: 'Yo te ayudo a contestar.' }), cap) });
  assert.equal((await buena(viral('contestar WhatsApp'))).fuente, 'gemini');
  assert.match(cap.prompt, /^P\. Eres Lion, el león viajero de Ruta de Viaje Lion\./);
  assert.match(cap.prompt, /Nunca: prometer resultados/);

  const promete = g.geminiGuionista({ apiKey: 'k', marca, Gemini: fakeGemini(JSON.stringify({ titular: 'Más citas garantizadas', texto: 'Yo te lo instalo.' })) });
  const r = await g.escribirGuion(viral('clientes que faltan'), { guionista: promete });
  assert.equal(r.fuente, 'plantilla');
  assert.match(r.aviso, /no sigue la ficha del personaje: prometer resultados/);
});

test('guion con gancho: el titular toma el tipo de gancho ganador (sin cifras) y la IA recibe la estructura, no la frase', async () => {
  const permitidos = require('../../services/video/pruebaSocial').numerosPermitidos();
  for (const tipo of Object.keys(g.TITULAR_POR_TIPO)) {
    const r = await g.guionSimulado(viral('clientes que faltan'), { tipo });
    assert.equal(r.titular, g.TITULAR_POR_TIPO[tipo]);
    assert.equal(r.gancho, tipo);
    for (const n of r.titular.match(/\d+/g) || []) assert.ok(permitidos.has(n), `cifra ${n}`);
  }
  const pregunta = await g.guionSimulado(viral('clientes que faltan'), { tipo: 'pregunta' });
  assert.equal(pregunta.titular, g.PLANTILLAS['clientes que faltan'].titular, 'la pregunta usa el titular de la plantilla');
  assert.equal((await g.guionSimulado(viral('x'))).gancho, null);

  assert.equal(g.promptGancho(null), '');
  const p = g.promptGancho({ descripcion: 'error común', ejemplos: [{ texto: 'El error que...' }, { texto: null }] });
  assert.match(p, /error común/);
  assert.match(p, /no copies sus palabras/);
  assert.match(p, /El error que/);
  assert.doesNotMatch(g.promptGancho({ descripcion: 'pov' }), /Ejemplos/);

  let prompt;
  class FakeGemini {
    getGenerativeModel() {
      return { generateContent: async (x) => { prompt = x; return { response: { text: () => '{"titular":"El error que te cuesta citas","texto":"Mi agente contesta por ti."}' } }; } };
    }
  }
  const marca = { prompt: () => '', revisar: () => ({ ok: true, problemas: [] }) };
  const escribir = g.geminiGuionista({ apiKey: 'k', Gemini: FakeGemini, personalidad: { texto: '' }, marca });
  const r = await g.escribirGuion(viral('clientes que faltan'), { guionista: escribir, gancho: { tipo: 'error_comun', descripcion: 'error común', ejemplos: [] } });
  assert.equal(r.gancho, 'error_comun');
  assert.match(prompt, /usa este tipo de gancho/);
  const sinGancho = await g.escribirGuion(viral('clientes que faltan'), { guionista: escribir });
  assert.equal(sinGancho.gancho, null);
  const caida = await g.escribirGuion(viral('clientes que faltan'), { guionista: async () => { throw new Error('x'); }, gancho: { tipo: 'pov' } });
  assert.equal(caida.titular, g.TITULAR_POR_TIPO.pov, 'si la IA falla, la plantilla también usa el gancho');
});
