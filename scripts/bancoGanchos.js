require('dotenv').config();

const { parseArgs, list } = require('../services/cliArgs');
const { findVirals } = require('../services/social/viralFinder');
const ganchos = require('../services/social/ganchos');

/**
 * Banco de ganchos (ADR-016). Mide los videos de tu competencia y de cuentas grandes contra lo normal de cada
 * creador, guarda el gancho de cada uno y te dice qué tipo de gancho está ganando. Uso:
 *   node scripts/bancoGanchos.js --tenant 1 \
 *     --grandes melisaescobarta,vilmanunez \          (Instagram, cuentas grandes; o VIRALES_CUENTAS_GRANDES)
 *     --competencia cuenta1,cuenta2 \                 (Instagram, competencia; o VIRALES_IG_CUENTAS)
 *     --buscar "agendar citas whatsapp,automatizar whatsapp con ia" \  (YouTube Shorts, competencia)
 *     [--top 5] [--telegram]
 * Todo es gratis (Business Discovery de Instagram y YouTube Data API). Con IG_VIRALES=simulado y
 * YOUTUBE_VIRALES=simulado prueba con datos inventados que no se guardan.
 */
async function main(argv = process.argv.slice(2), deps = {}) {
  const buscar = deps.findVirals || findVirals;
  const a = parseArgs(argv);
  const tenantId = a.tenant || process.env.SOCIAL_TENANT_ID;
  const grandes = list(a.grandes || process.env.VIRALES_CUENTAS_GRANDES);
  const competencia = list(a.competencia || process.env.VIRALES_IG_CUENTAS);
  const terminos = list(a.buscar || process.env.VIRALES_BUSCAR);
  const corridas = [];
  if (grandes.length) corridas.push({ fuente: 'instagram', cuentas: grandes, segmento: 'cuenta_grande' });
  if (competencia.length) corridas.push({ fuente: 'instagram', cuentas: competencia, segmento: 'competencia' });
  if (terminos.length) corridas.push({ fuente: 'youtube', terms: terminos, segmento: 'competencia' });
  if (corridas.length === 0) return { ok: false, texto: '🪝 Banco de ganchos: dame --grandes, --competencia o --buscar.' };

  const todos = [];
  const avisos = [];
  let simulado = false;
  for (const c of corridas) {
    const r = await buscar({ tenantId, top: Number(a.top) || 5, perTerm: 25, grandes, ...c });
    if (!r.success) {
      if (/licencia/i.test(r.error || '')) return { ok: false, texto: `🪝 Banco de ganchos: ${r.error}` };
      avisos.push(`${c.fuente} (${c.segmento === 'cuenta_grande' ? 'cuentas grandes' : 'competencia'}): ${r.error}`);
      continue;
    }
    simulado = simulado || r.data.simulado;
    todos.push(...(r.data.ganchos || []));
    for (const av of r.data.avisos || []) avisos.push(av);
  }
  return { ok: true, avisos, texto: ganchos.formatBanco({ ganchos: todos, simulado, avisos }) };
}

if (require.main === module) {
  main()
    .then(async (r) => {
      console.log(r.texto);
      if (parseArgs(process.argv.slice(2)).telegram) await require('../services/notifier').broadcast(r.texto);
      if (!r.ok) process.exitCode = 1;
    })
    .catch((error) => { console.error(`Error en el banco de ganchos: ${error.message}`); process.exitCode = 1; })
    .finally(() => require('../services/social/db').close());
}

module.exports = { main };
