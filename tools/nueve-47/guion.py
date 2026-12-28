"""Guion de "Te escribió a las 9:47": inicio, fin y texto de cada frase (lo que dice Lion y el subtítulo)."""
FRASES = [
    (0.10, 3.10, "Te escribió a las 9:47."),
    (3.35, 6.10, "Estabas cerrando… y no contestaste."),
    (6.40, 9.60, "A las siete ya tenía cita en otro lado."),
    (9.90, 13.20, "Truco: deja lista una respuesta para la noche."),
    (13.40, 17.75, "Ya te leí. Mañana a las 8 te paso los horarios."),
    (18.05, 20.30, "Así no se va mientras duermes."),
    (20.60, 24.00, "Comenta GUÍA y te mando el paso a paso."),
]
DUR = 24.6
FPS = 30
W, H = 1080, 1920
# Escenas: (desde, hasta). Una escena nueva cada 2,5 a 4,5 s.
ESCENAS = [(0.0, 3.25), (3.25, 6.3), (6.3, 9.8), (9.8, 13.3), (13.3, 17.95), (17.95, 20.5), (20.5, DUR)]
