require('dotenv').config();

const { parseArgs } = require('../services/cliArgs');
const { procesarFila, formatResultado } = require('../services/video/ponerVoz');

/**
 * Voz de Lion para videos ya armados (ADR-040). Uso:
 *   node scripts/ponerVoz.js [--telegram] [--rehacer nombre|a,b|todos]
 * --rehacer vuelve a ponerle la voz a un video que ya la tenía. Los que perdieron su música antes del ADR-044 se
 * repiten solos, una vez.
 * Busca en data/voz/pendientes y en contenido/voz cada video .mp4 con su guion por frases (.voz.json), le pone la voz
 * de Lion (VIDEO_VOZ=google + GOOGLE_TTS_API_KEY), te manda el archivo por Jarvis (--telegram) y lo deja en la bandeja con sus textos. Nada se publica
 * solo: sale con tu ✅ en /publicar. En Oracle corre cada 15 minutos de día (agentvents-poner-voz).
 */
async function main() {
  const a = parseArgs(process.argv.slice(2));
  if (a.rehacer === true) throw new Error('Di cuál video repetir: --rehacer nombre, --rehacer a,b o --rehacer todos.');
  // Con --telegram, Jarvis te manda cada video con voz en un mensaje y su descripción con hashtags en otro, para que
  // los subas tú. Los avisos van en el resumen de abajo, nunca en esos dos.
  const tg = a.telegram ? require('../services/telegramNotifier') : null;
  const r = await procesarFila({ voz: a.voz, rehacer: a.rehacer }, tg ? { enviarVideo: tg.sendVideo, enviarTexto: tg.postToTelegram } : {});
  const texto = formatResultado(r);
  console.log(texto);
  const huboAlgo = !r.mensaje;
  if (a.telegram && huboAlgo) await require('../services/notifier').broadcast(texto);
  if (!r.success) process.exitCode = 1;
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; });
