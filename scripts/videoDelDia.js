require('dotenv').config();

const { parseArgs, list } = require('../services/cliArgs');
const { videoDelDia, formatVideoDelDia } = require('../services/video/videoDelDia');

/**
 * Video del día (virales → guion → video). Uso:
 *   node scripts/videoDelDia.js --tenant 1 --carpeta "D:/Viajes" --buscar "agendar citas" --hashtag pilates \
 *     [--formato auto] [--avatar mi_avatar.mp4] [--voz google | --voz grabada --audio voz.m4a] [--sin-base] [--sin-bandeja] [--telegram]
 *
 * Variables por defecto: SOCIAL_TENANT_ID, VIDEO_ARCHIVO_DIR, VIDEO_BUSQUEDAS, VIDEO_HASHTAGS, VIDEO_AVATAR.
 * No publica: deja el video en la bandeja de Jarvis (/publicar) y avisa por Telegram para tu ✅.
 */
async function main() {
  const a = parseArgs(process.argv.slice(2));
  const result = await videoDelDia({
    tenantId: a.tenant || process.env.SOCIAL_TENANT_ID,
    carpeta: a.carpeta || process.env.VIDEO_ARCHIVO_DIR || 'data/archivo/viajes',
    terms: list(a.buscar || process.env.VIDEO_BUSQUEDAS),
    hashtags: list(a.hashtag || process.env.VIDEO_HASHTAGS),
    formato: a.formato || 'auto',
    avatar: a.avatar || process.env.VIDEO_AVATAR,
    diaAvatar: a['dia-avatar'] || process.env.VIDEO_DIA_AVATAR,
    voz: a.voz || process.env.VIDEO_VOZ || 'simulada',
    audio: a.audio,
    salidaDir: a.salida || process.env.VIDEO_SALIDA_DIR,
    bandeja: !a['sin-bandeja'],
    segundosToma: a['segundos-toma'] || process.env.VIDEO_SEGUNDOS_TOMA
  }, { videoDeps: a['sin-base'] ? {} : { db: require('../services/social/db') } });
  const text = formatVideoDelDia(result);
  console.log(text);
  if (a.telegram) await require('../services/notifier').broadcast(text);
  if (!result.success) process.exitCode = 1;
}

main()
  .catch((error) => { console.error(`Error en el video del día: ${error.message}`); process.exitCode = 1; })
  .finally(() => require('../services/social/db').close());
