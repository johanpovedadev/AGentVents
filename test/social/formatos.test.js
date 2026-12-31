const test = require('node:test');
const assert = require('node:assert/strict');
const f = require('../../services/social/formatos');

const AHORA = Date.parse('2026-12-31T00:00:00Z');
const viejo = '2026-12-27T14:00:00Z';
const reel = (video, views, extra = {}) => ({ video, views, publicadoEn: viejo, ...extra });

test('normalCdf y probGanar: 50 % si son iguales, más alto si el nuevo tiene más vistas (ADR-072)', () => {
  assert.ok(Math.abs(f.normalCdf(0) - 0.5) < 1e-7);
  assert.ok(Math.abs(f.normalCdf(1.96) - 0.975) < 1e-3);
  assert.ok(Math.abs(f.normalCdf(-1.96) - 0.025) < 1e-3);
  assert.ok(Math.abs(f.probGanar([100, 100], [100, 100]) - 0.5) < 1e-9);
  assert.ok(f.probGanar([100, 120, 110], [400, 380, 420]) > 0.9);
  assert.ok(f.probGanar([400, 380, 420], [100, 120, 110]) < 0.1);
  assert.equal(f.probGanar([], [1]), null);
  assert.equal(f.probGanar([1], [null, 'x']), null);
});

test('dispersion: sale de los datos, con tope, y por defecto 0,6 sin datos', () => {
  assert.equal(f.dispersion([]), 0.6);
  assert.equal(f.dispersion([[100]]), 0.6);
  assert.equal(f.dispersion([[100, 100, 100]]), 0.3, 'nunca menos de 0,3');
  assert.equal(f.dispersion([[1, 100000]]), 1.2, 'nunca más de 1,2');
  const sd = f.dispersion([[50, 150], [110, 230]]);
  assert.ok(sd > 0.5 && sd < 0.8, `ruido parecido al de los duplicados (${sd})`);
});

test('compararFormatos: firme, nuevo que gana, que no sirve, empate y en prueba; los de menos de 2 días esperan', () => {
  const comp = f.compararFormatos([
    reel('tiza-a', 200), reel('tiza-b', 220), reel('tiza-c', 180),
    reel('lion3d-a', 900), reel('lion3d-b', 1000), reel('lion3d-c', 950),
    reel('lion-a', 20), reel('lion-b', 30), reel('lion-c', 25),
    reel('otro-a', 120),
    reel('tiza-nuevo', 50, { publicadoEn: '2026-12-30T14:00:00Z' }),
    reel('tiza-sin', null)
  ], { ahora: AHORA });
  assert.equal(comp.firme, 'lion3d', 'el de más vistas con al menos 3 reels');
  const por = Object.fromEntries(comp.formatos.map((x) => [x.formato, x]));
  assert.equal(por.lion3d.veredicto, 'firme');
  assert.equal(por.tiza.veredicto, 'no sirve');
  assert.equal(por.otro.veredicto, 'probando');
  assert.equal(por.otro.faltan, 2);
  assert.equal(comp.enEspera, 1);
  assert.equal(comp.formatos[0].formato, 'lion3d', 'el firme va primero');

  const gana = f.compararFormatos([reel('tiza-a', 200), reel('tiza-b', 210), reel('tiza-c', 190), reel('lion3d-a', 2000), reel('lion3d-b', 2100)], { ahora: AHORA });
  assert.equal(gana.firme, 'tiza', 'con menos de 3 reels no puede ser el firme');
  const mas = f.compararFormatos([reel('tiza-a', 200), reel('tiza-b', 210), reel('tiza-c', 190), reel('lion3d-a', 2000), reel('lion3d-b', 2100), reel('lion3d-c', 1900)], { ahora: AHORA });
  assert.equal(mas.firme, 'lion3d');
  const g2 = f.compararFormatos([reel('tiza-a', 200), reel('tiza-b', 230), reel('tiza-c', 170), reel('tiza-d', 200), reel('lion-a', 4000), reel('lion-b', 3800), reel('lion-c', 4200)], { ahora: AHORA });
  assert.equal(g2.firme, 'lion');

  const empate = f.compararFormatos([
    reel('tiza-a', 200), reel('tiza-b', 120), reel('tiza-c', 260), reel('tiza-d', 150), reel('tiza-e', 210),
    reel('lion-a', 190), reel('lion-b', 230), reel('lion-c', 140), reel('lion-d', 175), reel('lion-e', 205)
  ], { ahora: AHORA });
  assert.equal(empate.formatos.find((x) => x.veredicto !== 'firme').veredicto, 'empate');

  const pocos = f.compararFormatos([reel('tiza-a', 200), reel('lion-a', 150, { formato: 'pantalla' })], { ahora: AHORA });
  assert.equal(pocos.firme, 'tiza');
  assert.equal(pocos.formatos[1].formato, 'pantalla', 'el formato puede venir dado');
  assert.deepEqual(f.compararFormatos([], { ahora: AHORA }).formatos, []);
  assert.equal(f.compararFormatos([{ video: 'tiza-x', views: 10, publicadoEn: 'no es fecha' }]).formatos.length, 1);
});

test('planDeManana y lineasFormatos: 2 del firme y 1 nuevo, con la probabilidad en palabras', () => {
  assert.match(f.planDeManana(null), /3 de formatos distintos/);
  const comp = f.compararFormatos([reel('tiza-a', 200), reel('tiza-b', 220), reel('tiza-c', 180, { skipRate: 0.3 }), reel('lion-a', 150)], { ahora: AHORA });
  assert.equal(f.planDeManana(comp), 'Mañana: 2 de tiza y 1 de lion (sigue en prueba, faltan 2 reels).');
  const lineas = f.lineasFormatos({ ...comp, enEspera: 2 });
  assert.match(lineas[1], /tiza: 3 reels, mediana 200 vistas, se va el 30 % en 3 s\. Es el firme\./);
  assert.match(lineas[2], /lion: 1 reel, mediana 150 vistas; probabilidad de que le gane al firme: \d+ %\. Sigue en prueba, faltan 2\./);
  assert.match(lineas[3], /2 reels todavía no cumple/);
  assert.match(f.lineasFormatos(null)[0], /todavía no hay reels/);
  const gano = { firme: 'tiza', enEspera: 1, formatos: [{ formato: 'tiza', n: 3, vistas: 200, salto: 0.5, veredicto: 'firme', prob: null }, { formato: 'lion3d', n: 3, vistas: 900, salto: null, veredicto: 'gana', prob: 0.95, faltan: 0 }, { formato: 'lion', n: 3, vistas: 20, salto: null, veredicto: 'no sirve', prob: 0.05, faltan: 0 }, { formato: 'otro', n: 5, vistas: 210, salto: null, veredicto: 'empate', prob: 0.5, faltan: 0 }, { formato: 'x', n: 4, vistas: 200, salto: null, veredicto: 'probando', prob: 0.6, faltan: 0 }] };
  const l = f.lineasFormatos(gano);
  assert.match(l.join('\n'), /se va el 50 % en 3 s\. Es el firme/);
  assert.match(l.join('\n'), /95 %\. Gana\./);
  assert.match(l.join('\n'), /No sirve, se cambia por otro/);
  assert.match(l.join('\n'), /Empate, se queda el firme/);
  assert.match(l.join('\n'), /60 %\. Sigue en prueba\./);
  assert.match(l.join('\n'), /1 reel todavía no cumple/);
  assert.equal(f.planDeManana(gano), 'lion3d le ganó a tiza y pasa a ser el firme. Mañana: 2 de lion3d y 1 de x (sigue en prueba).');
  assert.match(f.planDeManana({ firme: 'tiza', formatos: [{ formato: 'tiza', veredicto: 'firme' }] }), /^Mañana: 2 de tiza y 1 nuevo: un capítulo de la serie .*empieza con serie-\.$/);
  const todas = [{ formato: 'tiza', veredicto: 'firme' }, ...f.IDEAS_NUEVAS.map((i) => ({ formato: i.formato, veredicto: 'no sirve' }))];
  assert.equal(f.planDeManana({ firme: 'tiza', formatos: todas }), 'Mañana: 2 de tiza y 1 de un formato nuevo.');
  assert.equal(f.mediana([]), null);
  assert.equal(f.mediana([1, 3]), 2);
});

test('siguienteIdea: la primera idea que Johan escogió y todavía no tiene reels', () => {
  assert.equal(f.siguienteIdea(null).formato, 'serie');
  assert.equal(f.siguienteIdea({ formatos: [{ formato: 'serie' }] }).formato, 'dentro');
  assert.equal(f.siguienteIdea({ formatos: [{ formato: 'serie' }, { formato: 'dentro' }] }).formato, 'bucle');
  assert.equal(f.siguienteIdea({ formatos: f.IDEAS_NUEVAS.map((i) => ({ formato: i.formato })) }), null);
  const comp = f.compararFormatos([reel('serie-cap-1', 300), reel('tiza-a', 200)], { ahora: AHORA });
  assert.deepEqual(comp.formatos.map((x) => x.formato).sort(), ['serie', 'tiza'], 'serie- cuenta como formato propio');
});
