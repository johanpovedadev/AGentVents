require('dotenv').config();

const { parseArgs } = require('../services/cliArgs');
const { procesarFila, formatResultado } = require('../services/video/ponerVoz');

/**
 * Voz de Lion para videos ya armados (ADR-040). Uso:
 *   node scripts/ponerVoz.js [--telegram]
 * Busca en data/voz/pendientes y en contenido/voz cada video .mp4 con su guion por frases (.voz.json), le pone la voz
 * de Lion (VIDEO_VOZ=google + GOOGLE_TTS_API_KEY) y lo deja en la bandeja de Jarvis con sus textos. Nada se publica
 * solo: sale con tu ✅ en /publicar. En Oracle corre cada 15 minutos de día (agentvents-poner-voz).
 */
async function main() {
  const a = parseArgs(process.argv.slice(2));
  const r = await procesarFila({ voz: a.voz });
  const texto = formatResultado(r);
  console.log(texto);
  const huboAlgo = !r.mensaje;
  if (a.telegram && huboAlgo) await require('../services/notifier').broadcast(texto);
  if (!r.success) process.exitCode = 1;
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; });
