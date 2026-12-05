const { todayBogota, nicheRank } = require('./followUpPlan');

/**
 * "¿Cómo nos ha ido con los mensajes?" (Johan, 5 dic 2026). Informe semanal que
 * Jarvis manda los lunes con el diagnóstico de ventas. Todo sale de los campos
 * del CRM, sin IA: el agente no inventa cifras (AGENTS.md, regla 5).
 *
 * - Contactado: el prospecto tiene lastOutreachSentAt (lo marca quien envía).
 *   Se cuenta por negocio y por la fecha del último envío.
 * - Respondió: misma regla que la prueba A/B — avanzó a demo o más, o quedó
 *   HOT/WARM. Si el chat nunca se pasó al CRM, la respuesta no cuenta.
 */
const ANSWERED_STAGES = new Set(['DEMO_AGENDADA', 'DEMO_REALIZADA', 'PROPUESTA_ENVIADA', 'EN_NEGOCIACION', 'CLIENTE_ACTIVO']);
const OPEN_STAGES = new Set(['CONTACTADO', 'DEMO_AGENDADA', 'DEMO_REALIZADA', 'PROPUESTA_ENVIADA', 'EN_NEGOCIACION']);
const NICHES = ['Heladerías', 'Comida rápida y asaderos', 'Panaderías y pastelerías', 'Otra comida', 'Otros'];
const DAY_MS = 86400000;

function daysBetween(fromYmd, toYmd) {
  return Math.round((Date.parse(`${toYmd}T00:00:00Z`) - Date.parse(`${fromYmd}T00:00:00Z`)) / DAY_MS);
}

function sentDay(p) {
  if (!p || !p.lastOutreachSentAt) return null;
  const t = new Date(p.lastOutreachSentAt);
  return Number.isNaN(t.getTime()) ? null : todayBogota(t);
}

function answered(p) {
  return ANSWERED_STAGES.has(p.stage) || p.temperature === 'HOT' || p.temperature === 'WARM';
}

function windowStats(contacted, today, days) {
  const group = contacted.filter((p) => {
    const ago = daysBetween(sentDay(p), today);
    return ago >= 0 && ago < days;
  });
  return {
    sent: group.length,
    answered: group.filter(answered).length,
    demos: group.filter((p) => ANSWERED_STAGES.has(p.stage)).length,
    group
  };
}

/**
 * @param {Array<object>} prospects lista de /prospects
 * @param {string} today YYYY-MM-DD (Bogotá)
 */
function outreachStats(prospects, today) {
  const list = Array.isArray(prospects) ? prospects.filter(Boolean) : [];
  const contacted = list.filter((p) => sentDay(p));
  const week = windowStats(contacted, today, 7);
  const month = windowStats(contacted, today, 28);

  const byNiche = NICHES.map((name) => ({ name, sent: 0, answered: 0 }));
  for (const p of month.group) {
    const n = byNiche[nicheRank(p)];
    n.sent += 1;
    if (answered(p)) n.answered += 1;
  }

  const noWhatsapp = list.filter((p) => p.stage === 'SIN_WHATSAPP').length;
  const late = list
    .filter((p) => OPEN_STAGES.has(p.stage) && p.nextActionDate && p.nextActionDate < today)
    .map((p) => daysBetween(p.nextActionDate, today));

  return {
    week: { sent: week.sent, answered: week.answered, demos: week.demos },
    month: { sent: month.sent, answered: month.answered, demos: month.demos },
    byNiche: byNiche.filter((n) => n.sent > 0),
    noWhatsapp,
    tried: contacted.length + noWhatsapp,
    late: late.length,
    oldestLateDays: late.length ? Math.max(...late) : null,
    clients: list.filter((p) => p.stage === 'CLIENTE_ACTIVO').length
  };
}

const pct = (part, total) => (total ? Math.round((part / total) * 100) : 0);

function windowLine(label, w) {
  if (!w.sent) return `${label}: no salió ningún mensaje.`;
  return `${label}: ${w.sent} negocios contactados · ${w.answered} respondieron (${pct(w.answered, w.sent)} %) · ${w.demos} pasaron a demo o más.`;
}

/** Texto para Telegram. Solo números del CRM y una lectura fija por reglas. */
function formatOutreachReport(s, today) {
  const lines = [`📬 Resultados de los mensajes (al ${today})`, windowLine('Últimos 7 días', s.week), windowLine('Últimos 28 días', s.month)];
  if (s.byNiche.length) {
    lines.push(`Por nicho (28 días): ${s.byNiche.map((n) => `${n.name} ${n.answered}/${n.sent}`).join(' · ')}`);
  }
  if (s.tried) lines.push(`📵 Sin WhatsApp: ${s.noWhatsapp} de ${s.tried} números intentados (${pct(s.noWhatsapp, s.tried)} %).`);
  lines.push(s.late
    ? `⏰ Seguimientos atrasados: ${s.late} (el más viejo, hace ${s.oldestLateDays} días).`
    : '⏰ Seguimientos atrasados: ninguno.');
  lines.push(`🤝 Clientes activos en el CRM: ${s.clients}.`);

  if (!s.week.sent) lines.push('👉 Esta semana no salió nada: el plan se quedó sin enviar.');
  else if (s.month.sent >= 20 && pct(s.month.answered, s.month.sent) < 10) lines.push('👉 Responde menos de 1 de cada 10: toca cambiar el primer mensaje o el nicho, no mandar más.');
  if (s.late >= 5) lines.push('👉 Hay seguimientos represados: primero esos, antes que negocios nuevos.');

  lines.push('ℹ️ "Respondió" sale de la etapa o temperatura del CRM: un chat que no se pasó al CRM no cuenta.');
  return lines.join('\n');
}

/** Arma el informe con Lion Platform y lo deja listo para Telegram. */
async function generateOutreachReport(client, { today = todayBogota() } = {}) {
  const result = await client.listProspects();
  if (!result || !result.success) return { success: false, error: (result && result.error) || 'sin detalle' };
  const stats = outreachStats(result.data, today);
  return { success: true, data: formatOutreachReport(stats, today), stats };
}

module.exports = { outreachStats, formatOutreachReport, generateOutreachReport, answered, daysBetween };
