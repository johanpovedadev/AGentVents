const test = require('node:test');
const assert = require('node:assert/strict');
const yt = require('../../services/social/connectors/youtubeVirales');

function ok(body) {
  return { ok: true, status: 200, json: async () => body };
}

const AHORA = new Date('2026-12-18T12:00:00Z');

test('youtubeVirales: modos apagado, api y simulado, con su motivo', () => {
  assert.equal(yt.mode({}), 'apagado');
  assert.match(yt.disabledReason({}), /Falta YOUTUBE_API_KEY/);
  assert.equal(yt.enabled({}), false);
  assert.equal(yt.mode({ YOUTUBE_API_KEY: 'k' }), 'api');
  assert.equal(yt.enabled({ YOUTUBE_API_KEY: 'k' }), true);
  assert.equal(yt.disabledReason({ YOUTUBE_API_KEY: 'k' }), null);
  assert.equal(yt.mode({ YOUTUBE_API_KEY: 'k', YOUTUBE_VIRALES: ' Simulado ' }), 'simulado');
  assert.match(yt.disabledReason({ YOUTUBE_VIRALES: 'simulado' }), /simulado/);
  assert.equal(yt.PLATFORM, 'youtube');
});

test('youtubeVirales: busca Shorts por término y hashtag, trae números y suscriptores, sin duplicados', async () => {
  const urls = [];
  global.fetch = async (url) => {
    urls.push(url);
    if (url.includes('/search?')) {
      return ok({ items: url.includes('%23pilates') ? [{ id: { videoId: 'v2' } }, { id: { videoId: 'v1' } }] : [{ id: { videoId: 'v1' } }, { id: {} }] });
    }
    if (url.includes('/videos?')) {
      return ok({ items: [
        { id: 'v1', snippet: { title: 'POV: 10 pm', channelId: 'c1', channelTitle: 'Estudio' }, statistics: { viewCount: '9000', likeCount: '50', commentCount: '3' }, contentDetails: { duration: 'PT25S' } },
        { id: 'v2', snippet: { title: 'Tutorial largo', channelId: 'c2', channelTitle: 'Oculto' }, statistics: { viewCount: '100' }, contentDetails: { duration: 'PT3M30S' } }
      ] });
    }
    return ok({ items: [{ id: 'c1', statistics: { subscriberCount: '4200', videoCount: '80' } }, { id: 'c2', statistics: { hiddenSubscriberCount: true } }] });
  };
  const videos = await yt.searchVideos({ terms: [' agendar citas ', ''], hashtags: ['#pilates'], perTerm: 500 }, { env: { YOUTUBE_API_KEY: 'k k' }, ahora: AHORA });
  assert.equal(videos.length, 2);
  const [v1, v2] = videos;
  assert.equal(v1.permalink, 'https://www.youtube.com/shorts/v1', 'corto = enlace de Shorts');
  assert.deepEqual(v1.author, { handle: 'Estudio', externalId: 'c1', followers: 4200, videoCount: 80 });
  assert.equal(v1.metrics.views, 9000);
  assert.equal(v2.permalink, 'https://www.youtube.com/watch?v=v2', 'más de 3 min = enlace normal');
  assert.equal(v2.author.followers, null, 'suscriptores ocultos = null, nunca 0');
  const busquedas = urls.filter((u) => u.includes('/search?'));
  assert.equal(busquedas.length, 2);
  assert.match(busquedas[0], /videoDuration=short&order=viewCount&maxResults=50/);
  assert.match(busquedas[0], /regionCode=CO&relevanceLanguage=es/);
  assert.match(busquedas[0], /publishedAfter=2026-09-19T12%3A00%3A00\.000Z/);
  assert.match(busquedas[0], /key=k%20k/);
  assert.equal(urls.filter((u) => u.includes('/videos?')).length, 1);
  assert.match(urls.find((u) => u.includes('/channels?')), /id=c1,c2/);
});

test('youtubeVirales: región, idioma y días configurables; sin resultados no pide más', async () => {
  const urls = [];
  global.fetch = async (url) => { urls.push(url); return ok({}); };
  const vacio = await yt.searchVideos({ terms: ['x'], days: 7, region: 'MX', idioma: 'en' }, { env: { YOUTUBE_API_KEY: 'k' }, ahora: AHORA });
  assert.deepEqual(vacio, []);
  assert.equal(urls.length, 1);
  assert.match(urls[0], /regionCode=MX&relevanceLanguage=en/);
  assert.match(urls[0], /publishedAfter=2026-12-11/);
});

test('youtubeVirales: sin consultas, apagado o simulado', async () => {
  await assert.rejects(yt.searchVideos({ hashtags: ['#'] }, { env: { YOUTUBE_API_KEY: 'k' } }), /al menos una palabra/);
  await assert.rejects(yt.searchVideos({ terms: ['x'] }, { env: {} }), /Falta YOUTUBE_API_KEY/);
  global.fetch = async () => { throw new Error('el simulado no debe tocar la red'); };
  const sim = await yt.searchVideos({ terms: ['citas'] }, { env: { YOUTUBE_VIRALES: 'simulado' } });
  assert.equal(sim.length, 12);
  assert.match(sim[0].permalink, /^https:\/\/www\.youtube\.com\/shorts\/sim-/);
  assert.ok(sim.every((v) => v.author.handle && v.metrics.views > 0));
  assert.equal(yt.normalizeShort({ id: 'z' }).author.followers, null);
});

test('youtubeVirales.creatorBaselines: Shorts recientes de cada canal (no cuenta los largos), simulado y apagado', async () => {
  const urls = [];
  global.fetch = async (url) => {
    urls.push(url);
    if (url.includes('/channels?')) return ok({ items: [{ id: 'c1', contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }, { id: 'c2', contentDetails: {} }] });
    if (url.includes('/playlistItems?')) return ok({ items: [{ contentDetails: { videoId: 'a' } }, { contentDetails: { videoId: 'b' } }, { contentDetails: { videoId: 'largo' } }, {}] });
    return ok({ items: [
      { id: 'a', statistics: { viewCount: '100' }, contentDetails: { duration: 'PT30S' } },
      { id: 'b', statistics: {}, contentDetails: { duration: 'PT59S' } },
      { id: 'largo', statistics: { viewCount: '5' }, contentDetails: { duration: 'PT12M' } },
      { id: 'sin', statistics: { viewCount: '7' }, contentDetails: {} }
    ] });
  };
  const m = await yt.creatorBaselines(['c1', 'c2', 'c1', null], { env: { YOUTUBE_API_KEY: 'k' } });
  assert.deepEqual([...m.keys()], ['c1']);
  assert.deepEqual(m.get('c1'), [{ id: 'a', views: 100 }, { id: 'b', views: null }]);
  assert.equal(urls.filter((u) => u.includes('/channels?')).length, 1, 'un solo llamado para todos los canales');
  assert.match(urls.find((u) => u.includes('/playlistItems?')), /playlistId=UU1&maxResults=20/);

  assert.equal((await yt.creatorBaselines([], { env: { YOUTUBE_API_KEY: 'k' } })).size, 0);
  const sim = await yt.creatorBaselines(['a1', 'otro'], { env: { YOUTUBE_VIRALES: 'simulado' } });
  assert.equal(sim.get('a1').length, 12);
  assert.equal(sim.get('otro').length, 12);
  await assert.rejects(yt.creatorBaselines(['c1'], { env: {} }), /Falta YOUTUBE_API_KEY/);
});
