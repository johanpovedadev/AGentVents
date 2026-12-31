const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const j = require('../../services/video/juezCiego');
const cli = require('../../scripts/juezCiego');

const CTA = 'Síguenos para aprender más y comenta CITAS.';
// Una buena: corta, de tú, escena concreta, con CTA. Unas 20 s leída.
const buena = { titular: '¿Otra vez te plantaron?', texto: `Tu clienta no llegó y el cupo quedó vacío. Mi agente le recuerda la cita el día antes y, si no puede venir, le ofrece otro horario en tu WhatsApp. Tú solo atiendes. ${CTA}`, fuente: 'gemini', autor: 'IA' };
const primera = { titular: 'Vivía amarrado a mi negocio', texto: `Yo contestaba todo. ${CTA}`, fuente: 'plantilla' };
const abstracta = { titular: 'Tu negocio cambia cuando entiendes esto', texto: `Contesta rápido. ${CTA}`, fuente: 'johan' };
const larga = { titular: '¿Te escriben de noche?', texto: `${'Mi agente contesta tu WhatsApp y agenda la cita de tu clienta. '.repeat(4)}${CTA}` };
const azarFijo = () => 0; // con Math.random = 0 Fisher–Yates rota el orden de forma fija

test('barajar: con el azar inyectado el orden es fijo y no se pierde ninguna versión', () => {
  assert.deepEqual(j.barajar(4, azarFijo), [1, 2, 3, 0]);
  assert.deepEqual([...j.barajar(4)].sort(), [0, 1, 2, 3]);
  assert.deepEqual(j.barajar(1), [0]);
});

test('ciego: el juez solo ve letra y contenido, nunca la fuente, el autor ni el orden original', async () => {
  let visto;
  const espia = async (anon) => { visto = anon; return j.juezReglas(anon); };
  const r = await j.juzgarCiego([buena, primera, abstracta], { juez: espia, azar: azarFijo });
  assert.deepEqual(visto.map((v) => v.letra), ['A', 'B', 'C']);
  for (const v of visto) assert.deepEqual(Object.keys(v).sort(), ['letra', 'texto', 'titular']);
  assert.equal(visto[0].titular, primera.titular, 'la primera que ve el juez no es la primera que llegó');
  assert.ok(!JSON.stringify(visto).includes('gemini'));
  assert.equal(r.ganador, buena, 'devuelve la versión original con su metadata');
  assert.equal(r.indice, 0);
  assert.equal(r.aprobado, true);
  assert.equal(r.total, 3);
  assert.equal(r.juez, 'reglas');
  assert.deepEqual(r.tabla.filter((t) => t.descalificada).map((t) => t.version).sort(), [2, 3]);
  assert.match(j.lineaJuez(r), /ganó la versión 1 de 3 \(\d+\/100\)\. Fuera: versión \d: .*primera persona|frase abstracta/);
  assert.equal(j.lineaJuez(null), '');
});

test('calificar: cada criterio y sus vetos', () => {
  assert.equal(j.calificar(buena).descalificada, false);
  assert.ok(j.calificar(buena).puntaje >= 90);
  assert.deepEqual(j.calificar(primera).motivos, ['el gancho habla en primera persona']);
  assert.deepEqual(j.calificar(abstracta).motivos, ['el gancho es una frase abstracta']);
  assert.match(j.calificar(larga).motivos[0], /dura unos .* el tope es 25 s/);
  assert.match(j.calificar({ ...buena, texto: `Plan a $50.000 con descuento. ${CTA}` }).motivos[0], /precio/);
  assert.equal(j.calificar({ ...buena, texto: `No perdiste por precio, perdiste por silencio. ${CTA}` }).descalificada, false, '"por precio" no es un precio');
  assert.match(j.calificar({ titular: 'Mientras tú cenas el 24', texto: `Tu agente contesta. ${CTA}` }).motivos.join(), /fecha especial/);
  assert.equal(j.calificar({ titular: 'Navidad: ¿otra cita cancelada?', texto: `Tu agente contesta. ${CTA}` }).motivos.length, 0, 'fecha especial con problema de citas sí');
  // Notas que no descalifican.
  const sinCta = j.calificar({ titular: 'Llegó tarde. Otra vez.', texto: 'Tu clienta llegó tarde. Comenta CITAS.' });
  assert.ok(sinCta.notas.some((n) => /síguenos/.test(n)));
  assert.ok(sinCta.notas.some((n) => /muy corto/.test(n)));
  assert.ok(sinCta.notas.some((n) => /no le habla a ella de tú/.test(n)));
  assert.ok(j.calificar({ titular: 'Mira esto', texto: 'Hola.' }).notas.includes('no cierra con CITAS'));
  assert.ok(j.calificar({ titular: 'Mira esto', texto: 'Hola.' }).notas.includes('no hay una escena concreta'));
  assert.ok(j.calificar({ titular: 'Mira esto', texto: 'Tu cliente escribe.' }).notas.some((n) => /llega tarde/.test(n)));
  assert.ok(j.calificar({ titular: 'Tu cliente te escribió y no contestaste nada', texto: CTA }).notas.some((n) => /gancho largo/.test(n)));
  assert.ok(j.calificar({ titular: 'Tu cliente te escribió ayer', texto: CTA }).notas.some((n) => /5 palabras \(meta: 4\)/.test(n)));
});

test('ritmo: con tomas mide el primer cuadro y el largo de cada escena', () => {
  const t = (tomas) => j.calificar({ ...buena, tomas });
  assert.match(t([{ s: 2, mueve: false }, { s: 2 }]).motivos[0], /primer cuadro está quieto/);
  assert.match(t([{ s: 2 }, { s: 5 }]).motivos[0], /una escena dura más de 3.5 s/);
  assert.match(t([{ s: 2 }, { s: 5 }, { s: 4 }]).motivos[0], /2 escenas duran/);
  assert.equal(t([{ s: 2 }, { s: 6, leer: true }]).descalificada, false, 'la del mensaje para leer puede durar más');
  assert.ok(t([{ s: 2 }, { s: 3, mueve: false }]).notas.includes('1 escena quieta'));
  assert.ok(t([{ s: 2 }, { s: 3, mueve: false }, { s: 3, mueve: false }]).notas.includes('2 escenas quietas'));
  assert.equal(t([{ s: 2.8 }, { s: 3 }]).puntaje, j.calificar(buena).puntaje);
});

test('duracionEstimada: 4 sílabas por segundo, o la duración medida si la trae', () => {
  assert.equal(j.duracionEstimada({ titular: 'casa', texto: 'mesa' }), 1);
  assert.equal(j.duracionEstimada({ titular: 'x', texto: 'y', duracionS: 21.5 }), 21.5);
  assert.equal(j.silabas('a las 9:47'), 1 + 1 + 6);
  assert.equal(j.silabas(''), 0);
});

test('juzgarCiego: sin versiones da error; si todas se caen la mejor no queda aprobada', async () => {
  await assert.rejects(j.juzgarCiego([]), /ninguna versión/);
  await assert.rejects(j.juzgarCiego(null), /ninguna versión/);
  const r = await j.juzgarCiego([primera, abstracta], { juez: j.juezReglas });
  assert.equal(r.aprobado, false);
  assert.match(j.lineaJuez(r), /ninguna pasó; la mejor fue/);
  const flojo = await j.juzgarCiego([{ titular: 'Mira esto', texto: 'Hola.' }], { juez: j.juezReglas });
  assert.equal(flojo.aprobado, false, 'sin veto pero bajo el mínimo tampoco pasa');
  assert.equal((await j.juzgarCiego([buena, buena, buena, buena, buena], { juez: j.juezReglas })).total, 4, 'máximo 4');
});

test('juzgarCiego: si el juez falla, juzga con reglas y lo avisa', async () => {
  const r = await j.juzgarCiego([buena, primera], { juez: async () => { throw new Error('sin red'); } });
  assert.equal(r.juez, 'reglas');
  assert.match(r.aviso, /no sirvió \(sin red\)/);
  assert.equal(r.ganador, buena);
});

function fakeGemini(respuesta, capturar = {}) {
  return class {
    constructor(key) { capturar.key = key; }
    getGenerativeModel(cfg) {
      capturar.cfg = cfg;
      return { generateContent: async (prompt) => { capturar.prompt = prompt; capturar.llamadas = (capturar.llamadas || 0) + 1; return { response: { text: () => JSON.stringify(respuesta) } }; } };
    }
  };
}
const otraBuena = { titular: '¿Lo dejaste en visto?', texto: `Tu clienta te escribió de noche y no contestaste. Mi agente responde al instante, muestra los horarios libres y deja la cita lista. ${CTA}` };

test('juezGemini (IA simulada): ordena solo las que pasaron las reglas y no puede salvar una descalificada', async () => {
  const cap = {};
  // Con azar 0 y 3 versiones el juez ve [otraBuena, primera, buena] como A, B, C.
  const juez = j.juezGemini({ apiKey: 'k', Gemini: fakeGemini({ ranking: [{ letra: 'B', puntaje: 100 }, { letra: 'A', puntaje: 95, porque: 'escena clara' }, { letra: 'C', puntaje: 10 }] }, cap), modelo: 'm' });
  const r = await j.juzgarCiego([buena, otraBuena, primera], { juez, azar: azarFijo });
  assert.equal(cap.key, 'k');
  assert.equal(cap.cfg.model, 'm');
  assert.doesNotMatch(cap.prompt, /Vivía amarrado/, 'la descalificada ni siquiera llega a la IA');
  assert.match(cap.prompt, /No sabes quién escribió cada versión/);
  assert.equal(r.juez, 'gemini');
  assert.equal(r.ganador, otraBuena);
  assert.equal(r.tabla[0].porque, 'escena clara');
  assert.equal(r.tabla.find((t) => t.version === 3).descalificada, true);
});

test('juezGemini (IA simulada): la corrección entra solo si es de la ganadora y no rompe las reglas', async () => {
  const corregir = (correccion) => j.juezGemini({ apiKey: 'k', Gemini: fakeGemini({ ranking: [{ letra: 'A', puntaje: 90 }, { letra: 'B', puntaje: 80 }], correccion }) });
  const ok = await j.juzgarCiego([otraBuena, buena], { juez: corregir({ letra: 'A', titular: otraBuena.titular, texto: otraBuena.texto.replace('de noche', 'a medianoche') }), azar: () => 0.99 });
  assert.equal(ok.corregido, true);
  assert.match(ok.ganador.texto, /a medianoche/);
  const mala = await j.juzgarCiego([otraBuena, buena], { juez: corregir({ letra: 'A', titular: 'Yo perdía clientes', texto: otraBuena.texto }), azar: () => 0.99 });
  assert.equal(mala.corregido, false, 'una corrección en primera persona no entra');
  const otra = await j.juzgarCiego([otraBuena, buena], { juez: corregir({ letra: 'B', titular: 'x', texto: 'y' }), azar: () => 0.99 });
  assert.equal(otra.corregido, false, 'la corrección de otra letra no entra');
});

test('juezGemini (IA simulada): con menos de 2 vivas no gasta IA; si no ordena ninguna válida, vuelve a reglas', async () => {
  const cap = {};
  const r = await j.juzgarCiego([buena, primera], { juez: j.juezGemini({ apiKey: 'k', Gemini: fakeGemini({}, cap) }) });
  assert.equal(cap.llamadas, undefined);
  assert.equal(r.juez, 'reglas');
  const vacio = await j.juzgarCiego([buena, otraBuena], { juez: j.juezGemini({ apiKey: 'k', Gemini: fakeGemini({ ranking: [{ letra: 'Z', puntaje: 1 }] }) }) });
  assert.match(vacio.aviso, /no ordenó ninguna versión válida/);
});

test('defaultJuez y juezIaActivo: la IA solo con JUEZ_IA=1, ALLOW_REAL_AI=1 y la llave', () => {
  assert.equal(j.juezIaActivo({}), false);
  assert.equal(j.juezIaActivo({ JUEZ_IA: '1', ALLOW_REAL_AI: '1' }), false);
  assert.equal(j.juezIaActivo({ JUEZ_IA: '1', ALLOW_REAL_AI: '1', GEMINI_API_KEY: 'g' }), true);
  assert.equal(j.defaultJuez({}), j.juezReglas);
  assert.notEqual(j.defaultJuez({ JUEZ_IA: '1', ALLOW_REAL_AI: '1', GEMINI_API_KEY: 'g' }), j.juezReglas);
});

test('calibración con reels reales: el juez escoge "Llegó 30" (380 vistas) y saca los que no se vuelven a hacer', async () => {
  // Vistas del 29 dic (kit de videos): llegó tarde 380, 9:47 111, la escena 9, Navidad 6.
  const r = await cli.main(['--reels', 'tiza-llego-tarde,lion-9-47,la-escena,navidad-24-gorro'], { azar: azarFijo });
  const { resultado } = r;
  assert.equal(resultado.ganador.nombre, 'tiza-llego-tarde');
  const fuera = resultado.tabla.filter((t) => t.descalificada).map((t) => r.resultado.tabla && t.version);
  assert.deepEqual(fuera.sort(), [3, 4]);
  assert.match(r.texto, /Ganadora: Llegó 30 minutos tarde/);
  assert.match(r.texto, /❌ fuera: el gancho es una frase abstracta/);
});

test('CLI: archivo de versiones, aviso de --ia sin llaves, más de 4 y errores', async () => {
  const fs = { readFileSync: () => JSON.stringify({ versiones: [buena, primera] }), existsSync: () => false };
  const r = await cli.main(['--archivo', 'v.json', '--ia'], { fs, env: {} });
  assert.match(r.texto, /juzgué solo con reglas/);
  assert.match(r.texto, /Ganadora: ¿Otra vez te plantaron\?/);
  const arr = await cli.main(['v.json'], { fs: { readFileSync: () => JSON.stringify([buena, primera, abstracta, larga, buena]) }, env: {} });
  assert.match(arr.texto, /Llegaron 5 versiones/);
  assert.match(arr.texto, /versión 1:/);
  const malas = await cli.main(['v.json'], { fs: { readFileSync: () => JSON.stringify([primera]) }, env: {} });
  assert.match(malas.texto, /reescribe antes de animar/);
  const conIa = await cli.main(['v.json'], { fs: { readFileSync: () => JSON.stringify([buena, otraBuena]) }, juez: async () => { throw new Error('x'); } });
  assert.match(conIa.texto, /⚠️ El juez de IA no sirvió/);
  await assert.rejects(cli.main([], {}), /falta el archivo/);
  await assert.rejects(cli.main(['--reels', 'no-existe'], { carpetas: [path.join(__dirname, 'no-hay')] }), /no encontré no-existe/);
});

test('versionDeReel: sin archivo de gancho usa la primera frase de la voz', () => {
  const fs = { existsSync: (p) => p.endsWith('.voz.json'), readFileSync: () => JSON.stringify([{ voz: 'Hola tú', fin: 2 }, { voz: 'Chao', fin: 4 }]) };
  assert.deepEqual(cli.versionDeReel('x', { fs, carpetas: ['/c'] }), { nombre: 'x', titular: 'Hola tú', texto: 'Hola tú Chao', duracionS: 4 });
});

// ---- Verificador de datos antes del juez (ADR-068) ----
test('juzgarCiego con verificar: una versión con un dato sin fuente queda fuera; sin verificar, igual que antes', async () => {
  const conDato = { titular: '¿Otra vez te plantaron?', texto: `Según un estudio, la mitad de tus clientas no llega. Mi agente le recuerda la cita el día antes y le ofrece otro horario en tu WhatsApp. Tú solo atiendes. ${CTA}` };
  const verificador = require('../../services/video/verificadorDatos');
  const r = await j.juzgarCiego([conDato, buena], { juez: j.juezReglas, azar: azarFijo, verificar: (v) => verificador.verificar(v) });
  const fila = r.tabla.find((t) => t.version === 1);
  assert.equal(fila.descalificada, true);
  assert.match(fila.motivos.join(' '), /dato sin fuente: "Según un estudio, la mitad de tus clientas no llega\."/);
  assert.equal(r.ganador, buena);
  assert.match(j.lineaJuez(r), /Fuera: versión 1: dato sin fuente/);
  // Sin verificar (como lo usa el escogedor de reels), la misma versión no se descalifica por el dato.
  const sin = await j.juzgarCiego([conDato, buena], { juez: j.juezReglas, azar: azarFijo });
  assert.equal(sin.tabla.find((t) => t.version === 1).descalificada, false);
});

test('CLI juez: verifica los datos por defecto y --sin-verificar lo apaga', async () => {
  const conDato = { titular: '¿Te plantaron hoy?', texto: `El 40 % de tus clientas no llega. Mi agente le recuerda la cita el día antes y le ofrece otro horario en tu WhatsApp. Tú solo atiendes. ${CTA}` };
  const fs = { readFileSync: () => JSON.stringify([conDato, buena]) };
  const r = await cli.main(['v.json'], { fs, env: {}, azar: azarFijo });
  assert.match(r.texto, /dato sin fuente/);
  const sin = await cli.main(['v.json', '--sin-verificar'], { fs, env: {}, azar: azarFijo });
  assert.doesNotMatch(sin.texto, /dato sin fuente/);
  const conBanco = await cli.main(['v.json'], { fs, env: {}, azar: azarFijo, datos: [] });
  assert.match(conBanco.texto, /dato sin fuente/);
});
