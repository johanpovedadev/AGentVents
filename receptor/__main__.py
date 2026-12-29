"""Arranque del receptor: `python -m receptor` (en Oracle lo corre PM2, ver deploy/oracle/instalar_receptor.sh).

Regla 6 y 8 del ecosistema: antes de escuchar revisa que el puerto esté libre; si está ocupado o falta configuración,
sale con el código 78 para que PM2 no lo reinicie en bucle (lo que tumbó a todos los bots el 17 oct 2026).
"""

from __future__ import annotations

import asyncio
import logging
import os
import socket
import sys

import httpx

from .config import Config, desde_entorno

SALIDA_CONFIG = 78
log = logging.getLogger("receptor")


def cargar_env(ruta: str, env: dict[str, str]) -> dict[str, str]:
    """Lee el .env de AGentVents (el mismo que usa Node con dotenv). Lo que ya está en el entorno gana."""
    try:
        with open(ruta, encoding="utf-8") as f:
            for linea in f:
                linea = linea.strip()
                if not linea or linea.startswith("#") or "=" not in linea:
                    continue
                k, v = linea.split("=", 1)
                k = k.strip()
                v = v.strip()
                if len(v) >= 2 and v[0] == v[-1] and v[0] in "'\"":
                    v = v[1:-1]
                env.setdefault(k, v)
    except FileNotFoundError:
        pass
    return env


def puerto_libre(puerto: int, host: str = "127.0.0.1") -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        try:
            s.bind((host, puerto))
            return True
        except OSError:
            return False


def problemas(config: Config) -> list[str]:
    faltan = []
    if not config.database_url:
        faltan.append("DATABASE_URL")
    if not config.rutas:
        faltan.append("RECEPTOR_RUTAS")
    return faltan


def aviso_cartero(env: dict[str, str], cliente=lambda: httpx.AsyncClient(timeout=5)):
    """Si hay cartero (CARTERO_URL), un aviso que cae a la bandeja de fallidos le llega a Johan por Jarvis."""
    url = env.get("CARTERO_URL", "").rstrip("/")
    if not url:
        return None

    async def avisar(evento_id: int, instancia: str, error: str) -> None:
        headers = {"X-Cartero": env["CARTERO_TOKEN"]} if env.get("CARTERO_TOKEN") else {}
        texto = f"⚠️ Receptor: un mensaje de {instancia} no se pudo entregar después de 5 intentos ({error}). Está en /fallidos (id {evento_id})."
        try:
            async with cliente() as c:
                await c.post(f"{url}/aviso", json={"agente": "receptor", "prioridad": "urgente", "texto": texto}, headers=headers)
        except httpx.HTTPError as e:
            log.warning("cartero no respondió: %s", e)

    return avisar


def construir(config: Config, env: dict[str, str]):  # pragma: no cover - lo cubre la prueba de arranque real en Oracle
    from psycopg_pool import AsyncConnectionPool
    from redis.asyncio import Redis

    from .almacen import PostgresAlmacen
    from .app import create_app
    from .cola import ColaRedis
    from .entregador import Entregador

    kwargs = {} if not config.database_ssl else {"sslmode": "verify-full", "sslrootcert": "system"}
    pool = AsyncConnectionPool(config.database_url, min_size=1, max_size=4, open=False, kwargs=kwargs)
    almacen = PostgresAlmacen(pool)
    cola = ColaRedis(Redis.from_url(config.redis_url), consumidor=env.get("RECEPTOR_CONSUMIDOR", "entregador-1")) if config.redis_url else None
    http = httpx.AsyncClient()
    entregador = Entregador(almacen, config.rutas, http, cola=cola, concurrencia=config.concurrencia,
                            al_morir=aviso_cartero(env)) if config.entregador else None
    async def cerrar() -> None:
        await http.aclose()
        await pool.close()

    return create_app(config, almacen, cola=cola, entregador=entregador, al_arrancar=pool.open, al_cerrar=cerrar)


def main(env: dict[str, str] | None = None) -> int:
    env = cargar_env(os.path.join(os.getcwd(), ".env"), dict(os.environ)) if env is None else dict(env)
    logging.basicConfig(level=logging.INFO, format="[receptor] %(levelname)s %(message)s")
    # Las direcciones llevan llaves (/hooks/evolution/<instancia>/<llave>, el destino de la escucha): nunca al log.
    logging.getLogger("httpx").setLevel(logging.WARNING)
    try:
        config = desde_entorno(env)
    except ValueError as e:
        log.error("configuración inválida: %s", e)
        return SALIDA_CONFIG
    faltan = problemas(config)
    if faltan:
        log.error("faltan variables: %s — no arranco", ", ".join(faltan))
        return SALIDA_CONFIG
    if not puerto_libre(config.puerto):
        log.error("el puerto %s está ocupado — no arranco (regla 6 del ecosistema)", config.puerto)
        return SALIDA_CONFIG
    import uvicorn  # pragma: no cover

    uvicorn.run(construir(config, env), host="127.0.0.1", port=config.puerto, log_level="info", access_log=False)  # pragma: no cover
    return 0  # pragma: no cover


if __name__ == "__main__":  # pragma: no cover
    sys.exit(main())
