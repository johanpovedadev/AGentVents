const test = require('node:test');
const assert = require('node:assert/strict');
const g = require('../../services/video/guion');

const viral = (tema) => ({ explicacion: { tema, gancho: 'POV: tu clienta te escribe a las 10 pm', formato: 'POV', comoAdaptarlo: 'x' } });

test('guionSimulado: una plantilla por tema, siempre con CITAS y solo con las cifras del caso real', async () => {
  const permitidos = require('../../services/video/pruebaSocial').numerosPermitidos();
  for (const tema of Object.keys(g.PLANTILLAS)) {
    const r = await g.guionSimulado(viral(tema));
    assert.equal(r.tema, tema);
    assert.match(r.texto, /CITAS/);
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
  assert.equal(g.validarGuion({ titular: 'Hola', texto: 'Comenta CITAS ya.' }).texto, 'Comenta CITAS ya.');
  // Desde el 29 dic el cierre es CITAS: un "escribe GUÍA" viejo se cambia por el cierre nuevo.
  assert.equal(g.validarGuion({ titular: 'Hola', texto: 'Yo te ayudo. Escribe GUÍA y te muestro.' }).texto, 'Yo te ayudo. Síguenos para aprender más y comenta CITAS.');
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
  assert.match(r.texto, /CITAS/);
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
  for (const tipo of Object.keys(g.TITULAR_POR_TIPO).filter((t) => t !== 'historia')) {
    const r = await g.guionSimulado(viral('clientes que faltan'), { tipo });
    assert.equal(r.titular, g.TITULAR_POR_TIPO[tipo]);
    assert.equal(r.gancho, tipo);
    for (const n of r.titular.match(/\d+/g) || []) assert.ok(permitidos.has(n), `cifra ${n}`);
  }
  // Lección del primer video (ADR-030): la historia en primera persona no se usa; queda la pregunta de la plantilla.
  const historia = await g.guionSimulado(viral('clientes que faltan'), { tipo: 'historia' });
  assert.deepEqual([historia.titular, historia.gancho], [g.PLANTILLAS['clientes que faltan'].titular, null]);
  assert.equal(g.promptGancho({ tipo: 'historia', descripcion: 'historia personal' }), '');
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

test('embudo: la etapa "atraer" saca el tutorial práctico y la IA recibe la etapa y las lecciones', async () => {
  const lecciones = require('../../services/video/lecciones');
  const dia0 = new Date(0);
  const t = await g.guionSimulado(viral('clientes que faltan'), { tipo: 'pov' }, 'atraer', { fecha: dia0 });
  assert.equal(t.titular, g.PLANTILLA_TUTORIAL.titular, 'el tutorial no cambia su titular por el gancho');
  assert.deepEqual([t.tema, t.gancho, t.etapa], [lecciones.TEMA_TUTORIAL, null, 'atraer']);
  assert.match(t.texto, /mensaje de bienvenida.*mensaje de ausencia.*respuestas rápidas.*CITAS/);
  assert.ok(t.texto.split(/\s+/).length <= 50);
  const id = await g.guionSimulado(viral('otro tema'), null, 'identificar');
  assert.deepEqual([id.titular, id.tema], [g.PLANTILLAS['contestar WhatsApp'].titular, 'contestar WhatsApp']);
  const conViral = await g.guionSimulado(viral('clientes que faltan'), null, 'identificar');
  assert.deepEqual([conViral.tema, conViral.embudo], ['clientes que faltan', 'MOFU'], 'si el tema del viral es de la etapa, manda el viral');
  const otraEtapa = await g.guionSimulado(viral('clientes que faltan'), null, 'autoridad');
  assert.deepEqual([otraEtapa.tema, otraEtapa.embudo], ['agenda y citas', 'BOFU'], 'si no es de la etapa, manda la etapa');
  assert.equal(t.embudo, 'TOFU');
  assert.equal((await g.guionSimulado(viral('clientes que faltan'))).embudo, undefined, 'sin etapa no hay etiqueta');

  let prompt;
  class FakeGemini {
    getGenerativeModel() {
      return { generateContent: async (x) => { prompt = x; return { response: { text: () => '{"titular":"Configura tu WhatsApp hoy","texto":"Entra a Herramientas para la empresa y activa el mensaje de ausencia."}' } }; } };
    }
  }
  const marca = { prompt: () => '', revisar: () => ({ ok: true, problemas: [] }) };
  const escribir = g.geminiGuionista({ apiKey: 'k', Gemini: FakeGemini, personalidad: { texto: '' }, marca });
  const r = await g.escribirGuion(viral('clientes que faltan'), { guionista: escribir, gancho: { tipo: 'pov', descripcion: 'POV' }, etapa: 'atraer' });
  assert.deepEqual([r.fuente, r.tema, r.gancho, r.etapa], ['gemini', lecciones.TEMA_TUTORIAL, null, 'atraer']);
  assert.match(prompt, /TUTORIAL PRÁCTICO/);
  assert.match(prompt, /Lo que aprendimos de los videos anteriores/);
  assert.doesNotMatch(prompt, /usa este tipo de gancho/, 'el tutorial no usa el gancho del banco');
  const ident = await g.escribirGuion(viral('clientes que faltan'), { guionista: escribir, gancho: { tipo: 'pov', descripcion: 'POV' }, etapa: 'identificar' });
  assert.deepEqual([ident.tema, ident.gancho, ident.embudo], ['clientes que faltan', 'pov', 'MOFU']);
  assert.match(prompt, /MOFU \(identificar\).*rompe una creencia/);
  const bofu = await g.escribirGuion(viral('clientes que faltan'), { guionista: escribir, etapa: 'autoridad' });
  assert.deepEqual([bofu.tema, bofu.embudo], ['agenda y citas', 'BOFU']);
  assert.match(prompt, /BOFU \(vender\).*antes y el después/);
  await g.escribirGuion(viral('clientes que faltan'), { guionista: escribir });
  assert.doesNotMatch(prompt, /TOFU|MOFU|BOFU/, 'sin etapa no agrega instrucción de etapa');
  const sinTema = g.geminiGuionista({ apiKey: 'k', Gemini: FakeGemini, personalidad: { texto: '' }, marca });
  assert.equal((await sinTema({ explicacion: {} })).tema, null);
  const caida = await g.escribirGuion(null, { guionista: async () => { throw new Error('x'); }, etapa: 'atraer' });
  assert.ok(g.TUTORIALES.some((x) => x.titular === caida.titular), 'si la IA falla sale el tutorial del día');
});

// ---- Varias versiones + juez ciego (ADR-066) ----
const juezCiego = require('../../services/video/juezCiego');

test('versionesSimuladas: 4 versiones distintas que cumplen las reglas, con el gancho de escena primero', async () => {
  for (const tema of Object.keys(g.PLANTILLAS)) {
    const vs = await g.versionesSimuladas(viral(tema), null, null, 4);
    assert.equal(vs.length, 4, tema);
    assert.equal(new Set(vs.map((v) => `${v.titular}|${v.texto}`)).size, 4, 'no hay repetidas');
    assert.equal(vs[0].titular, g.ESCENA_POR_TEMA[tema]);
    for (const v of vs) assert.match(v.texto, /CITAS/);
  }
  assert.equal((await g.versionesSimuladas(null, null, null, 3)).length, 3);
  assert.equal((await g.versionesSimuladas(null))[0].titular, g.ESCENA_BASE);
  const tut = await g.versionesSimuladas(null, null, 'atraer', 4);
  assert.ok(g.TUTORIALES.some((x) => x.escena === tut[0].titular), 'el primer cuadro es la escena del tutorial del día');
  assert.ok(tut.length >= 3);
});

test('textoCorto: quita la frase de la prueba social; sin ella no hay versión corta', () => {
  const frase = require('../../services/video/pruebaSocial').frasePruebaSocial();
  assert.equal(g.textoCorto(`Hola. ${frase} Chao.`), 'Hola. Chao.');
  assert.equal(g.textoCorto('Hola.'), null);
});

test('cuantasVersiones: 4 por defecto, entre 1 y 4', () => {
  assert.equal(g.cuantasVersiones({}), 4);
  assert.equal(g.cuantasVersiones({ GUION_VERSIONES: '3' }), 3);
  assert.equal(g.cuantasVersiones({ GUION_VERSIONES: '9' }), 4);
  assert.equal(g.cuantasVersiones({ GUION_VERSIONES: '0' }), 1);
  assert.equal(g.cuantasVersiones({ GUION_VERSIONES: 'x' }), 4);
});

test('escribirConJuez: el juez escoge entre las versiones y deja la tabla en el guion', async () => {
  const r = await g.escribirConJuez(viral('agenda y citas'), { versionista: g.versionesSimuladas, juez: juezCiego.juezReglas, n: 4 });
  assert.equal(r.titular, g.ESCENA_POR_TEMA['agenda y citas']);
  assert.equal(r.juez.total, 4);
  assert.equal(r.juez.aprobado, true);
  assert.equal(r.juez.ganador, undefined, 'la tabla no repite el guion');
  assert.equal(r.tema, 'agenda y citas');
  assert.equal(r.aviso, undefined);
  // Con n = 1 es el guionista de siempre (sin juez).
  const uno = await g.escribirConJuez(viral('agenda y citas'), { n: 1, juez: juezCiego.juezReglas });
  assert.equal(uno.juez, undefined);
  // Si la IA falla, plantillas y aviso.
  const caida = await g.escribirConJuez(null, { versionista: async () => { throw new Error('cuota'); }, juez: juezCiego.juezReglas, n: 3 });
  assert.match(caida.aviso, /no sirvió para las versiones \(cuota\)/);
  assert.equal(caida.juez.total, 3);
  assert.equal(g.defaultVersionista({}), g.versionesSimuladas);
  assert.notEqual(g.defaultVersionista({ ALLOW_REAL_AI: '1', GEMINI_API_KEY: 'g' }), g.versionesSimuladas);
});

test('escribirConJuez + verificador (ADR-068): quita frases sin fuente antes del juez y deja las fuentes en el guion', async () => {
  const verificador = require('../../services/video/verificadorDatos');
  const CTA_ = g.CTA;
  const conInvento = async () => [
    { titular: '¿Lo dejaste en visto?', texto: `La mayoría de clientas escribe de noche. Mi agente contesta tu WhatsApp y agenda la cita mientras tú atiendes a la que está en la silla. ${CTA_}` },
    { titular: 'El 70 % no vuelve', texto: CTA_ },
    { titular: '¿Te piden cita ahorita?', texto: `Mi agente contestó 96 mensajes en 15 chats en una semana en un estudio de pilates. Muestra los horarios libres y deja la cita lista. ${CTA_}` }
  ];
  const r = await g.escribirConJuez(null, { versionista: conInvento, juez: juezCiego.juezReglas, n: 3, azar: () => 0 });
  assert.match(r.aviso, /Verificador: quité 1 frase con datos sin fuente y descarté 1 versión con el gancho sin fuente\./);
  assert.equal(r.juez.total, 2, 'el juez solo ve las versiones que quedaron');
  assert.doesNotMatch(r.texto, /La mayoría/);
  assert.ok(Array.isArray(r.datos));
  // Si ninguna queda en pie, salen las plantillas (que solo usan datos del banco).
  const todas = async () => [{ titular: 'El 90 % falla', texto: CTA_ }];
  const plantillas = await g.escribirConJuez(viral('agenda y citas'), { versionista: todas, juez: juezCiego.juezReglas, n: 4 });
  assert.match(plantillas.aviso, /Ninguna versión quedó con datos comprobados; usé las plantillas\./);
  assert.equal(plantillas.juez.aprobado, true);
  // Con un banco inyectado y con el verificador apagado.
  const vacio = await g.escribirConJuez(viral('agenda y citas'), { versionista: g.versionesSimuladas, juez: juezCiego.juezReglas, n: 4, datos: verificador.cargarBanco({ fs: { existsSync: () => false } }) });
  assert.equal(vacio.juez.total, 4);
  const apagado = await g.escribirConJuez(null, { versionista: conInvento, juez: juezCiego.juezReglas, n: 3, verificar: false });
  assert.equal(apagado.juez.total, 3);
  assert.equal(g.verificarActivo({}), true);
  assert.equal(g.verificarActivo({ VERIFICAR_DATOS: '0' }), false);
});

test('geminiVersiones (IA simulada): una sola llamada; se quedan solo las versiones que cumplen', async () => {
  let llamadas = 0;
  const cap = {};
  const respuesta = JSON.stringify({ versiones: [
    { titular: '¿Lo dejaste en visto?', texto: 'Tu clienta escribió de noche. Mi agente contesta y agenda.' },
    { titular: 'Pierdes 7 citas', texto: 'Inventado.' },
    { titular: '¿Otra vez te plantaron?', texto: 'Mi agente recuerda la cita el día antes.' }
  ] });
  const Gemini = class {
    constructor(k) { cap.key = k; }
    getGenerativeModel() { return { generateContent: async (p) => { llamadas += 1; cap.prompt = p; return { response: { text: () => respuesta } }; } }; }
  };
  const marca = { prompt: () => 'MARCA', revisar: () => ({ ok: true }) };
  const escribir = g.geminiVersiones({ apiKey: 'k', Gemini, personalidad: { texto: 'YO' }, marca });
  const vs = await escribir(viral('contestar WhatsApp'), { tipo: 'pov', descripcion: 'POV', ejemplos: [] }, null, 3);
  assert.equal(llamadas, 1, 'una llamada para todas las versiones');
  assert.match(cap.prompt, /Escribe 3 versiones DISTINTAS/);
  assert.equal(vs.length, 2, 'la de la cifra inventada se descarta');
  assert.ok(vs.every((v) => v.fuente === 'gemini' && /CITAS/.test(v.texto) && v.gancho === 'pov'));
  const tut = await escribir(viral('x'), { tipo: 'pov', descripcion: 'POV' }, 'atraer', 3);
  assert.equal(tut[0].gancho, null);
  const ninguna = g.geminiVersiones({ apiKey: 'k', Gemini, personalidad: { texto: 'YO' }, marca: { prompt: () => '', revisar: () => ({ ok: false }) } });
  await assert.rejects(ninguna(null), /ninguna versión de la IA cumplió/);
  const vacia = g.geminiVersiones({ apiKey: 'k', Gemini: class { getGenerativeModel() { return { generateContent: async () => ({ response: { text: () => '{}' } }) }; } }, personalidad: { texto: '' }, marca });
  await assert.rejects(vacia(null), /ninguna versión/);
});

test('tutoriales (ADR-071): se turnan por día, cada uno distinto, con escena corta y primera persona, y pasan el verificador', async () => {
  const lecciones = require('../../services/video/lecciones');
  const { revisarGuion } = require('../../services/branding/agenteBranding');
  const { cargarFicha } = require('../../services/branding/ficha');
  const verificador = require('../../services/video/verificadorDatos');
  const DIA = 24 * 3600 * 1000;
  const vistos = new Set();
  for (let d = 0; d < g.TUTORIALES.length; d += 1) vistos.add(g.tutorialDelDia(new Date(d * DIA)).titular);
  assert.equal(vistos.size, g.TUTORIALES.length, 'en N días seguidos salen los N tutoriales');
  // El embudo pide tutorial cada 3 videos: aun así van cambiando (3 y 4 no tienen divisor común).
  const cadaTres = [0, 3, 6, 9].map((d) => g.tutorialDelDia(new Date(d * DIA)).titular);
  assert.equal(new Set(cadaTres).size, 4);
  assert.equal(g.tutorialDelDia('no es fecha'), g.TUTORIALES[0]);
  assert.equal(g.tutorialDelDia(new Date(-DIA)), g.TUTORIALES[g.TUTORIALES.length - 1]);
  const ficha = cargarFicha({ env: {} }).ficha;
  for (const tut of g.TUTORIALES) {
    assert.ok(tut.escena.split(/\s+/).length <= 4, `escena de máximo 4 palabras: ${tut.escena}`);
    const guion = g.validarGuion(tut);
    assert.match(guion.texto, /CITAS/);
    assert.ok(guion.texto.split(/\s+/).length <= 50, tut.titular);
    const rev = revisarGuion(guion, ficha);
    assert.ok(!rev.problemas.includes('no habla en primera persona'), `Lion no lo devuelve por la primera persona: ${tut.titular}`);
    assert.ok(!lecciones.esHistoria(tut.escena), 'la escena habla de la dueña');
    const v = verificador.verificar({ titular: guion.titular, texto: guion.texto });
    assert.equal(v.sinFuente.length, 0, `datos sin fuente en "${tut.titular}": ${JSON.stringify(v.sinFuente)}`);
  }
});
