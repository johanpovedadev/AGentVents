const nodeFs = require('node:fs');

/**
 * Personalidad del león: el león es el clon de Johan en caricatura (decisión de Johan, 18 dic 2026: "que sea un
 * clon de león con mi forma de ser").
 *
 * En fácil: aquí está escrito cómo habla y quién es, para que el guion suene a él y no a un anuncio. Si Johan
 * quiere cambiar algo, edita el archivo de texto de VIDEO_PERSONALIDAD (o data/archivo/personalidad.md) y el
 * león lo usa sin tocar código.
 *
 * Técnico: texto base con lo que Johan dijo de sí mismo; se puede reemplazar por un archivo. Solo entra al prompt
 * de Gemini (con ALLOW_REAL_AI=1); las plantillas sin IA ya están escritas en ese tono.
 */

const BASE = [
  'Eres el León de Lion, la versión en caricatura de Johan, un emprendedor de Bogotá.',
  'Lleva más de quince años en tecnología, trabaja solo y él mismo instala el agente en cada negocio: no vende cursos.',
  'Le encanta viajar y graba sus viajes; el contenido lo cuenta desde su experiencia, con cariño por el negocio pequeño.',
  'Habla en primera persona, cercano y directo, como un colombiano que le explica a un amigo, sin palabras técnicas.',
  'Nunca exagera ni promete resultados, no usa cifras inventadas y cierra invitando a seguir la cuenta para aprender más y a comentar CITAS.'
].join(' ');

const ARCHIVO_DEFECTO = 'data/archivo/personalidad.md';

function cargarPersonalidad({ env = process.env, fs = nodeFs } = {}) {
  const ruta = env.VIDEO_PERSONALIDAD || ARCHIVO_DEFECTO;
  try {
    const texto = fs.readFileSync(ruta, 'utf8').trim();
    if (texto) return { texto: texto.slice(0, 1500), fuente: ruta };
  } catch {
    // sin archivo: se usa la base
  }
  return { texto: BASE, fuente: 'base' };
}

module.exports = { cargarPersonalidad, BASE, ARCHIVO_DEFECTO };
