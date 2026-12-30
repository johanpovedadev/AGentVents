const test = require('node:test');
const assert = require('node:assert/strict');
const d = require('../../services/social/diagnosticoReels');

const AHORA = Date.parse('2026-12-30T17:00:00Z');
const viejo = '2026-12-28T12:00:00Z';

test('diagnosticar: el embudo reparto, gancho, historia, señal (ADR-071)', () => {
  assert.equal(d.diagnosticar({ views: 50, publishedAt: '2026-12-30T10:00:00Z' }, { ahora: AHORA }).etapa, 'muy-nuevo');
  assert.equal(d.diagnosticar({ publishedAt: viejo }, { ahora: AHORA }).etapa, 'sin-datos');
  const sin = d.diagnosticar({ views: 3, primerCuadroQuieto: true, fechaEspecial: true }, { ahora: AHORA, repetido: true });
  assert.equal(sin.etapa, 'sin-reparto');
  assert.equal(sin.razones.length, 3);
  assert.match(d.diagnosticar({ views: 0 }).razones[0], /casi no lo mostró/);
  const gancho = d.diagnosticar({ views: 200, skipRate: 0.8 });
  assert.equal(gancho.etapa, 'gancho');
  assert.match(gancho.razones[0], /80 %.*66 %/);
  const historia = d.diagnosticar({ views: 200, skipRate: 0.5, avgWatchS: 6, durationS: 30 });
  assert.equal(historia.etapa, 'historia');
  assert.equal(historia.tasas.visto, 0.2);
  const senal = d.diagnosticar({ views: 200, shares: 0 });
  assert.equal(senal.etapa, 'senal');
  assert.ok(senal.razones.some((r) => /lo mandó/.test(r)));
  assert.ok(senal.razones.some((r) => /falta la tasa de salto/.test(r)));
  const senalConDatos = d.diagnosticar({ views: 200, skipRate: 0.5, avgWatchS: 15, durationS: 20, shares: 5 });
  assert.equal(senalConDatos.razones.length, 1);
  assert.equal(d.diagnosticar({ views: 900, skipRate: 0.5 }).etapa, 'rompio');
  assert.equal(d.diagnosticar(null).etapa, 'sin-datos');
});

test('tasas, probabilidad de Poisson y números', () => {
  assert.equal(d.porVista(3, 300), 0.01);
  assert.equal(d.porVista(null, 300), null);
  assert.equal(d.porVista(1, 0), null);
  assert.equal(d.num(''), null);
  assert.equal(d.num('x'), null);
  const p = d.probAlMenosUno(221, 0.003);
  assert.ok(p > 0.48 && p < 0.49, `con 221 vistas y 0,3 % ver al menos un comentario es cerca de 48 % (${p})`);
  assert.equal(d.probAlMenosUno(null, 0.1), null);
  assert.equal(d.probAlMenosUno(-1, 0.1), null);
});

test('duplicados y ruido: el mismo reel con 58 y 188 vistas da un ruido de 3,24', () => {
  const reels = [
    { titular: 'Vivía AMARRADO a mi negocio', views: 188 },
    { titular: 'Vivía amarrado a mi negocio', views: 58 },
    { titular: 'Configura esto', views: 4 },
    { titular: 'Configura esto!', views: 0 },
    { titular: '', views: 9 },
    { titular: 'Otro', views: 100 }
  ];
  assert.equal(d.duplicados(reels).length, 2);
  assert.equal(d.factorRuido(reels), 3.24, 'las copias sin reparto no cuentan para el ruido');
  assert.equal(d.factorRuido([{ titular: 'a', views: 100 }]), 2, 'sin copias, 2');
  assert.equal(d.factorRuido([{ titular: 'a', views: 100 }, { titular: 'a', views: 110 }]), 1.5, 'nunca menos de 1,5');
  assert.equal(d.factorRuido(), 2);
  assert.equal(d.normalizar('¿Cuántos DEJASTE?'), 'cuantos dejaste');
});

test('diagnosticarLote: el mejor, los empatados por ruido y el resumen', () => {
  const lote = d.diagnosticarLote([
    { titular: 'Llegó 30', views: 385, publishedAt: viejo },
    { titular: 'Pintabas', views: 221, publishedAt: viejo },
    { titular: 'Nuevo', views: 10, publishedAt: '2026-12-30T12:00:00Z' },
    { titular: 'Repetido', views: 1, publishedAt: viejo },
    { titular: 'Repetido', views: 0, publishedAt: viejo },
    { titular: 'Sin vistas', publishedAt: viejo }
  ], { ahora: AHORA });
  assert.equal(lote.mejor.titular, 'Llegó 30');
  assert.deepEqual(lote.empatados.map((e) => e.titular), ['Pintabas']);
  assert.equal(lote.resumen['sin-reparto'], 2);
  assert.equal(lote.resumen['muy-nuevo'], 1);
  assert.match(lote.filas.find((f) => f.titular === 'Repetido').razones[0], /casi igual/);
  assert.equal(lote.filas[lote.filas.length - 1].titular, 'Nuevo', 'los muy nuevos van al final');
  assert.equal(d.diagnosticarLote().mejor, null);
});

test('mejorFranja: pasa la hora de Meta a Bogotá y dice qué tan fuerte es', () => {
  const dia = {};
  for (let h = 0; h < 24; h += 1) dia[h] = 10;
  dia[2] = 40; // 2 en hora del Pacífico = 5 a. m. en Bogotá
  dia[3] = 40;
  const f = d.mejorFranja([dia, dia], {});
  assert.equal(f.desde, 5);
  assert.equal(f.franja, '5 a. m. a 7 a. m.');
  assert.equal(d.confianzaHora(f.fuerza), 'alta');
  const utc = d.mejorFranja([dia], { zonaFuenteH: 0 });
  assert.equal(utc.desde, 21, 'si Meta diera UTC, 2 UTC = 9 p. m. en Bogotá');
  assert.equal(utc.franja, '9 p. m. a 11 p. m.');
  assert.equal(d.mejorFranja([{ 0: 'x', 25: 3, a: 1 }]), null);
  assert.equal(d.mejorFranja(null), null);
  const parejo = d.mejorFranja([{ 0: 0, 1: 0 }]);
  assert.equal(parejo.fuerza, null);
  assert.equal(d.confianzaHora(null), 'sin datos');
  assert.equal(d.confianzaHora(1.3), 'media');
  assert.match(d.confianzaHora(1.05), /baja/);
  assert.equal(d.franjaTexto(11), '11 a. m. a 1 p. m.');
  assert.equal(d.franjaTexto(23), '11 p. m. a 1 a. m.');
});

test('leerSeguidores: ganados, perdidos y lectura en fácil', () => {
  assert.match(d.leerSeguidores({ nuevos: 3, perdidos: 9, dias: 28 }).lectura, /perdiste 6/);
  assert.match(d.leerSeguidores({ nuevos: 4, perdidos: 4, dias: 28 }).lectura, /igual/);
  assert.equal(d.leerSeguidores({ nuevos: 10, perdidos: 2, dias: 28 }).neto, 8);
  assert.equal(d.leerSeguidores(null), null);
  assert.equal(d.leerSeguidores({ nuevos: null, perdidos: 1 }), null);
});
