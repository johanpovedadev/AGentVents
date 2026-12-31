const publishQueued = require('../publisher/publishQueued');
const tiktok = require('../social/connectors/tiktok');
const tiktokPropio = require('../social/connectors/tiktokPropio');
const lion = require('./lion');
const { cuantasVersiones } = require('../video/guion');
const { juezIaActivo } = require('../video/juezCiego');

/**
 * La oficina de agentes de contenido (módulo 3 de docs/requisitos-contenido.md, ADR-022).
 *
 * En fácil: de los 9 "empleados" del anuncio, 7 trabajan de verdad en este repo. Esto hace dos cosas:
 *   1. El TABLERO (pnpm oficina -- --estado): dice de cada empleado si está listo, si le falta algo (una llave, un
 *      permiso) o si está apagado o descartado, en palabras de negocio. Solo mira si la llave EXISTE; nunca la muestra.
 *   2. La JORNADA (pnpm oficina): el "jefe" sin IA. Cada día corre lo que toca, en orden fijo: los lunes el estudio de
 *      virales y todos los días el video del día (queda en la bandeja y te llega a Telegram para tu ✅). El analista
 *      ya tiene su propia hora en el servidor (lunes 7:30, agentvents-analista), así que la jornada no lo repite; se
 *      corre a mano con --solo analista. Si uno falla, sigue con los demás y te dice cuál y por qué. Nunca publica.
 *
 * Técnico: orquestador determinista con dependencias inyectadas (estudio, video, analista) para probar sin red, sin
 * FFmpeg y sin IA. El día se calcula en hora de Bogotá (UTC-5). Cada agente sigue verificando su licencia SOCIAL.
 *
 * Truco para recordarlo: "orquestador = director de orquesta": no toca ningún instrumento, solo dice quién entra y
 * cuándo.
 */

const OFFSET_BOGOTA_H = -5;
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const TAREAS = ['estudio', 'video', 'analista'];

const tiene = (env, ...vars) => vars.every((v) => Boolean(env[v] && String(env[v]).trim()));
const listo = (motivo) => ({ estado: 'listo', motivo });
const falta = (motivo) => ({ estado: 'falta algo', motivo });

function baseYLicencias(env) {
  const faltan = ['DATABASE_URL', 'LION_PLATFORM_BASE_URL', 'LION_EMAIL', 'LION_PASSWORD'].filter((v) => !tiene(env, v));
  return faltan.length ? `faltan ${faltan.join(', ')} (la base y la licencia de Lion Platform)` : null;
}

function iaReal(env) {
  return env.ALLOW_REAL_AI === '1' && tiene(env, 'GEMINI_API_KEY');
}

/** Los 9 agentes del anuncio, en el orden del doc "Oficina de 9 agentes" (19 dic 2026). */
const AGENTES = [
  {
    n: 1, id: 'analista', nombre: 'Analista', comando: 'pnpm analista',
    rol: 'mide qué video trajo chats con GUÍA',
    revisar(env) {
      const base = baseYLicencias(env);
      if (base) return falta(base);
      return listo(tiktokPropio.enabled(env) ? 'mide Instagram y TikTok' : 'mide Instagram; TikTok apagado (TIKTOK_PROPIO=api para medirlo)');
    }
  },
  {
    n: 2, id: 'editor', nombre: 'Editor (video del día)', comando: 'pnpm video-del-dia',
    rol: 'arma el video animado con Lion',
    revisar(env) {
      const voz = String(env.VIDEO_VOZ || 'simulada').toLowerCase();
      if (voz === 'google') {
        if (!require('../video/voice').vozRealPermitida(env) || !tiene(env, 'GOOGLE_TTS_API_KEY')) return falta('la voz de Lion necesita GOOGLE_TTS_API_KEY y ALLOW_REAL_TTS=1 (o ALLOW_REAL_AI=1)');
        return listo('con la voz de Lion (Google)');
      }
      if (voz === 'simulada') return falta('sale sin voz: pon VIDEO_VOZ=google y GOOGLE_TTS_API_KEY');
      return listo(`con voz ${voz}`);
    }
  },
  {
    n: 3, id: 'descripcion', nombre: 'El que escribe la descripción', comando: '(dentro del video del día)',
    rol: 'escribe el texto del post con "Escribe GUÍA"',
    revisar() { return listo('usa la ficha de Lion; no gasta IA'); }
  },
  {
    n: 4, id: 'investigador', nombre: 'Investigador de virales', comando: 'pnpm ganchos · pnpm estudio-virales',
    rol: 'busca lo que se está volviendo viral y lo estudia',
    revisar(env) {
      const fuentes = [];
      if (tiene(env, 'YOUTUBE_API_KEY')) fuentes.push('YouTube Shorts');
      if (tiene(env, 'IG_BUSINESS_ACCOUNT_ID') && (tiene(env, 'IG_ACCESS_TOKEN') || tiene(env, 'FB_PAGE_ACCESS_TOKEN'))) fuentes.push('Instagram');
      if (tiktok.enabled(env)) fuentes.push('TikTok (Apify, de pago)');
      if (!fuentes.length) return falta('no tiene de dónde buscar: falta YOUTUBE_API_KEY o la llave de Instagram');
      return listo(`busca en ${fuentes.join(', ')}`);
    }
  },
  {
    n: 5, id: 'publicador', nombre: 'Publicador', comando: '/publicar en Jarvis (con tu ✅)',
    rol: 'reparte el video a cada red cuando das ✅',
    revisar(env) {
      const redes = publishQueued.redesPorDefecto(env);
      const avisos = [];
      if (!redes.includes('tiktok')) avisos.push('TikTok sin conectar (pnpm tiktok-autorizar)');
      if (!tiene(env, 'PUBLIC_MEDIA_BASE_URL')) avisos.push('falta PUBLIC_MEDIA_BASE_URL para Instagram y Facebook');
      const texto = `reparte a ${redes.join(', ')}`;
      return avisos.length ? falta(`${texto}; ${avisos.join('; ')}`) : listo(texto);
    }
  },
  {
    n: 6, id: 'marca', nombre: 'Marca', comando: 'pnpm marca',
    rol: 'la ficha de Lion que leen los demás',
    revisar(env) { return listo(tiene(env, 'BRANDING_FICHA') ? 'con tu ficha propia' : 'con la ficha base de Lion'); }
  },
  {
    n: 7, id: 'guionista', nombre: 'Guionista', comando: '(dentro del video del día)',
    rol: 'escribe el guion con la voz de Lion',
    revisar(env) { return listo(iaReal(env) ? 'con IA (Gemini)' : 'con plantillas, sin gastar IA'); }
  },
  {
    n: 8, id: 'jefe', nombre: 'Jefe (Lion)', comando: 'pnpm oficina',
    rol: 'revisa el trabajo de cada agente antes de que te llegue',
    revisar() { return listo('revisa con reglas fijas (sin IA): aprueba o devuelve con el motivo; tú das el ✅ final'); }
  },
  {
    n: 9, id: 'clon', nombre: 'Clonación de cara', comando: '—',
    rol: 'tu cara hecha con IA',
    revisar() { return { estado: 'descartado', motivo: 'Lion es animado; un clon realista cuesta y pide etiqueta de IA' }; }
  },
  {
    // 29 dic 2026 (ADR-066), idea de la oficina de Melisa Escobar: el guionista escribe 3 o 4 versiones y el juez escoge.
    n: 10, id: 'juez', nombre: 'Juez ciego', comando: 'pnpm juez <versiones.json> (y dentro del video del día)',
    rol: 'califica las versiones del guion sin saber cuál es cuál y solo la mejor pasa a animar',
    revisar(env) {
      const n = cuantasVersiones(env);
      if (n <= 1) return { estado: 'apagado', motivo: 'GUION_VERSIONES=1: el guionista escribe una sola versión' };
      return listo(`${n} versiones por video; juzga con ${juezIaActivo(env) ? 'reglas + IA (Gemini)' : 'reglas fijas, sin gastar IA'}`);
    }
  }
];

/** El tablero: cada agente con su estado. Nunca devuelve el valor de una variable. */
function estadoOficina({ env = process.env } = {}) {
  return AGENTES.map((a) => ({ n: a.n, id: a.id, nombre: a.nombre, rol: a.rol, comando: a.comando, ...a.revisar(env) }));
}

const ICONO = { listo: '✅', 'falta algo': '🟡', apagado: '⏸️', descartado: '🚫' };

function formatEstado(estado) {
  const activos = estado.filter((a) => a.estado !== 'descartado');
  const listos = activos.filter((a) => a.estado === 'listo').length;
  const lineas = [`🏢 Oficina de contenido: ${listos} de ${activos.length} agentes listos.`];
  for (const a of estado) lineas.push(`${ICONO[a.estado] || '•'} ${a.n}. ${a.nombre}: ${a.motivo}`);
  return lineas.join('\n');
}

/** Día de la semana en Bogotá (0 = domingo). */
function diaBogota(fecha) {
  return new Date(fecha.getTime() + OFFSET_BOGOTA_H * 3600 * 1000).getUTCDay();
}

/**
 * Qué toca hoy: lunes estudio y video, los demás días video. El analista no entra solo porque ya corre los lunes a
 * las 7:30 en su propia tarea del servidor (no se repite); `solo` fuerza cualquiera de las tres.
 */
function plan(fecha, solo) {
  if (solo) {
    if (!TAREAS.includes(solo)) throw new Error(`--solo acepta ${TAREAS.join(', ')} (llegó "${solo}").`);
    return [solo];
  }
  return diaBogota(fecha) === 1 ? ['estudio', 'video'] : ['video'];
}

/**
 * La jornada. deps: { estudio, video, analista } son funciones async que devuelven { success, error } y
 * { formatEstudio, formatVideo, formatAnalista } que lo pasan a texto. Las da el script con las de verdad.
 */
async function jornada({ tenantId, solo, fecha } = {}, deps = {}) {
  if (!tenantId) return { success: false, error: 'Falta el tenant.' };
  const hoy = fecha || (deps.now ? deps.now() : new Date());
  let tareas;
  try {
    tareas = plan(hoy, solo);
  } catch (error) {
    return { success: false, error: error.message };
  }
  const pasos = [];
  for (const t of tareas) {
    try {
      const r = await deps[t]({ tenantId });
      const formato = deps[`format${t[0].toUpperCase()}${t.slice(1)}`];
      // Lion, el jefe, revisa el trabajo antes de que te llegue (lion.js). Sin revisor inyectado, no hay revisión.
      const revision = (r && r.revisionLion) || (deps.revisar ? deps.revisar(t, r) : null);
      const paso = { tarea: t, ok: Boolean(r && r.success), texto: formato ? formato(r) : (r && r.error) || '', resultado: r || null, revision };
      // Video aprobado por Lion: la oficina lo deja sola como borrador o privado (subida.js, ADR-027). Nunca en público.
      if (t === 'video' && paso.ok && revision && revision.veredicto === 'aprobado' && deps.subir) {
        try {
          paso.subida = await deps.subir(r);
        } catch (error) {
          paso.subida = { success: false, error: error.message, data: { subidas: [], avisos: [] } };
        }
      }
      pasos.push(paso);
    } catch (error) {
      pasos.push({ tarea: t, ok: false, texto: `Error: ${error.message}` });
    }
  }
  return { success: pasos.every((p) => p.ok), data: { dia: DIAS[diaBogota(hoy)], tareas, pasos } };
}

/** El video que armó la jornada, para mandarlo a Telegram: { archivo, caption } o null si no hubo video. */
function videoDeLaJornada(result) {
  // Si Lion devolvió el video, no te llega el archivo: te llega el motivo en el resumen.
  const paso = result && result.data && result.data.pasos.find((p) => p.tarea === 'video' && p.ok && (!p.revision || p.revision.veredicto === 'aprobado'));
  const data = paso && paso.resultado && paso.resultado.data;
  if (!data || !data.video || !data.video.archivo) return null;
  const titular = data.guion && data.guion.titular ? `: ${data.guion.titular}` : '';
  const subidas = (paso.subida && paso.subida.data && paso.subida.data.subidas) || [];
  const enTiktok = subidas.some((x) => x.red === 'tiktok' && x.ok);
  const enYoutube = subidas.some((x) => x.red === 'youtube' && x.ok);
  const donde = [enTiktok && 'como borrador en tu TikTok', enYoutube && 'como Short privado en YouTube'].filter(Boolean).join(' y ');
  const siguiente = donde
    ? `Ya quedó ${donde}. Ábrelo en la app, pega el texto de abajo y publícalo tú. Nada salió en público.`
    : 'Si te gusta, súbelo como borrador a TikTok. Nada se publicó solo.';
  // El borrador de TikTok llega sin texto (su API no lo deja poner), así que va aquí para copiarlo.
  const texto = String((data.guion && data.guion.descripcion) || '').trim();
  // 26 dic 2026: el video va sin pie y la descripción en un mensaje aparte, limpia para pegar; la nota es para Johan.
  return { archivo: data.video.archivo, caption: '', nota: [`🎬 Video del día con Lion${titular}`, siguiente].join('\n'), texto };
}

const NOMBRE_TAREA = { estudio: 'Estudio de virales', video: 'Video del día', analista: 'Analista semanal' };

function formatJornada(result) {
  if (!result.data) return `🏢 Jornada de la oficina: ${result.error}`;
  const { dia, pasos } = result.data;
  const bien = pasos.filter((p) => p.ok).length;
  const lineas = [`🏢 Jornada del ${dia}: ${bien} de ${pasos.length} ${pasos.length === 1 ? 'tarea salió' : 'tareas salieron'} bien. Nada se publicó sin tu ✅.`];
  for (const p of pasos) {
    lineas.push('', `${p.ok ? '✅' : '❌'} ${NOMBRE_TAREA[p.tarea]}`, p.texto);
    if (p.revision) lineas.push(lion.lineaLion(p.revision));
    if (p.subida) lineas.push(require('./subida').formatSubida(p.subida));
  }
  return lineas.join('\n');
}

/** Opciones del video del día desde el .env (las mismas variables que pnpm video-del-dia). */
function opcionesVideo(env = process.env, list = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean)) {
  return {
    carpeta: env.VIDEO_ARCHIVO_DIR || 'data/archivo/viajes',
    terms: list(env.VIDEO_BUSQUEDAS),
    hashtags: list(env.VIDEO_HASHTAGS),
    formato: 'auto',
    avatar: env.VIDEO_AVATAR,
    diaAvatar: env.VIDEO_DIA_AVATAR,
    voz: env.VIDEO_VOZ || 'simulada',
    salidaDir: env.VIDEO_SALIDA_DIR,
    segundosToma: env.VIDEO_SEGUNDOS_TOMA
  };
}

module.exports = { AGENTES, estadoOficina, formatEstado, plan, diaBogota, jornada, formatJornada, videoDeLaJornada, opcionesVideo, TAREAS };
