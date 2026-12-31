# Carruseles: uno por día

El servidor sube un carrusel por día a las 12:30 p. m., en el orden del nombre de la carpeta (ADR-064).

Cada carpeta lleva:

- `01.jpg`, `02.jpg`...: de 2 a 10 láminas de 1080x1350.
- `texto.txt`: la descripción con hashtags.
- `redes`: `instagram`, `facebook` o las dos.
- `aprobado.txt`: el sí de Johan a ese carrusel, con la fecha. **Sin este archivo no sale.**

Si una red falla antes de publicar (por ejemplo, falta un permiso), se recupera sola cuando terminen los nuevos: no lo
subas a mano, porque saldría dos veces.

Ver cuál saldría hoy, sin publicar: `node scripts/carruselDelDia.js --simular`.
Pausar uno: borrar su `aprobado.txt`. Pausar todo: `CARRUSELES_AUTO=0` en el `.env` del servidor.
Los diseños editables están en la carpeta `agente-redes/carruseles/fuente` del proyecto en Claude.
