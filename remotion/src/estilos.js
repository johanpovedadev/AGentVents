// Estilos y plantillas de prompt reutilizables para los videos de Lion (ADR-033). Solo datos: sin React.
//
// En fácil: un estilo es la "ropa" del video (colores, letra, cómo pasa de una toma a otra). Así la oficina
// elige uno por nombre y todos los videos de esa línea se ven de la misma familia.
// Las plantillas son instrucciones listas para pedirle a la IA un guion por tomas, con las emociones de Lion.
//
// Ideas tomadas, en palabras propias, de leer tres colecciones públicas: ClaudeAnimationBase (MIT), Opus Video
// Prompts de joeseesun (sin licencia: no se copió ningún texto) y Awesome Opus 5.5 Videos (MIT, con prompts de
// muchos autores: tampoco se copió texto). Lo que se tomó: guion por tomas antes del código, "lecturas" por toma,
// lista de cosas prohibidas, cada frame depende solo del tiempo y revisar cuadros sueltos antes de armar.

const ESTILOS = {
  vivo: {
    descripcion: 'Degradados saturados que giran, burbujas flotando y destello blanco entre tomas',
    fondos: [['#ff3d57', '#ff9a3d'], ['#7b2ff7', '#f107a3'], ['#00c9a7', '#005bea'], ['#ffb000', '#ff3d57']],
    texto: '#ffffff', acento: '#ffe14d', transicion: 'destello', grano: false
  },
  papel: {
    descripcion: 'Papel crema con grano, tinta oscura y barrido de pincel entre tomas: se siente hecho a mano',
    fondos: [['#f3ead6', '#e8dcc0']],
    texto: '#2b2118', acento: '#e0622a', transicion: 'barrido', grano: true
  },
  pizarra: {
    descripcion: 'Pizarra verde oscura con tiza blanca y amarilla, para explicar un problema paso a paso',
    fondos: [['#1f3a2e', '#14271f']],
    texto: '#f4f1e6', acento: '#ffd34d', transicion: 'barrido', grano: true
  },
  noche: {
    descripcion: 'Azul de medianoche con la luz del celular: para el dolor de contestar chats tarde',
    fondos: [['#0b1033', '#1d1452']],
    texto: '#ffffff', acento: '#25d366', transicion: 'corte', grano: false
  }
};

// Etapa del embudo (ADR-030) -> estilo por defecto. Atraer con color, identificar el problema con la noche,
// vender con el papel hecho a mano (cercano, de confianza).
const ESTILO_POR_ETAPA = { TOFU: 'vivo', MOFU: 'noche', BOFU: 'papel' };

// Lo que hace que un video se vea de plantilla. Va en cada prompt.
const PROHIBIDO = [
  'explosiones de partículas', 'brillos de lente', 'separación de colores RGB', 'temblor de cámara sin motivo',
  'fundidos lentos entre tomas', 'una toma quieta más de medio segundo', 'texto que tapa la cara de Lion',
  'fotos de personas reales', 'cifras que no estén aprobadas'
];

function estilo(nombre) {
  const e = ESTILOS[nombre];
  if (!e) throw new Error(`Estilo desconocido: ${nombre}`);
  return e;
}

function estiloParaEtapa(etapa) {
  return estilo(ESTILO_POR_ETAPA[etapa] || 'vivo');
}

// Plantilla para pedir el guion por tomas con emociones de Lion. Devuelve el texto del prompt.
function promptGuionPorTomas({ tema, segundos = 18, etapa = 'TOFU', emociones }) {
  if (!tema) throw new Error('Falta el tema del video');
  const tomas = Math.max(1, Math.round(segundos / 3));
  const nombreEstilo = ESTILO_POR_ETAPA[etapa] || 'vivo';
  return [
    `Eres el guionista de Lion, un león animado de traje azul que vende un asistente de WhatsApp para negocios.`,
    `Tema: ${tema}. Etapa del embudo: ${etapa}. Estilo visual: ${nombreEstilo} (${estilo(nombreEstilo).descripcion}).`,
    `Antes de escribir nada más, entrega el guion en ${tomas} tomas de 3 segundos (${tomas * 3} s en total).`,
    `La toma 1 le habla al dueño de negocio que mira, con su problema, y algo se mueve desde el primer cuadro.`,
    `Para cada toma escribe: 1) las lecturas, en orden: qué tiene que entender quien mira, una a la vez;`,
    `2) el texto en pantalla, máximo 8 palabras; 3) las emociones de Lion con su segundo, por ejemplo`,
    `[[0, "cansado"], [1.8, "sorprendido"]]. Usa solo estas emociones: ${emociones.join(', ')}.`,
    `Primero la causa y después la reacción de Lion, nunca las dos a la vez. La última toma termina con "Comenta GUÍA".`,
    `Prohibido: ${PROHIBIDO.join('; ')}.`,
    `Responde solo con JSON: {"tomas": [{"lecturas": [], "texto": "", "emociones": [[0, "neutral"]]}]}.`
  ].join('\n');
}

module.exports = { ESTILOS, ESTILO_POR_ETAPA, PROHIBIDO, estilo, estiloParaEtapa, promptGuionPorTomas };
