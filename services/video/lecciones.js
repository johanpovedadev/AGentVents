const { tipoDe } = require('../social/ganchos');

/**
 * Lecciones de los videos que ya salieron (21 dic 2026, ADR-030).
 *
 * En fácil: es el cuaderno de la oficina. Cuando un video sale y Johan mira sus números, aquí se anota qué pasó y qué
 * cambiar en el siguiente. El guionista, Lion (el que revisa) y el salón de pruebas leen este cuaderno en cada
 * corrida, así que lo que aprendimos del primer video ya cambia el segundo sin que nadie lo repita.
 *
 * Técnico: datos fijos versionados en el repo (no se pierden con el servidor) y funciones puras que los aplican:
 *   - promptLecciones(): texto que entra al prompt del guionista con IA.
 *   - tipoPermitido(tipo): el guionista y el salón no usan un tipo de gancho que una lección dijo evitar.
 *   - revisarConLecciones(): notas para Lion (no bloquean; la muestra todavía es chica).
 *   - registroCrm(): el mismo video con sus números para el registro de videos del CRM de Lion Platform.
 * Todo lo que no sea un número medido es una HIPÓTESIS hasta que el salón de pruebas la confirme con más videos.
 * Truco para recordarlo: "post mortem" = la reunión de después donde se anota qué salió y qué se cambia.
 */

// El primer video hecho con IA, con los números que Johan mandó el 21 dic 2026 (pantallazos de Instagram).
const PRIMER_VIDEO = {
  id: 'primer-video-ia',
  publicado: '2026-12-20',
  medido: '2026-12-21',
  red: 'instagram',
  como: 'reel de prueba, con publicación cruzada en Facebook',
  gancho: 'Vivía AMARRADO a mi negocio',
  tipoGancho: 'historia',
  formato: 'Lion quieto sobre fondo oscuro con el titular arriba; después fotos de viajes',
  duracionS: 45,
  metricas: {
    vistas: 187,
    espectadores: 2,
    promedioS: 7,
    seguidoresNuevos: 0,
    meGusta: 2,
    comentarios: 0,
    compartidos: 0,
    reposts: 0,
    guardados: 1,
    omisionesPct: 100,
    meGustaPct: 50,
    guardadoPct: 50,
    origen: 'Pestaña Reels 100 %'
  },
  retencion: 'Cae de 100 % a cerca de 35 % en el primer segundo, se queda ahí hasta cerca del segundo 20 y nadie llegó al final.'
};

// Duración que buscamos desde el segundo video. Pasar del tope no bloquea: Lion lo anota.
const DURACION = { minS: 15, maxS: 20, topeS: 30 };

// Tipos de gancho del banco (ganchos.js) que una lección dijo no usar por ahora.
const TIPOS_EVITAR = ['historia'];

const LECCIONES = [
  {
    id: 'gancho-dolor',
    regla: 'El gancho habla del dolor del que mira (una pregunta o una situación suya), no de Lion en primera persona.',
    porque: 'El 100 % pasó de largo y casi dos de cada tres se fueron en el primer segundo con "Vivía amarrado a mi negocio".',
    estado: 'hipótesis'
  },
  {
    id: 'movimiento-inicial',
    regla: 'Algo se mueve desde el segundo 0: Lion entra saltando y el titular aparece de una vez.',
    porque: 'El primer cuadro era Lion quieto sobre fondo oscuro, y ahí se fue la mayoría.',
    estado: 'hipótesis'
  },
  {
    id: 'duracion-corta',
    regla: `Dura entre ${DURACION.minS} y ${DURACION.maxS} segundos (nunca más de ${DURACION.topeS}).`,
    porque: 'Duraba 45 s, el promedio visto fue 7 s y nadie pasó del segundo 20.',
    estado: 'hipótesis'
  },
  {
    id: 'mensaje-conecta',
    regla: 'Se mantiene el fondo del mensaje (libertad, no vivir amarrado al negocio): conecta con quien se queda.',
    porque: 'De los que lo vieron, 50 % dio me gusta y 50 % lo guardó.',
    estado: 'hipótesis'
  },
  {
    id: 'seguir-midiendo',
    regla: 'Cada idea nueva sale primero como reel de prueba y se mide a las 72 horas en el salón de pruebas.',
    porque: 'Con 2 espectadores la muestra es muy chica para dar algo por seguro.',
    estado: 'regla'
  }
];

/**
 * Embudo de 3 etapas: TOFU, MOFU y BOFU (21 dic 2026, Johan aprobó pasarlo a la oficina). Sale de dos videos de
 * referencia sobre ganar seguidores y clientes; sus cifras de casos ajenos son del vendedor y no se usan. En fácil:
 *   TOFU (arriba del embudo, atraer): tips prácticos, tutoriales paso a paso, listas y herramientas gratis. Meta:
 *        alcance, vistas y seguidores nuevos.
 *   MOFU (mitad, identificar): los problemas y errores del dueño, romper creencias y cómo lo resuelve el agente.
 *        Meta: que piense "esta persona tiene la solución a lo que me pasa".
 *   BOFU (abajo, vender): el agente en acción, testimonios, casos con resultados y el antes y después. Meta: ventas.
 * Cada video sale etiquetado con su etapa y la oficina rota las tres; nunca pasan 3 videos seguidos sin un tutorial.
 * Truco para recordarlo: TOFU = Top (arriba), MOFU = Middle (mitad), BOFU = Bottom (abajo) Of the FUnnel (embudo).
 */
const TEMA_TUTORIAL = 'tutorial práctico';
const EMBUDO = {
  atraer: {
    sigla: 'TOFU',
    nombre: 'TOFU, atraer: tutorial práctico',
    meta: 'alcance, vistas y seguidores nuevos',
    temas: [TEMA_TUTORIAL],
    prompt: 'Este video es TOFU (atraer): un TUTORIAL PRÁCTICO o tip que el dueño puede aplicar hoy mismo en su WhatsApp Business, en pasos cortos, sin venderle nada hasta el cierre.'
  },
  identificar: {
    sigla: 'MOFU',
    nombre: 'MOFU, identificar: el problema del dueño',
    meta: 'que piense "esta persona tiene la solución a lo que me pasa"',
    temas: ['contestar WhatsApp', 'clientes que faltan', 'trabajar solo'],
    prompt: 'Este video es MOFU (identificar): habla de un problema o un error del dueño (le escriben de noche, pierde citas), rompe una creencia y muestra cómo lo resuelve el agente, hablándole a él.'
  },
  autoridad: {
    sigla: 'BOFU',
    nombre: 'BOFU, vender: el agente en acción y casos reales',
    meta: 'consultas y ventas',
    temas: ['agenda y citas', 'día a día del negocio'],
    prompt: 'Este video es BOFU (vender): muestra el agente en acción o el caso real de un negocio que ya lo usa, con el antes y el después; solo con los datos reales del caso.'
  }
};
const ORDEN_EMBUDO = ['atraer', 'identificar', 'autoridad'];
const VIDEOS_SIN_TUTORIAL_MAX = 3;

/** Etapa del embudo de un video ya hecho, por su tema. null si el tema no es de ninguna etapa. */
function etapaDeTema(tema) {
  return ORDEN_EMBUDO.find((e) => EMBUDO[e].temas.includes(tema)) || null;
}

/** Tema del video para su etapa: el del viral si es de esa etapa; si no, el principal de la etapa. */
function temaParaEtapa(etapa, temaViral) {
  const e = EMBUDO[etapa];
  if (!e) return temaViral || null;
  return e.temas.includes(temaViral) ? temaViral : e.temas[0];
}

/**
 * Etapa del próximo video. `temas` son los temas de los últimos videos, del más nuevo al más viejo. Si en los
 * últimos 3 no hubo tutorial, toca tutorial; si no, sigue el orden después de la última etapa conocida.
 */
function etapaSiguiente(temas = []) {
  const recientes = (temas || []).slice(0, VIDEOS_SIN_TUTORIAL_MAX);
  if (!recientes.some((t) => etapaDeTema(t) === 'atraer')) return 'atraer';
  const ultima = recientes.map(etapaDeTema).find(Boolean);
  return ORDEN_EMBUDO[(ORDEN_EMBUDO.indexOf(ultima) + 1) % ORDEN_EMBUDO.length];
}

function leccionesVigentes() {
  return LECCIONES.map((l) => ({ ...l }));
}

/** Texto para el prompt del guionista con IA. */
function promptLecciones() {
  return `Lo que aprendimos de los videos anteriores (aplícalo): ${LECCIONES.filter((l) => l.id !== 'seguir-midiendo').map((l) => l.regla).join(' ')} `;
}

/** El guionista y el salón no usan un tipo de gancho que una lección dijo evitar. */
function tipoPermitido(tipo) {
  return !TIPOS_EVITAR.includes(tipo);
}

/** ¿Este titular es una historia en primera persona ("Vivía...", "Yo...")? */
function esHistoria(titular) {
  const t = String(titular || '').trim();
  if (!t) return false;
  return tipoDe(t).tipo === 'historia' || /^(viv[ií]a|era|estaba|trabajaba|tuve|perd[ií])\b/i.test(t);
}

/** Notas para Lion: no bloquean, avisan qué se sale de lo aprendido. */
function revisarConLecciones({ titular, duracionS } = {}) {
  const notas = [];
  const s = Number(duracionS);
  if (Number.isFinite(s) && s > DURACION.maxS) notas.push(`dura ${Math.round(s)} s y la lección del primer video dice ${DURACION.minS} a ${DURACION.maxS} s`);
  if (esHistoria(titular)) notas.push('el gancho habla de Lion en primera persona; la lección dice hablar del dolor del que mira');
  return notas;
}

/** El primer video para el registro de videos del CRM (POST /api/v1/content-posts y su medición). */
function registroCrm(video = PRIMER_VIDEO) {
  const m = video.metricas;
  const nota = `Medido por Johan el ${video.medido}. ${video.retencion} Lecciones: ${LECCIONES.map((l) => l.regla).join(' ')}`;
  return {
    post: {
      platform: 'INSTAGRAM',
      topic: `Primer video con IA: ${video.gancho}`,
      body: `${video.como}. ${video.formato}. Dura ${video.duracionS} s.`,
      pillar: 'EDUCATIVO',
      status: 'PUBLISHED',
      scheduledFor: video.publicado,
      hookText: video.gancho
    },
    metricas: {
      capturedAt: `${video.medido}T10:00:00Z`,
      views: m.vistas,
      viewers: m.espectadores,
      likes: m.meGusta,
      comments: m.comentarios,
      shares: m.compartidos,
      saves: m.guardados,
      avgWatchSeconds: m.promedioS,
      source: 'pantallazo-johan',
      note: nota.slice(0, 500)
    }
  };
}

/**
 * Deja el primer video en el registro de videos del CRM, una sola vez: si ya está (mismo gancho en Instagram) no lo
 * repite, y si ya tiene la medición de Johan no la vuelve a guardar. Nunca tumba la jornada: devuelve el error.
 */
async function registrarEnCrm({ client = require('../lionPlatformClient'), video = PRIMER_VIDEO } = {}) {
  const fallo = (r) => ({ success: false, error: `No pude dejar el primer video en el CRM: ${r.error || r.message || 'sin respuesta'}` });
  try {
    const { post, metricas } = registroCrm(video);
    const lista = await client.listContentPosts();
    if (!lista.success) return fallo(lista);
    let existente = (lista.data || []).find((p) => p.platform === 'INSTAGRAM' && String(p.hookText || '').toLowerCase() === post.hookText.toLowerCase());
    let creado = false;
    if (!existente) {
      const nuevo = await client.createContentPost(post);
      if (!nuevo.success) return fallo(nuevo);
      existente = nuevo.data;
      creado = true;
    }
    const historial = await client.listContentMetrics(existente.id);
    if (!historial.success) return fallo(historial);
    const yaMedido = (historial.data || []).some((x) => x.source === metricas.source);
    if (!yaMedido) {
      const medicion = await client.recordContentMetrics(existente.id, metricas);
      if (!medicion.success) return fallo(medicion);
    }
    return { success: true, data: { postId: existente.id, creado, medicionNueva: !yaMedido } };
  } catch (error) {
    return fallo(error);
  }
}

/** Una línea para el resumen de la jornada. */
function lineaCrm(r) {
  if (!r) return '';
  if (!r.success) return `⚠️ ${r.error}`;
  if (!r.data.creado && !r.data.medicionNueva) return '';
  return `📒 El primer video quedó en el registro de videos del CRM con sus números y sus lecciones (#${r.data.postId}).`;
}

module.exports = {
  PRIMER_VIDEO,
  DURACION,
  TIPOS_EVITAR,
  LECCIONES,
  EMBUDO,
  ORDEN_EMBUDO,
  TEMA_TUTORIAL,
  etapaDeTema,
  temaParaEtapa,
  etapaSiguiente,
  leccionesVigentes,
  promptLecciones,
  tipoPermitido,
  esHistoria,
  revisarConLecciones,
  registroCrm,
  registrarEnCrm,
  lineaCrm
};
