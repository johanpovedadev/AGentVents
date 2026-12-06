const test = require('node:test');
const assert = require('node:assert/strict');
const { probeCompetitors, temasCubiertos, formatProbe } = require('../../services/social/competitorProbe');
const { main } = require('../../scripts/competencia');

test('huecos: temas del dueño de pyme que ningún título toca', () => {
  const r = temasCubiertos(['Crea un agente de WhatsApp con n8n', 'Cómo vender más con IA', 'Agente para barberías: caso real']);
  assert.ok(r.cuenta['atender WhatsApp sin estar pegado'] >= 1);
  assert.ok(r.huecos.includes('agenda y citas'));
  assert.ok(!r.huecos.includes('vender más / cerrar ventas'));
});

test('prueba de un canal con YouTube falso: top, frecuencia y huecos; un canal roto no tumba el informe', async () => {
  const fetchImpl = async (url) => {
    const ok = (body) => ({ ok: true, status: 200, json: async () => body });
    if (url.includes('/channels?') && url.includes('forHandle=%40roto')) return { ok: false, status: 403, json: async () => ({ error: { message: 'Permission denied' } }) };
    if (url.includes('/channels?')) return ok({ items: [{ snippet: { title: 'Canal X', customUrl: '@x', country: 'CO' }, statistics: { subscriberCount: '1200', videoCount: '40' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] });
    if (url.includes('/playlistItems?')) return ok({ items: [{ contentDetails: { videoId: 'a' } }, { contentDetails: { videoId: 'b' } }] });
    if (url.includes('/videos?')) return ok({ items: [
      { id: 'a', snippet: { title: 'Bot de WhatsApp para vender más', publishedAt: '2026-12-01T00:00:00Z' }, statistics: { viewCount: '500', likeCount: '10', commentCount: '2' } },
      { id: 'b', snippet: { title: 'n8n desde cero', publishedAt: '2026-11-24T00:00:00Z' }, statistics: { viewCount: '9000', likeCount: '300', commentCount: '40' } }
    ] });
    return ok({});
  };
  const r = await probeCompetitors(['@x', '@roto'], { key: 'k', fetchImpl });
  assert.equal(r.canales[0].suscriptores, 1200);
  assert.equal(r.canales[0].publicaCadaDias, 7);
  assert.equal(r.canales[0].top[0].vistas, 9000);
  assert.match(r.canales[1].error, /Permission denied/);
  const t = formatProbe(r);
  assert.match(t, /Canal X · 1\.200 subs/);
  assert.match(t, /NO tocan: .*agenda y citas/);
});

test('sin llave de YouTube no intenta', async () => {
  assert.deepEqual(await main([], {}), { ok: false, error: 'Falta YOUTUBE_API_KEY.' });
});
