const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const f = require('../../services/video/formato');

// 2026-12-21 es lunes; 04:00 UTC todavía es domingo en Bogotá.
const LUNES = new Date('2026-12-21T15:00:00Z');
const DOMINGO_NOCHE_BOGOTA = new Date('2026-12-21T04:00:00Z');
const VIERNES = new Date('2026-12-18T15:00:00Z');

test('formatoDelDia: avatar el lunes (hora de Bogotá), león los demás días', () => {
  assert.equal(f.formatoDelDia(LUNES), 'avatar');
  assert.equal(f.formatoDelDia(DOMINGO_NOCHE_BOGOTA), 'personaje');
  assert.equal(f.formatoDelDia(VIERNES), 'personaje');
  assert.equal(f.formatoDelDia(VIERNES, { diaAvatar: 5 }), 'avatar');
});

test('diaAvatarDe: acepta nombres con o sin tilde y números', () => {
  assert.equal(f.diaAvatarDe(), 1);
  assert.equal(f.diaAvatarDe(''), 1);
  assert.equal(f.diaAvatarDe('Miércoles'), 3);
  assert.equal(f.diaAvatarDe('0'), 0);
  assert.throws(() => f.diaAvatarDe('feriado'), /no válido/);
  assert.throws(() => f.diaAvatarDe(9), /no válido/);
});

test('resolverFormato: auto, forzado, respaldo sin avatar y errores', () => {
  assert.deepEqual(f.resolverFormato({ date: VIERNES }), { formato: 'personaje', aviso: null });
  assert.deepEqual(f.resolverFormato({ date: LUNES, avatar: 'yo.mp4' }), { formato: 'avatar', aviso: null });
  const sinAvatar = f.resolverFormato({ date: LUNES });
  assert.equal(sinAvatar.formato, 'personaje');
  assert.match(sinAvatar.aviso, /avatar/);
  assert.equal(f.resolverFormato({ formato: 'viajes', date: LUNES }).formato, 'viajes');
  assert.equal(f.resolverFormato({ formato: 'auto', date: VIERNES, diaAvatar: 'viernes', avatar: 'yo.mp4' }).formato, 'avatar');
  assert.throws(() => f.resolverFormato({ formato: 'avatar', date: VIERNES }), /--avatar/);
  assert.throws(() => f.resolverFormato({ formato: 'caricatura', date: VIERNES }), /Formato no válido/);
});

test('posesDe: el león viene en el repo; un personaje sin poses da error claro', () => {
  const leon = f.posesDe();
  assert.ok(fs.existsSync(leon.cerrada));
  assert.ok(fs.existsSync(leon.abierta));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pers-'));
  assert.throws(() => f.posesDe('tigre', { dir }), /No encuentro el personaje "tigre"/);
});
