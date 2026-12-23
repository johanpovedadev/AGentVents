/**
 * La IA que redacta la propuesta de actualización del blog — con IA simulada en pruebas (regla de Johan).
 *
 * En fácil: le damos a la IA la entrada como está hoy y lo que la gente busca en Google para llegar a ella, y nos
 * devuelve la misma entrada mejorada: resumen al inicio, preguntas frecuentes reales, fuentes y datos para que las IA
 * de Google y ChatGPT la citen. No puede inventar datos: lo que no esté en la entrada original queda "por confirmar".
 * Técnico: proveedor compatible con OpenAI (DeepSeek: DEEPSEEK_API_KEY, DEEPSEEK_BASE_URL, DEEPSEEK_MODEL) o, si no
 * hay, Gemini (GEMINI_API_KEY). Solo con ALLOW_REAL_AI=1; sin eso se usa redactorSimulado (no gasta tokens).
 */

const { geminiModel } = require('../aiModel');

const WHATSAPP = '573138777115';

function escapar(t) {
  return String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function mesAnio(hoy) {
  const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const d = new Date(hoy);
  return `${meses[d.getUTCMonth()]} de ${d.getUTCFullYear()}`;
}

function instrucciones({ entrada, consultas, palabras, hoy, codigo }) {
  return [
    'Eres el editor del blog de viajes "Ruta de Viaje Lion" (Colombia). Escribe en español de Colombia (nada de voseo).',
    'Tarea: mejorar la entrada que te paso SIN acortarla y SIN inventar datos. Reglas:',
    '1) No agregues precios, horarios, distancias, rutas, buses ni nombres de lugares que no estén en la entrada original. Si un dato del original podría estar desactualizado, déjalo y márcalo "(por confirmar)". Lista esos datos en porConfirmar.',
    `2) Al inicio: "Actualizado: ${mesAnio(hoy)}" y, después de la introducción, un recuadro "En resumen" de 40 a 60 palabras que responda directo la búsqueda principal con los datos del original.`,
    '3) Una tabla HTML simple con los datos clave (concepto | dato | fuente o "por confirmar").',
    '4) Preguntas frecuentes reales tomadas de las búsquedas que te paso; cada respuesta de 1 a 3 frases que empieza con la respuesta directa.',
    '5) Una sección "Fuentes" al final (si no hay fuentes oficiales en el original, pon "Fuentes por confirmar").',
    '6) Bloque final "Escrito por Johan, creador de Ruta de Viaje Lion y de Leo Financiero". No inventes visitas ni anécdotas.',
    '7) Al final del HTML un <script type="application/ld+json"> con @graph: BlogPosting (headline, dateModified, author Person Johan, publisher "Ruta de Viaje Lion") y FAQPage con las mismas preguntas y respuestas visibles.',
    `8) Al final: "Yo no lograba ahorrar para mis viajes, así que creé Leo — pruébalo 15 días Pro gratis" con enlace a https://t.me/LeoFinancierobot, y "¿Tienes un negocio turístico? Responde a tus clientes por WhatsApp 24/7" con enlace a https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Hola, quiero la demo ${codigo}`)}. Ningún otro número de WhatsApp.`,
    '9) Título de máximo 60 caracteres con la búsqueda principal y el año. Sin comentarios HTML.',
    'Responde SOLO JSON: {"titulo": "...", "html": "...", "cambios": ["..."], "porConfirmar": ["..."]}.',
    `Búsquedas reales de Search Console (90 días): ${JSON.stringify(consultas.slice(0, 15).map((c) => c.clave || c.consulta))}`,
    palabras && palabras.length ? `Volumen mensual en Colombia (Planificador de Google Ads): ${JSON.stringify(palabras.slice(0, 10))}` : '',
    `Título actual: ${entrada.titulo}`,
    `HTML actual:\n${entrada.html}`
  ].filter(Boolean).join('\n');
}

/** IA simulada: arma la propuesta con plantillas sobre el HTML original (sin red, sin tokens). */
async function redactorSimulado({ entrada, consultas = [], hoy = new Date(), codigo = 'DEMO-BLOG-TURISMO' }) {
  const preguntas = consultas.slice(0, 3).map((c) => String(c.clave || c.consulta));
  const faq = preguntas.map((q) => ({ q: `¿${q.replace(/^¿|\?$/g, '')}?`, a: 'Según esta guía, revisa la sección de cómo llegar más arriba (por confirmar).' }));
  const ld = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'BlogPosting', headline: entrada.titulo, dateModified: new Date(hoy).toISOString().slice(0, 10), author: { '@type': 'Person', name: 'Johan' }, publisher: { '@type': 'Organization', name: 'Ruta de Viaje Lion' } },
      { '@type': 'FAQPage', mainEntity: faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }
    ]
  };
  const html = [
    `<p><em>Actualizado: ${mesAnio(hoy)}</em></p>`,
    `<div class="en-resumen"><strong>En resumen:</strong> ${escapar(entrada.titulo)}. Los datos de esta guía están en la tabla y lo que falta verificar dice "por confirmar".</div>`,
    entrada.html,
    faq.length ? `<h2>Preguntas frecuentes</h2>${faq.map((f) => `<h3>${escapar(f.q)}</h3><p>${escapar(f.a)}</p>`).join('')}` : '',
    '<h2>Fuentes</h2><p>Fuentes por confirmar.</p>',
    '<p>Escrito por Johan, creador de Ruta de Viaje Lion y de Leo Financiero.</p>',
    '<p>Yo no lograba ahorrar para mis viajes, así que creé Leo — <a href="https://t.me/LeoFinancierobot">pruébalo 15 días Pro gratis</a>.</p>',
    `<p>¿Tienes un negocio turístico? <a href="https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Hola, quiero la demo ${codigo}`)}">Responde a tus clientes por WhatsApp 24/7</a>.</p>`,
    `<script type="application/ld+json">${JSON.stringify(ld)}</script>`
  ].filter(Boolean).join('\n');
  return { titulo: entrada.titulo, html, cambios: ['Resumen al inicio', 'Preguntas frecuentes', 'Fuentes', 'Datos estructurados', 'Bloques de Leo y demo'], porConfirmar: [], fuente: 'simulada' };
}

function deepseekRedactor({ env = process.env, fetchImpl = globalThis.fetch } = {}) {
  return async function redactar(datos) {
    const base = String(env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '');
    const res = await fetchImpl(`${base}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: env.DEEPSEEK_MODEL || 'deepseek-chat',
        temperature: 0.3,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content: instrucciones(datos) }]
      })
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`la IA respondió HTTP ${res.status}`);
    const texto = body.choices && body.choices[0] && body.choices[0].message && body.choices[0].message.content;
    return { ...JSON.parse(texto || '{}'), fuente: 'deepseek' };
  };
}

function geminiRedactor({ env = process.env, Gemini } = {}) {
  return async function redactar(datos) {
    const { GoogleGenerativeAI } = Gemini ? { GoogleGenerativeAI: Gemini } : require('@google/generative-ai');
    const model = new GoogleGenerativeAI(env.GEMINI_API_KEY).getGenerativeModel({ model: geminiModel(env), generationConfig: { responseMimeType: 'application/json' } });
    const r = await model.generateContent(instrucciones(datos));
    return { ...JSON.parse(r.response.text()), fuente: 'gemini' };
  };
}

function redactorPorDefecto(env = process.env) {
  if (env.ALLOW_REAL_AI !== '1') return redactorSimulado;
  if (env.DEEPSEEK_API_KEY) return deepseekRedactor({ env });
  if (env.GEMINI_API_KEY) return geminiRedactor({ env });
  return redactorSimulado;
}

module.exports = { redactorPorDefecto, redactorSimulado, deepseekRedactor, geminiRedactor, instrucciones, mesAnio, WHATSAPP };
