require('dotenv').config();

const { createWebhookServer } = require('../services/social/webhookServer');
const { summarize, dbStore } = require('../services/social/commentAgent');
const { crearFila } = require('../services/social/filaComentarios');
const comments = require('../services/social/connectors/socialComments');
const notifier = require('../services/notifier');
const db = require('../services/social/db');
const { geminiModel } = require('../services/aiModel');

/**
 * Proceso siempre prendido (PM2: agentvents-webhooks) que recibe el "timbre" de Meta y responde los comentarios de
 * Instagram y Facebook en segundos. Avisa por Telegram (Jarvis) cuando alguien pide GUÍA/MAC o algo falla.
 */
function geminiAi() {
  const { GoogleGenerativeAI } = require('@google/generative-ai');
  const model = new GoogleGenerativeAI(process.env.GEMINI_API_KEY).getGenerativeModel({ model: geminiModel() });
  return async (prompt) => (await model.generateContent(prompt)).response.text();
}

function main() {
  const port = Number(process.env.SOCIAL_WEBHOOK_PORT || 3100);
  const required = ['META_WEBHOOK_VERIFY_TOKEN', 'META_APP_SECRET', 'FB_PAGE_ACCESS_TOKEN'];
  const missing = required.filter((k) => !process.env[k]);
  if (missing.length) {
    console.error(`[webhook] faltan variables: ${missing.join(', ')} — no arranco`);
    process.exit(78); // 78 = "configuración incompleta": PM2 no lo reinicia en bucle
  }
  const deps = {
    store: dbStore(db),
    ai: geminiAi(),
    api: { replyPublic: comments.replyPublic, replyPrivate: comments.replyPrivate },
    dryRun: process.env.COMMENT_AGENT_DRY_RUN === '1'
  };
  // Fila (29 dic 2026): los comentarios se apuntan en la base al llegar y los atienden pocos a la vez, con reintentos.
  // COMMENT_AGENT_CONCURRENCIA (2) y COMMENT_AGENT_PAUSA_MS (1000) se ajustan en el .env si Meta frena.
  const fila = crearFila({
    deps,
    concurrencia: Number(process.env.COMMENT_AGENT_CONCURRENCIA || 2),
    pausaMs: Number(process.env.COMMENT_AGENT_PAUSA_MS || 1000),
    alTerminar: async (results) => {
      for (const r of results) console.log(`[webhook] ${r.comment.platform} ${r.comment.commentId}: ${r.status}${r.reason ? ` (${r.reason})` : ''}`);
      const text = summarize(results.filter((r) => r.keyword || r.status === 'error' || r.status === 'perdido'));
      // Un comentario con GUÍA o MAC es alguien esperando: urgente. Uno que se perdió tras 3 intentos, también.
      if (text) await notifier.urgente(text).catch(() => {});
    }
  });
  const server = createWebhookServer({
    verifyToken: process.env.META_WEBHOOK_VERIFY_TOKEN,
    appSecret: process.env.META_APP_SECRET,
    pageId: process.env.FB_PAGE_ID || '',
    igId: process.env.IG_BUSINESS_ACCOUNT_ID || '',
    onComments: (list) => fila.recibir(list)
  });
  fila.arrancar();
  server.listen(port, '127.0.0.1', () => console.log(`[webhook] escuchando en 127.0.0.1:${port}/hooks/meta`));
}

main();
