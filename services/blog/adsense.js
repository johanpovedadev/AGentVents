/**
 * AdSense del blog (solo lectura) — AdSense Management API v2.
 *
 * En fácil: le pregunta a AdSense cuánto ganó el blog y cuántas páginas se vieron en 7 y en 28 días.
 * Técnico: GET /v2/accounts y GET /v2/{cuenta}/reports:generate con dateRange LAST_7_DAYS / LAST_28_DAYS.
 * Si AdSense falla, el reporte sigue sin esa parte y lo dice.
 */

const BASE = 'https://adsense.googleapis.com/v2';
const METRICAS = ['ESTIMATED_EARNINGS', 'PAGE_VIEWS'];

function leerTotales(data) {
  const headers = (data.headers || []).map((h) => h.name);
  const cells = (data.totals && data.totals.cells) || [];
  const valor = (nombre) => {
    const i = headers.indexOf(nombre);
    if (i < 0 || !cells[i] || cells[i].value === undefined) return null;
    const n = Number(cells[i].value);
    return Number.isFinite(n) ? n : null;
  };
  return { ganancias: valor('ESTIMATED_EARNINGS'), vistas: valor('PAGE_VIEWS'), moneda: (data.headers || []).find((h) => h.currencyCode)?.currencyCode || null };
}

function crearAdsense({ sesion }) {
  async function cuenta() {
    const data = await sesion.pedir(`${BASE}/accounts`);
    const c = (data.accounts || [])[0];
    if (!c) throw new Error('la cuenta de Google no tiene AdSense');
    return c.name;
  }

  async function reporte(nombre, rango) {
    const q = new URLSearchParams({ dateRange: rango });
    for (const m of METRICAS) q.append('metrics', m);
    return leerTotales(await sesion.pedir(`${BASE}/${nombre}/reports:generate?${q.toString()}`));
  }

  async function resumen() {
    const nombre = await cuenta();
    const [dias7, dias28] = await Promise.all([reporte(nombre, 'LAST_7_DAYS'), reporte(nombre, 'LAST_28_DAYS')]);
    return { dias7, dias28 };
  }

  return { resumen };
}

module.exports = { crearAdsense, leerTotales };
