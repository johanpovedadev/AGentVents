const fs = require('node:fs');
const path = require('node:path');

const googleAuth = require('./googleAuth');
const { crearSearchConsole } = require('./searchConsole');
const { crearAdsense } = require('./adsense');
const { crearBlogger, ETIQUETA_PROPUESTA } = require('./blogger');
const { crearPlanificador } = require('./keywordPlanner');
const blogReport = require('./blogReport');
const { redactorPorDefecto, WHATSAPP } = require('./blogIA');

/**
 * Reporte (jueves) y agente (viernes) del blog en el servidor de Oracle — ADR-019.
 *
 * En fácil: el jueves se arma el reporte con los números de Google; el viernes el agente toma la primera
 * recomendación, le pide a la IA la versión mejorada y la deja como BORRADOR en Blogger. Nada se publica solo:
 * publicar es scripts/blogPublicar.js, que se corre cuando Johan dice "sí".
 * Técnico: todo se puede inyectar (sesión de Google, IA, fecha y carpeta) para probar sin red ni tokens.
 */

function servicios({ env = process.env, fetchImpl = globalThis.fetch, sesion = null } = {}) {
  const s = sesion || googleAuth.crearSesionGoogle({ env, fetchImpl });
  return {
    sesion: s,
    sc: crearSearchConsole({ sesion: s, sitio: env.BLOG_SITE_URL || undefined }),
    adsense: crearAdsense({ sesion: s }),
    blogger: crearBlogger({ sesion: s, blogId: env.BLOG_ID || undefined }),
    planificador: crearPlanificador({ sesion: s, env })
  };
}

async function correrReporte({ env = process.env, hoy = new Date(), dir = blogReport.carpetaBlog(), apis = null, fetchImpl } = {}) {
  if (!apis && googleAuth.mode(env) === 'apagado') return { ok: false, motivo: googleAuth.motivoApagado(env) };
  const a = apis || servicios({ env, fetchImpl });
  const [sc, entradas] = await Promise.all([a.sc.resumen(hoy), a.blogger.listarEntradas()]);
  let adsense = null;
  let adsenseError = null;
  try { adsense = await a.adsense.resumen(); } catch (e) { adsenseError = e.message; }
  const reporte = blogReport.armarReporte({ sc, adsense, adsenseError, entradas, hoy, env });
  const archivo = blogReport.guardarReporte(reporte, { dir });
  return { ok: true, reporte, archivo, texto: blogReport.formatReporte(reporte) };
}

function textoPlano(html) {
  return String(html || '').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function precios(html) {
  return new Set((textoPlano(html).match(/\$\s?\d[\d.,]*/g) || []).map((p) => p.replace(/\s/g, '')));
}

/** Revisa la propuesta de la IA antes de guardarla. Devuelve la lista de problemas (vacía = sirve). */
function validarPropuesta(p, original) {
  const problemas = [];
  if (!p || typeof p.html !== 'string' || !p.html.trim()) return ['la IA no devolvió HTML'];
  const titulo = String(p.titulo || '').trim();
  if (!titulo) problemas.push('sin título');
  if (titulo.length > 70) problemas.push('título de más de 70 caracteres');
  if (textoPlano(p.html).length < textoPlano(original.html).length * 0.8) problemas.push('quedó más corta que la original');
  if (!/en resumen/i.test(p.html)) problemas.push('falta el recuadro "En resumen"');
  if (/<!--/.test(p.html)) problemas.push('trae comentarios HTML');
  const numeros = (p.html.match(/wa\.me\/(\d+)/g) || []).map((m) => m.replace('wa.me/', ''));
  if (numeros.some((n) => n !== WHATSAPP)) problemas.push(`trae un WhatsApp distinto al ${WHATSAPP}`);
  const nuevos = [...precios(p.html)].filter((x) => !precios(original.html).has(x));
  if (nuevos.length) problemas.push(`trae precios que no estaban en la original (${nuevos.slice(0, 3).join(', ')})`);
  const ld = p.html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i);
  if (!ld) problemas.push('faltan los datos estructurados');
  else {
    try { JSON.parse(ld[1]); } catch (_) { problemas.push('los datos estructurados no son JSON válido'); }
  }
  return problemas;
}

function codigoDemo(entrada) {
  const palabra = normalizarPalabra(entrada.titulo).split(' ').find((w) => w.length > 4) || 'TURISMO';
  return `DEMO-BLOG-${palabra.toUpperCase().slice(0, 12)}`;
}

function normalizarPalabra(t) {
  return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z ]/g, ' ').toLowerCase().replace(/\b(como|llegar|desde|bogota|guia|para|2026|2027)\b/g, ' ').replace(/\s+/g, ' ').trim();
}

function registroBorradores(dir) {
  const archivo = path.join(dir, 'borradores.json');
  const leer = () => { try { return JSON.parse(fs.readFileSync(archivo, 'utf8')); } catch (_) { return []; } };
  return {
    leer,
    agregar(item) {
      fs.mkdirSync(dir, { recursive: true });
      const lista = leer();
      lista.push(item);
      fs.writeFileSync(archivo, JSON.stringify(lista, null, 2));
    },
    quitar(borradorId) {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(archivo, JSON.stringify(leer().filter((b) => b.borradorId !== borradorId), null, 2));
    }
  };
}

/**
 * Agente del viernes: toma la primera recomendación del último reporte que no tenga ya un borrador pendiente,
 * pide la propuesta a la IA, la valida y la deja como borrador en Blogger.
 */
async function correrAgente({ env = process.env, hoy = new Date(), dir = blogReport.carpetaBlog(), apis = null, redactar = null, fetchImpl } = {}) {
  if (!apis && googleAuth.mode(env) === 'apagado') return { ok: false, motivo: googleAuth.motivoApagado(env) };
  const a = apis || servicios({ env, fetchImpl });
  let reporte = blogReport.ultimoReporte({ dir });
  const edadDias = reporte ? (hoy.getTime() - new Date(reporte.fecha).getTime()) / 86_400_000 : Infinity;
  if (!reporte || edadDias > 8) reporte = (await correrReporte({ env, hoy, dir, apis: a })).reporte;

  const pendientes = new Set(registroBorradores(dir).leer().map((b) => b.entradaId));
  const elegida = (reporte.oportunidades || []).find((p) => p.entradaId && !pendientes.has(p.entradaId));
  if (!elegida) return { ok: false, motivo: 'No hay una entrada para actualizar esta semana (todas tienen borrador pendiente o se actualizaron hace poco).' };

  const entrada = await a.blogger.obtener(elegida.entradaId);
  const consultas = await a.sc.consultasDePagina(elegida.url, hoy);
  let palabras = [];
  try {
    const r = await a.planificador.ideas(consultas.slice(0, 10).map((c) => c.clave));
    palabras = r.ideas || [];
  } catch (_) { palabras = []; }

  const codigo = codigoDemo(entrada);
  const ia = redactar || redactorPorDefecto(env);
  const propuesta = await ia({ entrada, consultas, palabras, hoy, codigo });
  const problemas = validarPropuesta(propuesta, entrada);
  if (problemas.length) return { ok: false, motivo: `La propuesta de "${entrada.titulo}" no pasó la revisión: ${problemas.join('; ')}. No se guardó nada.`, elegida };

  const etiquetas = [...new Set([...(entrada.etiquetas || []), ETIQUETA_PROPUESTA])];
  const borrador = await a.blogger.crearBorrador({ titulo: String(propuesta.titulo).trim(), html: propuesta.html, etiquetas });
  registroBorradores(dir).agregar({ borradorId: borrador.id, entradaId: entrada.id, url: entrada.url, titulo: propuesta.titulo, fecha: new Date(hoy).toISOString().slice(0, 10), codigo });
  return { ok: true, entrada, propuesta, borrador, codigo, elegida, palabras };
}

function formatAgente(r) {
  if (!r.ok) return `📝 Agente del blog: ${r.motivo}`;
  const lineas = [
    `📝 Dejé un borrador en Blogger para actualizar "${r.entrada.titulo}".`,
    `Por qué: ${r.elegida.impresiones} impresiones en 28 días y CTR ${(r.elegida.ctr * 100).toFixed(1).replace('.', ',')}%.`,
    `Nuevo título: ${r.propuesta.titulo}`,
    `Cambios: ${(r.propuesta.cambios || []).slice(0, 5).join('; ') || 'sin detalle'}`
  ];
  if ((r.propuesta.porConfirmar || []).length) lineas.push(`Por confirmar: ${r.propuesta.porConfirmar.slice(0, 5).join('; ')}`);
  lineas.push(`Código de la demo: ${r.codigo}`, `Revísalo aquí: ${r.borrador.editor}`, 'No está publicado. Si te gusta, dime "sí, publícalo" y se copia sobre la entrada original.');
  return lineas.join('\n');
}

async function publicarBorrador({ borradorId, env = process.env, dir = blogReport.carpetaBlog(), apis = null, fetchImpl } = {}) {
  if (!apis && googleAuth.mode(env) === 'apagado') return { ok: false, motivo: googleAuth.motivoApagado(env) };
  const a = apis || servicios({ env, fetchImpl });
  const reg = registroBorradores(dir);
  const item = reg.leer().find((b) => b.borradorId === borradorId);
  const r = await a.blogger.publicar({ borradorId, entradaId: item ? item.entradaId : null });
  reg.quitar(borradorId);
  return { ok: true, url: r.url };
}

module.exports = { servicios, correrReporte, correrAgente, publicarBorrador, validarPropuesta, formatAgente, codigoDemo, textoPlano, registroBorradores };
