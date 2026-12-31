"""El mensajero: entrega, reintenta con espera, bandeja de fallidos y el simulacro de avalancha."""

import asyncio

import httpx

from receptor.cola import ColaRedis
from receptor.entregador import Entregador

from .conftest import aviso, necesita_redis_real, ruta


def destino(estado=lambda req: 200):
    """Escucha del 313 falsa: cuenta lo que le llega y responde lo que diga `estado`."""
    recibidos = []

    def manejar(req: httpx.Request) -> httpx.Response:
        codigo = estado(req)
        if codigo == "caido":
            raise httpx.ConnectError("conexión rechazada", request=req)
        if codigo == 200:
            recibidos.append(req.read())
        return httpx.Response(codigo)

    return httpx.AsyncClient(transport=httpx.MockTransport(manejar)), recibidos


async def guardar(almacen, n):
    i, _ = await almacen.guardar(tenant_id=1, fuente="evolution", instancia="johan313", clave=f"m{n}", payload=aviso(n))
    return i


async def test_entrega_y_borra_el_texto(almacen):
    http, recibidos = destino()
    e = Entregador(almacen, {"johan313": ruta()}, http)
    i = await guardar(almacen, 1)
    assert await e.procesar(i) == "entregado"
    assert await e.procesar(i) == "ocupado"  # ya entregado: nunca dos veces
    assert len(recibidos) == 1
    assert almacen.filas[i]["payload"] is None


async def test_destino_caido_reintenta_con_espera_y_al_quinto_va_a_fallidos(almacen, reloj):
    http, _ = destino(lambda req: "caido")
    muertos = []
    e = Entregador(almacen, {"johan313": ruta()}, http, al_morir=lambda i, inst, err: muertos.append((i, inst, err)))
    i = await guardar(almacen, 1)
    resultados = [await e.procesar(i)]
    for espera in (2, 10, 60, 300):
        assert await e.procesar(i) == "ocupado"  # antes de su hora nadie lo toca
        reloj.t += espera
        resultados.append(await e.procesar(i))
    assert resultados == ["reintento"] * 4 + ["muerto"]
    assert almacen.filas[i]["estado"] == "MUERTO"
    assert muertos == [(i, "johan313", "no pude conectar con el destino: ConnectError")]


async def test_respuesta_500_y_ruta_desconocida_cuentan_como_falla(almacen):
    http, _ = destino(lambda req: 500)

    async def avisar(*a):
        return None

    e = Entregador(almacen, {"johan313": ruta()}, http, al_morir=avisar)
    i = await guardar(almacen, 1)
    assert await e.procesar(i) == "reintento"
    assert almacen.filas[i]["error"] == "el destino respondió 500"
    j, _ = await almacen.guardar(tenant_id=1, fuente="evolution", instancia="vieja", clave="z", payload={})
    assert await Entregador(almacen, {}, http).procesar(j) == "reintento"
    assert almacen.filas[j]["error"] == "sin ruta para la instancia vieja"


async def test_simulacro_avalancha_1000_mensajes_con_la_escucha_reiniciandose(almacen, reloj):
    """Video viral: llegan 1.000 mensajes y la escucha del 313 se reinicia a la mitad (actualización de develop)."""
    caida = {"si": False}
    http, recibidos = destino(lambda req: "caido" if caida["si"] else 200)
    e = Entregador(almacen, {"johan313": ruta()}, http, concurrencia=4)
    ids = [await guardar(almacen, n) for n in range(1000)]
    for n, i in enumerate(ids):
        caida["si"] = 400 <= n < 600  # 200 mensajes llegan mientras la escucha está caída
        await e.procesar(i)
    assert len(recibidos) == 800
    caida["si"] = False
    reloj.t += 3
    while await e.barrer():  # cada barrido toma hasta 200
        pass
    estados = almacen.estados()
    assert estados == {"ENTREGADO": 1000}
    assert len(recibidos) == 1000
    assert len({r for r in recibidos}) == 1000  # ninguno doble


async def test_barrido_toma_pendientes_viejos_y_colgados(almacen, reloj):
    http, recibidos = destino()
    e = Entregador(almacen, {"johan313": ruta()}, http)
    a = await guardar(almacen, 1)
    assert await e.barrer() == 0  # recién llegado: le da tiempo a la fila
    reloj.t += 31
    b = await guardar(almacen, 2)
    almacen.filas[b].update(estado="ENTREGANDO", actualizado=reloj.t - 500)  # mensajero que se cayó
    assert await e.barrer() == 2
    assert almacen.filas[a]["estado"] == almacen.filas[b]["estado"] == "ENTREGADO"


@necesita_redis_real
async def test_lazos_de_fila_y_barrido_con_redis_de_verdad(almacen, reloj, redis_real):
    http, recibidos = destino()
    redis = redis_real
    cola = ColaRedis(redis)
    e = Entregador(almacen, {"johan313": ruta()}, http, cola=cola, barrido_s=60)
    for n in range(5):
        await cola.publicar(await guardar(almacen, n))
    e.arrancar()
    for _ in range(100):
        if len(recibidos) == 5:
            break
        await asyncio.sleep(0.01)
    await e.detener()
    assert len(recibidos) == 5
    pendientes = await redis.xpending("lion:receptor:eventos", "entregadores")
    assert pendientes["pending"] == 0  # todos confirmados (XACK)


async def test_lazo_de_fila_aguanta_redis_caido_y_el_barrido_sigue(almacen, reloj, monkeypatch):
    http, recibidos = destino()

    class RedisCaido:
        async def xgroup_create(self, *a, **k):
            raise ConnectionError("redis caído")

    e = Entregador(almacen, {"johan313": ruta()}, http, cola=ColaRedis(RedisCaido()), barrido_s=0.01)
    await guardar(almacen, 1)
    reloj.t += 31
    e.arrancar()
    for _ in range(100):
        if recibidos:
            break
        await asyncio.sleep(0.01)
    await e.detener()
    assert len(recibidos) == 1


async def test_barrido_sobrevive_a_postgres_caido_y_purga_cada_hora(almacen):
    http, _ = destino()
    e = Entregador(almacen, {"johan313": ruta()}, http, barrido_s=0)
    llamadas = {"vencidos": 0, "purgar": 0}

    async def vencidos(limite=50):
        llamadas["vencidos"] += 1
        if llamadas["vencidos"] == 1:
            raise ConnectionError("Postgres caído")
        if llamadas["vencidos"] >= 242:
            e.parar.set()
        return []

    async def purgar():
        llamadas["purgar"] += 1
        return 0

    almacen.vencidos = vencidos
    almacen.purgar = purgar
    await e._lazo_barrido()
    assert llamadas["purgar"] == 1
