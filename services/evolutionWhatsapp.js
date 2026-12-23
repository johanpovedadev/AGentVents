/**
 * WhatsApp del 313 por Evolution API, desde el servidor de Oracle (dic 2026).
 *
 * En fácil: Evolution ya mantiene vinculado tu 313 en Oracle (la escucha y los estados lo usan). Aquí solo hay cuatro
 * cosas: ver si está conectado, ver si un número tiene WhatsApp, ver si ya hay chat con ese número y mandar UN mensaje de
 * texto. Sin navegador abierto,
 * así que casi no gasta memoria.
 *
 * Técnico: REST contra el contenedor lion-evolution (127.0.0.1:8090) con el encabezado `apikey`. Endpoints de
 * Evolution v2: GET /instance/connectionState/{inst}, POST /chat/whatsappNumbers/{inst}, POST /chat/findMessages/{inst}, POST /message/sendText/{inst}.
 * Para recordarlo: "Evolution es el teléfono; nosotros solo marcamos".
 *
 * Config: EVOLUTION_URL (por defecto http://127.0.0.1:8090), EVOLUTION_APIKEY, EVOLUTION_INSTANCE (johan313).
 */

function evolutionConfig(env = process.env) {
  return {
    url: String(env.EVOLUTION_URL || 'http://127.0.0.1:8090').replace(/\/+$/, ''),
    apikey: String(env.EVOLUTION_APIKEY || '').trim(),
    instance: String(env.EVOLUTION_INSTANCE || '').trim()
  };
}

function createEvolutionWhatsapp(cfg = evolutionConfig(), { fetchImpl = globalThis.fetch, timeoutMs = 30000 } = {}) {
  if (!cfg.apikey || !cfg.instance) throw new Error('Evolution: faltan EVOLUTION_APIKEY o EVOLUTION_INSTANCE');
  const inst = encodeURIComponent(cfg.instance);
  const base = String(cfg.url || '').replace(/\/+$/, '');

  async function call(method, route, body) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetchImpl(`${base}${route}`, {
        method,
        headers: { apikey: cfg.apikey, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal
      });
      const text = await res.text();
      let data = null;
      try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
      if (!res.ok) {
        const detalle = typeof data === 'string' ? data : JSON.stringify(data || {});
        const err = new Error(`Evolution ${route.split('/')[1]} respondió ${res.status}`);
        err.status = res.status;
        err.detalle = detalle.slice(0, 300);
        throw err;
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    instance: cfg.instance,
    async isConnected() {
      const d = await call('GET', `/instance/connectionState/${inst}`);
      return !!(d && d.instance && d.instance.state === 'open');
    },
    /** true si el número tiene WhatsApp, false si no, null si Evolution no supo decir. */
    async hasWhatsapp(number) {
      const d = await call('POST', `/chat/whatsappNumbers/${inst}`, { numbers: [String(number)] });
      const row = Array.isArray(d) ? d[0] : null;
      return row && typeof row.exists === 'boolean' ? row.exists : null;
    },
    /**
     * Cuántos mensajes hay en el chat del 313 con ese número (21 dic 2026). Sirve para no escribirle como "nuevo" a
     * quien ya le habíamos escrito antes por fuera del CRM (la campaña por CSV de agosto). Endpoint de Evolution v2:
     * POST /chat/findMessages/{inst}. Solo ve lo que Evolution guardó del 313 (lo que se sincronizó al vincularlo).
     */
    async historial(number) {
      const d = await call('POST', `/chat/findMessages/${inst}`, {
        where: { key: { remoteJid: `${String(number).replace(/\D/g, '')}@s.whatsapp.net` } },
        page: 1,
        offset: 5
      });
      const m = d && (d.messages || d);
      if (m && typeof m.total === 'number') return m.total;
      if (m && Array.isArray(m.records)) return m.records.length;
      if (Array.isArray(m)) return m.length;
      throw new Error('Evolution: no entendí el historial del chat');
    },
    async sendText(number, text) {
      const d = await call('POST', `/message/sendText/${inst}`, { number: String(number), text: String(text) });
      if (!d || !d.key) throw new Error('Evolution: el mensaje no devolvió confirmación');
      return d;
    }
  };
}

module.exports = { evolutionConfig, createEvolutionWhatsapp };
