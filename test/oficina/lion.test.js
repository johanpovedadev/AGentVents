const test = require('node:test');
const assert = require('node:assert/strict');
const lion = require('../../services/oficina/lion');
const o = require('../../services/oficina/oficina');

const videoBueno = { success: true, data: { guion: { descripcion: 'T\n🦁 — Lion\nSíguenos para aprender más y comenta CITAS.', revision: { ok: true, problemas: [] } }, video: { archivo: 'v.mp4', duracionS: 18, voz: 'google' } } };

test('video: Lion aprueba lo que cumple la ficha y devuelve con motivos lo que no', () => {
  assert.deepEqual(lion.revisarVideo(videoBueno), { veredicto: 'aprobado', motivos: [], notas: [] });
  const malo = { success: true, data: { guion: { descripcion: 'sin llamada', revision: { ok: false, problemas: ['no habla en primera persona'] } }, video: { duracionS: 120, voz: 'simulada' } } };
  const r = lion.revisarVideo(malo);
  assert.equal(r.veredicto, 'devuelto');
  assert.deepEqual(r.motivos, ['no hay archivo de video', 'el guion no sigue la ficha de Lion: no habla en primera persona', 'la descripción no invita a comentar CITAS', 'dura más de 90 s (120 s)']);
  assert.deepEqual(r.notas, ['va sin voz', 'dura 120 s y la lección del primer video dice 15 a 20 s']);
  assert.match(lion.revisarVideo({ success: true, data: { guion: { descripcion: 'CITAS' }, video: { archivo: 'a', duracionS: 3 } } }).motivos[0], /dura muy poco \(3 s\)/);
  assert.equal(lion.revisarVideo({ success: true, data: { guion: { descripcion: 'CITAS' }, video: { archivo: 'a' } } }).veredicto, 'aprobado', 'sin duración no inventa un motivo');
  assert.match(lion.revisarVideo({ success: false, error: 'FFmpeg' }).motivos[0], /no se armó el video: FFmpeg/);
  assert.match(lion.revisarVideo(null).motivos[0], /sin respuesta/);
  assert.equal(lion.revisarVideo({ success: true }).veredicto, 'devuelto');
});

test('estudio y analista: pocos virales o sin recomendaciones se devuelve; el analista avisa sin bloquear', () => {
  assert.match(lion.revisarEstudio({ success: true, data: { total: 4, recomendaciones: ['x'] } }).motivos[0], /solo hay 4 virales/);
  assert.match(lion.revisarEstudio({ success: true, data: {} }).motivos[0], /solo hay 0 virales/);
  assert.match(lion.revisarEstudio({ success: true, data: { total: 20, recomendaciones: [] } }).motivos[0], /ninguna recomendación/);
  assert.equal(lion.revisarEstudio({ success: true, data: { total: 20, recomendaciones: ['a'] } }).veredicto, 'aprobado');
  assert.equal(lion.revisarEstudio({ success: false, error: 'x' }).veredicto, 'devuelto');
  assert.equal(lion.revisarEstudio(undefined).veredicto, 'devuelto');
  assert.deepEqual(lion.revisarAnalista({ success: true, data: { videos: [] } }).notas, ['no hubo videos publicados para medir esta semana']);
  assert.deepEqual(lion.revisarAnalista({ success: true, data: { videos: [{}] } }).notas, []);
  assert.deepEqual(lion.revisarAnalista({ success: true }).notas.length, 1);
  assert.equal(lion.revisarAnalista({ success: false }).veredicto, 'devuelto');
  assert.equal(lion.revisarAnalista(null).veredicto, 'devuelto');
  assert.equal(lion.revisar('otra', {}).veredicto, 'aprobado');
});

test('lineaLion: texto corto para el resumen', () => {
  assert.equal(lion.lineaLion(null), '');
  assert.equal(lion.lineaLion({ veredicto: 'aprobado', motivos: [], notas: [] }), '🦁 Lion aprobó.');
  assert.equal(lion.lineaLion({ veredicto: 'aprobado', motivos: [], notas: ['va sin voz'] }), '🦁 Lion aprobó (va sin voz).');
  // Lecciones del primer video (ADR-030): avisan, no devuelven.
  const largo = lion.revisarVideo({ success: true, data: { guion: { titular: 'Vivía amarrado a mi negocio', descripcion: 'CITAS' }, video: { archivo: 'a', duracionS: 45 } } });
  assert.equal(largo.veredicto, 'aprobado');
  assert.deepEqual(largo.notas, ['dura 45 s y la lección del primer video dice 15 a 20 s', 'el gancho habla de Lion en primera persona; la lección dice hablar del dolor del que mira']);
  assert.equal(lion.lineaLion({ veredicto: 'devuelto', motivos: ['a', 'b'], notas: [] }), '🦁 Lion lo devolvió: a; b.');
});

test('jornada con Lion: si devuelve el video no te llega el archivo, sí el motivo', async () => {
  const base = { formatVideo: () => 'video armado', now: () => new Date('2026-12-23T14:00:00Z') };
  const malo = { success: true, data: { guion: { descripcion: 'sin llamada' }, video: { archivo: '/srv/v.mp4', duracionS: 40 } } };
  const r = await o.jornada({ tenantId: 1 }, { ...base, video: async () => malo, revisar: lion.revisar });
  assert.equal(o.videoDeLaJornada(r), null);
  assert.match(o.formatJornada(r), /🦁 Lion lo devolvió: la descripción no invita a comentar CITAS/);
  const bien = await o.jornada({ tenantId: 1 }, { ...base, video: async () => ({ ...videoBueno, revisionLion: lion.revisarVideo(videoBueno) }) });
  assert.equal(o.videoDeLaJornada(bien).archivo, 'v.mp4');
  assert.match(o.formatJornada(bien), /🦁 Lion aprobó\./);
});

test('video: Lion lo devuelve si el juez ciego no aprobó ningún guion', () => {
  const con = (juez) => lion.revisarVideo({ success: true, data: { guion: { descripcion: 'CITAS', juez }, video: { archivo: 'a', duracionS: 20 } } });
  assert.match(con({ aprobado: false, puntaje: 40, tabla: [{ motivos: ['dura unos 30 s y el tope es 25 s'] }] }).motivos[0], /ningún guion pasó el juez ciego \(dura unos 30 s/);
  assert.match(con({ aprobado: false, puntaje: 40, tabla: [{ motivos: [] }] }).motivos[0], /la mejor sacó 40\/100/);
  assert.match(con({ aprobado: false, puntaje: 40 }).motivos[0], /la mejor sacó 40\/100/);
  assert.equal(con({ aprobado: true, puntaje: 90, tabla: [] }).veredicto, 'aprobado');
});
