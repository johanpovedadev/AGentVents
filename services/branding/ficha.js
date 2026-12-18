const nodeFs = require('node:fs');

/**
 * Ficha del personaje del león (la "biblia" del personaje). Johan, 18 dic 2026: "necesitamos un agente de branding,
 * psicología, PNL y marketing para que diseñe un personaje que enamore, que enganche".
 *
 * En fácil: así como un equipo de fútbol tiene una mascota que siempre se ve y habla igual, aquí está escrito
 * quién es el león, cómo saluda, qué dice, qué NUNCA hace y cómo se ve. Todos los videos la leen para que el león
 * sea siempre el mismo. Si Johan quiere cambiar algo (por ejemplo el nombre), escribe solo eso en
 * data/archivo/ficha-personaje.json y el resto se queda igual.
 *
 * Técnico: objeto base congelado + `cargarFicha`, que mezcla por encima un JSON opcional (BRANDING_FICHA o
 * data/archivo/ficha-personaje.json). Las reglas de "nunca" son expresiones regulares en texto para que también se
 * puedan cambiar desde el JSON. Investigación y fuentes: docs/marca/personaje-leon.md (ADR-011).
 */

const FICHA_BASE = Object.freeze({
  nombre: 'Rugi',
  nombreOpciones: ['Rugi', 'Pacho', 'El León de Lion'],
  apodo: 'el león de Lion',
  saludo: '¡Hola, sumercé!',
  firma: 'Que ningún cliente se quede esperando.',
  cta: 'Escribe GUÍA y te muestro cómo funciona.',

  historia: [
    'Rugi es la versión en caricatura de Johan: un león de Bogotá, del sur de la ciudad, que anda en moto.',
    'Lleva años metido en la tecnología: empezó arreglando celulares y computadores, y luego montó su propio negocio.',
    'Viajando y atendiendo su tienda vio lo mismo en todas partes: negocios buenos que pierden clientes porque nadie alcanza a contestar.',
    'Por eso armó un agente que contesta y agenda por WhatsApp, y él mismo lo instala, negocio por negocio.',
    'Su misión: que ningún dueño de negocio pierda una cita por estar ocupado atendiendo.'
  ].join(' '),

  rasgos: [
    'cercano y respetuoso: trata a los dueños de negocio como colegas, no como clientes a los que hay que convencer',
    'trabajador y solo como ellos: sabe lo que es atender, cobrar y contestar al mismo tiempo',
    'curioso y viajero: cuenta las cosas desde lo que ha visto en la calle y en sus viajes',
    'un poquito impaciente con los mensajes sin contestar (su defecto, y de ahí sale el humor)',
    'honesto: si algo no sirve para tu negocio, te lo dice'
  ],

  voz: [
    'primera persona, como Johan hablándole a un amigo',
    'frases cortas, una idea por frase, español de Colombia sin palabras técnicas',
    'nombra el problema del dueño con sus palabras antes de hablar del agente',
    'humor suave sobre sí mismo, nunca sobre el cliente',
    'cierra siempre invitando a escribir GUÍA'
  ],

  frases: [
    '¡Hola, sumercé!',
    'Que ningún cliente se quede esperando.',
    'Mientras tú atiendes, yo contesto.',
    'Un mensaje sin contestar es una cita que se va.',
    'Yo mismo te lo instalo.'
  ],

  // Cada regla: qué no hace, por qué, y el patrón que lo detecta en un guion.
  nunca: [
    { regla: 'prometer resultados', patron: 'garantiz|te aseguro|resultados? asegurad|seguro que vas a|sin falta', porQue: 'No se pueden prometer; una promesa falsa rompe la confianza.' },
    { regla: 'meter afán falso', patron: 'solo (por )?hoy|[uú]ltim[oa]s? (cupos?|d[ií]as?|oportunidad)|antes de que (se acabe|sea tarde)|corre que', porQue: 'La urgencia inventada es manipulación.' },
    { regla: 'meter miedo o culpa', patron: 'te vas a arrepentir|vas a quebrar|vas a fracasar|es tu culpa', porQue: 'El león acompaña, no asusta.' },
    { regla: 'burlarse del cliente', patron: '\\b(bruto|tonto|ignorante|torpe)\\b', porQue: 'Se ríe de sí mismo, nunca del dueño del negocio.' },
    { regla: 'hablar mal de otros', patron: 'basura|estafa|no sirven? para nada', porQue: 'No necesita rebajar a nadie para mostrar lo suyo.' },
    { regla: 'hablar técnico', patron: '\\b(API|LLM|webhook|token|backend|prompt)\\b', porQue: 'El dueño de un negocio no tiene por qué saber eso.' },
    { regla: 'copiar personajes ajenos', patron: 'simba|mufasa|rey le[oó]n|duolingo', porQue: 'El león es original; los personajes famosos tienen dueño.' }
  ],

  visual: {
    carpeta: 'leon',
    descripcion: [
      'Cara redonda color miel, melena en ondas naranja y café (los colores de Lion), ojos grandes y cejas que se mueven.',
      'Siempre de frente, rebotando suave, con la boca que se abre cuando habla; aparece en la mitad de abajo sobre las tomas de viaje.',
      'Rasgo propio por agregar al dibujo: un casco de moto abierto en la melena, porque Johan anda en moto.',
      'Nunca cambia de colores ni de forma de un video a otro: así la gente lo reconoce sin leer el nombre.'
    ].join(' '),
    // Johan, 18 dic 2026: "que cualquier video cambie de toma cada 3 segundos para que la gente no se aburra".
    segundosPorToma: 3
  },

  conexion: [
    'habla de los dolores que el dueño vive cada día: contestar tarde, el cliente que no llega, trabajar solo',
    'se muestra en el negocio real (pilates, uñas, barbería) y no en una oficina de tecnología',
    'sale a la misma hora y con la misma forma, para que lo esperen como a un conocido',
    'responde comentarios con la misma voz, para que la relación siga fuera del video',
    'el lunes aparece Johan en persona: la gente sabe que detrás del león hay alguien de verdad'
  ],

  series: [
    { nombre: 'El cliente que se fue', idea: 'Rugi cuenta una cita que se perdió por no contestar y cómo se habría salvado.' },
    { nombre: 'Rugi de visita', idea: 'Rugi llega en moto a un tipo de negocio y muestra su día a día.' },
    { nombre: 'Johan sin melena', idea: 'Los lunes Johan en persona, detrás de cámaras de cómo instala el agente.' }
  ]
});

const ARCHIVO_DEFECTO = 'data/archivo/ficha-personaje.json';
const REQUERIDOS = ['nombre', 'saludo', 'firma', 'cta', 'historia', 'rasgos', 'voz', 'frases', 'nunca', 'visual'];

/** Revisa que la ficha tenga lo necesario y que sus patrones sean expresiones válidas. */
function validarFicha(ficha) {
  for (const campo of REQUERIDOS) {
    const v = ficha[campo];
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)) {
      throw new Error(`a la ficha del personaje le falta "${campo}"`);
    }
  }
  for (const n of ficha.nunca) new RegExp(n.patron, 'i');
  if (!/GUÍA/.test(ficha.cta)) throw new Error('el cierre (cta) debe invitar a escribir GUÍA');
  return ficha;
}

/**
 * Carga la ficha: la base, con lo que Johan cambie encima. Un archivo dañado no tumba el video: se usa la base y
 * se devuelve el aviso.
 */
function cargarFicha({ env = process.env, fs = nodeFs } = {}) {
  const ruta = env.BRANDING_FICHA || ARCHIVO_DEFECTO;
  let cambios = null;
  try {
    cambios = JSON.parse(fs.readFileSync(ruta, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return { ficha: FICHA_BASE, fuente: 'base', aviso: null };
    return { ficha: FICHA_BASE, fuente: 'base', aviso: `No pude leer ${ruta} (${error.message}); usé la ficha base.` };
  }
  try {
    const ficha = validarFicha({ ...FICHA_BASE, ...cambios, visual: { ...FICHA_BASE.visual, ...(cambios && cambios.visual) } });
    return { ficha, fuente: ruta, aviso: null };
  } catch (error) {
    return { ficha: FICHA_BASE, fuente: 'base', aviso: `La ficha de ${ruta} no sirve (${error.message}); usé la ficha base.` };
  }
}

module.exports = { FICHA_BASE, ARCHIVO_DEFECTO, cargarFicha, validarFicha };
