"""Configuración del receptor, leída del entorno (.env en Oracle). Nada de llaves en el código.

En fácil: la "agenda" del portero. Dice en qué puerta escucha, dónde está la libreta (Postgres), dónde está la fila
(Redis) y, por cada instancia de WhatsApp, a qué negocio pertenece y a quién se le entrega lo que llega.

Variables:
    RECEPTOR_PUERTO         puerto local (8110, registrado en saas-bot config/ports.json)
    DATABASE_URL            Postgres (el mismo de AGentVents, esquema social). DATABASE_SSL=false solo en pruebas.
    REDIS_URL               la fila, p. ej. redis://:clave@127.0.0.1:6380/0. Vacío = sin fila (todo por el barrido).
    RECEPTOR_ADMIN_TOKEN    llave de /colas y /fallidos (mínimo 32 caracteres). Vacía = esas rutas apagadas.
    RECEPTOR_RUTAS          JSON: {"johan313": {"tenant_id": 1, "token": "...", "destino": "http://127.0.0.1:8099/..."}}
    RECEPTOR_ENTREGADOR     "0" apaga el mensajero (solo anota). Por defecto prendido.
    RECEPTOR_CONCURRENCIA   entregas a la vez (4).
"""

from __future__ import annotations

import json
import os
from dataclasses import dataclass, field


@dataclass(frozen=True)
class Ruta:
    """Una instancia de Evolution: de qué negocio es, con qué llave entra y a quién se le entrega."""

    instancia: str
    tenant_id: int
    token: str
    destino: str


@dataclass(frozen=True)
class Config:
    puerto: int = 8110
    database_url: str = ""
    database_ssl: bool = True
    redis_url: str = ""
    admin_token: str = ""
    rutas: dict[str, Ruta] = field(default_factory=dict)
    entregador: bool = True
    concurrencia: int = 4

    @property
    def admin_prendido(self) -> bool:
        return len(self.admin_token) >= 32


def leer_rutas(texto: str) -> dict[str, Ruta]:
    """Convierte RECEPTOR_RUTAS en rutas. Una ruta sin llave larga, sin destino o sin negocio no se acepta (falla cerrado)."""
    if not texto.strip():
        return {}
    crudo = json.loads(texto)
    rutas: dict[str, Ruta] = {}
    for instancia, datos in crudo.items():
        token = str(datos.get("token", ""))
        destino = str(datos.get("destino", ""))
        tenant = datos.get("tenant_id")
        if len(token) < 24 or not destino.startswith(("http://", "https://")) or not isinstance(tenant, int):
            raise ValueError(f"ruta '{instancia}' incompleta: necesita tenant_id (número), token (24+) y destino http(s)")
        rutas[instancia] = Ruta(instancia=instancia, tenant_id=tenant, token=token, destino=destino)
    return rutas


def desde_entorno(env: dict[str, str] | None = None) -> Config:
    env = dict(os.environ if env is None else env)
    return Config(
        puerto=int(env.get("RECEPTOR_PUERTO", "8110")),
        database_url=env.get("DATABASE_URL", ""),
        database_ssl=env.get("DATABASE_SSL", "true").lower() != "false",
        redis_url=env.get("REDIS_URL", ""),
        admin_token=env.get("RECEPTOR_ADMIN_TOKEN", ""),
        rutas=leer_rutas(env.get("RECEPTOR_RUTAS", "")),
        entregador=env.get("RECEPTOR_ENTREGADOR", "1") != "0",
        concurrencia=max(1, int(env.get("RECEPTOR_CONCURRENCIA", "4"))),
    )
