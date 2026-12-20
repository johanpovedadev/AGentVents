/**
 * Planificador de palabras clave de Google Ads por API — preparado, APAGADO hasta tener el permiso de desarrollador.
 *
 * En fácil: es el mismo Planificador que usabas en ads.google.com para saber cuánta gente busca una frase en Colombia,
 * pero preguntado por el servidor. Google pide un "token de desarrollador" para dejar entrar a programas; mientras no
 * lo tengas, esto no hace nada y el reporte usa solo Search Console.
 * Técnico: Google Ads API, KeywordPlanIdeaService.GenerateKeywordIdeas
 *   POST https://googleads.googleapis.com/{versión}/customers/{id}:generateKeywordIdeas
 *   Encabezados: Authorization (el mismo OAuth del blog, permiso adwords), developer-token y, si la cuenta cuelga de
 *   una cuenta administradora, login-customer-id. Idioma español (languageConstants/1003), país Colombia
 *   (geoTargetConstants/2170). Variables: GOOGLE_ADS_DEVELOPER_TOKEN, GOOGLE_ADS_CUSTOMER_ID,
 *   GOOGLE_ADS_LOGIN_CUSTOMER_ID (opcional) y GOOGLE_ADS_API_VERSION (por defecto v21; Google cambia de versión
 *   varias veces al año, se ajusta aquí sin tocar código).
 *   Consultar ideas no crea campañas ni gasta plata.
 */

const IDIOMA_ES = 'languageConstants/1003';
const COLOMBIA = 'geoTargetConstants/2170';

function soloDigitos(v) {
  return String(v || '').replace(/\D/g, '');
}

function configAds(env = process.env) {
  return {
    developerToken: String(env.GOOGLE_ADS_DEVELOPER_TOKEN || '').trim(),
    customerId: soloDigitos(env.GOOGLE_ADS_CUSTOMER_ID),
    loginCustomerId: soloDigitos(env.GOOGLE_ADS_LOGIN_CUSTOMER_ID),
    version: String(env.GOOGLE_ADS_API_VERSION || 'v21').trim()
  };
}

function activo(env = process.env) {
  const c = configAds(env);
  return Boolean(c.developerToken && c.customerId);
}

function crearPlanificador({ sesion, env = process.env }) {
  const c = configAds(env);
  async function ideas(semillas, { limite = 20 } = {}) {
    if (!activo(env)) return { activo: false, ideas: [], nota: 'Planificador apagado: falta el token de desarrollador de Google Ads.' };
    const headers = { 'developer-token': c.developerToken };
    if (c.loginCustomerId) headers['login-customer-id'] = c.loginCustomerId;
    const data = await sesion.pedir(`https://googleads.googleapis.com/${c.version}/customers/${c.customerId}:generateKeywordIdeas`, {
      method: 'POST',
      headers,
      body: { language: IDIOMA_ES, geoTargetConstants: [COLOMBIA], includeAdultKeywords: false, keywordSeed: { keywords: semillas.slice(0, 20) } }
    });
    const lista = (data.results || []).map((r) => ({
      texto: r.text,
      promedioMensual: r.keywordIdeaMetrics ? Number(r.keywordIdeaMetrics.avgMonthlySearches) || 0 : null,
      competencia: r.keywordIdeaMetrics ? r.keywordIdeaMetrics.competition || null : null
    })).sort((a, b) => (b.promedioMensual || 0) - (a.promedioMensual || 0));
    return { activo: true, ideas: lista.slice(0, limite) };
  }
  return { ideas };
}

module.exports = { crearPlanificador, configAds, activo };
