"""El portero: la API FastAPI del receptor (ADR-062). Swagger en /docs, contrato OpenAPI en /openapi.json.

En fácil: Evolution (el que mantiene vinculado el WhatsApp) le avisa al portero cada mensaje que llega. El portero
revisa la llave, lo anota en la libreta (Postgres), le pasa el número a la fila (Redis) y contesta "recibido" en
milisegundos. El mensajero (entregador.py) se encarga del resto. Truco: "el portero anota, la fila espera, el agente
atiende".

Técnico: webhook receiver con persistencia previa (inbox), idempotencia por clave del mensaje y respuesta rápida
(acknowledge first, process later). Las rutas de administración piden Bearer token y nunca muestran el texto de los
clientes.
"""

from __future__ import annotations

import hashlib
import hmac
import json
from contextlib import asynccontextmanager
from typing import Any

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

from .almacen import Almacen
from .cola import ColaRedis
from .config import Config

MAX_CUERPO = 1_000_000

DESCRIPCION = """
**Receptor de avisos de Lion Platform.** Recibe los avisos de WhatsApp (Evolution API), los anota en PostgreSQL antes
de contestar y los pone en una fila de Redis para que el mensajero los entregue a cada agente, con reintentos y bandeja
de fallidos. Así un video viral no hace perder mensajes.

- **Webhooks**: lo que llama Evolution. La llave va en la ruta.
- **Administración**: estado de la fila y fallidos. Botón *Authorize* con `RECEPTOR_ADMIN_TOKEN`.
"""


class RespuestaAviso(BaseModel):
    ok: bool
    id: int
    duplicado: bool


class Salud(BaseModel):
    postgres: bool
    redis: bool | None


class Conteo(BaseModel):
    instancia: str
    estado: str
    cantidad: int


class EstadoColas(BaseModel):
    conteos: list[Conteo]
    en_fila_redis: int | None


class Fallido(BaseModel):
    id: int
    instancia: str
    intentos: int
    ultimo_error: str | None
    recibido_at: str | None


def clave_evolution(cuerpo: dict[str, Any], crudo: bytes) -> str:
    """Clave para no anotar dos veces lo mismo: el id del mensaje de WhatsApp, o la huella del aviso si no trae id."""
    evento = str(cuerpo.get("event") or "evento")[:40]
    datos = cuerpo.get("data")
    clave = None
    if isinstance(datos, dict):
        key = datos.get("key")
        if isinstance(key, dict) and key.get("id"):
            clave = str(key["id"])
        elif datos.get("keyId"):
            clave = str(datos["keyId"])
    if clave is None:
        clave = hashlib.sha256(crudo).hexdigest()
    return f"{evento}:{clave}"[:200]


def create_app(config: Config, almacen: Almacen, cola: ColaRedis | None = None, entregador: Any = None,
               al_arrancar: Any = None, al_cerrar: Any = None) -> FastAPI:
    @asynccontextmanager
    async def ciclo(_app: FastAPI):
        if al_arrancar is not None:
            await al_arrancar()
        if entregador is not None:
            entregador.arrancar()
        try:
            yield
        finally:
            if entregador is not None:
                await entregador.detener()
            if al_cerrar is not None:
                await al_cerrar()

    app = FastAPI(
        title="Lion Receptor",
        version="1.0.0",
        description=DESCRIPCION,
        lifespan=ciclo,
        openapi_tags=[
            {"name": "Webhooks", "description": "Avisos que entran (Evolution API)."},
            {"name": "Administración", "description": "Estado de la fila y bandeja de fallidos."},
            {"name": "Salud", "description": "¿Está vivo el portero?"},
        ],
    )
    bearer = HTTPBearer(auto_error=False, description="RECEPTOR_ADMIN_TOKEN")

    def admin(cred: HTTPAuthorizationCredentials | None = Depends(bearer)) -> None:
        if not config.admin_prendido:
            raise HTTPException(503, "administración apagada: falta RECEPTOR_ADMIN_TOKEN (32+ caracteres)")
        if cred is None or not hmac.compare_digest(cred.credentials, config.admin_token):
            raise HTTPException(401, "llave inválida")

    @app.post("/hooks/evolution/{instancia}/{token}", tags=["Webhooks"], response_model=RespuestaAviso,
              summary="Aviso de Evolution API (mensaje, confirmación de lectura, estado de conexión)")
    async def aviso_evolution(instancia: str, token: str, request: Request) -> RespuestaAviso:
        ruta = config.rutas.get(instancia)
        if ruta is None or not hmac.compare_digest(token, ruta.token):
            # Igual para instancia desconocida y llave mala: no le damos pistas a quien esté probando.
            raise HTTPException(401, "no autorizado")
        crudo = await request.body()
        if len(crudo) > MAX_CUERPO:
            raise HTTPException(413, "aviso muy grande")
        try:
            cuerpo = json.loads(crudo)
        except ValueError:
            raise HTTPException(400, "el aviso no es JSON") from None
        if not isinstance(cuerpo, dict):
            raise HTTPException(400, "el aviso debe ser un objeto JSON")
        try:
            evento_id, nuevo = await almacen.guardar(
                tenant_id=ruta.tenant_id, fuente="evolution", instancia=instancia,
                clave=clave_evolution(cuerpo, crudo), payload=cuerpo,
            )
        except Exception:  # noqa: BLE001 - sin libreta no decimos "recibido": así Evolution lo vuelve a intentar
            raise HTTPException(503, "no pude anotar el aviso; reintenta") from None
        if nuevo and cola is not None:
            await cola.publicar(evento_id)
        return RespuestaAviso(ok=True, id=evento_id, duplicado=not nuevo)

    @app.get("/salud", tags=["Salud"], response_model=Salud, summary="Postgres y Redis responden")
    async def salud() -> Salud:
        pg = await almacen.sano()
        rd = await cola.sana() if cola is not None else None
        if not pg:
            raise HTTPException(503, "Postgres no responde")
        return Salud(postgres=pg, redis=rd)

    @app.get("/colas", tags=["Administración"], response_model=EstadoColas, dependencies=[Depends(admin)],
             summary="Cuántos avisos hay en cada estado, por instancia")
    async def colas() -> EstadoColas:
        return EstadoColas(
            conteos=[Conteo(**c) for c in await almacen.conteos()],
            en_fila_redis=await cola.largo() if cola is not None else None,
        )

    @app.get("/fallidos", tags=["Administración"], response_model=list[Fallido], dependencies=[Depends(admin)],
             summary="Bandeja de fallidos (sin el texto de los clientes)")
    async def fallidos(limite: int = 50) -> list[Fallido]:
        return [Fallido(**f) for f in await almacen.fallidos(min(max(limite, 1), 200))]

    @app.post("/fallidos/{evento_id}/reintentar", tags=["Administración"], dependencies=[Depends(admin)],
              summary="Vuelve a poner en la fila un aviso de la bandeja de fallidos")
    async def reintentar(evento_id: int) -> dict[str, Any]:
        if not await almacen.reintentar(evento_id):
            raise HTTPException(404, "no está en la bandeja de fallidos (o ya no tiene su contenido)")
        if cola is not None:
            await cola.publicar(evento_id)
        return {"ok": True, "id": evento_id}

    return app
