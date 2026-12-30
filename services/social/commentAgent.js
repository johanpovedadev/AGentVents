/**
 * Agente de comentarios de redes (Johan, 12 dic 2026): "cada vez que comenten, de una vez respondan a la persona,
 * con algo que tenga que ver con lo que dijo, generando que escriban más comentarios".
 *
 * En fácil: le llega un comentario (por el "timbre" de Meta o revisando YouTube) y decide:
 *   1. ¿Ya lo respondimos? → no hace nada (idempotencia: apretar el ascensor 5 veces lo llama una vez).
 *   2. ¿Trae palabra clave (GUÍA o CITAS, MAC, FUNDADOR)? → plantilla fija: respuesta pública + privado con el WhatsApp 313.
 *      CITAS es el cierre de los videos desde el 29 dic 2026 ("síguenos para aprender más y comenta CITAS") y sigue el
 *      mismo camino que GUÍA: el privado lleva al 313 con el texto GUÍA, así el agente de prospectos no cambia.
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

/**
 * "citas" es una palabra común ("manejo mis citas en papel"), así que solo cuenta como pedido cuando el comentario es
 * casi solo esa palabra ("Citas", "citas 🙌", "CITAS!!") o cuando viene escrita en MAYÚSCULAS dentro de una frase.
 */
function pideCitas(text) {
  const t = String(text || '');
  const solo = t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z\s]/g, ' ').trim().split(/\s+/);
  if (solo.length && solo.every((w) => w === 'citas' || w === 'cita')) return true;
  return /(^|[^A-Za-z0-9])CITAS?([^A-Za-z0-9]|$)/.test(t);
}

/**
 * ¿El comentario menciona "cita(s)" aunque no sea un pedido claro? ("Citas por favor", "info citas", "quiero citas").
 * Ahí no decide una regla de palabras: le preguntamos a la IA si la persona está pidiendo lo que promete el video
 * (30 dic 2026, regla de Johan: no más parches, la IA debe entender). Solo en estos casos la IA puede activar el flujo
 * GUÍA, así un comentario cualquiera nunca termina en un privado que nadie pidió.
 */
function mencionaCitas(text) {
  const t = String(text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return /(^|[^a-z0-9])citas?([^a-z0-9]|$)/.test(t);
}

function detectKeyword(text) {
  const t = String(text || '');
  const hit = KEYWORDS.find((k) => k.re.test(t));
  if (hit) return hit.key;
  return pideCitas(t) ? 'GUIA' : null;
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
    '- Los videos cierran pidiendo "comenta CITAS" para recibir gratis los 3 mensajes que evitan que dejen plantado a',
    '  un negocio en una cita. Si la persona está pidiendo eso (por ejemplo "Citas por favor", "info citas", "quiero',
    '  citas"), devuelve {"accion":"PIDE_GUIA"}. Si solo cuenta algo de sus citas ("manejo mis citas en papel"), no lo es.',
    'Devuelve SOLO un JSON: {"accion":"RESPONDER","respuesta":"..."}, {"accion":"PIDE_GUIA"} o {"accion":"SALTAR","motivo":"..."}.',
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
  if (parsed && parsed.accion === 'PIDE_GUIA' && mencionaCitas(comment.text)) {
    return { action: 'REPLY', keyword: 'GUIA', ...keywordReply(comment, 'GUIA', turn), reason: 'IA: pide lo de CITAS' };
  }
  if (parsed && parsed.accion === 'SALTAR') return { action: 'SKIP', reason: `IA: ${String(parsed.motivo || 'tema delicado').slice(0, 200)}` };
  const candidate = parsed && parsed.respuesta;
  const bad = invalidReply(candidate);
  if (!bad) return { action: 'REPLY', publicText: String(candidate).trim(), privateText: null };
  return { action: 'REPLY', publicText: pick(SAFE_FALLBACKS, turn), privateText: null, reason: `respaldo (IA ${parsed ? bad : 'sin respuesta válida'})` };
}

/**
 * Reintentos con espera que crece (backoff): 1 min y luego 5 min. Al tercer fallo el comentario pasa a la bandeja de
 * fallidos (DEAD, en inglés "dead-letter queue") y se le avisa a Johan.
 */
const MAX_INTENTOS = 3;
const ESPERAS_MS = [60 * 1000, 5 * 60 * 1000];
/** Un PENDING que nadie tocó en este tiempo es de un proceso que se cayó: se vuelve a tomar. */
const PENDIENTE_HUERFANO_MIN = 5;

function esperaReintento(intento) {
  return ESPERAS_MS[Math.min(Math.max(intento - 1, 0), ESPERAS_MS.length - 1)];
}

/**
 * La tabla social.comment_reply es a la vez el registro y la fila de trabajo (cola en Postgres):
 *   apuntar(lista) → anota los comentarios como PENDING apenas llegan, ANTES de pensar la respuesta. Si el programa se
 *                    cae, siguen anotados y el barrido (pendientes) los retoma. Es "persistir primero".
 *   tomar(c)       → reclama un comentario de forma atómica (un solo INSERT ... ON CONFLICT DO UPDATE ... WHERE): si dos
 *                    avisos del mismo comentario llegan a la vez, solo uno gana. Devuelve el número de intento o null.
 *   record(c, r)   → deja el resultado (REPLIED, SKIPPED, FAILED con next_try_at, DEAD).
 *   soltar(c)      → en modo prueba, borra el PENDING para que una corrida real sí conteste.
 *   pendientes(n)  → lo que toca reintentar ya: FAILED vencidos y PENDING huérfanos (de Instagram y Facebook).
 */
function dbStore(db) {
  const cols = '(platform, comment_id, post_id, author, comment_text, action, attempts, updated_at)';
  return {
    async seen(platform, commentId) {
      const rows = await db.query("SELECT 1 FROM social.comment_reply WHERE platform = $1 AND comment_id = $2 AND action IN ('REPLIED', 'SKIPPED', 'DEAD')", [platform, commentId]);
      return rows.length > 0;
    },
    async apuntar(list) {
      for (const c of list) {
        await db.query(
          `INSERT INTO social.comment_reply ${cols} VALUES ($1,$2,$3,$4,$5,'PENDING',0,now()) ON CONFLICT (platform, comment_id) DO NOTHING`,
          [c.platform, c.commentId, c.postId || null, c.author || null, c.text || null]
        );
      }
    },
    async tomar(c) {
      const rows = await db.query(
        `INSERT INTO social.comment_reply ${cols} VALUES ($1,$2,$3,$4,$5,'PENDING',1,now())
         ON CONFLICT (platform, comment_id) DO UPDATE SET action = 'PENDING', attempts = social.comment_reply.attempts + 1, updated_at = now()
         WHERE (social.comment_reply.action = 'PENDING' AND social.comment_reply.attempts = 0)
            OR (social.comment_reply.action = 'FAILED' AND social.comment_reply.next_try_at <= now())
            OR (social.comment_reply.action = 'PENDING' AND social.comment_reply.updated_at < now() - make_interval(mins => $6))
         RETURNING attempts`,
        [c.platform, c.commentId, c.postId || null, c.author || null, c.text || null, PENDIENTE_HUERFANO_MIN]
      );
      return rows.length ? Number(rows[0].attempts) : null;
    },
    async record(c, r) {
      await db.query(
        `INSERT INTO social.comment_reply (platform, comment_id, post_id, author, comment_text, action, keyword, reply_text, private_sent, reason, next_try_at, attempts, updated_at)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,1,now())
         ON CONFLICT (platform, comment_id) DO UPDATE SET action = EXCLUDED.action, keyword = EXCLUDED.keyword,
           reply_text = EXCLUDED.reply_text, private_sent = EXCLUDED.private_sent, reason = EXCLUDED.reason,
           next_try_at = EXCLUDED.next_try_at, updated_at = now()`,
        [c.platform, c.commentId, c.postId || null, c.author || null, c.text || null, r.action, r.keyword || null, r.replyText || null, !!r.privateSent, r.reason || null, r.nextTryAt || null]
      );
    },
    async soltar(c) {
      await db.query("DELETE FROM social.comment_reply WHERE platform = $1 AND comment_id = $2 AND action = 'PENDING'", [c.platform, c.commentId]);
    },
    async pendientes(limit = 20) {
      const rows = await db.query(
        `SELECT platform, comment_id, post_id, author, comment_text FROM social.comment_reply
         WHERE platform IN ('instagram', 'facebook')
           AND ((action = 'FAILED' AND next_try_at <= now())
             OR (action = 'PENDING' AND attempts = 0 AND updated_at < now() - interval '1 minute')
             OR (action = 'PENDING' AND updated_at < now() - make_interval(mins => $2)))
         ORDER BY created_at LIMIT $1`,
        [limit, PENDIENTE_HUERFANO_MIN]
      );
      return rows.map((r) => ({ platform: r.platform, commentId: r.comment_id, postId: r.post_id, postText: '', author: r.author || '', text: r.comment_text || '' }));
    }
  };
}

/**
 * Atiende un comentario de punta a punta: lo reclama (si otro ya lo tiene o ya se atendió, no hace nada), decide,
 * responde y lo anota. Si la respuesta pública falla, programa el reintento; al tercer fallo va a la bandeja de fallidos.
 * deps: { store, ai, api: { replyPublic, replyPrivate }, turn, dryRun, now }
 */
async function handleComment(comment, deps) {
  const { store, api } = deps;
  const now = deps.now || (() => Date.now());
  const intento = await store.tomar(comment);
  if (intento == null) return { status: 'ya-atendido' };
  const d = await decide(comment, deps);
  if (d.action === 'SKIP') {
    await store.record(comment, { action: 'SKIPPED', reason: d.reason });
    return { status: 'saltado', reason: d.reason };
  }
  if (deps.dryRun) {
    if (store.soltar) await store.soltar(comment);
    return { status: 'prueba', ...d };
  }
  try {
    await api.replyPublic(comment, d.publicText);
  } catch (e) {
    const reason = String(e.message).slice(0, 300);
    if (intento >= MAX_INTENTOS) {
      await store.record(comment, { action: 'DEAD', keyword: d.keyword, replyText: d.publicText, reason });
      return { status: 'perdido', keyword: d.keyword || null, intento, reason: e.message };
    }
    const nextTryAt = new Date(now() + esperaReintento(intento));
    await store.record(comment, { action: 'FAILED', keyword: d.keyword, replyText: d.publicText, reason, nextTryAt });
    return { status: 'reintento', keyword: d.keyword || null, intento, nextTryAt, reason: e.message };
  }
  let privateSent = false;
  let reason = d.reason || null;
  if (d.privateText) {
    try { await api.replyPrivate(comment, d.privateText); privateSent = true; } catch (e) { reason = `privado falló: ${String(e.message).slice(0, 200)}`; }
  }
  await store.record(comment, { action: 'REPLIED', keyword: d.keyword, replyText: d.publicText, privateSent, reason });
  return { status: 'respondido', keyword: d.keyword || null, privateSent, publicText: d.publicText, reason };
}

/**
 * Atiende una lista en orden. `max` es un tope de respuestas por corrida (la revisión de YouTube lo usa: lo que sobra se
 * ve en la siguiente vuelta). `pausaMs` deja un respiro entre respuestas para no pasarse del límite de Meta.
 */
async function handleBatch(comments, deps, { max = 20, pausaMs = 0, dormir = (ms) => new Promise((r) => setTimeout(r, ms)) } = {}) {
  const results = [];
  let turn = deps.turn || 0;
  for (const c of comments) {
    if (results.filter((r) => r.status === 'respondido').length >= max) break;
    const r = { comment: c, ...(await handleComment(c, { ...deps, turn: turn++ })) };
    results.push(r);
    if (pausaMs > 0 && r.status === 'respondido') await dormir(pausaMs);
  }
  return results;
}

/** Resumen corto para Telegram: solo lo que Johan debe saber (quién pidió GUÍA/MAC, errores). */
function summarize(results) {
  const replied = results.filter((r) => r.status === 'respondido');
  const leads = replied.filter((r) => r.keyword);
  const errors = results.filter((r) => r.status === 'error');
  const lost = results.filter((r) => r.status === 'perdido');
  if (!replied.length && !errors.length && !lost.length) return null;
  const lines = [`💬 Comentarios: ${replied.length} respondidos`];
  for (const l of leads) lines.push(`🔔 ${l.comment.platform}: ${l.comment.author || 'alguien'} pidió ${l.keyword}${l.privateSent ? ' (privado enviado)' : ''}`);
  for (const e of errors) lines.push(`❌ ${e.comment.platform}: ${String(e.reason).slice(0, 120)}`);
  for (const p of lost) lines.push(`⚠️ ${p.comment.platform}: no pude responderle a ${p.comment.author || 'alguien'}${p.keyword ? ` (pidió ${p.keyword})` : ''} después de ${MAX_INTENTOS} intentos: ${String(p.reason).slice(0, 120)}. Respóndele tú.`);
  return lines.join('\n');
}

module.exports = { TEXTOS_TIKTOK_GUIA, MAX_INTENTOS, esperaReintento, decide, handleComment, handleBatch, summarize, dbStore, detectKeyword, mencionaCitas, skipReason, invalidReply, keywordReply, buildPrompt, firstName };
