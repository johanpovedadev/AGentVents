/**
 * Agente de comentarios de redes (Johan, 12 dic 2026): "cada vez que comenten, de una vez respondan a la persona,
 * con algo que tenga que ver con lo que dijo, generando que escriban más comentarios".
 *
 * En fácil: le llega un comentario (por el "timbre" de Meta o revisando YouTube) y decide:
 *   1. ¿Ya lo respondimos? → no hace nada (idempotencia: apretar el ascensor 5 veces lo llama una vez).
 *   2. ¿Trae palabra clave (GUÍA, MAC, FUNDADOR)? → plantilla fija: respuesta pública + privado con el WhatsApp 313.
 *   3. ¿Es spam, link, insulto o tema delicado? → no responde y lo anota.
 *   4. Lo demás → la IA escribe 1–2 frases relacionadas con lo que dijo, cerrando con una pregunta abierta.
 *      Las reglas de la IA son "guardarraíles": sin precios, sin links, sin inventar. Si la IA falla o se sale de las
 *      reglas, se usa una respuesta segura de respaldo.
 *
 * Todo lo externo (APIs, IA, base de datos, reloj) entra por `deps`: así las pruebas usan versiones falsas y nunca
 * gastan tokens reales. Ese patrón se llama inyección de dependencias.
 */

const WHATSAPP = '313 877 7115';
const WA_LINK = 'wa.me/573138777115';
const MAX_REPLY = 220;

const KEYWORDS = [
  { key: 'GUIA', re: /(^|[^a-z0-9])gu[ií]a([^a-z0-9]|$)/i },
  { key: 'MAC', re: /(^|[^a-z0-9])(mac|macbook|imac)([^a-z0-9]|$)/i },
  { key: 'FUNDADOR', re: /(^|[^a-z0-9])fundador(a|es)?([^a-z0-9]|$)/i }
];

// Preguntas abiertas para todos, que se turnan (para que no parezca robot).
const OPEN_QUESTIONS = {
  GUIA: [
    '¿cuál es la pregunta que más les repiten sus clientes por WhatsApp? 👇',
    '¿a qué hora les llegan más mensajes, de día o de noche? 👇',
    '¿cuánto se demoran en contestar un WhatsApp en su negocio? 👇'
  ],
  MAC: ['¿de qué año es tu Mac? 👇', '¿qué es lo que más te falla del computador? 👇'],
  FUNDADOR: ['¿qué tipo de negocio tienen? 👇']
};

const SAFE_FALLBACKS = [
  '¡Gracias por comentar! 🙌 ¿Tú qué opinas: se pierden clientes por no contestar a tiempo?',
  '¡Qué bueno leerte! 🤍 ¿Te ha pasado escribirle a un negocio y que nadie te responda?'
];

function firstName(author) {
  const s = String(author || '').replace(/^@/, '').trim();
  if (!s) return '';
  const word = s.split(/[\s._]+/)[0];
  return word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : '';
}

function detectKeyword(text) {
  const t = String(text || '');
  const hit = KEYWORDS.find((k) => k.re.test(t));
  return hit ? hit.key : null;
}

/** Comentarios que el agente no toca: vacíos, con links o con pinta de spam. (Los temas delicados los filtra la IA.) */
function skipReason(text) {
  const t = String(text || '').trim();
  if (!t) return 'vacío o solo sticker';
  if (/https?:\/\/|www\.|\.com\b|\.co\b|t\.me\//i.test(t)) return 'trae un link';
  if (/(sígueme|siguenos|follow me|gana dinero|inversión segura|criptomoneda|dm para promo|promociona tu)/i.test(t)) return 'parece spam';
  return null;
}

function pick(list, n) { return list[Math.abs(n) % list.length]; }

/** Plantillas para la palabra clave. YouTube no tiene privado: el WhatsApp va en la respuesta pública. */
function keywordReply(comment, keyword, turn = 0) {
  const name = firstName(comment.author);
  const hasPrivate = comment.platform === 'instagram' || comment.platform === 'facebook';
  const q = pick(OPEN_QUESTIONS[keyword], turn);
  let publicText = hasPrivate
    ? `¡Ya te escribí por privado${name ? `, ${name}` : ''}! 🙌 Y a todos: ${q}`
    : `¡Escríbeme ${keyword === 'GUIA' ? 'GUÍA' : keyword} al WhatsApp ${WHATSAPP} y te la mando${name ? `, ${name}` : ''}! 🙌 Y a todos: ${q}`;
  // Flujo GUÍA dictado por Johan (20 dic 2026): 1) en público "te envié la guía por privado"; 2) en el privado, el
  // enlace al WhatsApp avisando que allá le llega la guía; 3) en el 313 el agente de prospectos (saas-bot) le manda la
  // guía y le pregunta qué negocio maneja. La pregunta del negocio ya no va en el privado: va en WhatsApp.
  if (keyword === 'GUIA') {
    publicText = hasPrivate
      ? `¡Listo${name ? `, ${name}` : ''}! Te envié la guía por privado 📩 Y a todos: ${q}`
      : `¡Te la mando por WhatsApp${name ? `, ${name}` : ''}! Escríbeme GUÍA al ${WHATSAPP} y allá te llega 📩 Y a todos: ${q}`;
  }
  let privateText = null;
  if (hasPrivate) {
    const hola = `Hola${name ? ` ${name}` : ''} 👋 soy Johan`;
    if (keyword === 'MAC') {
      privateText = `${hola}. Para tu revisión gratis escríbeme al WhatsApp ${WHATSAPP} (${WA_LINK}?text=MAC) con el modelo y año de tu Mac y qué es lo que no te funciona.`;
    } else if (keyword === 'FUNDADOR') {
      privateText = `${hola}, gracias por escribir FUNDADOR. Escríbeme al WhatsApp ${WHATSAPP} (${WA_LINK}?text=FUNDADOR) y te cuento cómo funcionan los cupos. ¿Qué negocio tienes?`;
    } else {
      privateText = `${hola}. ¡Tu guía ya está lista! 🎁 Te la entrego por WhatsApp para que la tengas a mano: toca este enlace y envía el mensaje que sale escrito: ${WA_LINK}?text=GU%C3%8DA (es el ${WHATSAPP}). Allá te llega de una.`;
    }
  }
  if (keyword === 'MAC' && !hasPrivate) {
    return { publicText: `¡Escríbeme MAC al WhatsApp ${WHATSAPP} con el año de tu Mac y te digo si se puede mejorar! 🙌`, privateText: null };
  }
  return { publicText, privateText };
}

/**
 * TikTok no deja responder comentarios ni mandar privados por API (ver connectors/socialComments.js), así que el flujo
 * GUÍA ahí es manual: estos son los textos que Johan pega. Se dejan aquí para que digan lo mismo que en las otras redes.
 */
const TEXTOS_TIKTOK_GUIA = {
  respuestaPublica: `¡Te la mando por WhatsApp! Escríbeme GUÍA al ${WHATSAPP} y allá te llega 📩`,
  privado: `Hola 👋 soy Johan. ¡Tu guía ya está lista! 🎁 Escríbeme GUÍA al WhatsApp ${WHATSAPP} y allá te la mando de una.`
};

function buildPrompt(comment) {
  return [
    'Eres Johan, dueño de un negocio en Bogotá que ayuda a pequeños negocios a no perder clientes por WhatsApp',
    '(asistente de WhatsApp con IA) y que también comparte viajes y reflexiones. Respondes un comentario en tus redes.',
    'Reglas:',
    '- 1 o 2 frases, máximo 200 caracteres, español de Colombia, cercano, máximo 1 emoji.',
    '- Relaciónalo con lo que dijo la persona y con el tema de la publicación.',
    '- Termina SIEMPRE con una pregunta abierta para que la persona (u otros) vuelva a comentar.',
    '- Nunca des precios, nunca pongas links, nunca inventes clientes, cifras ni promesas.',
    '- Si el comentario es un insulto, política, tema sexual, salud, religión, orientación u otro tema personal',
    '  delicado, spam, o no lo entiendes: no respondas.',
    'Devuelve SOLO un JSON: {"accion":"RESPONDER","respuesta":"..."} o {"accion":"SALTAR","motivo":"..."}.',
    '',
    `Red: ${comment.platform}`,
    `Publicación: ${String(comment.postText || '').slice(0, 400)}`,
    `Comentario de ${comment.author || 'alguien'}: ${String(comment.text || '').slice(0, 500)}`
  ].join('\n');
}

/** Revisa que la respuesta de la IA cumpla las reglas. Devuelve null si sirve, o el motivo si no. */
function invalidReply(text) {
  const t = String(text || '').trim();
  if (!t) return 'vacía';
  if (t.length > MAX_REPLY) return 'muy larga';
  if (!t.includes('?')) return 'sin pregunta abierta';
  if (/\$|\bcop\b|\busd\b|\bmil pesos\b|\bmill[oó]n/i.test(t)) return 'trae precio';
  if (/https?:\/\/|www\.|wa\.me|\.com\b/i.test(t)) return 'trae link';
  return null;
}

function parseAi(raw) {
  const m = String(raw || '').match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch (_) { return null; }
}

/**
 * Decide qué hacer con un comentario. No llama a ninguna red: solo devuelve la decisión.
 * @returns {Promise<{action:'REPLY'|'SKIP', publicText?, privateText?, keyword?, reason?}>}
 */
async function decide(comment, { ai, turn = 0 } = {}) {
  const keyword = detectKeyword(comment.text);
  if (keyword) return { action: 'REPLY', keyword, ...keywordReply(comment, keyword, turn) };
  const skip = skipReason(comment.text);
  if (skip) return { action: 'SKIP', reason: skip };
  let parsed = null;
  try { parsed = parseAi(await ai(buildPrompt(comment))); } catch (_) { parsed = null; }
  if (parsed && parsed.accion === 'SALTAR') return { action: 'SKIP', reason: `IA: ${String(parsed.motivo || 'tema delicado').slice(0, 200)}` };
  const candidate = parsed && parsed.respuesta;
  const bad = invalidReply(candidate);
  if (!bad) return { action: 'REPLY', publicText: String(candidate).trim(), privateText: null };
  return { action: 'REPLY', publicText: pick(SAFE_FALLBACKS, turn), privateText: null, reason: `respaldo (IA ${parsed ? bad : 'sin respuesta válida'})` };
}

/** Guarda en social.comment_reply. ON CONFLICT: si dos timbres llegan a la vez, solo uno queda. */
function dbStore(db) {
  return {
    async seen(platform, commentId) {
      const rows = await db.query('SELECT 1 FROM social.comment_reply WHERE platform = $1 AND comment_id = $2', [platform, commentId]);
      return rows.length > 0;
    },
    async record(c, r) {
      await db.query(
        `INSERT INTO social.comment_reply (platform, comment_id, post_id, author, comment_text, action, keyword, reply_text, private_sent, reason)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (platform, comment_id) DO NOTHING`,
        [c.platform, c.commentId, c.postId || null, c.author || null, c.text || null, r.action, r.keyword || null, r.replyText || null, !!r.privateSent, r.reason || null]
      );
    }
  };
}

/**
 * Atiende un comentario de punta a punta: revisa si ya se atendió, decide, responde y lo anota.
 * deps: { store, ai, api: { replyPublic, replyPrivate }, turn, dryRun }
 */
async function handleComment(comment, deps) {
  const { store, api } = deps;
  if (await store.seen(comment.platform, comment.commentId)) return { status: 'ya-atendido' };
  const d = await decide(comment, deps);
  if (d.action === 'SKIP') {
    await store.record(comment, { action: 'SKIPPED', reason: d.reason });
    return { status: 'saltado', reason: d.reason };
  }
  if (deps.dryRun) return { status: 'prueba', ...d };
  try {
    await api.replyPublic(comment, d.publicText);
  } catch (e) {
    await store.record(comment, { action: 'FAILED', keyword: d.keyword, replyText: d.publicText, reason: String(e.message).slice(0, 300) });
    return { status: 'error', reason: e.message };
  }
  let privateSent = false;
  let reason = d.reason || null;
  if (d.privateText) {
    try { await api.replyPrivate(comment, d.privateText); privateSent = true; } catch (e) { reason = `privado falló: ${String(e.message).slice(0, 200)}`; }
  }
  await store.record(comment, { action: 'REPLIED', keyword: d.keyword, replyText: d.publicText, privateSent, reason });
  return { status: 'respondido', keyword: d.keyword || null, privateSent, publicText: d.publicText, reason };
}

/** Atiende una lista (la revisión de YouTube), con tope por corrida. */
async function handleBatch(comments, deps, { max = 20 } = {}) {
  const results = [];
  let turn = deps.turn || 0;
  for (const c of comments) {
    if (results.filter((r) => r.status === 'respondido').length >= max) break;
    results.push({ comment: c, ...(await handleComment(c, { ...deps, turn: turn++ })) });
  }
  return results;
}

/** Resumen corto para Telegram: solo lo que Johan debe saber (quién pidió GUÍA/MAC, errores). */
function summarize(results) {
  const replied = results.filter((r) => r.status === 'respondido');
  const leads = replied.filter((r) => r.keyword);
  const errors = results.filter((r) => r.status === 'error');
  if (!replied.length && !errors.length) return null;
  const lines = [`💬 Comentarios: ${replied.length} respondidos`];
  for (const l of leads) lines.push(`🔔 ${l.comment.platform}: ${l.comment.author || 'alguien'} pidió ${l.keyword}${l.privateSent ? ' (privado enviado)' : ''}`);
  for (const e of errors) lines.push(`❌ ${e.comment.platform}: ${String(e.reason).slice(0, 120)}`);
  return lines.join('\n');
}

module.exports = { TEXTOS_TIKTOK_GUIA, decide, handleComment, handleBatch, summarize, dbStore, detectKeyword, skipReason, invalidReply, keywordReply, buildPrompt, firstName };
