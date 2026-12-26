const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const sa = require('../../services/video/subtitulosAss');

const eventos = (ass) => ass.split('\n').filter((l) => l.startsWith('Dialogue:'));

test('assTime: h:mm:ss.cc, sin negativos', () => {
  assert.equal(sa.assTime(0), '0:00:00.00');
  assert.equal(sa.assTime(3725.256), '1:02:05.26');
  assert.equal(sa.assTime(-2), '0:00:00.00');
});

test('palabras clave en naranja: números y palabras en mayúscula como GUÍA', () => {
  assert.equal(sa.esClave('96'), true);
  assert.equal(sa.esClave('GUÍA.'), true);
  assert.equal(sa.esClave('Hola'), false);
  assert.equal(sa.esClave('YO'), false, 'muy corta para ser clave');
  assert.equal(sa.esClave('¿?'), false);
});

test('tiemposPalabras: reparte la frase por largo y la última termina con la frase', () => {
  const ws = sa.tiemposPalabras({ start: 1, end: 3, text: 'Si contestas tarde' });
  assert.deepEqual(ws.map((w) => w.palabra), ['Si', 'contestas', 'tarde']);
  assert.equal(ws[0].start, 1);
  assert.equal(ws[2].end, 3);
  assert.ok(ws[1].end - ws[1].start > ws[0].end - ws[0].start, 'la palabra larga dura más');
});

test('lineaKaraoke: antes en gris, la que suena en blanco con saltico, después invisible', () => {
  const ws = sa.tiemposPalabras({ start: 0, end: 2, text: 'contestó 96 mensajes' });
  const l = sa.lineaKaraoke(ws, 0);
  assert.match(l, /^\{\\alpha&H00&\\1c&H00FFFFFF&\\fscx88\\fscy88\\t\(0,110,\\fscx106\\fscy106\)\\t\(110,200,\\fscx100\\fscy100\)\}contestó /);
  assert.match(l, /\{\\alpha&HFF&\}96 \{\\alpha&HFF&\}mensajes$/);
  const ultima = sa.lineaKaraoke(ws, 2);
  assert.match(ultima, /\{\\alpha&H00&\\1c&H00D2C8C8&\\fscx100\\fscy100\}contestó/, 'ya dicha: gris');
  assert.match(ultima, /\\1c&H001F8BFF&\\fscx100\\fscy100\}96/, 'el número en naranja');
});

test('buildAss: una línea de hasta 4 palabras por frase, titular solo 3 s y texto limpio', () => {
  const ass = sa.buildAss({
    cues: [{ start: 0, end: 2, text: 'Si contestas {tarde}' }, { start: 2, end: 4, text: 'pierdes la cita' }],
    titular: ' ¿Cuántas citas\\N pierdes? ', durationS: 10
  });
  assert.match(ass, /PlayResX: 1080\nPlayResY: 1920/);
  assert.match(ass, /Style: Sub,Poppins ExtraBold,96,/);
  const ev = eventos(ass);
  assert.equal(ev[0], 'Dialogue: 0,0:00:00.00,0:00:03.00,Titular,,0,0,0,,{\\fad(0,250)}¿Cuántas citasN pierdes?');
  assert.equal(ev.length, 1 + 3 + 3, 'titular + una línea por palabra');
  assert.ok(ev.slice(1).every((e) => e.includes(',Sub,')));
  assert.ok(!ass.includes('{tarde}'), 'las llaves del texto no se vuelven órdenes');
  assert.equal(sa.MAX_PALABRAS, 4);
});

test('buildAss: titular en un video corto no se pasa del final; sin nada, solo la cabecera', () => {
  assert.match(sa.buildAss({ titular: 'Hola', durationS: 2 }), /0:00:00\.00,0:00:02\.00,Titular/);
  assert.match(sa.buildAss({ titular: 'Hola' }), /0:00:03\.00,Titular/);
  assert.equal(eventos(sa.buildAss()).length, 0);
});

test('buildAss: tarjeta del dato real con esquinas redondas, número, detalle y fuente en dos líneas', () => {
  const prueba = { start: 4, end: 7.5, numero: '96', detalle: 'mensajes en 15 chats en una semana', fuente: ['Fuente: informe', 'Un estudio de pilates'] };
  const ev = eventos(sa.buildAss({ prueba, durationS: 10 }));
  assert.equal(ev.length, 4);
  assert.match(ev[0], /^Dialogue: 2,0:00:04\.00,0:00:07\.50,Tarjeta,.*\\an7\\pos\(110,650\).*\\p1\}m 44 0 l 816 0 b 860 0/);
  assert.match(ev[1], /,Numero,.*\\pos\(540,656\).*\}96$/);
  assert.match(ev[2], /,Detalle,.*\}mensajes en 15 chats en una semana$/);
  assert.match(ev[3], /,Fuente,.*\\pos\(540,1010\).*\}Fuente: informe\\NUn estudio de pilates$/);
  const conImagen = eventos(sa.buildAss({ prueba: { ...prueba, fuente: 'Solo una', conImagen: true } }));
  assert.equal(conImagen.length, 1, 'con la captura real solo se escribe la fuente');
  assert.match(conImagen[0], /\}Solo una$/);
  assert.match(eventos(sa.buildAss({ prueba: { ...prueba, fuente: undefined, conImagen: true } }))[0], /\}$/);
});

test('rectanguloRedondo y fuentes: el dibujo cierra y la letra Poppins viene con su licencia', () => {
  assert.equal(sa.rectanguloRedondo(10, 6, 2), 'm 2 0 l 8 0 b 10 0 10 0 10 2 l 10 4 b 10 6 10 6 8 6 l 2 6 b 0 6 0 6 0 4 l 0 2 b 0 0 0 0 2 0');
  for (const f of ['Poppins-ExtraBold.ttf', 'Poppins-SemiBold.ttf', 'LICENCIA-Poppins.txt']) {
    assert.ok(fs.existsSync(path.join(sa.FUENTES_DIR, f)), f);
  }
  assert.equal(sa.limpiar(null), '');
});
