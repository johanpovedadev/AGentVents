# Requisitos — Agente de TikTok, estudio de virales y oficina de agentes de contenido

Versión del 20 dic 2026. Pedido de Johan (voz, 20 dic 2026): "Y los tres que faltan empieza a dar requisitos
funcionales y no funcionales. Y empieza a crear." Los tres son: (1) el agente de TikTok con el armado de videos,
(2) el estudio de videos virales del nicho y (3) la oficina de 9 agentes de contenido.

Estado: ✅ hecho · 🟡 parcial · ⏳ pendiente. Cada fila dice dónde vive en el código.

## En fácil, primero

Piensa en una cocina pequeña que saca **un video al día** para conseguir clientes del agente de citas:

1. Alguien mira qué videos le están funcionando a otros (el **estudio de virales**).
2. Alguien escribe la idea con la voz de Lion y arma el video animado (el **armado de videos**).
3. El video sale primero a **TikTok** como borrador (tú le pones la música allá) y luego a Instagram y YouTube.
4. Alguien mide qué video trajo chats con la palabra **GUÍA**, en TikTok y en Instagram (el **analista**).
5. Un **tablero** dice qué empleado de la cocina está listo y a cuál le falta algo (una llave, un permiso).

La meta no son las vistas: son los chats con GUÍA que terminan en un cliente del agente de citas.

**Término técnico:** es un *pipeline* (línea de producción) de agentes con un *orquestador* programado.
**Truco para recordarlo:** *pipeline* = "tubería": lo que entra por un lado (un viral) sale por el otro (un video
medido); el orquestador es "el despertador" que abre la llave cada mañana.

## Qué ya existía (revisado en `develop`, commit c3d525d, 396 pruebas en verde)

- Buscador de virales con *outlier score* contra el propio creador (YouTube Shorts e Instagram gratis; TikTok solo
  con Apify, apagado porque es de pago): `services/social/viralFinder.js`, ADR-009, 013, 014, 016.
- Banco de ganchos validados: `services/social/ganchos.js`, `pnpm ganchos`.
- Video del día animado con Lion: guion → marca → voz Google → FFmpeg → bandeja: `services/video/*`, ADR-010 a 012.
- Reparto del video maestro: TikTok borrador, Instagram reel (y reels de prueba), YouTube privado, Facebook:
  `services/publisher/*`, ADR-017.
- Analista semanal que cuenta GUÍA en las 48 h siguientes: `services/video/analista.js` (**solo Instagram**).

## Huecos encontrados

1. **TikTok no se mide.** Johan publica primero en TikTok, pero el analista solo lee Instagram y la única forma de leer
   la cuenta propia de TikTok era Apify (de pago, rechazado). La **Display API oficial** de TikTok sí entrega gratis
   las vistas, likes, comentarios y compartidos de los videos públicos de quien autoriza (scope `video.list`).
2. **La descripción con GUÍA no llegaba a la publicación.** La marca arma la descripción (titular, firma de Lion y
   "escribe GUÍA"), pero la bandeja publicaba el titular y el texto que dice la voz.
3. **No hay estudio semanal.** Los virales se guardan en `social.viral_video`, pero nadie resume cada semana qué
   duración, qué hora, qué tipo de gancho y qué tema rinden más.
4. **La oficina no tiene tablero ni jornada.** Cada agente se corre con su comando y nadie dice cuál está listo, cuál
   está apagado y por qué. El doc "Oficina de 9 agentes" descartó un jefe con IA: una tarea programada hace de jefe.

---

## Módulo 1 — Agente de TikTok y armado de videos

### Requisitos funcionales

| ID | Requisito | Estado |
|---|---|---|
| TIK-RF-01 | Buscar virales de TikTok del nicho por palabras o hashtags, con el número de vistas contra lo normal de su creador. | 🟡 código listo (`connectors/tiktok.js`), apagado: necesita Apify aprobado (ADR-009) |
| TIK-RF-02 | Armar el video del día animado con Lion, vertical 1080×1920, toma cada 3 s, subtítulos y voz de Lion. | ✅ `services/video/videoDelDia.js` |
| TIK-RF-03 | Mandar el video maestro sin música a TikTok como **borrador** (Johan pone la música y publica allá). | ✅ `publisher/tiktokPublisher.js` |
| TIK-RF-04 | Leer la cuenta propia de TikTok **gratis por la API oficial**: seguidores, número de videos y, por video, vistas, likes, comentarios y compartidos. | ✅ `connectors/tiktokPropio.js` |
| TIK-RF-05 | El recolector diario usa la API oficial para la cuenta propia de TikTok y deja Apify solo para la competencia. | ✅ `collector.js` (`connectorFor`) |
| TIK-RF-06 | Enlazar cada video del día con su video publicado en TikTok, aunque se haya publicado a mano desde el borrador (mismo método que Instagram: el primer video propio publicado después de armarlo). | ✅ migración 007 + `analista.enlazarTiktok` |
| TIK-RF-07 | El analista semanal muestra las vistas de TikTok junto a las de Instagram y avisa si TikTok no trae datos. | ✅ `analista.js` (`revisarTiktok`, vistas por red) |
| TIK-RF-08 | Autorizar TikTok una sola vez con los permisos que Johan elija (`TIKTOK_SCOPES`), sin cambiar los de hoy si no lo pide. | ✅ `tiktokPublisher.scopes` |

### Requisitos no funcionales

| ID | Categoría | Requisito | Estado |
|---|---|---|---|
| TIK-RNF-01 | Legal | Solo API oficial (Display API `video.list` y `user.info.stats`). Apify sigue apagado salvo aprobación escrita. | ✅ |
| TIK-RNF-02 | Costo | Leer la cuenta propia no cuesta plata. | ✅ |
| TIK-RNF-03 | Pruebas | Modo `simulado` con datos fijos que nunca se guardan; las pruebas no llaman a TikTok. | ✅ |
| TIK-RNF-04 | Datos | Dato que TikTok no entrega (guardados, alcance) = `null`, nunca 0. | ✅ |
| TIK-RNF-05 | Seguridad | El token de TikTok vive en `.env` (`TIKTOK_REFRESH_TOKEN`); nunca en logs, commits ni mensajes. | ✅ |
| TIK-RNF-06 | Producción | La lectura llega **apagada** (`TIKTOK_PROPIO=apagado`) y se enciende con el `.env`. | ✅ |
| TIK-RNF-07 | Límite | Hasta 20 videos por página y como máximo 3 páginas por corrida (60 videos), para no gastar el cupo. | ✅ |

---

## Módulo 2 — Estudio de videos virales del nicho

### Requisitos funcionales

| ID | Requisito | Estado |
|---|---|---|
| VIR-RF-01 | Buscar virales gratis en YouTube Shorts e Instagram (Business Discovery) y guardarlos con su *score*. | ✅ `viralFinder.js` |
| VIR-RF-02 | Clasificar el gancho de cada viral por tipo y validarlo si rindió 2× su creador. | ✅ `ganchos.js` |
| VIR-RF-03 | Estudio semanal: con los virales de los últimos 14 días, decir qué **duración**, qué **hora de publicación (Bogotá)**, qué **tipo de gancho**, qué **tema** y qué **red** tienen el *score* mediano más alto. | ✅ `services/social/estudioVirales.js` |
| VIR-RF-04 | Mostrar los 5 virales con más *score* con su enlace, para mirarlos (adaptar la idea, nunca copiar el video). | ✅ `estudioVirales.analizar` |
| VIR-RF-05 | Dar 3 recomendaciones para el próximo video, cada una sacada de un número del estudio (duración, gancho, hora). | ✅ `estudioVirales.analizar` |
| VIR-RF-06 | Guardar el estudio como archivo Markdown en `data/estudios/AAAA-MM-DD.md` y mandarlo resumido por Telegram con `--telegram`. | ✅ `scripts/estudioVirales.js`, `pnpm estudio-virales` |
| VIR-RF-07 | Decir cuántos virales entraron al estudio y avisar cuando son pocos (menos de 10) para sacar conclusiones. | ✅ `estudioVirales.analizar` |

### Requisitos no funcionales

| ID | Categoría | Requisito | Estado |
|---|---|---|---|
| VIR-RNF-01 | Datos | Ninguna cifra sale de un modelo: todo número es una cuenta sobre `social.viral_video`. | ✅ |
| VIR-RNF-02 | Datos | Un viral sin duración o sin fecha no cuenta en esa tabla (no se inventa un valor). | ✅ |
| VIR-RNF-03 | Multi-tenant | La consulta filtra por `tenant_id` y exige licencia `SOCIAL`; sin licencia falla cerrado. | ✅ |
| VIR-RNF-04 | Costo | El estudio solo lee la base: cero llamadas a redes y cero tokens de IA. | ✅ |
| VIR-RNF-05 | Legal | Respeta la regla de Instagram del 30 abr 2026: el estudio recomienda adaptar, nunca republicar. | ✅ |

---

## Módulo 3 — Oficina de 9 agentes de contenido

De los 9 del anuncio, 7 son reales y útiles para Johan; el **jefe con IA** y la **clonación de cara** quedan
descartados por ahora (doc "Oficina de 9 agentes: qué es real y qué te sirve", 19 dic 2026).

| # | Agente | Dónde vive | Estado |
|---|---|---|---|
| 1 | Analista | `video/analista.js` | ✅ (Instagram y TikTok) |
| 2 | Editor (video del día) | `video/videoDelDia.js`, `producer.js` | ✅ |
| 3 | El que escribe la descripción | `branding/agenteBranding.js` + `video/bandeja.js` | ✅ la descripción con GUÍA ya llega al post |
| 4 | Investigador de virales | `social/viralFinder.js` + `social/estudioVirales.js` | ✅ (con estudio semanal) |
| 5 | Publicador | `publisher/publishQueued.js` | ✅ con ✅ de Johan |
| 6 | Marca | `branding/ficha.js` | ✅ |
| 7 | Guionista | `video/guion.js` (dentro del editor) | ✅ |
| 8 | Jefe (Lion) | `oficina/lion.js` + jornada | ✅ revisa y aprueba o devuelve, con reglas fijas, sin IA |
| 9 | Clonación de cara | — | Descartado: costo y confianza |

### Requisitos funcionales

| ID | Requisito | Estado |
|---|---|---|
| OFI-RF-01 | Tablero `pnpm oficina --estado`: los 9 agentes con estado `listo`, `falta algo`, `apagado` o `descartado`, y en palabras de negocio qué le falta a cada uno (por ejemplo "falta la llave de voz de Google"). | ✅ `services/oficina/oficina.js` (`estadoOficina`) |
| OFI-RF-02 | El tablero solo mira si existen las variables del `.env`, nunca muestra su valor. | ✅ prueba "nunca muestra el valor" |
| OFI-RF-03 | Jornada `pnpm oficina`: en orden fijo, lunes estudio de virales y todos los días video del día. El analista no se repite: ya corre los lunes 7:30 en su propia tarea. Se puede forzar uno con `--solo` (estudio, video o analista). | ✅ `oficina.jornada` |
| OFI-RF-04 | Si un agente falla, la jornada sigue con los demás y el resumen dice cuál falló y por qué. | ✅ `oficina.jornada` |
| OFI-RF-05 | La jornada nunca publica en público: el video queda en la bandeja (y como borrador o privado, OFI-RF-11) y llega a Telegram esperando el ✅ de Johan. | ✅ `oficina.jornada` |
| OFI-RF-06 | La publicación lleva la **descripción** de la marca (titular, firma de Lion, "escribe GUÍA") más los hashtags, no el texto que dice la voz. | ✅ `video/bandeja.textoDelPost` + `videoDelDia.js` |
| OFI-RF-07 | Un solo resumen por Telegram al final de la jornada (con `--telegram`). | ✅ `oficina.jornada` |

| OFI-RF-08 | Cada corrida queda anotada (corriendo, bien, falló, resumen corto, si espera ✅) para verla en la pantalla "Oficina" de Lion Platform. | ✅ `oficina/registro.js`, migración 008 |
| OFI-RF-09 | Lion, el jefe, revisa el trabajo de cada agente con reglas fijas y lo aprueba o lo devuelve con el motivo antes de que llegue a Johan. | ✅ `oficina/lion.js` (ADR-025) |
| OFI-RF-10 | El video de la oficina sale con la voz de Lion (Google) sin paso manual. | ✅ `ALLOW_REAL_TTS` en la tarea de PM2 (ADR-027) |
| OFI-RF-11 | Si Lion aprueba el video, queda solo como borrador en TikTok y Short privado en YouTube; nunca en público. Instagram y Facebook esperan el ✅. | ✅ `oficina/subida.js` (ADR-027) |
| OFI-RF-12 | El mensaje de Telegram trae el texto del post listo para pegar en el borrador de TikTok. | ✅ `oficina.videoDeLaJornada` |

### Requisitos no funcionales

| ID | Categoría | Requisito | Estado |
|---|---|---|---|
| OFI-RNF-01 | Simplicidad | Sin un "jefe" con IA: la jornada es código con orden fijo (ADR-022). | ✅ |
| OFI-RNF-02 | Producción | La jornada corre en Oracle solo porque Johan lo pidió (20 dic 2026): todos los días a las 9:00 en PM2 (`agentvents-oficina`, ADR-024). | ✅ |
| OFI-RNF-06 | Servidor | En el servidor no están las fotos de Johan: el video con Lion sale sobre los fondos de la marca (`assets/fondos`) y el archivo llega a Telegram, porque Jarvis no ve esa carpeta. | ✅ |
| OFI-RNF-07 | Servidor | Si falta FFmpeg en el servidor, el instalador lo avisa y no instala nada por su cuenta. | ✅ |
| OFI-RNF-03 | Pruebas | Todos los agentes se inyectan, así la jornada se prueba sin red, sin FFmpeg y sin IA. | ✅ |
| OFI-RNF-04 | Multi-tenant | Exige tenant y licencia `SOCIAL` (cada agente la verifica). | ✅ |
| OFI-RNF-05 | Servicios | No abre puertos: no necesita registrar nada en `config/ports.json`. | ✅ |

---

## Módulo 4 — Salón de pruebas de Instagram (20 dic 2026, ADR-028)

Pedido de Johan: el mismo video de Lion en los 6 estilos y con varios ganchos, como reels de prueba, para validar
cuáles funcionan mejor, todo automático.

| ID | Requisito | Estado |
|---|---|---|
| SAL-RF-01 | Sacar el mismo video maestro en 6 estilos por código (vector, cómic, pizarra, pixel, chat, solo texto), con la misma voz y el mismo gancho arriba los primeros 3 s. | ✅ `salon/estilos.js` |
| SAL-RF-02 | Ronda de estilos (6 estilos, un gancho) y, con ganador, ronda de ganchos (ese estilo, 5 ganchos del Doc de Martell y Hormozi). Una variable a la vez. | ✅ `salon.planearVersiones`, `siguienteRonda` |
| SAL-RF-03 | Las versiones llegan a Jarvis como UNA tarjeta; un ✅ aprueba todo el lote y un ❌ lo descarta todo. | ✅ `scripts/publicar.js`, `salon.agruparLotes` |
| SAL-RF-04 | Con el ✅, cada versión sale como reel de prueba de Instagram (solo para no seguidores), sin repetir si se reintenta. | ✅ `salon.subirAprobados` + `publishQueued` |
| SAL-RF-05 | A las 72 h se miden vistas, alcance, guardados, compartidos, comentarios y tiempo visto de cada versión, y se dice el ganador o "sin ganador claro". | ✅ `salon.medir`, `decidirGanador` |
| SAL-RF-06 | Mosaico de 8 s con todas las versiones a Telegram al armar el lote. | ✅ `estilos.buildMosaicoArgs` |
| SAL-RF-07 | Arma el siguiente lote solo cada 3 días si no hay otro en curso; se puede apagar (`SALON_AUTO=0`) o armar a mano. | ✅ `salon.ciclo` |

| ID | Requisito no funcional | Estado |
|---|---|---|
| SAL-RNF-01 | Nunca publica sin el ✅ de Johan, aunque `AUTO_APPROVE_ACTIONS=true`. | ✅ |
| SAL-RNF-02 | Sin IA ni tokens: solo FFmpeg y la API oficial de Instagram. | ✅ |
| SAL-RNF-03 | Dato ausente = null; ningún gancho trae cifras inventadas. | ✅ |
| SAL-RNF-04 | Multi-tenant con licencia `SOCIAL`; no abre puertos. | ✅ |
| SAL-RNF-05 | Pruebas con FFmpeg, base, Instagram y Telegram falsos. | ✅ |

---

## Requisitos no funcionales comunes a los tres

| ID | Requisito |
|---|---|
| CON-RNF-01 | Gitflow: una rama por módulo desde `develop`, PR documentado con "Qué cambia", "Por qué" y "Cómo probar". |
| CON-RNF-02 | Pruebas con IA simulada; `ALLOW_REAL_AI=1` solo a propósito. Cobertura mínima 80 % (líneas, funciones, ramas). |
| CON-RNF-03 | Nada se publica en redes sin el ✅ de Johan. |
| CON-RNF-04 | Videos animados con Lion: el sistema nunca le pide a Johan grabarse (regla del 20 dic 2026). |
| CON-RNF-05 | Textos para Johan en español fácil; lo técnico va en el código y en los ADR. |

## Fuera de alcance de este lote

Clonación de cara, jefe con IA, Apify para TikTok (sigue esperando la decisión de precio), música por API en TikTok,
y publicar en redes sin el ✅ de Johan.
