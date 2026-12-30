const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const v = require('../../services/video/verificadorDatos');
const cli = require('../../scripts/verificarDatos');

const CTA = 'Síguenos para aprender más y comenta CITAS.';
// Banco de prueba, fijo: no depende del archivo real.
const BANCO = v.cargarBanco({
  fs: {
    existsSync: () => true,
    readFileSync: () => JSON.stringify({
      datos: [
        { id: 'wa', dice: 'WhatsApp Business trae mensaje de ausencia', claves: ['mensaje de ausencia'], fuente: 'Meta', enlace: 'https://example.com/wa', comprobado: '2026-12-30' },
        { id: 'interrupciones', dice: '2,8 s doblan los errores', numeros: ['300', '3'], claves: ['el doble', 'personas'], contexto: ['interrupci'], fuente: 'Altmann 2014', comprobado: '2026-12-30' },
        { id: 'sin-fuente', dice: 'no entra', claves: ['algo'] },
        { id: 'sin-claves', dice: 'no entra', fuente: 'x' },
        null
      ]
    })
  }
});

test('cargarBanco: suma los números del estudio de pilates y deja fuera los datos sin fuente o sin claves', () => {
  assert.deepEqual(BANCO.map((d) => d.id), ['estudio-pilates-semana', 'estudio-pilates-dia', 'wa', 'interrupciones']);
  assert.deepEqual(BANCO[0].numeros, ['96', '15']);
  assert.equal(BANCO[2].contextoNorm.length, 0);
  // Sin archivo, solo quedan los del estudio de pilates; y un archivo que es una lista también sirve.
  assert.equal(v.cargarBanco({ fs: { existsSync: () => false } }).length, 2);
  const lista = v.cargarBanco({ fs: { existsSync: () => true, readFileSync: () => JSON.stringify([{ id: 'a', claves: ['b'], fuente: 'c' }]) } });
  assert.equal(lista.length, 3);
});

test('el banco real carga y todos sus datos tienen fuente y fecha de comprobado', () => {
  const real = v.cargarBanco();
  assert.ok(real.length >= 4);
  for (const d of real.filter((x) => !x.id.startsWith('estudio-pilates'))) {
    assert.ok(d.fuente && /^\d{4}-\d{2}-\d{2}$/.test(d.comprobado), `${d.id} sin fuente o fecha`);
  }
  assert.equal(v.ARCHIVO_BANCO, path.join(__dirname, '..', '..', 'contenido', 'datos-comprobados.json'));
});

test('palabrasACifras: lee los números como los escribe la voz de Lion', () => {
  const c = (t) => v.palabrasACifras(v.normalizar(t));
  assert.equal(c('noventa y seis mensajes'), '96 mensajes');
  assert.equal(c('ciento veinte citas, dos mil clientes'), '120 citas, 2000 clientes');
  assert.equal(c('treinta y uno'), '31');
  assert.equal(c('trescientas personas'), '300 personas');
  assert.equal(c('mil veces'), '1000 veces');
  assert.equal(c('una semana y un estudio'), 'una semana y un estudio', '"un" y "una" son artículo, no cifra');
});

test('esDato: cifras grandes, porcentajes y frases de dato sí; escenas, conteos y opiniones no', () => {
  for (const f of [
    'Según un estudio, las citas se pierden.',
    'El 40 % no llega.',
    'Contestó noventa y seis mensajes.',
    'La mayoría de clientes escribe de noche.',
    'Una de cada tres clientas no llega.',
    'Instagram premia los videos cortos.',
    'Activa el mensaje de ausencia.',
    'Te equivocas el doble.',
    'Son 1.200 citas al año.'
  ]) assert.equal(v.esDato(f), true, f);
  for (const f of [
    'Te escribió a las 11 de la noche.',
    'Te escribió a las 9:47 y la dejaste en visto.',
    'Llegó 30 minutos tarde. Con un café.',
    'A las 7 p. m. te cancelan.',
    'El 24 de diciembre te escriben.',
    'Pídele estas 3 cosas.',
    'Así es el día 1 con un ayudante.',
    'Un audio de dos minutos, y ella va en el bus.',
    'Nos pasó con un estudio de pilates real.',
    'Mi agente es la mejor herramienta para ti.',
    CTA
  ]) assert.equal(v.esDato(f), false, f);
});

test('cifras: quita las de escena y los conteos; junta los miles', () => {
  assert.deepEqual(v.cifras(v.normalizar('a las 9:47 contestó 1.200 mensajes')), ['1200']);
  assert.deepEqual(v.cifras(v.normalizar('2: el paso 3 de estas 4 cosas')), []);
});

test('verificar: deja la frase con su fuente si el dato está en el banco', () => {
  const r = v.verificar({ titular: '¿Te escriben de noche?', texto: `Mi agente contestó 96 mensajes en 15 chats en una semana. ${CTA}` }, { datos: BANCO });
  assert.equal(r.ok, true);
  assert.equal(r.comprobados.length, 1);
  assert.equal(r.comprobados[0].id, 'estudio-pilates-semana');
  assert.equal(r.limpio.texto, `Mi agente contestó 96 mensajes en 15 chats en una semana. ${CTA}`);
  assert.match(v.informe(r), /✅ .*informe diario del agente/);
});

test('verificar: los números de dos datos distintos no se mezclan (96 de la semana con 10 del día)', () => {
  const r = v.verificar({ titular: 'x', texto: 'Contestó 96 mensajes en 10 chats.' }, { datos: BANCO });
  assert.equal(r.ok, false);
  assert.equal(r.sinFuente[0].frase, 'Contestó 96 mensajes en 10 chats.');
});

test('verificar: quita del texto la frase sin fuente y marca si el gancho mismo es un dato sin fuente', () => {
  const r = v.verificar({ titular: 'El 80 % pierde citas', texto: `Según un estudio, nadie contesta. Mi agente contesta por ti. ${CTA}` }, { datos: BANCO });
  assert.equal(r.titularSinFuente, true);
  assert.equal(r.sinFuente.length, 2);
  assert.equal(r.limpio.titular, 'El 80 % pierde citas');
  assert.equal(r.limpio.texto, `Mi agente contesta por ti. ${CTA}`);
  assert.match(v.informe(r), /❌ "El 80 % pierde citas" no tiene fuente en el banco \(es el gancho\)/);
});

test('verificar: el contexto evita que "el doble" de un estudio respalde otra cosa', () => {
  const sirve = v.verificar({ titular: 'Tres segundos de celular', texto: 'Una interrupción de tres segundos. Te equivocas el doble. Lo midieron con trescientas personas.' }, { datos: BANCO });
  assert.equal(sirve.ok, true);
  assert.deepEqual(sirve.comprobados.map((x) => x.id), ['interrupciones', 'interrupciones']);
  const noSirve = v.verificar({ titular: 'x', texto: 'Con el agente vendes el doble.' }, { datos: BANCO });
  assert.equal(noSirve.ok, false);
});

test('verificar: un guion sin datos no tiene nada que revisar; un guion vacío no rompe', () => {
  const r = v.verificar({ titular: '¿Otra vez te plantaron?', texto: CTA }, { datos: BANCO });
  assert.equal(r.revisadas.length, 0);
  assert.equal(v.informe(r), 'Sin datos que comprobar (solo escenas y opiniones).');
  const vacio = v.verificar(null, { datos: BANCO });
  assert.deepEqual(vacio.limpio, { titular: '', texto: '' });
  assert.equal(v.verificar({ titular: 'x', texto: 'Contestó 96 mensajes en 15 chats.' }).ok, true, 'sin banco usa el real');
});

test('limpiarVersiones: quita frases, descarta las de gancho sin fuente y las que se quedan sin texto, y avisa', () => {
  const buena = { titular: '¿Te escriben de noche?', texto: `Contestó 96 mensajes en 15 chats. ${CTA}`, fuente: 'gemini' };
  const conFrase = { titular: '¿Lo dejaste en visto?', texto: `La mayoría escribe de noche. Mi agente contesta. ${CTA}` };
  const ganchoMalo = { titular: 'El 70 % no vuelve', texto: CTA };
  const todoMalo = { titular: 'Hola', texto: 'Según un estudio, sí.' };
  const r = v.limpiarVersiones([buena, conFrase, ganchoMalo, todoMalo], { datos: BANCO });
  assert.equal(r.versiones.length, 2);
  assert.equal(r.versiones[0].fuente, 'gemini', 'conserva la metadata');
  assert.deepEqual(r.versiones[0].datos, [{ frase: 'Contestó 96 mensajes en 15 chats.', fuente: 'informe diario del agente, 18 dic 2026', enlace: null }]);
  assert.equal(r.versiones[1].texto, `Mi agente contesta. ${CTA}`);
  assert.equal(r.frasesQuitadas, 2);
  assert.equal(r.descartadas, 2);
  assert.equal(r.aviso, 'Verificador: quité 2 frases con datos sin fuente y descarté 2 versiones con el gancho sin fuente.');
  const una = v.limpiarVersiones([conFrase, ganchoMalo], { datos: BANCO });
  assert.equal(una.aviso, 'Verificador: quité 1 frase con datos sin fuente y descarté 1 versión con el gancho sin fuente.');
  assert.equal(v.limpiarVersiones([buena], { datos: BANCO }).aviso, null);
  assert.equal(v.limpiarVersiones(null).versiones.length, 0);
  assert.equal(v.limpiarVersiones([buena]).versiones.length, 1, 'sin banco usa el real');
});

test('frases: corta en . ! y ?', () => {
  assert.deepEqual(v.frases('Hola. ¿Cómo vas? ¡Bien!  Fin'), ['Hola.', '¿Cómo vas?', '¡Bien!', 'Fin']);
  assert.deepEqual(v.frases(null), []);
});

// ---- CLI ----
test('CLI verificar: --texto, --archivo, --reels y --banco', async () => {
  const conDato = await cli.main(['--texto', `Según un estudio, el 40 % no llega. ${CTA}`], { datos: BANCO });
  assert.equal(conDato.ok, false);
  assert.equal(conDato.sinFuente, 1);
  assert.match(conDato.texto, /^Guion:\n❌/);
  assert.match(conDato.texto, /1 frase sin fuente/);

  const fs = {
    existsSync: (p) => p.endsWith('v.json') || p.endsWith('reel-a.voz.json'),
    readFileSync: (p) => (p.endsWith('v.json')
      ? JSON.stringify([{ titular: 'A', texto: 'La mayoría no llega. Según otro estudio, tampoco.' }, { titular: 'B', texto: CTA }])
      : JSON.stringify([{ voz: 'Contestó 96 mensajes en 15 chats.', fin: 20 }]))
  };
  const archivo = await cli.main(['--archivo', 'v.json'], { datos: BANCO, fs });
  assert.equal(archivo.sinFuente, 2);
  assert.match(archivo.texto, /Versión 1 \("A"\)/);
  assert.match(archivo.texto, /2 frases sin fuente/);

  const reels = await cli.main(['--reels', 'reel-a'], { datos: BANCO, fs, carpetas: ['/c'] });
  assert.equal(reels.ok, true);
  assert.match(reels.texto, /reel-a .*:\n✅/);
  assert.match(reels.texto, /Todo dato tiene su fuente/);

  const banco = await cli.main(['--banco'], { datos: BANCO });
  assert.match(banco.texto, /^4 datos comprobados:/);
  assert.match(banco.texto, /wa: WhatsApp Business trae mensaje de ausencia \(fuente: Meta, comprobado 2026-12-30\)/);
  assert.match((await cli.main(['--banco'])).texto, /datos comprobados/, 'sin datos inyectados lee el banco real');
});
