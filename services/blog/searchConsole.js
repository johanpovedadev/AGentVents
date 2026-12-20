/**
 * Search Console del blog (solo lectura) — API Search Analytics.
 *
 * En fácil: le pregunta a Google cuántas veces salió el blog en las búsquedas (impresiones), cuántos le dieron clic,
 * en qué puesto salió y con qué palabras. Compara los últimos 28 días contra los 28 de antes.
 * Técnico: POST https://searchconsole.googleapis.com/webmasters/v3/sites/{sitio}/searchAnalytics/query.
 * Google tarda unos 3 días en tener los datos completos, por eso el periodo termina hace 3 días.
 */

const BASE = 'https://searchconsole.googleapis.com/webmasters/v3/sites';
const SITIO = 'https://rutadeviajelion.blogspot.com/';
const DIA = 24 * 60 * 60 * 1000;

function isoDia(fecha) {
  return new Date(fecha).toISOString().slice(0, 10);
}

/** Periodo actual (28 días que terminan hace 3) y el anterior, del mismo tamaño. */
function periodos(hoy = new Date(), dias = 28, retraso = 3) {
  const fin = new Date(new Date(isoDia(hoy)).getTime() - retraso * DIA);
  const ini = new Date(fin.getTime() - (dias - 1) * DIA);
  const finAntes = new Date(ini.getTime() - DIA);
  const iniAntes = new Date(finAntes.getTime() - (dias - 1) * DIA);
  return {
    actual: { inicio: isoDia(ini), fin: isoDia(fin) },
    anterior: { inicio: isoDia(iniAntes), fin: isoDia(finAntes) }
  };
}

function fila(r) {
  return {
    clave: (r.keys && r.keys[0]) || null,
    clics: Number(r.clicks) || 0,
    impresiones: Number(r.impressions) || 0,
    ctr: Number(r.ctr) || 0,
    posicion: Number(r.position) || 0
  };
}

function crearSearchConsole({ sesion, sitio = process.env.BLOG_SITE_URL || SITIO }) {
  const url = `${BASE}/${encodeURIComponent(sitio)}/searchAnalytics/query`;

  async function consultar({ inicio, fin, dimension, filtroPagina, limite = 250 }) {
    const body = { startDate: inicio, endDate: fin, rowLimit: limite, dataState: 'final' };
    if (dimension) body.dimensions = [dimension];
    if (filtroPagina) body.dimensionFilterGroups = [{ filters: [{ dimension: 'page', operator: 'equals', expression: filtroPagina }] }];
    const data = await sesion.pedir(url, { method: 'POST', body });
    return (data.rows || []).map(fila);
  }

  async function totales(p) {
    const [r] = await consultar({ ...p, limite: 1 });
    return r || { clave: null, clics: 0, impresiones: 0, ctr: 0, posicion: 0 };
  }

  /** Todo lo que necesita el reporte: totales, páginas y consultas de los dos periodos. */
  async function resumen(hoy = new Date()) {
    const p = periodos(hoy);
    const [tA, tB, pagA, pagB, conA, conB] = await Promise.all([
      totales(p.actual), totales(p.anterior),
      consultar({ ...p.actual, dimension: 'page' }), consultar({ ...p.anterior, dimension: 'page' }),
      consultar({ ...p.actual, dimension: 'query' }), consultar({ ...p.anterior, dimension: 'query' })
    ]);
    return { periodos: p, totales: { actual: tA, anterior: tB }, paginas: { actual: pagA, anterior: pagB }, consultas: { actual: conA, anterior: conB } };
  }

  /** Las búsquedas reales que traen gente a una página (para las preguntas frecuentes del borrador). */
  async function consultasDePagina(pagina, hoy = new Date(), limite = 25) {
    const p = periodos(hoy, 90);
    return consultar({ ...p.actual, dimension: 'query', filtroPagina: pagina, limite });
  }

  return { consultar, resumen, consultasDePagina };
}

module.exports = { crearSearchConsole, periodos, SITIO };
