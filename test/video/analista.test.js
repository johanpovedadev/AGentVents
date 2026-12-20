const test = require('node:test');
const assert = require('node:assert/strict');
const a = require('../../services/video/analista');
const { createFakeDb } = require('../social/fakeDb');

const licensed = async () => ({ success: true });
const now = () => new Date('2026-12-25T12:00:00Z');

const filas = [
  { id: 1, titular: '¿Cuántas citas pierdes?', tema: 'contestar WhatsApp', formato: 'personaje', publicado_at: '2026-12-19T15:00:00Z', views: '1200', likes: '80', saves: '10', shares: '4', chats_guia: '3' },
  { id: 2, titular: 'El cliente que no llega', tema: 'clientes que faltan', formato: 'personaje', publicado_at: '2026-12-20T15:00:00Z', views: '3000', likes: '90', saves: null, shares: null, chats_guia: '0' },
  { id: 3, titular: 'Lunes con avatar', tema: null, formato: 'avatar', publicado_at: '2026-12-22T15:00:00Z', views: null, likes: null, saves: null, shares: null, chats_guia: '0' }
];

function db() {
  return createFakeDb([
    [/FROM social\.video_job j/, filas],
    [/FROM social\.viral_video/, [{ tema: 'agenda y citas', videos: '4' }, { tema: 'contestar WhatsApp', videos: '2' }]]
  ]);
}

test('analisisSemanal: exige tenant y licencia', async () => {
  assert.match((await a.analisisSemanal({})).error, /Falta el tenant/);
  const r = await a.analisisSemanal({ tenantId: 2 }, { requireProduct: async () => ({ success: false, error: 'sin SOCIAL' }) });
  assert.equal(r.error, 'sin SOCIAL');
});

test('analisisSemanal: gana el que trajo chats, no el de más vistas; datos faltantes quedan null', async () => {
  const base = db();
  let medidosCon;
  const prospectos = [
    { createdAt: '2026-12-19T20:00:00Z' },
    { createdAt: '2026-12-21T16:00:00Z' },
    { createdAt: 'nada' },
    { createdAt: '2026-12-10T10:00:00Z' }
  ];
  const r = await a.analisisSemanal({ tenantId: 1 }, {
    db: base, requireProduct: licensed, now,
    listProspects: async () => ({ success: true, data: prospectos }),
    marcarMedidos: async (t, o) => { medidosCon = [t, o.db === base]; return [{ id: 9 }]; }
  });
  assert.equal(r.success, true);
  const v = r.data;
  assert.equal(v.ganador.id, 1, '3 GUÍA + 1 prospecto le gana a 3.000 vistas sin chats');
  assert.equal(v.ganador.prospectos, 1);
  assert.equal(v.perdedor.id, 3);
  assert.equal(v.perdedor.views, null, 'sin vistas medidas: null, nunca 0');
  assert.equal(v.perdedor.vsMediana, null);
  assert.equal(v.medianaVistas, 2100);
  assert.equal(v.videos.find((x) => x.id === 2).vsMediana, 1.43);
  assert.equal(v.videos.find((x) => x.id === 2).prospectos, 1);
  assert.deepEqual(v.temasVirales, ['agenda y citas', 'contestar WhatsApp']);
  assert.equal(v.semana.length, 7);
  assert.deepEqual(v.semana.slice(0, 3).map((s) => s.tema), ['contestar WhatsApp', 'clientes que faltan', 'agenda y citas']);
  assert.equal(v.semana[0].formato, 'avatar');
  assert.equal(v.semana[1].formato, 'león');
  assert.equal(v.medidos, 1);
  assert.deepEqual(medidosCon, [1, true]);
  const llamadaVideos = base.calls.find((c) => /FROM social\.video_job j\s+LEFT JOIN/.test(c.sql));
  const [sql, params] = [llamadaVideos.sql, llamadaVideos.params];
  assert.match(sql, /ILIKE '%gu_a%'/);
  assert.match(sql, /interval '48 hours'/);
  assert.deepEqual(params, [1, '2026-12-18T12:00:00.000Z']);
  assert.equal(base.calls.find((c) => /FROM social\.viral_video/.test(c.sql)).params[1], '2026-12-11T12:00:00.000Z');

  const msg = a.formatAnalisis(r);
  assert.match(msg, /3 videos del día publicados/);
  assert.match(msg, /🏆 Ganó: "¿Cuántas citas pierdes\?" \(1\.200 vistas, 3 GUÍA por DM, 1 prospectos nuevos\)/);
  assert.match(msg, /📉 Perdió: "Lunes con avatar" \(vistas: sin datos aún, 0 GUÍA por DM, 0 prospectos nuevos\)/);
  assert.match(msg, /🔥 Temas que más pegan en TikTok: agenda y citas, contestar WhatsApp\./);
  assert.match(msg, /• Lunes \(avatar\) Alcance: un error común en WhatsApp: "/);
  assert.match(msg, /⚠️ Algunos videos todavía no tienen vistas/);
});

test('analisisSemanal: sin videos, sin CRM y con CRM caído sigue y lo avisa', async () => {
  const vacio = createFakeDb();
  const r = await a.analisisSemanal({ tenantId: 1 }, { db: vacio, requireProduct: licensed, now, listProspects: async () => ({ success: false, error: 'Lion apagado' }), marcarMedidos: async () => [] });
  assert.equal(r.data.ganador, null);
  assert.equal(r.data.perdedor, null);
  assert.equal(r.data.medianaVistas, null);
  assert.equal(r.data.avisos.length, 2);
  assert.match(r.data.avisos[0], /todavía no ha traído ninguna métrica de tu Instagram/);
  assert.equal(r.data.avisos[1], 'No pude leer el CRM: Lion apagado.');
  const msg = a.formatAnalisis(r);
  assert.match(msg, /Todavía no hay videos publicados/);
  assert.doesNotMatch(msg, /TikTok/);
  const r2 = await a.analisisSemanal({ tenantId: 1 }, { db: createFakeDb([[/FROM social\.video_job j/, [filas[0]]]]), requireProduct: licensed, now, listProspects: async () => null, marcarMedidos: async () => [] });
  assert.match(r2.data.avisos.at(-1), /sin respuesta/);
  assert.equal(r2.data.perdedor, null, 'con un solo video no hay perdedor');
  const r3 = await a.analisisSemanal({ tenantId: 1 }, { db: createFakeDb([[/FROM social\.video_job j/, [filas[0]]]]), requireProduct: licensed, now, marcarMedidos: async () => [] });
  assert.equal(r3.data.ganador.prospectos, null, 'sin CRM: null');
  assert.doesNotMatch(a.formatAnalisis(r3), /prospectos/);
  assert.equal(a.formatAnalisis({ success: false, error: 'x' }), '📊 Analista semanal: x');
});

test('proponerSemana y ordenar: temas desconocidos se ignoran; empates por vistas', () => {
  const s = a.proponerSemana(['inventado'], []);
  assert.equal(s.length, 7);
  assert.ok(s.every((d) => d.titular));
  const o = a.ordenar([{ id: 1, views: null }, { id: 2, views: 5, chatsGuia: null }, { id: 3, views: 9 }]);
  assert.deepEqual(o.map((x) => x.id), [3, 2, 1]);
  assert.equal(a.prospectosTras(null, '2026-12-19T00:00:00Z'), null);
});

test('enlazarSubidosAMano: el video subido a mano como borrador se enlaza con su reel (uno por reel)', async () => {
  const registrados = [];
  const base = createFakeDb([
    [/j\.publicado_at IS NULL/, [
      { id: 7, platform_media_id: '1801', published_at: '2026-12-19T23:00:00Z' },
      { id: 8, platform_media_id: '1801', published_at: '2026-12-19T23:00:00Z' },
      { id: 9, platform_media_id: null, published_at: null }
    ]]
  ]);
  const d = { db: base, registrarPublicacion: async (datos, o) => registrados.push([datos, o.now().toISOString(), o.db === base]) };
  const n = await a.enlazarSubidosAMano(1, d, now());
  assert.equal(n, 1, 'dos videos no pueden quedar con el mismo reel');
  assert.deepEqual(registrados, [[{ jobId: 7, igMediaId: '1801' }, '2026-12-19T23:00:00.000Z', true]]);
  const sql = base.calls[0].sql;
  assert.match(sql, /interval '72 hours'/);
  assert.match(sql, /IN \('REELS', 'VIDEO'\)/);
  assert.match(sql, /NOT EXISTS/, 'un reel ya enlazado no se vuelve a usar');
  assert.match(sql, /NOT a\.is_competitor/, 'solo reels de tu propia cuenta');
  assert.deepEqual(base.calls[0].params, [1, '2026-12-11T12:00:00.000Z']);
});

test('revisarRecolector: avisa si no hay fotos o si la última es vieja; calla si es de ayer', async () => {
  const conFoto = (ultimo) => ({ db: createFakeDb([[/max\(ms\.day\)/, [{ ultimo }]]]) });
  assert.equal(await a.revisarRecolector(1, conFoto('2026-12-24'), now()), null);
  assert.match(await a.revisarRecolector(1, conFoto('2026-11-19'), now()), /hace 36 días \(2026-11-19\).*pm2 logs agentvents-redes-metricas/);
  assert.match(await a.revisarRecolector(1, conFoto(null), now()), /todavía no ha traído/);
  assert.match(await a.revisarRecolector(1, conFoto('basura'), now()), /todavía no ha traído/);
  assert.match(await a.revisarRecolector(1, { db: createFakeDb() }, now()), /todavía no ha traído/);
});

test('analisisSemanal: cuenta los enlazados y lo dice en el mensaje', async () => {
  const base = createFakeDb([
    [/j\.publicado_at IS NULL/, [{ id: 7, platform_media_id: '1801', published_at: '2026-12-19T23:00:00Z' }]],
    [/max\(ms\.day\)/, [{ ultimo: '2026-12-25' }]],
    [/FROM social\.video_job j\s+LEFT JOIN/, [filas[0]]]
  ]);
  const r = await a.analisisSemanal({ tenantId: 1 }, { db: base, requireProduct: licensed, now, marcarMedidos: async () => [], registrarPublicacion: async () => {} });
  assert.equal(r.data.enlazados, 1);
  assert.deepEqual(r.data.avisos, []);
  assert.match(a.formatAnalisis(r), /🔗 Enlacé 1 video subido a mano/);
  const r2 = await a.analisisSemanal({ tenantId: 1 }, {
    db: createFakeDb([[/j\.publicado_at IS NULL/, [{ id: 7, platform_media_id: '1', published_at: 'x' }, { id: 8, platform_media_id: '2', published_at: 'x' }]]]),
    requireProduct: licensed, now, marcarMedidos: async () => [], registrarPublicacion: async () => {}
  });
  assert.match(a.formatAnalisis(r2), /Enlacé 2 videos subidos a mano/);
  assert.match(a.formatAnalisis(r2), /ni con ✅ ni subidos a mano/);
});

test('enlazarTiktok: el video del día se enlaza con su video de TikTok (uno por video) y guarda la fecha', async () => {
  const base = createFakeDb([
    [/j\.tiktok_media_id IS NULL/, [
      { id: 7, platform_media_id: '7301', published_at: '2026-12-19T23:00:00Z' },
      { id: 8, platform_media_id: '7301', published_at: '2026-12-19T23:00:00Z' },
      { id: 9, platform_media_id: null, published_at: null }
    ]]
  ]);
  const n = await a.enlazarTiktok(1, { db: base }, now());
  assert.equal(n, 1);
  const sel = base.calls[0].sql;
  assert.match(sel, /a\.platform = 'tiktok' AND NOT a\.is_competitor/, 'solo tu propia cuenta');
  assert.match(sel, /interval '72 hours'/);
  assert.match(sel, /NOT EXISTS/);
  const upd = base.calls[1];
  assert.match(upd.sql, /publicado_at = COALESCE\(publicado_at, \$3\)/, 'no pisa la fecha de Instagram');
  assert.deepEqual(upd.params, [7, '7301', '2026-12-19T23:00:00.000Z']);
});

test('revisarTiktok: calla sin cuenta de TikTok; avisa si no trae datos o se quedó viejo', async () => {
  const fila = (f) => ({ db: createFakeDb([[/count\(DISTINCT a\.id\)/, f === undefined ? [] : [f]]]) });
  assert.equal(await a.revisarTiktok(1, fila(undefined), now()), null);
  assert.equal(await a.revisarTiktok(1, fila({ cuentas: '0', ultimo: null }), now()), null);
  assert.match(await a.revisarTiktok(1, fila({ cuentas: '1', ultimo: null }), now()), /TIKTOK_PROPIO=api/);
  assert.match(await a.revisarTiktok(1, fila({ cuentas: '1', ultimo: 'basura' }), now()), /todavía no trae/);
  assert.match(await a.revisarTiktok(1, fila({ cuentas: '1', ultimo: '2026-12-20' }), now()), /hace 5 días \(2026-12-20\).*TikTok/);
  assert.equal(await a.revisarTiktok(1, fila({ cuentas: '1', ultimo: '2026-12-24' }), now()), null);
});

test('analisisSemanal con TikTok: suma vistas de las dos redes y lo muestra por red', async () => {
  const conTiktok = [
    { ...filas[0], tiktok_views: '5000', tiktok_likes: '300', tiktok_shares: '20' },
    { ...filas[1], tiktok_views: null },
    { ...filas[2], tiktok_views: '900' }
  ];
  const base = createFakeDb([
    [/j\.tiktok_media_id IS NULL/, [{ id: 3, platform_media_id: '7301', published_at: '2026-12-22T20:00:00Z' }]],
    [/count\(DISTINCT a\.id\)/, [{ cuentas: '1', ultimo: '2026-12-25' }]],
    [/max\(ms\.day\)/, [{ ultimo: '2026-12-25' }]],
    [/FROM social\.video_job j\s+LEFT JOIN/, conTiktok]
  ]);
  const r = await a.analisisSemanal({ tenantId: 1 }, { db: base, requireProduct: licensed, now, marcarMedidos: async () => [], registrarPublicacion: async () => {} });
  const porId = Object.fromEntries(r.data.videos.map((v) => [v.id, v]));
  assert.equal(porId[1].vistasTotal, 6200);
  assert.equal(porId[2].vistasTotal, 3000);
  assert.equal(porId[3].vistasTotal, 900, 'solo TikTok: cuenta igual');
  assert.equal(porId[1].tiktokLikes, 300);
  assert.equal(r.data.medianaVistas, 3000);
  assert.equal(porId[1].vsMediana, 2.07);
  assert.equal(r.data.enlazadosTiktok, 1);
  const msg = a.formatAnalisis(r);
  assert.match(msg, /🏆 Ganó: "¿Cuántas citas pierdes\?" \(1\.200 vistas, 5\.000 vistas en TikTok, 3 GUÍA por DM\)/);
  assert.match(msg, /🎵 Enlacé 1 video con su publicación en TikTok/);
  assert.doesNotMatch(msg, /Algunos videos todavía no tienen vistas/);
  assert.equal(a.vistasTotal({ views: null, tiktokViews: null }), null);
  assert.equal(a.vistasTotal({ views: null }), null);
});
