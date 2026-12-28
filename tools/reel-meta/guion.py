"""Guion del reel "¿Qué le dijo a tu cliente?" (versión 2 del reel de Meta, 28 dic 2026).

Cada frase: inicio, fin y texto (lo que dice Lion y el subtítulo). Escrito a 4 sílabas por segundo (kit de videos).
"""
FRASES = [
    (0.10, 2.80, "¿Qué le dijo a tu cliente?"),
    (3.00, 6.40, "El de Meta contesta… y no te cuenta."),
    (6.60, 10.00, "Me tocaba revisar todo en WhatsApp Web."),
    (10.20, 13.20, "Pídele a tu agente tres cosas."),
    (13.40, 16.60, "Uno: qué le respondió a cada cliente."),
    (16.80, 19.80, "Dos: qué citas dejó en tu agenda."),
    (20.00, 23.20, "Tres: que te pase el chat si se complica."),
    (23.40, 26.20, "Si no te cuenta eso, no te sirve."),
    (26.40, 29.80, "Comenta GUÍA y te mando los 3 mensajes."),
]
DUR = 30.4
FPS = 30
W, H = 1080, 1920
# Una escena por frase: escena nueva cada 2,8 a 3,6 s (regla 2 del kit).
ESCENAS = [(0.0, 2.9), (2.9, 6.5), (6.5, 10.1), (10.1, 13.3), (13.3, 16.7), (16.7, 19.9), (19.9, 23.3), (23.3, 26.3), (26.3, DUR)]
