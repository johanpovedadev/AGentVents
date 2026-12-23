require('dotenv').config();

const { parseArgs, list } = require('../services/cliArgs');
const { produceVideo, formatResult } = require('../services/video/producer');

/**
 * Productor de video. Uso:
 *   node scripts/armarVideo.js --tenant 1 --carpeta "D:/Viajes" --titular "¿Cuántas citas pierdes?" \
 *     --texto "Si contestas tarde el WhatsApp..." [--voz simulada|grabada|clonada|google] [--audio nota.m4a] \
 *     [--salida data/videos] [--tomas 8] [--segundos-toma 3] [--evitar ruta1,ruta2] [--sin-base] [--telegram]
 *     [--formato auto|personaje|avatar|viajes] [--avatar video_avatar.mp4] [--dia-avatar lunes] [--personaje leon]
 *
 * Formato (decisión de Johan, 18 dic 2026): "auto" saca el video con su avatar el día del avatar (lunes por
 * defecto) y con el león los demás días. El avatar es un video suyo ya con su voz (grabado o de un servicio).
 *
 * Deja el .mp4 en la carpeta de salida y una fila en social.video_job en "esperando_aprobacion".
 * No publica nada. --sin-base arma el video sin escribir en la base (para probar en el PC).
 */
async function main() {
  const a = parseArgs(process.argv.slice(2));
  const result = await produceVideo({
    tenantId: a.tenant || process.env.SOCIAL_TENANT_ID,
    carpeta: a.carpeta || process.env.VIDEO_ARCHIVO_DIR || 'data/archivo/viajes',
    texto: a.texto === true ? '' : a.texto,
    titular: a.titular === true ? '' : a.titular,
    voz: a.voz || process.env.VIDEO_VOZ || 'simulada',
    audio: a.audio,
    salidaDir: a.salida || process.env.VIDEO_SALIDA_DIR,
    tomas: Number(a.tomas || 8),
    segundosToma: a['segundos-toma'] || process.env.VIDEO_SEGUNDOS_TOMA,
    evitar: list(a.evitar),
    semilla: a.semilla,
    formato: a.formato || 'auto',
    avatar: a.avatar || process.env.VIDEO_AVATAR,
    diaAvatar: a['dia-avatar'] || process.env.VIDEO_DIA_AVATAR,
    personaje: a.personaje
  }, a['sin-base'] ? {} : { db: require('../services/social/db') });
  const text = formatResult(result);
  console.log(text);
  if (a.telegram) await require('../services/notifier').broadcast(text);
  if (!result.success) process.exitCode = 1;
}

main()
  .catch((error) => { console.error(`Error armando el video: ${error.message}`); process.exitCode = 1; })
  .finally(() => require('../services/social/db').close());
