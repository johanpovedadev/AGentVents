# El personaje del león: investigación y ficha

Johan, 18 dic 2026: *"necesitamos un agente de branding, psicología, PNL y marketing para que diseñe un personaje
que enamore, que enganche"*, y saber *"quiénes son los que hacen personajes que generen retentiva, que se vuelvan
famosos, como las mascotas de equipo"*.

La ficha vive en código en `services/branding/ficha.js` y se ve con `pnpm marca`. Este documento explica de dónde
sale cada decisión. Decisión técnica: ADR-011.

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
   historia se vuelve alguien (Duo es insistente, Kevin tiene villanos). Rugi es un poco impaciente con los mensajes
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
  por querer parecerse a él. Por eso Rugi es claramente la caricatura de alguien real (Johan) y los lunes aparece
  Johan en persona.

**Con poca evidencia: la PNL.** La revisión sistemática de Sturt y colegas (2012) concluyó que hay poca evidencia de
que las técnicas de PNL funcionen. No usamos sus "trucos" (anclajes, órdenes escondidas). Solo usamos lo que coincide
con comunicar bien y sí tiene sentido: hablar con las palabras del cliente, nombrar su problema antes de ofrecer
algo, frases cortas e imágenes concretas. Eso es la regla 14 del ecosistema, no magia.

**Lo que no se hace aunque "funcione":** afán falso ("solo hoy"), miedo o culpa, promesas de resultados. Son
manipulación, dañan la confianza y el agente de branding los rechaza.

## 3. La ficha del personaje

- **Nombre propuesto:** Rugi (de "rugir": corto, fácil de recordar y amarrado al león). Otras opciones: Pacho (muy
  bogotano y cercano) o El León de Lion (amarrado a la marca). Se cambia en `data/archivo/ficha-personaje.json`.
- **Historia corta:** la caricatura de Johan; un león del sur de Bogotá que anda en moto, lleva años en tecnología
  arreglando equipos, montó su negocio y, viajando y atendiendo, vio que los negocios buenos pierden clientes porque
  nadie alcanza a contestar. Su misión: que ningún dueño pierda una cita por estar ocupado atendiendo.
- **Rasgos:** cercano y respetuoso; trabaja solo como ellos; curioso y viajero; honesto; un poquito impaciente con
  los mensajes sin contestar (su defecto).
- **Cómo habla:** primera persona, frases cortas, español de Colombia sin palabras técnicas, nombra el problema
  antes del agente, humor sobre sí mismo, cierra con GUÍA.
- **Saludo y firma:** "¡Hola, sumercé!" y "Que ningún cliente se quede esperando."
- **Frases:** "Mientras tú atiendes, yo contesto." · "Un mensaje sin contestar es una cita que se va." · "Yo mismo
  te lo instalo."
- **Nunca:** prometer resultados, afán falso, miedo o culpa, burlarse del cliente, hablar mal de otros, hablar
  técnico, copiar personajes ajenos.
- **Cómo se ve:** cara redonda color miel, melena en ondas naranja y café (colores de Lion), ojos grandes, de frente
  y rebotando suave sobre las tomas de viaje. El video cambia de toma cada 3 segundos (Johan, 18 dic 2026) para que la gente no se aburra. Rasgo propio por agregar al dibujo: un casco de moto abierto. Nunca
  cambia de colores ni de forma.
- **Cómo conecta con los dueños de negocio:** habla de lo que viven cada día, aparece en negocios reales, sale a la
  misma hora y forma, responde comentarios con la misma voz, y el lunes sale Johan para que se sepa que hay alguien
  de verdad detrás.
- **Series:** "El cliente que se fue", "Rugi de visita", "Johan sin melena" (los lunes).

## Fuentes

- System1, *Creating Memorable Characters in Advertising*: https://system1group.com/blog/creating-memorable-characters-in-advertising
- IPA, *New evidence on tangible value of creativity*: https://ipa.co.uk/news/new-evidence-on-tangible-value-of-creativity
- Juan Valdez, Wikipedia: https://en.wikipedia.org/wiki/Juan_Valdez
- *The Birth of the Phillie Phanatic*, Mental Floss: https://www.mentalfloss.com/article/30377/birth-phillie-phanatic
- *How Duolingo Struck Social Media Gold with Unhinged Content*, HubSpot: https://blog.hubspot.com/marketing/duolingo-unhinged-content
- Universidad de Florida, estudio de influenciadores virtuales (2024): https://www.jou.ufl.edu/2024/10/23/study-human-qualities-of-virtual-influencers-can-affect-trustworthiness-in-parasocial-relationships/
- Sturt et al. (2012), revisión sistemática de PNL: https://pmc.ncbi.nlm.nih.gov/articles/PMC3481516
