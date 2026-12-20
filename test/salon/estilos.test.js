const test = require('node:test');
const assert = require('node:assert/strict');
const e = require('../../services/salon/estilos');

const TEXTO = 'El agente de Meta contesta a tus clientes. Y no te dice qué les dijo. Lo tengo hace meses.';

test('los 6 estilos de Lion, cada uno con su nombre', () => {
  assert.deepEqual(e.ESTILOS, ['vector', 'comic', 'pizarra', 'pixel', 'chat', 'texto']);
  for (const s of e.ESTILOS) assert.ok(e.NOMBRES[s]);
  assert.deepEqual(Object.keys(e.LOOKS).sort(), ['comic', 'pixel', 'pizarra', 'vector']);
});

test('assTiempo y assTexto: formato de .ass y texto sin comandos', () => {
  assert.equal(e.assTiempo(0), '0:00:00.00');
  assert.equal(e.assTiempo(3725.456), '1:02:05.46');
  assert.equal(e.assTiempo(-2), '0:00:00.00');
  assert.equal(e.assTexto('hola {\\b1}mundo\\ \n otra'), 'hola /b1mundo/ otra');
  assert.equal(e.assTexto(null), '');
});

test('renglones: no corta palabras y respeta el ancho', () => {
  assert.deepEqual(e.renglones('uno dos tres cuatro', 8), ['uno dos', 'tres', 'cuatro']);
  assert.deepEqual(e.renglones('palabralarguisima corta', 5), ['palabralarguisima', 'corta']);
  assert.deepEqual(e.renglones('', 5), []);
});

test('frasesChat: una burbuja por oración después del gancho, hasta el final del video', () => {
  const f = e.frasesChat(TEXTO, 20);
  assert.equal(f.length, 3);
  assert.equal(f[0].start, 3);
  assert.equal(f[2].end, 20);
  assert.ok(f[0].end <= f[1].start + 0.01);
  assert.deepEqual(e.frasesChat('', 10), []);
});

test('assPara: todos llevan el mismo gancho arriba los primeros 3 s; chat y texto llevan sus frases', () => {
  for (const estilo of e.ESTILOS) {
    const ass = e.assPara({ estilo, texto: TEXTO, duracionS: 20, gancho: 'Tu recepcionista no puede contestar a las 11 de la noche. Esto sí.' });
    assert.match(ass, /PlayResX: 1080/);
    assert.match(ass, /Dialogue: 5,0:00:00\.00,0:00:03\.00,Gancho,,0,0,0,,\{\\fad\(0,150\)\}Tu recepcionista no\\Npuede contestar a las 11\\Nde la noche\. Esto sí\./);
  }
  const chat = e.assChat({ texto: TEXTO, duracionS: 20, gancho: '' });
  assert.match(chat, /Lion · tu asistente de citas/);
  assert.match(chat, /escribiendo…/);
  assert.equal((chat.match(/,Burbuja,/g) || []).length, 1 + 2 + 3, 'cada frase nueva se suma a las anteriores');
  assert.doesNotMatch(chat, /,Gancho,,/, 'sin gancho no hay franja de gancho');
  const texto = e.assTextoGrande({ texto: 'hola mundo grande', duracionS: 10, gancho: 'x' });
  assert.match(texto, /\{\\c&H0000D4FF&\}grande/, 'la palabra más larga va en amarillo');
  assert.match(e.assLook({ gancho: null }), /\[Events\]\nFormat:[^\n]+\n$/);
});

test('assChat: con muchas frases solo se ven las últimas, sin salirse por arriba', () => {
  const largo = Array.from({ length: 12 }, (_, i) => `Frase número ${i} con bastantes palabras para ocupar varios renglones del chat.`).join(' ');
  const ass = e.assChat({ texto: largo, duracionS: 60, gancho: 'g' });
  const ys = [...ass.matchAll(/\\pos\(70,(\d+)\)/g)].map((m) => Number(m[1]));
  assert.ok(ys.every((y) => y >= 200), 'ninguna burbuja tapa la cabecera');
});

test('buildEstiloArgs: looks sobre el maestro, chat con la cara de Lion, texto sobre fondo; siempre la voz del maestro', () => {
  const base = { maestro: '/v/m.mp4', assPath: '/t/x.ass', salida: '/o/s.mp4', duracionS: 30, avatar: '/a/leon.png' };
  for (const estilo of ['vector', 'comic', 'pizarra', 'pixel']) {
    const a = e.buildEstiloArgs({ ...base, estilo });
    assert.equal(a[a.indexOf('-i') + 1], '/v/m.mp4');
    const fc = a[a.indexOf('-filter_complex') + 1];
    assert.ok(fc.startsWith(e.LOOKS[estilo]));
    assert.match(fc, /drawbox=x=0:y=0:w=iw:h=640:color=black@1:t=fill:enable='between\(t,0,3\)',subtitles='\/t\/x\.ass'\[v\]$/);
    assert.deepEqual(a.slice(a.indexOf('-map'), a.indexOf('-map') + 4), ['-map', '[v]', '-map', '0:a?']);
    assert.deepEqual(a.slice(-3), ['-t', '30', '/o/s.mp4']);
  }
  const chat = e.buildEstiloArgs({ ...base, estilo: 'chat' });
  assert.ok(chat.includes('/a/leon.png'));
  assert.ok(chat.includes('1:a?'));
  assert.match(chat.join(' '), /color=c=0xECE5DD:s=1080x1920:r=30:d=30/);
  const texto = e.buildEstiloArgs({ ...base, estilo: 'texto' });
  assert.match(texto.join(' '), /color=c=0x121626/);
  assert.ok(texto.includes('1:a?'));
  assert.ok(e.LOOKS.comic.includes('format=gbrp,split'), 'cómic: RGB antes de partir, para no perder el color');
  assert.throws(() => e.buildEstiloArgs({ ...base, estilo: 'oleo' }), /No conozco el estilo "oleo"/);
  assert.throws(() => e.buildEstiloArgs({ ...base, estilo: 'vector', duracionS: 0 }), /faltan/);
  assert.throws(() => e.buildEstiloArgs({ ...base, estilo: 'chat', avatar: null }), /foto de Lion/);
});

test('buildMosaicoArgs: hasta 6 videos en una cuadrícula de 3 por fila, sin audio', () => {
  const a = e.buildMosaicoArgs({ videos: ['1', '2', '3', '4', '5', '6', '7'], salida: '/o/m.mp4' });
  assert.equal(a.filter((x) => x === '-i').length, 6);
  assert.match(a.join(' '), /xstack=inputs=6:layout=0_0\|360_0\|720_0\|0_640\|360_640\|720_640/);
  assert.ok(a.includes('-an'));
  assert.throws(() => e.buildMosaicoArgs({ videos: ['1'], salida: 'x' }), /al menos 2/);
});

test('nombreVersion: corto para que quepa en el botón de Jarvis', () => {
  const n = e.nombreVersion(12, 3, 'pizarra', 'dos-opciones');
  assert.equal(n, 'salon-12-3-pizarra-dos-opciones.mp4');
  assert.ok(`pub_si:${n}`.length <= 64);
  assert.equal(e.nombreVersion(1, 1, 'chat', null), 'salon-1-1-chat-original.mp4');
  assert.match(e.avatarPorDefecto(), /assets[/\\]personajes[/\\]leon[/\\]cerrada\.png$/);
});
