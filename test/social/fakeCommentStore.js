/** Dobles para las pruebas del agente de comentarios: base en memoria, Meta falsa e IA simulada. */

// IA simulada: nunca se gastan tokens reales en pruebas.
const aiSays = (obj) => async () => (typeof obj === 'string' ? obj : JSON.stringify(obj));
const IG = (text, extra = {}) => ({ platform: 'instagram', commentId: 'c1', postId: 'p1', postText: 'Punch', author: 'isabelcristina', text, ...extra });

/** Base en memoria que imita la fila de social.comment_reply (tomar = reclamar de forma atómica). */
function memoryStore({ clock = () => Date.now() } = {}) {
  const rows = new Map();
  const k = (c) => `${c.platform}:${c.commentId}`;
  return {
    rows,
    async seen(p, id) { const r = rows.get(`${p}:${id}`); return !!r && ['REPLIED', 'SKIPPED', 'DEAD'].includes(r.action); },
    async apuntar(list) { for (const c of list) if (!rows.has(k(c))) rows.set(k(c), { action: 'PENDING', attempts: 0, comment: c }); },
    async tomar(c) {
      const r = rows.get(k(c));
      if (!r) { rows.set(k(c), { action: 'PENDING', attempts: 1, comment: c }); return 1; }
      const libre = (r.action === 'PENDING' && r.attempts === 0) || (r.action === 'FAILED' && r.nextTryAt && r.nextTryAt.getTime() <= clock());
      if (!libre) return null;
      r.action = 'PENDING'; r.attempts += 1;
      return r.attempts;
    },
    async record(c, r) { const prev = rows.get(k(c)) || { attempts: 1 }; rows.set(k(c), { ...prev, ...r, comment: c }); },
    async soltar(c) { if (rows.get(k(c)) && rows.get(k(c)).action === 'PENDING') rows.delete(k(c)); },
    async pendientes() {
      return [...rows.values()].filter((r) => r.action === 'FAILED' && r.nextTryAt && r.nextTryAt.getTime() <= clock()).map((r) => r.comment);
    }
  };
}
function fakeApi({ failPublic = false, failPrivate = false } = {}) {
  const calls = { public: [], private: [] };
  return {
    calls,
    async replyPublic(c, t) { if (failPublic) throw new Error('token vencido'); calls.public.push([c.commentId, t]); },
    async replyPrivate(c, t) { if (failPrivate) throw new Error('fuera de la ventana'); calls.private.push([c.commentId, t]); }
  };
}

module.exports = { memoryStore, fakeApi, aiSays, IG };
