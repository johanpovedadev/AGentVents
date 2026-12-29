"""El mensajero: toma avisos de la fila y se los entrega a su destino (hoy, la escucha del 313) (ADR-062).

En fácil: si la escucha del 313 se está reiniciando (pasa en cada actualización de develop), antes el mensaje de WhatsApp
se perdía. Ahora el mensajero lo intenta otra vez con espera, y si a la quinta no pudo, lo deja en la bandeja de
fallidos para revisarlo. Truco: "apunto, entrego, y si no abren, vuelvo más tarde".

Técnico: consumidor (worker) con concurrencia limitada (asyncio.Semaphore), reintentos con backoff exponencial y
dead-letter. Dos caminos llegan al mismo `procesar`: la fila de Redis (rápida) y el barrido de Postgres (por si Redis
se cayó o un reintento ya venció). El reclamo atómico de la libreta evita entregar dos veces.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any, Callable

import httpx

from .almacen import Almacen
from .cola import ColaRedis
from .config import Ruta

log = logging.getLogger("receptor.entregador")


class Entregador:
    def __init__(
        self,
        almacen: Almacen,
        rutas: dict[str, Ruta],
        http: httpx.AsyncClient,
        cola: ColaRedis | None = None,
        concurrencia: int = 4,
        barrido_s: float = 15.0,
        al_morir: Callable[[int, str, str], Any] | None = None,
    ) -> None:
        self.almacen = almacen
        self.rutas = rutas
        self.http = http
        self.cola = cola
        self.semaforo = asyncio.Semaphore(concurrencia)
        self.barrido_s = barrido_s
        self.al_morir = al_morir
        self._tareas: list[asyncio.Task] = []
        self.parar = asyncio.Event()

    async def procesar(self, evento_id: int) -> str:
        """Entrega un aviso. Devuelve 'entregado', 'reintento', 'muerto' u 'ocupado' (otro lo tiene o ya se entregó)."""
        async with self.semaforo:
            evento = await self.almacen.tomar(evento_id)
            if evento is None:
                return "ocupado"
            ruta = self.rutas.get(evento.instancia)
            if ruta is None:
                error = f"sin ruta para la instancia {evento.instancia}"
            else:
                try:
                    r = await self.http.post(ruta.destino, json=evento.payload, timeout=10.0)
                    if r.status_code < 300:
                        await self.almacen.marcar_entregado(evento.id)
                        return "entregado"
                    error = f"el destino respondió {r.status_code}"
                except httpx.HTTPError as e:
                    error = f"no pude conectar con el destino: {type(e).__name__}"
            estado = await self.almacen.marcar_fallido(evento, error)
            if estado == "MUERTO":
                log.error("aviso %s a la bandeja de fallidos: %s", evento.id, error)
                if self.al_morir:
                    await _quizas_await(self.al_morir(evento.id, evento.instancia, error))
                return "muerto"
            return "reintento"

    async def barrer(self) -> int:
        """Lo que la libreta dice que toca: pendientes viejos, reintentos vencidos y colgados."""
        ids = await self.almacen.vencidos()
        await asyncio.gather(*(self.procesar(i) for i in ids))
        return len(ids)

    async def _lazo_fila(self) -> None:
        espera = 1.0
        primero = True
        while not self.parar.is_set():
            try:
                mensajes = await self.cola.leer(pendientes=primero)
                primero = False
                espera = 1.0
                for msg_id, evento_id in mensajes:
                    await self.procesar(evento_id)
                    await self.cola.confirmar(msg_id)
            except asyncio.CancelledError:
                raise
            except Exception as e:  # noqa: BLE001 - Redis caído: se espera y se reintenta; el barrido sigue entregando
                log.warning("fila no disponible (%s); reintento en %.0f s", e, espera)
                await _dormir(self.parar, espera)
                espera = min(espera * 2, 60.0)

    async def _lazo_barrido(self) -> None:
        vueltas = 0
        while not self.parar.is_set():
            try:
                await self.barrer()
                vueltas += 1
                if vueltas % 240 == 0:  # una vez por hora con el barrido cada 15 s
                    await self.almacen.purgar()
            except asyncio.CancelledError:
                raise
            except Exception as e:  # noqa: BLE001
                log.warning("barrido falló: %s", e)
            await _dormir(self.parar, self.barrido_s)

    def arrancar(self) -> None:
        self._tareas.append(asyncio.create_task(self._lazo_barrido()))
        if self.cola is not None:
            self._tareas.append(asyncio.create_task(self._lazo_fila()))

    async def detener(self) -> None:
        self.parar.set()
        for t in self._tareas:
            t.cancel()
        await asyncio.gather(*self._tareas, return_exceptions=True)
        self._tareas.clear()


async def _dormir(evento: asyncio.Event, segundos: float) -> None:
    try:
        await asyncio.wait_for(evento.wait(), timeout=segundos)
    except asyncio.TimeoutError:
        pass


async def _quizas_await(valor: Any) -> None:
    if asyncio.iscoroutine(valor):
        await valor
