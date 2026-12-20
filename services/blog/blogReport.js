const fs = require('node:fs');
const path = require('node:path');

/**
 * Reporte semanal del blog (jueves) en el servidor — reemplaza la tarea de Cowork que leía Search Console y AdSense
 * en el Chrome de Johan (ADR-019).
 *
 * En fácil: junta los números de Google, dice qué entradas van ganando, cuáles tienen mucha gente que las ve en Google
 * pero poco clic (oportunidades) y cuáles no funcionan, y recomienda las 2 que vale la pena actualizar.
 * Regla de Johan (20 dic 2026, con los datos del reporte): lo que más rinde actualizar son las guías de "cómo llegar";
 * por eso esas pesan el doble al escoger (BLOG_PRIORIDAD, por defecto "como llegar"; vacío = sin preferencia).
 * Técnico: funciones puras sobre los datos de searchConsole.resumen(), adsense.resumen() y blogger.listarEntradas().
 * El resultado se guarda en data/blog/reporte_<fecha>.json para que el agente del viernes lo use.
 */

const DIA = 24 * 60 * 60 * 1000;
const NO_TOCAR_DIAS = 60;
const MIN_IMPRESIONES = 200;

function normalizar(t) {
  return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-_/]+/g, ' ');
}

function cambioPct(actual, anterior) {
  if (!anterior) return actual ? null : 0;
  return Math.round(((actual - anterior) / anterior) * 100);
}

function prioridad(env = process.env) {
  const v = env.BLOG_PRIORIDAD === undefined ? 'como llegar' : env.BLOG_PRIORIDAD;
  return normalizar(v).split(',').map((s) => s.trim()).filter(Boolean);
}

function esPrioridad(texto, claves) {
  const t = normalizar(texto);
  return claves.some((c) => t.includes(c));
}

/** Une las páginas de los dos periodos con su entrada de Blogger (título y fecha de actualización). */
function unirPaginas(paginas, entradas) {
  const porUrl = new Map(entradas.map((e) => [String(e.url).replace(/^http:/, 'https:'), e]));
  const antes = new Map(paginas.anterior.map((p) => [p.clave, p]));
  return paginas.actual.map((p) => {
    const b = antes.get(p.clave) || { clics: 0, impresiones: 0 };
    const e = porUrl.get(String(p.clave).split('?')[0].replace(/^http:/, 'https:')) || null;
    return {
      url: p.clave,
      titulo: e ? e.titulo : null,
      entradaId: e ? e.id : null,
      actualizada: e ? e.actualizada : null,
      clics: p.clics,
      clicsAntes: b.clics,
      impresiones: p.impresiones,
      impresionesAntes: b.impresiones,
      ctr: p.ctr,
      posicion: p.posicion,
      cambioClics: p.clics - b.clics
    };
  });
}

function armarReporte({ sc, adsense = null, adsenseError = null, entradas = [], hoy = new Date(), env = process.env }) {
  const claves = prioridad(env);
  const paginas = unirPaginas(sc.paginas, entradas);
  const reciente = (fecha) => fecha && (hoy.getTime() - new Date(fecha).getTime()) < NO_TOCAR_DIAS * DIA;

  const ganadores = paginas.filter((p) => p.cambioClics > 0).sort((a, b) => b.cambioClics - a.cambioClics).slice(0, 5);

  const oportunidades = paginas
    .filter((p) => p.impresiones >= MIN_IMPRESIONES && (p.ctr < 0.02 || (p.posicion >= 5 && p.posicion <= 20)))
    .filter((p) => !reciente(p.actualizada))
    .map((p) => {
      const pref = esPrioridad(`${p.url} ${p.titulo || ''}`, claves);
      return { ...p, prioridad: pref, puntaje: Math.round(p.impresiones * (1 - p.ctr) * (pref ? 2 : 1)) };
    })
    .sort((a, b) => b.puntaje - a.puntaje);

  const conImpresiones = new Set(paginas.map((p) => String(p.url).split('?')[0]));
  const noFuncionan = entradas
    .filter((e) => e.publicada && (hoy.getTime() - new Date(e.publicada).getTime()) > 28 * DIA)
    .filter((e) => !conImpresiones.has(e.url));

  const antesConsultas = new Map(sc.consultas.anterior.map((c) => [c.clave, c]));
  const consultas = sc.consultas.actual.slice(0, 15).map((c) => ({
    consulta: c.clave, clics: c.clics, impresiones: c.impresiones, posicion: c.posicion,
    cambioClics: c.clics - ((antesConsultas.get(c.clave) || {}).clics || 0)
  }));

  const t = sc.totales;
  return {
    fecha: new Date(hoy).toISOString().slice(0, 10),
    periodos: sc.periodos,
    totales: {
      clics: t.actual.clics, clicsAntes: t.anterior.clics, cambioClicsPct: cambioPct(t.actual.clics, t.anterior.clics),
      impresiones: t.actual.impresiones, impresionesAntes: t.anterior.impresiones, cambioImpresionesPct: cambioPct(t.actual.impresiones, t.anterior.impresiones),
      ctr: t.actual.ctr, ctrAntes: t.anterior.ctr, posicion: t.actual.posicion, posicionAntes: t.anterior.posicion
    },
    ganadores,
    oportunidades: oportunidades.slice(0, 10),
    recomendaciones: oportunidades.slice(0, 2),
    noFuncionan: { total: noFuncionan.length, ejemplos: noFuncionan.slice(0, 5).map((e) => ({ titulo: e.titulo, url: e.url })) },
    consultas,
    adsense,
    adsenseError,
    prioridad: claves
  };
}

function pct(x) {
  return `${(x * 100).toFixed(1).replace('.', ',')}%`;
}

function signo(n) {
  if (n === null || n === undefined) return 'nuevo';
  return n > 0 ? `+${n}%` : `${n}%`;
}

function nombre(p) {
  return p.titulo || String(p.url).replace(/^https?:\/\/[^/]+/, '');
}

/** Texto corto para Telegram (Jarvis). */
function formatReporte(r) {
  const t = r.totales;
  const lineas = [
    `📊 Blog Ruta de Viaje Lion — ${r.periodos.actual.inicio} a ${r.periodos.actual.fin} vs 28 días antes`,
    `Clics ${t.clics} (${signo(t.cambioClicsPct)}) · Impresiones ${t.impresiones} (${signo(t.cambioImpresionesPct)}) · CTR ${pct(t.ctr)} · Posición ${t.posicion.toFixed(1)}`
  ];
  if (r.ganadores.length) lineas.push('', `🏆 Va ganando: ${nombre(r.ganadores[0])} (+${r.ganadores[0].cambioClics} clics)`);
  if (r.recomendaciones.length) {
    lineas.push('', '✏️ Para actualizar esta semana:');
    r.recomendaciones.forEach((p, i) => lineas.push(`${i + 1}. ${nombre(p)}: ${p.impresiones} impresiones, CTR ${pct(p.ctr)}, puesto ${p.posicion.toFixed(1)}${p.prioridad ? ' (guía de cómo llegar)' : ''}`));
  } else {
    lineas.push('', 'No hay oportunidades claras esta semana (o las buenas se actualizaron hace menos de 60 días).');
  }
  if (r.noFuncionan.total) lineas.push('', `💤 ${r.noFuncionan.total} entradas de más de 4 semanas sin salir en Google.`);
  if (r.adsense) {
    const a = r.adsense;
    const g = (x) => (x.ganancias === null ? 'sin dato' : `${x.ganancias.toFixed(2)} ${x.moneda || ''}`.trim());
    lineas.push('', `💵 AdSense: 7 días ${g(a.dias7)} y ${a.dias7.vistas ?? 'sin dato'} vistas; 28 días ${g(a.dias28)}.`);
  } else if (r.adsenseError) {
    lineas.push('', `💵 AdSense no se pudo leer: ${r.adsenseError}`);
  }
  lineas.push('', 'El viernes el agente del blog deja el borrador de la primera en Blogger. Publicar sigue esperando tu sí.');
  return lineas.join('\n');
}

function carpetaBlog(dataDir = path.join(__dirname, '..', '..', 'data')) {
  return path.join(dataDir, 'blog');
}

function guardarReporte(r, { dir = carpetaBlog() } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const archivo = path.join(dir, `reporte_${r.fecha}.json`);
  fs.writeFileSync(archivo, JSON.stringify(r, null, 2));
  return archivo;
}

function ultimoReporte({ dir = carpetaBlog() } = {}) {
  if (!fs.existsSync(dir)) return null;
  const f = fs.readdirSync(dir).filter((n) => /^reporte_\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().pop();
  return f ? JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) : null;
}

module.exports = { armarReporte, formatReporte, guardarReporte, ultimoReporte, carpetaBlog, unirPaginas, prioridad, esPrioridad, cambioPct };
