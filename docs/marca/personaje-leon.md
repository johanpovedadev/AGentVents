# El personaje del león: investigación y ficha

Johan, 18 dic 2026: *"necesitamos un agente de branding, psicología, PNL y marketing para que diseñe un personaje
que enamore, que enganche"*, y saber *"quiénes son los que hacen personajes que generen retentiva, que se vuelvan
famosos, como las mascotas de equipo"*.

La ficha vive en código en `services/branding/ficha.js` y se ve con `pnpm marca`. Este documento explica de dónde
sale cada decisión. Decisión técnica: ADR-012.

## 1. Qué hace famoso a un personaje (lo que se aprendió)

| Personaje | Quién lo hizo | Qué lo volvió memorable |
|---|---|---|
| Juan Valdez (Café de Colombia) | DDB, la agencia de Bill Bernbach, para la Federación Nacional de Cafeteros, 1958 | Sale igual desde hace décadas, siempre con su mula Conchita y los bultos de café. Una sola imagen repetida sin cambiarla. |
| Phillie Phanatic (béisbol, Filadelfia) | Harrison/Erickson, el estudio que también trabajó con los Muppets, 1978 | Una criatura que encarna la pasión de la hinchada de su ciudad, con una forma y unos gestos únicos. Entró al Salón de la Fama de las mascotas en 2005. |
| Duo, el búho de Duolingo | El equipo de redes de Duolingo | Una personalidad completa y un poco "desquiciada" en TikTok: entretiene en vez de vender, se sube a las tendencias y mantiene historias que siguen de un video a otro. |
| Kevin the Carrot (Aldi, Reino Unido) | Campaña de Navidad de Aldi | Tiene familia, amigos y villanos, y su historia crece cada año sin perder quién es. |

**Los 3 aprendizajes que aplicamos:**

1. **Igual siempre, por mucho tiempo.** Lo que más pesa es la constancia: mismo dibujo, mismos colores, mismo saludo,
   misma hora. La gente reconoce al personaje antes de leer el nombre (Juan Valdez, Phanatic).
2. **Personalidad con un defecto y una historia.** Un personaje plano se olvida. Uno con un rasgo exagerado y algo de
   historia se vuelve alguien (Duo es insistente, Kevin tiene villanos). Lion es exigente con los mensajes
   sin contestar: de ahí sale el humor y conecta con el dolor del dueño de negocio.
3. **Entretener primero, vender después.** Los personajes que más pegan en redes casi no venden en el video; se ganan
   la confianza y la venta llega por la llamada a la acción (escribe GUÍA).

## 2. Qué tiene respaldo y qué no (dicho con honestidad)

**Con respaldo de investigación:**

- **Los personajes de marca funcionan.** System1 revisó más de 300 campañas de la base de efectividad del IPA (Reino
  Unido) con Peter Field: las que usan un personaje o recurso fijo ("fluent device") tienen más probabilidad de
  lograr crecimiento grande de participación y ganancia. Los anuncios con personaje generan más emoción, y esa
  ganancia equivale a hasta 12 puntos extra de "share of voice". Aun así, solo el 7 % de los anuncios de TV usan uno.
  Ojo: es una investigación de una empresa que vende ese servicio; la dirección del hallazgo es sólida, los números
  exactos hay que tomarlos con calma.
- **La gente crea lazos con personajes virtuales.** Un estudio de la Universidad de Florida (2024, 826 usuarios de
  Instagram) encontró que lo humano del personaje afecta cuánto se apega la gente, y que eso pasa por la confianza y
  por querer parecerse a él. Por eso Lion es claramente la caricatura de alguien real (Johan) y los lunes aparece
  Johan en persona.

**Con poca evidencia: la PNL.** La revisión sistemática de Sturt y colegas (2012) concluyó que hay poca evidencia de
que las técnicas de PNL funcionen. No usamos sus "trucos" (anclajes, órdenes escondidas). Solo usamos lo que coincide
con comunicar bien y sí tiene sentido: hablar con las palabras del cliente, nombrar su problema antes de ofrecer
algo, frases cortas e imágenes concretas. Eso es la regla 14 del ecosistema, no magia.

**Lo que no se hace aunque "funcione":** afán falso ("solo hoy"), miedo o culpa, promesas de resultados. Son
manipulación, dañan la confianza y el agente de branding los rechaza.

## 3. A quién le vende Lion (avatares de cliente)

Johan, 18 dic 2026: *"más que glamour... nos tenemos que centrar en el avatar objetivo; lo importante es que ese
león venda"*. Regla de marketing: **un video le habla a un solo tipo de cliente**. Lion rota por día:

| Cliente | Quién es | Qué le duele | Qué le vende Lion | Prueba |
|---|---|---|---|---|
| citas (4 días por semana) | estudio de pilates, estética, barbería, consultorio independiente | contesta WhatsApp entre cliente y cliente, pierde citas, le fallan clientes | agente de citas | caso Bri Pilates (con su permiso) |
| pedidos (1 día) | heladería, pescadería, comida a domicilio | pedidos que se acumulan o se anotan mal en horas pico | bot de pedidos | bots que ya funcionan en saas-bot |
| turismo (2 días) | hostal, operador de tours, agencia pequeña (Cartagena, Santa Marta) | viajeros que escriben a toda hora, a veces en otro idioma | agente de reservas (el de citas adaptado) | hipótesis por validar |
| automatizaciones | quien ya compró un bot | tareas a mano que se repiten | desarrollo a la medida | segundo paso, por WhatsApp, no en videos |

**La audiencia de viajeros.** Los viajeros que siguen Ruta de Viaje Lion no compran bots, pero los dueños de
hostales y tours sí siguen contenido de viajes. Por eso el viaje queda como **escenario** (Lion conoce negocios en sus
viajes) y no como el tema: cada video muestra el negocio al que le habla. Turismo es una hipótesis: se valida
mirando quién escribe GUÍA en esos videos.

## 4. La ficha del personaje

- **Nombre:** Lion (Johan, 18 dic 2026: "todas mis redes son Ruta de Viaje Lion"). Apodo: el león viajero de Ruta de
  Viaje Lion.
- **Historia corta:** la caricatura de Johan; un león bogotano y viajero, con años en tecnología, que en sus viajes
  conoce negocios por dentro y ve que en todas partes se pierden clientes porque nadie alcanza a contestar. Arma bots
  que contestan, agendan y toman pedidos, y los instala él mismo.
- **Rasgos:** seguro y profesional; viajero y curioso; práctico; exigente con un cliente sin respuesta (su defecto);
  cercano con los dueños de negocio.
- **Cómo habla:** primera persona, calmado, frases cortas, sin jerga ni palabras técnicas, un solo cliente por video,
  nombra su problema antes del bot, cierra con GUÍA.
- **Saludo y firma:** "Hola, soy Lion." y "Tu negocio sigue atendiendo, estés donde estés."
- **Nunca:** prometer resultados, afán falso, presumir lujos que no son ciertos, miedo o culpa, burlarse del cliente,
  hablar mal de otros, jerga callejera, hablar técnico, copiar personajes ajenos.
- **Cómo se ve:** cara redonda color miel, melena en ondas naranja y café (colores de Lion), mirada tranquila. Toque
  de viajero por agregar al dibujo: gafas de sol sobre la melena y a veces una mochila. Sale sobre tomas de viaje y
  de negocios reales. Cambia de toma cada 3 segundos (Johan, 18 dic 2026). Nunca cambia de colores ni de forma.
- **Series:** "Lion de viaje" (hostales y tours), "El negocio que no para" (estudios, barberías, heladerías),
  "Detrás de la instalación" (Johan los lunes).

## 5. La voz de Lion y los métodos de venta (18 dic 2026)

Johan: *"para el modelo de voz busca uno que dé autoridad para la venta, que genere confianza; utiliza trucos de
ventas, marketing digital, psicología y neuroventas, con métodos probados de los best sellers"*.

**Voz.** Google Chirp 3 HD tiene 16 voces masculinas en español latino (`es-US`). La documentación de Gemini TTS
describe su estilo: Orus y Alnilam "firme", Sadaltager "conocedor", Charon "informativo", Algieba "suave". Se escoge
**es-US-Chirp3-HD-Orus** (firme), con Sadaltager, Alnilam y Charon como alternativas. Una voz más grave se percibe con
más capacidad de liderazgo (Klofstad, Anderson y Peters, 2012). `pnpm muestras-voz` (con `ALLOW_REAL_AI=1` y la llave
de Google) deja una muestra de cada una con el mismo texto para escoger escuchando.

**Métodos de venta que usa el guionista** (en `ficha.metodosVenta`, entran al prompt de la IA):

| Método | Fuente | Evidencia | Cómo lo usa Lion |
|---|---|---|---|
| Prueba social, autoridad, simpatía, reciprocidad | Robert Cialdini, *Influence* | fuerte: experimentos replicados | casos reales con permiso; la experiencia de Johan; "yo también trabajo solo"; la GUÍA gratis |
| Escasez | Cialdini | fuerte, pero solo si es real | Johan instala pocos negocios a la vez; nunca cupos ni fechas inventadas |
| Aversión a la pérdida | Kahneman y Tversky | fuerte en laboratorio | "un mensaje sin contestar es un cliente que se va", sin asustar |
| El cliente es el héroe y Lion el guía | Donald Miller, *StoryBrand* | práctica (libro muy vendido, sin pruebas controladas) | el dueño protagoniza; Lion le da un plan simple |
| Problema, agitación, solución | copywriting clásico (PAS) | práctica | nombrar el problema, mostrar lo que cuesta, luego el bot |
| Concreto y con historia | Chip y Dan Heath, *Made to Stick* | práctica, con apoyo en memoria | una escena (las 9 de la noche) en vez de frases generales |

**Neuroventas: con poca evidencia.** El "cerebro reptiliano" viene del modelo del cerebro triuno, que la neurociencia
descartó. No se usa. Lo que sí sirve de ese mundo ya está arriba (pérdida, historia concreta, prueba social).

**Lo que nunca se usa aunque "venda":** urgencia falsa, promesas de resultados, miedo o culpa (el agente de branding
lo rechaza).

## Fuentes

- System1, *Creating Memorable Characters in Advertising*: https://system1group.com/blog/creating-memorable-characters-in-advertising
- IPA, *New evidence on tangible value of creativity*: https://ipa.co.uk/news/new-evidence-on-tangible-value-of-creativity
- Juan Valdez, Wikipedia: https://en.wikipedia.org/wiki/Juan_Valdez
- *The Birth of the Phillie Phanatic*, Mental Floss: https://www.mentalfloss.com/article/30377/birth-phillie-phanatic
- *How Duolingo Struck Social Media Gold with Unhinged Content*, HubSpot: https://blog.hubspot.com/marketing/duolingo-unhinged-content
- Universidad de Florida, estudio de influenciadores virtuales (2024): https://www.jou.ufl.edu/2024/10/23/study-human-qualities-of-virtual-influencers-can-affect-trustworthiness-in-parasocial-relationships/
- Sturt et al. (2012), revisión sistemática de PNL: https://pmc.ncbi.nlm.nih.gov/articles/PMC3481516
- Voces de Google Chirp 3 HD: https://docs.cloud.google.com/text-to-speech/docs/chirp3-hd
- Estilo de cada voz (Gemini TTS): https://ai.google.dev/gemini-api/docs/speech-generation
- Klofstad, Anderson y Peters (2012), voz y liderazgo: https://pubmed.ncbi.nlm.nih.gov/22418254/
- El mito del cerebro reptiliano (McGill, Office for Science and Society): https://www.mcgill.ca/oss/article/critical-thinking-history-general-science/you-do-not-have-lizard-brain
