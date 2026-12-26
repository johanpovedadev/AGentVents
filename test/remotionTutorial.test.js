// Reel que enseña (TOFU) y cuentas de tiempo compartidas (ADR-038): solo datos, sin navegador.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const g = require('../remotion/src/tutorial/guionTutorial');
const tiempo = require('../remotion/src/kit/tiempo');
const em = require('../remotion/src/lion/emociones');

const PUBLICO = path.join(__dirname, '..', 'remotion', 'public');

test('escenas seguidas, sin huecos, entre 15 y 25 s', () => {
  assert.strictEqual(g.ESCENAS[0].desde, 0);
  for (let i = 1; i < g.ESCENAS.length; i++) assert.strictEqual(g.ESCENAS[i].desde, g.ESCENAS[i - 1].hasta);
  assert.ok(g.DURACION_S >= 15 && g.DURACION_S <= 25);
  assert.strictEqual(g.duracionEnFrames(), Math.round(g.DURACION_S * 30));
  assert.strictEqual(g.escenaEn(-1).id, 'gancho');
  assert.strictEqual(g.escenaEn(9).id, 'ausencia');
  assert.strictEqual(g.escenaEn(999).id, 'cierre');
});

test('enseña las tres opciones reales de Herramientas en WhatsApp Business', () => {
  for (const opcion of ['Mensaje de bienvenida', 'Mensaje de ausencia', 'Respuestas rápidas']) assert.ok(g.MENU.includes(opcion));
  assert.ok(g.escena('ausencia').horarios.includes('Fuera del horario comercial'));
  assert.strictEqual(g.escena('ausencia').horarios[g.escena('ausencia').elige.opcion], 'Fuera del horario comercial');
  assert.match(g.escena('rapidas').atajo.valor, /^\//);
  assert.strictEqual(g.MENU[g.escena('bienvenida').toque.fila], 'Mensaje de bienvenida');
});

test('es TOFU: no vende, sin precio ni oferta, y cierra pidiendo que lo sigan', () => {
  const texto = JSON.stringify(g);
  assert.doesNotMatch(texto, /\$|precio|oferta|gratis|descuento|COP|USD|agente/i);
  assert.match(g.ESCENAS.at(-1).boton, /Sígueme/);
  assert.match(g.SUBTITULOS.at(-1)[2], /sígueme/i);
});

test('cada texto termina de escribirse antes de que se acabe su escena', () => {
  for (const e of g.ESCENAS) {
    const t = e.texto || e.atajo;
    if (!t) continue;
    assert.ok(tiempo.finDeEscritura(t.valor, t.desde, g.LETRAS_POR_SEG) < e.hasta - e.desde, `${e.id} no alcanza a escribirse`);
  }
  const a = g.escena('ausencia');
  assert.ok(tiempo.finDeEscritura(a.texto.valor, a.texto.desde, g.LETRAS_POR_SEG) < a.elige.seg, 'elige horario antes de terminar el mensaje');
});

test('momentos() pone cada sonido dentro del video y en orden', () => {
  const m = g.momentos();
  const todos = [...m.entrantes, ...m.toques, ...m.interruptores, ...m.enviados, ...m.cortes, m.cierre, ...m.escritura.flat()];
  for (const s of todos) assert.ok(s >= 0 && s < g.DURACION_S);
  for (const [a, b] of m.escritura) assert.ok(b > a);
  assert.deepStrictEqual(m.cortes, g.ESCENAS.slice(1).map((e) => e.desde));
});

test('subtítulos en orden y sin pisarse', () => {
  for (let i = 1; i < g.SUBTITULOS.length; i++) assert.ok(g.SUBTITULOS[i][0] > g.SUBTITULOS[i - 1][1]);
  assert.ok(g.SUBTITULOS.at(-1)[1] <= g.DURACION_S);
});

test('Lion solo usa emociones que existen, y el sonido está en public/', () => {
  for (const e of g.ESCENAS.filter((x) => x.lion)) for (const [, n] of e.lion) assert.doesNotThrow(() => em.emocion(n));
  assert.ok(fs.existsSync(path.join(PUBLICO, 'tutorial', 'sonido-tutorial.wav')));
});

test('kit de tiempo: titular, texto que se escribe y karaoke', () => {
  assert.strictEqual(tiempo.titularEn([[0, 'a'], [2, 'b']], 1).texto, 'a');
  assert.strictEqual(tiempo.titularEn([[0, 'a'], [2, 'b']], 2.5).texto, 'b');
  assert.ok(tiempo.titularEn([[1, 'a']], 0).edad < 0);
  assert.strictEqual(tiempo.textoEscrito('hola', 1, 0.5), '');
  assert.strictEqual(tiempo.textoEscrito('hola', 0, 10), 'hola');
  assert.strictEqual(tiempo.textoEscrito('hola', 0, 0.1, 20), 'ho');
  assert.strictEqual(tiempo.finDeEscritura('hola', 1, 4), 2);
  assert.strictEqual(tiempo.palabrasDichas([0, 1, 'una dos'], -1), 0);
});
