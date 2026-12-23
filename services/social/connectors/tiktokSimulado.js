/**
 * Datos de TikTok INVENTADOS para el modo simulado. Siempre devuelven lo mismo, así las pruebas y las demostraciones
 * no gastan plata ni tocan TikTok. Tienen la misma forma que lo que entrega el actor de Apify, para que el resto del
 * código no note la diferencia. Nunca se guardan en la base.
 */

const AUTORES = [
  { name: 'estudio_pilates_demo', fans: 4200, id: 'a1', video: 120 },
  { name: 'unas_y_cejas_demo', fans: 18000, id: 'a2', video: 300 },
  { name: 'barberia_demo', fans: 900, id: 'a3', video: 45 }
];

const TEXTOS = [
  'Así contesto 50 mensajes de WhatsApp sin soltar a mis alumnas #pilates #emprendedora',
  'POV: son las 10 pm y sigues contestando "¿hay cupo mañana?" #negociopropio',
  'El error que me hacía perder citas cada semana #uñas #salondebelleza',
  'Recordatorio automático: mis clientas ya no faltan #citas #whatsappbusiness',
  'Mi día como dueña de estudio (sin recepcionista) #pilatesreformer',
  'Tutorial: mensaje de ausencia en WhatsApp Business en 30 segundos #tips'
];

/** Vistas fijas por posición: hay un par de videos que se salen mucho de lo normal (los "virales"). */
const VISTAS = [3400, 2900, 61000, 3100, 2700, 15500, 3300, 2500, 3600, 2800, 9100, 3000];

function item(i, author) {
  const plays = VISTAS[i % VISTAS.length];
  return {
    id: `sim-${author.id}-${i}`,
    text: TEXTOS[i % TEXTOS.length],
    createTimeISO: new Date(Date.UTC(2026, 11, 1 + (i % 15), 15)).toISOString(),
    webVideoUrl: `https://www.tiktok.com/@${author.name}/video/sim-${author.id}-${i}`,
    playCount: plays,
    diggCount: Math.round(plays * 0.08),
    commentCount: Math.round(plays * 0.006),
    shareCount: Math.round(plays * 0.01),
    collectCount: Math.round(plays * 0.012),
    videoMeta: { duration: 15 + (i % 4) * 10 },
    authorMeta: author
  };
}

function profileItems(handle) {
  const author = AUTORES.find((a) => a.name === handle) || { ...AUTORES[0], name: handle || AUTORES[0].name };
  return Array.from({ length: 12 }, (_, i) => item(i, author));
}

function searchItems(terms) {
  const out = [];
  terms.forEach((_, t) => {
    AUTORES.forEach((author, a) => {
      for (let k = 0; k < 4; k += 1) out.push(item(t * 12 + a * 4 + k, author));
    });
  });
  return out;
}

module.exports = { profileItems, searchItems, AUTORES };
