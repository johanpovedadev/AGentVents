const nodeFs = require('node:fs');

/**
 * Ficha del personaje del león (la "biblia" del personaje). Johan, 18 dic 2026: "necesitamos un agente de branding,
 * psicología, PNL y marketing para que diseñe un personaje que enamore, que enganche".
 *
 * En fácil: así como un equipo de fútbol tiene una mascota que siempre se ve y habla igual, aquí está escrito
 * quién es el león, cómo saluda, qué dice, qué NUNCA hace y cómo se ve. Todos los videos la leen para que el león
 * sea siempre el mismo. Si Johan quiere cambiar algo (por ejemplo una frase), escribe solo eso en
 * data/archivo/ficha-personaje.json y el resto se queda igual.
 *
 * Técnico: objeto base congelado + `cargarFicha`, que mezcla por encima un JSON opcional (BRANDING_FICHA o
 * data/archivo/ficha-personaje.json). Las reglas de "nunca" son expresiones regulares en texto para que también se
 * puedan cambiar desde el JSON. Investigación y fuentes: docs/marca/personaje-leon.md (ADR-012).
 */

const FICHA_BASE = Object.freeze({
  // Johan, 18 dic 2026: "todas mis redes son Ruta de Viaje Lion, entonces se va a llamar Lion. Es un león viajero".
  // Y luego: "más que glamour... nos tenemos que centrar en el avatar objetivo; lo importante es que ese león venda".
  nombre: 'Lion',
  apodo: 'el león viajero de Ruta de Viaje Lion',
  saludo: 'Hola, soy Lion.',
  firma: 'Tu negocio sigue atendiendo, estés donde estés.',
  // 26 dic 2026 (aprobado por Johan): el cierre promete un regalo concreto, los 3 mensajes de contenido/regalos.
  // 29 dic 2026, Johan: en todos los videos, que nos sigan para aprender más y que comenten CITAS.
  cta: 'Síguenos para aprender más y comenta CITAS: te mando los 3 mensajes que uso para que no te dejen plantado en una cita.',

  historia: [
    'Lion es la versión en caricatura de Johan: un león bogotano y viajero, con años en tecnología.',
    'En sus viajes conoce negocios por dentro y ve lo mismo en todas partes: clientes que escriben y nadie alcanza a contestar.',
    'Por eso arma bots de WhatsApp que contestan, agendan y toman pedidos, y automatizaciones a la medida, y él mismo los instala.',
    'Su idea de éxito: un negocio que sigue atendiendo bien aunque su dueño esté ocupado o de viaje.'
  ].join(' '),

  rasgos: [
    'seguro y profesional: muestra cómo funciona y deja que el dueño decida, sin presionar',
    'viajero y curioso: cuenta las cosas desde los negocios que ha visto en sus viajes',
    'práctico: habla de lo que el dueño gana en tiempo y clientes, no de tecnología',
    'exigente con un cliente que se queda sin respuesta (su defecto, y de ahí sale el humor)',
    'cercano con los dueños de negocio: los trata como colegas, sabe lo que cuesta atender'
  ],

  voz: [
    'primera persona, calmada y segura',
    'frases cortas, español de Colombia neutro, sin jerga ni palabras técnicas',
    'le habla a un solo tipo de cliente por video y nombra su problema con sus palabras antes de hablar del bot',
    'humor suave sobre sí mismo, nunca sobre el cliente',
    'cierra siempre invitando a seguir la cuenta para aprender más y a comentar CITAS'
  ],

  frases: [
    'Hola, soy Lion.',
    'Tu negocio sigue atendiendo, estés donde estés.',
    'Un mensaje sin contestar es un cliente que se va.',
    'Yo mismo te lo instalo, a la medida.',
    'Mientras viajo, mis clientes siguen atendiendo.'
  ],

  // A quién le vende Lion (marketing: un video le habla a un solo tipo de cliente). Basado en el plan de contenido
  // del 18 dic 2026 (estudios de pilates primero, AgendaPro como rival) y en los bots que ya existen en saas-bot.
  avatares: [
    {
      id: 'citas',
      quien: 'dueña o dueño de un estudio de pilates, centro de estética, barbería o consultorio independiente',
      dolor: 'contesta WhatsApp entre cliente y cliente, pierde citas por contestar tarde y le fallan clientes que no avisan',
      producto: 'el agente de WhatsApp que contesta, muestra horarios libres, agenda y recuerda la cita',
      dondeEsta: 'Instagram y WhatsApp; sigue cuentas de su sector y de bienestar',
      prueba: 'caso real de Bri Pilates (mostrar solo con su permiso)'
    },
    {
      id: 'pedidos',
      quien: 'dueño de un negocio que recibe pedidos por WhatsApp: heladería, pescadería, comida a domicilio',
      dolor: 'en las horas pico los pedidos se acumulan, se anotan mal o se quedan sin respuesta',
      producto: 'el bot de pedidos por WhatsApp que toma el pedido completo y lo confirma',
      dondeEsta: 'WhatsApp, Instagram y grupos de comerciantes de su barrio',
      prueba: 'los bots de pedidos que ya funcionan en el ecosistema (heladería, pescadería)'
    },
    {
      id: 'turismo',
      quien: 'dueño de un hostal, operador de tours o agencia pequeña en destinos como Cartagena o Santa Marta',
      dolor: 'le escriben viajeros a toda hora, a veces en otro idioma, preguntando precios, horarios y disponibilidad',
      producto: 'el agente de reservas por WhatsApp (el de citas adaptado a tours y hospedaje)',
      dondeEsta: 'sigue contenido de viajes: es el puente con la audiencia viajera de Ruta de Viaje Lion',
      prueba: 'hipótesis por validar: Johan conoce el sector por sus tours a Islas del Rosario'
    },
    {
      id: 'automatizaciones',
      quien: 'negocio que ya usa uno de los bots y quiere conectar más cosas (recordatorios, inventario, informes)',
      dolor: 'hace a mano tareas que se repiten todos los días',
      producto: 'desarrollo y automatizaciones a la medida',
      dondeEsta: 'ya es cliente: se le ofrece por WhatsApp, no en videos para todo el mundo',
      prueba: 'se ofrece como segundo paso a quien ya compró'
    }
  ],
  // Johan, 18 dic 2026: "para el modelo de voz busca uno que dé autoridad para la venta, que genere confianza".
  // Voces masculinas de Google Chirp 3 HD con su estilo según la documentación oficial de Gemini TTS: Orus (firme),
  // Alnilam (firme), Sadaltager (conocedor), Charon (informativo). Una voz grave y firme se percibe con más
  // liderazgo (Klofstad, Anderson y Peters, 2012). GOOGLE_TTS_VOZ en el .env sigue mandando sobre esto.
  vozTTS: {
    nombre: 'es-US-Chirp3-HD-Orus',
    alternativas: ['es-US-Chirp3-HD-Sadaltager', 'es-US-Chirp3-HD-Alnilam', 'es-US-Chirp3-HD-Charon'],
    porQue: 'firme y segura: transmite autoridad sin sonar a vendedor de afán'
  },

  // Métodos de venta que usa el guionista (persuasión ética). evidencia: 'fuerte' = experimentos replicados;
  // 'practica' = marcos de libros muy vendidos, útiles para ordenar el mensaje pero sin pruebas controladas.
  metodosVenta: [
    { nombre: 'Prueba social', fuente: 'Cialdini, Influence', evidencia: 'fuerte', como: 'mostrar casos reales de negocios como el del cliente (con permiso)' },
    { nombre: 'Autoridad', fuente: 'Cialdini, Influence', evidencia: 'fuerte', como: 'Lion habla desde la experiencia de Johan instalando bots, sin títulos inventados' },
    { nombre: 'Simpatía y similitud', fuente: 'Cialdini, Influence', evidencia: 'fuerte', como: 'Lion también trabaja solo y entiende el día del dueño' },
    { nombre: 'Reciprocidad', fuente: 'Cialdini, Influence', evidencia: 'fuerte', como: 'dar algo útil gratis (la GUÍA) antes de vender' },
    { nombre: 'Escasez solo si es real', fuente: 'Cialdini, Influence', evidencia: 'fuerte', como: 'Johan instala pocos negocios a la vez; nunca inventar cupos ni fechas' },
    { nombre: 'El cliente es el héroe', fuente: 'Donald Miller, StoryBrand', evidencia: 'practica', como: 'el dueño es el protagonista y Lion el guía que le da un plan simple' },
    { nombre: 'Problema, agitación, solución', fuente: 'copywriting clásico (PAS)', evidencia: 'practica', como: 'nombrar el problema, mostrar lo que cuesta, y luego el bot' },
    { nombre: 'Concreto y con historia', fuente: 'Chip y Dan Heath, Made to Stick', evidencia: 'practica', como: 'una escena concreta (las 9 de la noche, el chat sin responder) en vez de frases generales' },
    { nombre: 'Lo que se pierde', fuente: 'Kahneman y Tversky, aversión a la pérdida', evidencia: 'fuerte', como: 'un mensaje sin contestar es un cliente que se va; sin exagerar ni asustar' }
  ],
  // Lo que NO se usa por falta de evidencia: el "cerebro reptiliano" y otras promesas de neuroventas (el modelo del
  // cerebro triuno está descartado por la neurociencia). Ver docs/marca/personaje-leon.md.

  // Qué cliente toca cada día de la semana (0 = domingo). El agente de citas pesa más porque es la meta principal.
  rotacion: ['turismo', 'citas', 'citas', 'pedidos', 'citas', 'turismo', 'citas'],

  // Cada regla: qué no hace, por qué, y el patrón que lo detecta en un guion.
  nunca: [
    { regla: 'prometer resultados', patron: 'garantiz|te aseguro|resultados? asegurad|seguro que vas a|sin falta', porQue: 'No se pueden prometer; una promesa falsa rompe la confianza.' },
    { regla: 'meter afán falso', patron: 'solo (por )?hoy|[uú]ltim[oa]s? (cupos?|d[ií]as?|oportunidad)|antes de que (se acabe|sea tarde)|corre que', porQue: 'La urgencia inventada es manipulación.' },
    { regla: 'presumir lujos que no son ciertos', patron: 'millonari[oa]|yate|jet privado|lambo|rolex|\\bmansi[oó]n', porQue: 'Lion vende con casos reales, no inventando riqueza.' },
    { regla: 'meter miedo o culpa', patron: 'te vas a arrepentir|vas a quebrar|vas a fracasar|es tu culpa', porQue: 'Lion acompaña, no asusta.' },
    { regla: 'burlarse del cliente', patron: '\\b(bruto|tonto|ignorante|torpe)\\b', porQue: 'Se ríe de sí mismo, nunca del dueño del negocio.' },
    { regla: 'hablar mal de otros', patron: 'basura|estafa|no sirven? para nada', porQue: 'No necesita rebajar a nadie para mostrar lo suyo.' },
    { regla: 'hablar con jerga callejera', patron: '\\b(parce|parcero|marica|gonorrea|qu[eé] m[aá]s pues)\\b', porQue: 'Cercano sí, pero profesional.' },
    { regla: 'hablar técnico', patron: '\\b(API|LLM|webhook|token|backend|prompt)\\b', porQue: 'El dueño de un negocio no tiene por qué saber eso.' },
    { regla: 'copiar personajes ajenos', patron: 'simba|mufasa|rey le[oó]n|duolingo', porQue: 'Lion es original; los personajes famosos tienen dueño.' }
  ],

  visual: {
    carpeta: 'leon',
    descripcion: [
      'Cara redonda color miel, melena en ondas naranja y café (los colores de Lion), ojos grandes y mirada tranquila.',
      'Toque de viajero por agregar al dibujo: gafas de sol sobre la melena y a veces una mochila.',
      'Aparece sobre tomas de viaje reales y de negocios reales; cada video muestra el tipo de negocio al que le habla.',
      'Nunca cambia de colores ni de forma de un video a otro: así la gente lo reconoce sin leer el nombre.'
    ].join(' '),
    // Johan, 18 dic 2026: "que cualquier video cambie de toma cada 3 segundos para que la gente no se aburra".
    segundosPorToma: 3
  },

  conexion: [
    'cada video le habla a un solo tipo de cliente y muestra su negocio, no la tecnología',
    'el viaje es el escenario: Lion conoce negocios en sus viajes y cuenta lo que ve',
    'casos reales y con permiso del negocio',
    'el precio se habla en privado después de la GUÍA',
    'el lunes aparece Johan en persona: la gente sabe que detrás de Lion hay alguien de verdad'
  ],

  series: [
    { nombre: 'Lion de viaje', idea: 'Lion visita un hostal o un tour y muestra cómo se pierden o se salvan las reservas por WhatsApp.' },
    { nombre: 'El negocio que no para', idea: 'Un estudio, una barbería o una heladería y cómo se ve su día con todo contestado.' },
    { nombre: 'Detrás de la instalación', idea: 'Los lunes Johan en persona, mostrando cómo instala un bot.' }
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
  if (!/\bCITAS\b/.test(ficha.cta) || !/s[ií]gue/i.test(ficha.cta)) throw new Error('el cierre (cta) debe invitar a seguir la cuenta y a comentar CITAS');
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
