// Reel de Navidad con movimiento en Remotion (ADR-036): solo datos y cuentas, sin navegador.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const g = require('../remotion/src/navidad/guionNavidad');
const em = require('../remotion/src/lion/emociones');

const PUBLICO = path.join(__dirname, '..', 'remotion', 'public');

test('dura 15 s a 30 fps y las escenas se tocan sin huecos', () => {
  assert.strictEqual(g.duracionEnFrames(), 450);
  assert.strictEqual(g.ESCENAS[0].desde, 0);
  assert.strictEqual(g.ESCENAS.at(-1).hasta, g.DURACION_S);
  for (let i = 1; i < g.ESCENAS.length; i++) assert.strictEqual(g.ESCENAS[i].desde, g.ESCENAS[i - 1].hasta);
  for (const e of g.ESCENAS) assert.ok(e.hasta - e.desde > g.TRANSICION_S * 2, `${e.id} es muy corta para el barrido`);
});

test('escenaEn dice qué escena se ve, también fuera de rango', () => {
  assert.strictEqual(g.escenaEn(0).id, 'chat');
  assert.strictEqual(g.escenaEn(-2).id, 'chat');
  assert.strictEqual(g.escenaEn(6).id, 'familia');
  assert.strictEqual(g.escenaEn(10).id, 'recordatorio');
  assert.strictEqual(g.escenaEn(99).id, 'guia');
});

test('el chat pasa todo dentro de su escena y en orden', () => {
  const fin = g.ESCENAS[0].hasta;
  let antes = -1;
  for (const m of g.CHAT) {
    assert.ok(m.seg > antes && m.seg < fin);
    antes = m.seg;
  }
  assert.ok(g.SELLO_SEG > g.CHAT.at(-1).seg && g.SELLO_SEG < fin);
});

test('los chulitos de la clienta solo avanzan: enviado, entregado, leído', () => {
  for (const m of g.CHAT.filter((x) => x.mio)) {
    assert.deepStrictEqual(m.ticks.map(([, e]) => e), [1, 2, 3]);
    assert.strictEqual(m.ticks[0][0], m.seg);
    assert.strictEqual(g.estadoTick(m, m.seg - 0.01), 0);
    assert.strictEqual(g.estadoTick(m, m.ticks[2][0]), 3);
  }
});

test('"escribiendo…" termina justo cuando llega la respuesta del agente', () => {
  const respuestas = g.CHAT.filter((m) => !m.mio).map((m) => m.seg);
  assert.deepStrictEqual(g.ESCRIBIENDO.map(([, b]) => b), respuestas);
  assert.strictEqual(g.escribiendoEn(2.0), true);
  assert.strictEqual(g.escribiendoEn(2.55), false);
  assert.strictEqual(g.escribiendoEn(0.2), false);
});

test('mensajesVisibles y titularEn siguen el reloj', () => {
  assert.strictEqual(g.mensajesVisibles(0).length, 0);
  assert.strictEqual(g.mensajesVisibles(3.4).length, 3);
  assert.strictEqual(g.titularEn(g.ESCENAS[0], 1).texto, 'Mientras tú cenas el 24…');
  assert.strictEqual(g.titularEn(g.ESCENAS[0], 3).texto, 'tu agente sigue agendando');
  const antes = g.titularEn(g.ESCENAS[1], 0);
  assert.strictEqual(antes.texto, 'Tú, con tu familia');
  assert.ok(antes.edad < 0);
});

test('los subtítulos se pintan palabra por palabra y no se pisan', () => {
  const sub = g.SUBTITULOS[0];
  const total = sub[2].split(' ').length;
  assert.strictEqual(g.palabrasDichas(sub, 0), 0);
  assert.strictEqual(g.palabrasDichas(sub, sub[0]), 1);
  assert.strictEqual(g.palabrasDichas(sub, sub[1]), total);
  for (let i = 1; i < g.SUBTITULOS.length; i++) assert.ok(g.SUBTITULOS[i][0] > g.SUBTITULOS[i - 1][1]);
});

test('sin precio ni oferta, y cierra con "Comenta GUÍA"', () => {
  const texto = JSON.stringify(g);
  assert.doesNotMatch(texto, /\$|precio|oferta|gratis|descuento|COP|USD/i);
  assert.match(g.SUBTITULOS.at(-1)[2], /Comenta GUÍA/);
  assert.strictEqual(g.ESCENAS.at(-1).boton, 'Comenta GUÍA');
});

test('ninguna cita cae el 24 ni el 25 (se agenda para el 26)', () => {
  for (const m of g.CHAT) assert.doesNotMatch(m.texto, /\b(24|25)\b/);
});

test('Lion solo usa emociones y poses que existen, y sin fotos', () => {
  for (const e of g.ESCENAS.filter((x) => x.lion)) {
    for (const [, nombre, extra = {}] of e.lion) {
      const emo = em.emocion(nombre);
      assert.ok(fs.existsSync(path.join(PUBLICO, 'lion', `cuerpo-${extra.pose || emo.pose}.png`)));
    }
  }
  assert.doesNotMatch(JSON.stringify(g), /\.(jpe?g|png)/i);
});

test('la letra y el sonido del video están en public/', () => {
  for (const f of ['Inter-Regular.otf', 'Inter-SemiBold.otf', 'Inter-Bold.otf', 'InterDisplay-ExtraBold.otf', 'LICENCIA.txt']) {
    assert.ok(fs.existsSync(path.join(PUBLICO, 'fuentes', f)), `falta ${f}`);
  }
  assert.ok(fs.existsSync(path.join(PUBLICO, 'navidad', 'sonido-navidad.wav')));
});
