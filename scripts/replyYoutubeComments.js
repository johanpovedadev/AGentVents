require('dotenv').config();

const { handleBatch, summarize, dbStore } = require('../services/social/commentAgent');
const comments = require('../services/social/connectors/socialComments');
const notifier = require('../services/notifier');
const db = require('../services/social/db');
const { geminiModel } = require('../services/aiModel');

/**
 * YouTube no tiene "timbre" para comentarios: esta tarea revisa cada 15 minutos (PM2: agentvents-youtube-comentarios)
 * y responde los comentarios nuevos sin respuesta del canal. Sale con 78 si falta la conexión OAuth.
 */
async function main() {
  const found = await comments.youtubeComments();
  if (found.skipped) { console.log(`[youtube] ${found.skipped}`); process.exitCode = 78; return; }
  if (!found.comments.length) { console.log('[youtube] sin comentarios nuevos'); return; }
  const { GoogleGenerativeAI } = require('@google/generative-ai');
  const model = new GoogleGenerativeAI(process.env.GEMINI_API_KEY).getGenerativeModel({ model: geminiModel() });
  const deps = {
    store: dbStore(db),
    ai: async (p) => (await model.generateContent(p)).response.text(),
    api: { replyPublic: (c, t) => comments.replyPublic(c, t, { youtubeToken: found.accessToken }), replyPrivate: async () => null },
    dryRun: process.env.COMMENT_AGENT_DRY_RUN === '1',
    turn: new Date().getMinutes()
  };
  const results = await handleBatch(found.comments, deps, { max: 20 });
  for (const r of results) console.log(`[youtube] ${r.comment.commentId}: ${r.status}${r.reason ? ` (${r.reason})` : ''}`);
  const text = summarize(results.filter((r) => r.keyword || r.status === 'error'));
  if (text) await notifier.broadcast(text);
}

main()
  .catch(async (e) => { console.error(e.message); await notifier.broadcast(`❌ Agente de comentarios de YouTube falló: ${e.message}`).catch(() => {}); process.exitCode = 1; })
  .finally(() => db.close());
