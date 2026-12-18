# Estudio de virales del nicho (dic 2026)

Referencia para el guionista (`services/video/guion.js`) y para quien escriba los videos de Lion a mano.
Datos leídos el 18 dic 2026 en YouTube sin iniciar sesión (TikTok e Instagram no dejan ver números sin cuenta).
Informe completo con tablas y fuentes: https://claude.ai/artifact/AYFnV7xTkeWq4tEbUqQGNb

## En fácil

1. **Gana el "truco", no el tutorial.** "TRUCO para camuflar ChatGPT en tu WhatsApp" (@maxmaxdata, Short): 900 mil vistas, 69 mil likes.
   Los shorts que empiezan con "cómo crear un chatbot en 3 pasos" o "en 30 minutos" se quedan en 5 mil a 6 mil.
2. **El chat simulado solo no basta.** Shorts recientes de puro chat ("el cliente que pregunta el precio y desaparece") sacaron entre 76 y 522 vistas.
   Lion es la cara que reacciona; el chat es la prueba.
3. **Los clientes ven su propio día, no videos de bots.** Dueñas de estudios de pilates en español: "un día en mi vida" entre mil y 10 mil vistas.
   Para ellas el gancho es la cita que se cae o el WhatsApp de las 10 de la noche, sin decir "IA".

## Reglas para el guion

- **Gancho (0 a 2 s):** texto grande arriba que promete un atajo o pone al dueño en una escena que vive ("POV: son las 10 de la noche y te escriben...").
  Evitar empezar con "cómo crear", "paso a paso" o "cuánto cuesta".
- **Formato:** Lion reacciona a cámara + el chat del celular como prueba. Una toma cada 3 s.
- **Para clientes, sin jerga:** no decir IA, n8n, API ni bot; decir "tu WhatsApp agenda solo", "contesta por ti".
- **Cierre:** "Comenta GUÍA" (aceptar GUIA, guia, GIA) y, cuando encaje, "Mándaselo a tu socia".
  Instagram cuenta como señal fuerte cuántos mandan el video por mensaje (Adam Mosseri, "sends per reach").
- **Sin cifras inventadas** (regla de `validarGuion`): los números de esta página son para entender qué pega, no para decirlos en un video.

## Temas que encajan con las plantillas de `guion.js`

| Tema del buscador | Idea de video para Lion |
|---|---|
| agenda y citas | "El truco para que tu WhatsApp agende solo mientras das clase" |
| contestar WhatsApp | "POV: son las 10 de la noche y te escriben '¿hay cupo mañana?'" |
| clientes que faltan | "Agendó y no vino": recordatorio del día antes y otro horario |
| trabajar solo | "Si tu barbero contesta el WhatsApp con la máquina en la mano..." |
| día a día del negocio | "Mi negocio siguió atendiendo mientras yo estaba en la playa" |

Turismo y pedidos (todavía sin plantilla propia): "Un turista te escribe a las 2 de la mañana desde otro país",
"El huésped que pregunta lo mismo todo el día", "El cliente que pregunta el precio y desaparece... ya no" (heladería),
"Domingo de pedidos: tú haciendo helados, Lion tomando pedidos".

## Buscar los virales de TikTok con datos reales

Con el `.env` del PC (Apify encendido, ver ADR-009). Unos USD 0,74 en total en el plan gratis de Apify:

```bash
pnpm virales --tenant 1 --buscar "agendar citas whatsapp,clientes que no llegan a la cita" --hashtag "pilatesstudio,barberia" --top 5 --porBusqueda 20
pnpm virales --tenant 1 --buscar "reservas hostal whatsapp,agencia de viajes clientes" --hashtag "cartagena" --top 5 --porBusqueda 20
pnpm virales --tenant 1 --buscar "pedidos por whatsapp,domicilios restaurante" --hashtag "heladeria" --top 5 --porBusqueda 20
```

Para probar sin gastar: `TIKTOK_SOURCE=simulado` con los mismos comandos.

## Lo que no se pudo comprobar

- Duración exacta de cada short (YouTube no la muestra sin abrirlo).
- Si las vistas de videos de marcas (Anota AI, AvisaCitas) vienen de anuncios pagados.
- Los números de curiosfer, ramiro.cubria y darnellcaseoficial que Johan compartió (están en Instagram).
