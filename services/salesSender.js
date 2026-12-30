/**
 * Envío del plan de ventas desde el servidor de Oracle, por el WhatsApp del 313 en Evolution (Johan, 20 dic 2026:
 * "pásalo", "que sean menos, por ahí 5 diarios y seguimientos").
 *
 * En fácil: a las 6 a. m. el plan de seguimiento deja en el servidor los mensajes del día (S = seguimiento, N = negocio
 * nuevo, P = promo). Esta tarea los revisa uno por uno con las mismas reglas de la tarea del PC y manda los que pasan,
 * como persona: primero los seguimientos, con pausas distintas de 4 a 9 minutos entre mensajes y solo en horario de
 * oficina. Lo que no pasa se salta y se le cuenta a Johan por Telegram. Nada se reescribe: sale el texto exacto del plan.
 *
 * Reglas nuevas (20 dic 2026):
 *  - Máximo 5 negocios nuevos al día (VENTAS_NUEVOS_DIA).
 *  - A quien ya lleva 2 seguimientos enviados (VENTAS_MAX_SEGUIMIENTOS) no se le vuelve a mandar lo mismo: queda en
 *    "para revisar" y el plan de la mañana le propone a Johan un mensaje nuevo con una oferta de valor.
 *  - Sigue la regla del 15 dic: el seguimiento solo sale si el contacto respondió alguna vez.
 *
 * Reglas nuevas (21 dic 2026, Johan: "está reenviando mensajes a los que respondieron con el auto mensaje" y "por
 * ahora el precio no lo vamos a mostrar"):
 *  - "Respondió" quiere decir que respondió una PERSONA. Un saludo automático de WhatsApp Business no cuenta: la IA lee
 *    la conversación y lo decide (services/respuestaReal.js). Sin IA no se da por hecho y no sale el seguimiento.
 *  - Antes de escribirle a un negocio "nuevo" se mira el chat del 313 en Evolution, no solo el CRM: la campaña por CSV
 *    de agosto no quedó en el CRM, y así le volvimos a escribir a Taavá Studio como si no lo conociéramos.
 *  - Ningún mensaje sale con precio ni con oferta (gratis, cupos de fundador, descuentos, promos) hasta que Johan decida.
 *
 * Reglas nuevas (30 dic 2026, Johan: "podemos pasar ese proceso a tu computador, de enviar los mensajes"):
 *  - Lo que Johan aprobó a mano en el CRM (services/ventasAprobados.js) sale de primero, con las mismas revisiones.
 *  - El interruptor se prende y se apaga en el servidor (scripts/enviarPlanVentas.js --prender / --apagar).
 *  - En los festivos de fecha fija (1 de enero, 25 de diciembre…) no se le escribe a nadie.
 *
 * Técnico: orquestador con dependencias inyectadas (cliente del CRM, WhatsApp, almacén, reloj, espera, azar, aviso) para
 * probarlo sin red ni IA. Para recordarlo: "valida, espera, manda, anota".
 */

const fs = require('fs');
const path = require('path');
const { respondioDeVerdad } = require('./respuestaReal');

const MAX_NUEVOS = 5;
const MAX_SEGUIMIENTOS = 2;
const PAUSA_MIN_MS = 4 * 60 * 1000;
const PAUSA_MAX_MS = 9 * 60 * 1000;
const CERRADOS = new Set(['CLIENTE_ACTIVO', 'NO_INTERESADO', 'SIN_WHATSAPP', 'PERDIDO', 'CERRADO_GANADO', 'CERRADO_PERDIDO']);
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
// Franjas de envío, hora de Bogotá, lunes a viernes (mismas de la tarea del PC). Nunca después de las 6 p. m.
const FRANJAS = [[9 * 60 + 30, 11 * 60 + 30], [14 * 60 + 30, 17 * 60 + 30]];

// Festivos de Colombia que caen siempre el mismo día. Los que se mueven al lunes (ley Emiliani) no están.
const FESTIVOS_FIJOS = new Set(['01-01', '05-01', '07-20', '08-07', '12-08', '12-25']);

// ---- Reloj de Bogotá (UTC-5 fijo, sin horario de verano) ------------------------------------------------------------

function bogota(now) {
  const d = new Date(now.getTime() - 5 * 3600000);
  return { dia: d.getUTCDay(), minutos: d.getUTCHours() * 60 + d.getUTCMinutes(), fecha: d.toISOString().slice(0, 10) };
}

/** ¿Se puede mandar ya? Si no, cuántos ms faltan para la próxima franja de HOY (null = hoy ya no). */
function ventana(now) {
  const b = bogota(now);
  if (b.dia === 0 || b.dia === 6 || FESTIVOS_FIJOS.has(b.fecha.slice(5))) return { ahora: false, esperaMs: null };
  for (const [ini, fin] of FRANJAS) {
    if (b.minutos >= ini && b.minutos < fin) return { ahora: true, esperaMs: 0, cierraEnMs: (fin - b.minutos) * 60000 };
    if (b.minutos < ini) return { ahora: false, esperaMs: (ini - b.minutos) * 60000 };
  }
  return { ahora: false, esperaMs: null };
}

// ---- Validación del mensaje (sin preguntarle a Johan) ---------------------------------------------------------------

function celularColombiano(phone) {
  const d = String(phone || '').replace(/\D/g, '');
  const local = d.length === 12 && d.startsWith('57') ? d.slice(2) : d;
  return /^3\d{9}$/.test(local) ? `57${local}` : null;
}

function sumarDias(fechaIso, n) {
  const d = new Date(`${fechaIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d;
}

/** ¿El texto nombra un día que no cuadra con el calendario? ("sábado 21" si el 21 es lunes; "mañana miércoles" si no). */
function fechaQueNoCuadra(text, today) {
  const t = String(text || '').toLowerCase();
  const nombres = DIAS.map((d) => d.normalize('NFD').replace(/[\u0300-\u036f]/g, ''));
  const plano = t.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  for (const m of plano.matchAll(/\b(manana|hoy)\s+(domingo|lunes|martes|miercoles|jueves|viernes|sabado)\b/g)) {
    const dia = sumarDias(today, m[1] === 'manana' ? 1 : 0).getUTCDay();
    if (nombres[dia] !== m[2]) return `dice "${m[1] === 'manana' ? 'mañana' : 'hoy'} ${m[2]}" y no cuadra`;
  }
  for (const m of plano.matchAll(/\b(domingo|lunes|martes|miercoles|jueves|viernes|sabado)\s+(\d{1,2})\b/g)) {
    const n = Number(m[2]);
    if (n < 1 || n > 31) continue;
    // Ese número de día en este mes o el siguiente (el más cercano hacia adelante).
    const hoy = new Date(`${today}T12:00:00Z`);
    const candidatos = [0, 1].map((k) => new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth() + k, n, 12)))
      .filter((d) => d.getUTCDate() === n && d >= sumarDias(today, -1));
    if (candidatos.length && nombres[candidatos[0].getUTCDay()] !== m[1]) return `dice "${m[1]} ${n}" y no cuadra`;
  }
  return null;
}

/**
 * ¿El mensaje ofrece algo (gratis, cupos de fundador, descuento, promo)? Johan, 21 dic 2026: ni precio ni oferta hasta
 * que él decida. Es la revisión final del texto que ya escribió la IA, igual que la del precio y la de los enlaces.
 */
function traeOferta(text) {
  return /\bgratis\b|\bgratuit|\bsin costo\b|cupos? de fundador|\bfundador(?:es)?\b|primer mes|\bdescuento|\bpromo(?:ci[oó]n)?\b|% ?off\b/i.test(String(text || ''));
}

/** Motivo para NO mandar (texto corto) o null si el mensaje está bien. Mismas reglas de la tarea del PC. */
function motivoDeSalto(item, today) {
  const text = String(item.text || '');
  if (!celularColombiano(item.phone)) return 'teléfono no es celular colombiano';
  if (text.trim().length < 20) return 'mensaje muy corto';
  if (text.length > 700) return 'mensaje muy largo';
  if (/[{}<>]|\[[^\]]*\]|XXX|\bTODO\b/.test(text)) return 'plantilla sin llenar';
  if (/\$|\bCOP\b|\bUSD\b|mil pesos|mill[oó]n|\d+(?:[.,]\d+)?\s?M\b/i.test(text)) return 'trae precio';
  // La promo (P) es la única que puede hablar de oferta, y solo si Johan la prende con VENTAS_PROMO=1.
  if (tipo(item.code) !== 'P' && traeOferta(text)) return 'trae oferta';
  if (/https?:|www\.|\.com\b|\.co\b|wa\.me/i.test(text)) return 'trae enlace';
  if (/service store vip/i.test(text)) return 'trae la firma Service Store VIP';
  const fecha = fechaQueNoCuadra(text, today);
  if (fecha) return `fecha: ${fecha}`;
  return null;
}

// ---- Almacén de lo enviado (en el servidor) -------------------------------------------------------------------------

function fileStore(file = path.join(__dirname, '..', 'data', 'ventas_enviados.json')) {
  return {
    load() {
      try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return {}; }
    },
    save(data) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify(data, null, 1));
    }
  };
}

function seguimientosEnviados(enviados, id) {
  const r = enviados && enviados[id];
  return r && Array.isArray(r.seguimientos) ? r.seguimientos.length : 0;
}

// ---- El interruptor (en el servidor) --------------------------------------------------------------------------------

/**
 * Prendido o apagado. Manda lo que diga el archivo data/ventas_envio.json; si no existe, VENTAS_ENVIO del .env.
 * Va en data/ y no en el .env porque el instalador reemplaza el .env con el del PC y conserva data/: así actualizar el
 * servidor nunca prende ni apaga el envío sin querer. Un archivo dañado cuenta como apagado (falla cerrado).
 */
function interruptor(env = process.env, file = path.join(__dirname, '..', 'data', 'ventas_envio.json')) {
  return {
    prendido() {
      let texto;
      try { texto = fs.readFileSync(file, 'utf8'); } catch (e) { return e.code === 'ENOENT' ? env.VENTAS_ENVIO === '1' : false; }
      try { return JSON.parse(texto).prendido === true; } catch (_) { return false; }
    },
    poner(prendido, now = new Date()) {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, JSON.stringify({ prendido: !!prendido, desde: now.toISOString() }));
    }
  };
}

// ---- El plan del día (lo escribe el plan de seguimiento de las 6 a. m.) ---------------------------------------------

function planFile(today, dir = path.join(__dirname, '..', 'data', 'plan_ventas')) {
  return path.join(dir, `${today}.json`);
}

function leerPlan(today, dir) {
  try { return JSON.parse(fs.readFileSync(planFile(today, dir), 'utf8')); } catch (_) { return null; }
}

function guardarPlan(today, items, dir) {
  const f = planFile(today, dir);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(items, null, 1));
  return f;
}

function tipo(code) {
  return String(code || '').charAt(0).toUpperCase();
}

function dosDiasHabiles(today) {
  let d = new Date(`${today}T12:00:00Z`);
  let n = 0;
  while (n < 2) {
    d = new Date(d.getTime() + 86400000);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) n++;
  }
  return d.toISOString().slice(0, 10);
}

const PARAR = /spam|bloque|block|ban|limit|rate|429/i;

/**
 * Manda el plan del día. Devuelve el resumen (también va a Telegram con `notify`).
 * @param {object} deps { items, today, now(), client, wa, store, sleep(ms), random(), notify(text), maxNuevos, maxSeguimientos }
 */
async function enviarPlan(deps) {
  const {
    items, client, wa, store, sleep, notify, juez,
    now = () => new Date(), random = Math.random,
    maxNuevos = MAX_NUEVOS, maxSeguimientos = MAX_SEGUIMIENTOS
  } = deps;
  const today = deps.today || bogota(now()).fecha;
  const promoApagada = (deps.env || process.env).VENTAS_PROMO !== '1';
  const r = { enviados: [], saltados: [], sinRespuesta: [], soloAutomatico: [], sinWhatsapp: [], paraRevisar: [], errores: [], parado: null };

  const cerrar = async (lineaExtra) => {
    const texto = resumen(r, today, lineaExtra);
    if (notify) {
      try { await notify(texto); } catch (_) { /* el aviso es un extra */ }
    }
    return { ...r, texto };
  };

  if (!Array.isArray(items) || !items.length) return cerrar('No hay plan de ventas de hoy en el servidor: no se envió nada.');

  try {
    if (!(await wa.isConnected())) {
      r.parado = 'el 313 no está conectado en Evolution';
      return cerrar('⚠️ El 313 no está conectado en Evolution, no se envió nada. En Jarvis: /vincular johan313');
    }
  } catch (e) {
    r.parado = `no pude hablar con Evolution (${e.message})`;
    return cerrar(`⚠️ No pude hablar con Evolution, no se envió nada.`);
  }

  // Orden: promo y seguimientos primero, luego los nuevos (en orden de código). Máximo de nuevos al día.
  // Antes que todos, los que Johan aprobó a mano.
  const orden = (it) => (it.aprobado ? -1 : { P: 0, S: 1, N: 2 }[tipo(it.code)] ?? 3);
  const lista = [...items].sort((a, b) => orden(a) - orden(b) || String(a.code).localeCompare(String(b.code), 'es', { numeric: true }));
  const enviados = store.load() || {};
  const vistosTexto = new Set();
  const vistosTel = new Set();
  let nuevos = 0;
  let mandadosAntes = 0;

  for (const it of lista) {
    const t = tipo(it.code);
    const tel = celularColombiano(it.phone);
    const saltar = (motivo) => r.saltados.push(`${it.code} ${motivo}`);

    let motivo = motivoDeSalto(it, today);
    if (!motivo && t === 'P' && promoApagada) motivo = 'la promo está apagada (VENTAS_PROMO distinto de 1)';
    const textoNorm = String(it.text || '').trim().toLowerCase();
    if (!motivo && vistosTexto.has(textoNorm)) motivo = 'mensaje repetido en el plan';
    if (!motivo && tel && vistosTel.has(tel)) motivo = 'teléfono repetido en el plan';
    vistosTexto.add(textoNorm);
    if (tel) vistosTel.add(tel);
    if (!motivo && t === 'N' && (it.lastOutreachSentAt || CERRADOS.has(it.stage))) motivo = 'ya contactado o cerrado';
    const antes = enviados[it.prospectId];
    if (!motivo && t === 'N' && antes && antes.nuevo) motivo = `ya se le envió el ${antes.nuevo}`;
    if (!motivo && t === 'N' && nuevos >= maxNuevos) motivo = `ya van ${maxNuevos} nuevos hoy`;
    if (!motivo && t !== 'N' && String(it.lastOutreachSentAt || '').slice(0, 10) === today) motivo = 'ya se le escribió hoy';
    if (motivo) { saltar(motivo); continue; }

    // Historial de chat del CRM (la escucha del 313 lo llena): decide seguimiento y "ya contactado".
    let mensajes = [];
    try {
      const h = await client.listMessages(it.prospectId);
      mensajes = h && h.success && Array.isArray(h.data) ? h.data : [];
    } catch (_) { mensajes = []; }
    if (t === 'N' && mensajes.length) { saltar('ya tiene chat de antes'); continue; }
    if (t === 'N') {
      // El CRM no tiene todo: la campaña por CSV de agosto escribió desde el 313 sin pasar por el CRM. Se mira el chat
      // del 313 en Evolution; si no se puede mirar, no se escribe (mejor un día tarde que escribirle dos veces).
      let previos = null;
      try { previos = typeof wa.historial === 'function' ? await wa.historial(tel) : null; } catch (_) { previos = null; }
      if (previos === null) { saltar('no pude revisar si ya hay chat en el 313'); continue; }
      if (previos > 0) {
        saltar('ya le habíamos escrito por el 313 (no estaba en el CRM)');
        try { await client.updateNextAction(it.prospectId, 'Revisar: ya tenía chat en el 313 de antes (campaña por CSV); no es negocio nuevo', '2027-12-31'); } catch (_) { /* extra */ }
        try { await client.addNote(it.prospectId, `NO ENVIADO ${today} ${it.code}: ya había chat en el 313 antes del CRM; no se le escribe como negocio nuevo.`); } catch (_) { /* extra */ }
        continue;
      }
    }
    if (t !== 'N') {
      const resp = await respondioDeVerdad(mensajes, { juez });
      if (resp.real === null) { saltar(`no sé si respondió una persona (${resp.motivo})`); continue; }
      if (!resp.real) {
        const soloAuto = mensajes.some((m) => m && m.direction === 'INBOUND');
        (soloAuto ? r.soloAutomatico : r.sinRespuesta).push(it.code);
        const paso = soloAuto
          ? `Sin seguimiento: solo contestó su mensaje automático (${resp.motivo})`
          : 'Sin seguimiento: no respondió el primer mensaje';
        try { await client.updateNextAction(it.prospectId, paso, '2027-12-31'); } catch (_) { /* extra */ }
        continue;
      }
      const n = seguimientosEnviados(enviados, it.prospectId);
      if (n >= maxSeguimientos) { r.paraRevisar.push(`${it.code} ${it.businessName || ''}`.trim()); continue; }
    }

    // Horario: espera la franja de hoy; si ya pasó, para.
    const v = ventana(now());
    if (!v.ahora) {
      if (v.esperaMs === null) { r.parado = 'se acabó el horario de envío'; r.saltados.push(`${it.code} fuera de horario`); break; }
      await sleep(v.esperaMs);
    }
    if (mandadosAntes > 0) await sleep(PAUSA_MIN_MS + Math.floor(random() * (PAUSA_MAX_MS - PAUSA_MIN_MS)));
    if (!ventana(now()).ahora) { r.parado = 'se acabó el horario de envío'; r.saltados.push(`${it.code} fuera de horario`); break; }

    try {
      const existe = await wa.hasWhatsapp(tel);
      if (existe === false) {
        r.sinWhatsapp.push(it.code);
        try { await client.updateStage(it.prospectId, 'SIN_WHATSAPP'); } catch (_) { /* extra */ }
        continue;
      }
      await wa.sendText(tel, it.text);
    } catch (e) {
      const texto = `${e.message} ${e.detalle || ''}`;
      if (e.status === 401 || e.status === 403 || PARAR.test(texto)) {
        r.parado = `WhatsApp avisó un posible bloqueo o límite (${e.message})`;
        r.errores.push(`${it.code} ${e.message}`);
        break;
      }
      r.errores.push(`${it.code} ${e.message}`);
      continue;
    }
    mandadosAntes++;
    if (t === 'N') nuevos++;
    r.enviados.push(it.code);
    const reg = enviados[it.prospectId] || { nuevo: null, seguimientos: [] };
    if (t === 'N') reg.nuevo = today; else reg.seguimientos = [...(reg.seguimientos || []), today];
    enviados[it.prospectId] = reg;
    store.save(enviados);

    const paso = t === 'N'
      ? 'Técnica de preguntas: falta la pregunta 1 (qué quiere resolver)'
      : 'Ver si respondió al seguimiento y acordar el siguiente paso';
    for (const [nombre, fn] of [
      ['outreach-sent', () => client.markOutreachSent(it.prospectId, now().toISOString())],
      ['next-action', () => client.updateNextAction(it.prospectId, paso, dosDiasHabiles(today))],
      ['nota', () => client.addNote(it.prospectId, `ENVIADO ${today} ${it.code}: ${it.text}`)]
    ]) {
      try {
        const res = await fn();
        if (!res || !res.success) r.errores.push(`${it.code} CRM ${nombre}`);
      } catch (_) { r.errores.push(`${it.code} CRM ${nombre}`); }
    }
  }
  return cerrar();
}

function resumen(r, today, extra) {
  const lineas = [`📤 Ventas por WhatsApp ${today}`];
  if (extra) lineas.push(extra);
  if (r.enviados.length || !extra) lineas.push(`Enviados: ${r.enviados.length}${r.enviados.length ? ` (${r.enviados.join(', ')})` : ''}`);
  if (r.saltados.length) lineas.push(`Saltados: ${r.saltados.join('; ')}`);
  if (r.sinRespuesta.length) lineas.push(`Sin seguimiento porque no respondieron el primero: ${r.sinRespuesta.join(', ')}`);
  if (r.soloAutomatico.length) lineas.push(`Sin seguimiento porque solo contestó su mensaje automático: ${r.soloAutomatico.join(', ')}`);
  if (r.paraRevisar.length) lineas.push(`Para revisar (ya llevan 2 seguimientos, toca mensaje u oferta nueva): ${r.paraRevisar.join(', ')}`);
  if (r.sinWhatsapp.length) lineas.push(`Sin WhatsApp: ${r.sinWhatsapp.join(', ')}`);
  if (r.errores.length) lineas.push(`Errores: ${r.errores.join('; ')}`);
  if (r.parado && !extra) lineas.push(`⛔ Paré: ${r.parado}`);
  return lineas.join('\n');
}

module.exports = {
  enviarPlan, motivoDeSalto, traeOferta, fechaQueNoCuadra, celularColombiano, ventana, bogota, fileStore, seguimientosEnviados, interruptor,
  leerPlan, guardarPlan, planFile, dosDiasHabiles, resumen, MAX_NUEVOS, MAX_SEGUIMIENTOS
};
