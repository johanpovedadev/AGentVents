const test = require('node:test');
const assert = require('node:assert');
const { subirBorradores, formatSubida, redesDeSubida, REDES_PRIVADAS } = require('../../services/oficina/subida');

const resultado = (video = {}) => ({
  success: true,
  data: {
    guion: { titular: '¿Cuántas citas pierdes?', texto: 'guion', descripcion: 'Lion te cuenta.\nEscribe GUÍA' },
    video: { archivo: '/srv/v.mp4', voz: 'google', jobId: 7, ...video },
    enBandeja: 'v.mp4'
  }
});

function falsos({ tiktokModo = 'simulado', youtubeModo = 'simulado', tiktok, youtube } = {}) {
  const llamadas = { tiktok: [], youtube: [], registrar: [], marcar: [] };
  return {
    llamadas,
    deps: {
      env: {},
      tiktok: {
        mode: () => tiktokModo,
        disabledReason: () => 'TikTok no está conectado',
        subirBorrador: tiktok || (async (p) => { llamadas.tiktok.push(p); return { success: true, data: { id: 'pub-1', publishId: 'pub-1' } }; })
      },
      youtube: {
        mode: () => youtubeModo,
        disabledReason: () => 'YouTube no está conectado para subir',
        subirShort: youtube || (async (p) => { llamadas.youtube.push(p); return { success: true, data: { id: 'yt-1', privacidad: p.privacidad } }; })
      },
      registrarBorradores: async (x) => { llamadas.registrar.push(x); },
      marcarRedHecha: (n, r, id) => { llamadas.marcar.push([n, r, id]); }
    }
  };
}

test('redes de subida: por defecto TikTok y YouTube; Instagram y Facebook nunca, porque saldrían en público', () => {
  assert.deepEqual(REDES_PRIVADAS, ['tiktok', 'youtube']);
  assert.deepEqual(redesDeSubida({}).redes, ['tiktok', 'youtube']);
  assert.deepEqual(redesDeSubida({ OFICINA_SUBIR: 'no' }).redes, []);
  assert.deepEqual(redesDeSubida({ OFICINA_SUBIR: '  ' }).redes, ['tiktok', 'youtube'], 'vacío en el .env = las dos');
  const r = redesDeSubida({ OFICINA_SUBIR: 'TikTok, instagram,facebook,tiktok' });
  assert.deepEqual(r.redes, ['tiktok']);
  assert.equal(r.avisos.length, 2);
  assert.match(r.avisos[0], /instagram no se sube sola: ahí saldría en público/);
});

test('subir: borrador en TikTok y Short PRIVADO en YouTube, anotado en la bandeja y para el analista', async () => {
  const f = falsos();
  f.deps.env = { YOUTUBE_PRIVACIDAD: 'public', VIDEO_HASHTAGS: 'citas,negocios' };
  const r = await subirBorradores(resultado(), f.deps);
  assert.equal(r.success, true);
  assert.deepEqual(f.llamadas.tiktok, [{ archivo: '/srv/v.mp4' }]);
  assert.equal(f.llamadas.youtube[0].privacidad, 'private', 'privado aunque el .env diga public');
  assert.match(f.llamadas.youtube[0].texto, /Escribe GUÍA\n\n#citas #negocios$/);
  assert.deepEqual(f.llamadas.marcar, [['v.mp4', 'tiktok', 'pub-1'], ['v.mp4', 'youtube', 'yt-1']]);
  assert.deepEqual(f.llamadas.registrar, [{ jobId: 7, tiktokPublishId: 'pub-1', youtubeVideoId: 'yt-1' }]);
  assert.equal(formatSubida(r), '📤 Quedó como borrador en tu TikTok.\n📤 Quedó como Short privado en YouTube.');
});

test('subir: red sin conectar o que falla se cuenta y no frena la otra', async () => {
  const f = falsos({ youtubeModo: 'apagado', tiktok: async () => { throw new Error('TikTok respondió 500'); } });
  const r = await subirBorradores(resultado(), f.deps);
  assert.equal(r.success, false);
  assert.equal(f.llamadas.youtube.length, 0);
  assert.equal(f.llamadas.registrar.length, 0, 'sin ninguna subida no se anota nada');
  const t = formatSubida(r);
  assert.match(t, /⚠️ No subió a tiktok: TikTok respondió 500/);
  assert.match(t, /⚠️ No subió a youtube: YouTube no está conectado para subir/);
});

test('subir: sin voz no sube; apagada no hace nada; sin archivo avisa', async () => {
  const f = falsos();
  const sinVoz = await subirBorradores(resultado({ voz: 'simulada' }), f.deps);
  assert.equal(f.llamadas.tiktok.length, 0);
  assert.match(formatSubida(sinVoz), /No lo subí porque salió sin voz/);
  f.deps.env = { OFICINA_SUBIR: 'no' };
  const apagada = await subirBorradores(resultado(), f.deps);
  assert.deepEqual(apagada.data.subidas, []);
  assert.equal(formatSubida(apagada), '');
  f.deps.env = {};
  const sinArchivo = await subirBorradores({ success: true, data: { video: {} } }, f.deps);
  assert.equal(sinArchivo.success, false);
  assert.match(formatSubida(sinArchivo), /No hay video para subir/);
  assert.equal(formatSubida(null), '');
});

test('subir: si anotar falla, el video igual quedó subido y lo dice', async () => {
  const f = falsos({ youtubeModo: 'apagado' });
  f.deps.env = { OFICINA_SUBIR: 'tiktok' };
  f.deps.registrarBorradores = async () => { throw new Error('base caída'); };
  f.deps.marcarRedHecha = () => { throw new Error('disco lleno'); };
  const r = await subirBorradores(resultado(), f.deps);
  assert.equal(r.success, true);
  assert.match(formatSubida(r), /no lo anoté en la bandeja: disco lleno/);
  assert.match(formatSubida(r), /no lo anoté para el analista: base caída/);
});

test('subir con los publicadores de verdad en modo simulado: no llama a internet', async () => {
  const env = { TIKTOK_PUBLICAR: 'simulado', YOUTUBE_PUBLICAR: 'simulado' };
  const registros = [];
  const r = await subirBorradores(resultado(), { env, registrarBorradores: async (x) => registros.push(x), marcarRedHecha: () => {} });
  assert.equal(r.success, true);
  assert.equal(formatSubida(r), '📤 Quedó como borrador en tu TikTok (simulado).\n📤 Quedó como Short privado en YouTube (simulado).');
  assert.deepEqual(registros, [{ jobId: 7, tiktokPublishId: 'simulado-tiktok', youtubeVideoId: 'simulado-youtube' }]);
});
