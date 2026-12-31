"""El portero: llave, tamaño, JSON, idempotencia, Redis caído, Postgres caído y administración."""

import httpx
import pytest

from receptor.app import clave_evolution, create_app
from receptor.cola import ColaRedis

from .conftest import ADMIN, TOKEN, aviso, config

URL = f"/hooks/evolution/johan313/{TOKEN}"


def cliente(app):
    return httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://receptor.test")


@pytest.fixture
def cola(redis_falso):
    return ColaRedis(redis_falso)


async def test_anota_y_pone_en_la_fila_y_no_repite_el_mismo_aviso(almacen, cola):
    async with cliente(create_app(config(), almacen, cola=cola)) as c:
        r1 = await c.post(URL, json=aviso(1))
        r2 = await c.post(URL, json=aviso(1))
    assert r1.status_code == 200 and r1.json() == {"ok": True, "id": 1, "duplicado": False}
    assert r2.json()["duplicado"] is True
    assert await cola.largo() == 1
    assert almacen.filas[1]["tenant_id"] == 1


async def test_llave_mala_o_instancia_desconocida_dan_401_igual(almacen):
    async with cliente(create_app(config(), almacen)) as c:
        mala = await c.post("/hooks/evolution/johan313/" + "x" * 30, json=aviso())
        otra = await c.post(f"/hooks/evolution/otra/{TOKEN}", json=aviso())
    assert mala.status_code == otra.status_code == 401
    assert almacen.filas == {}


async def test_cuerpo_grande_json_roto_o_lista_se_rechazan(almacen):
    async with cliente(create_app(config(), almacen)) as c:
        grande = await c.post(URL, content=b"{" + b" " * 1_000_001 + b"}")
        roto = await c.post(URL, content=b"no es json")
        lista = await c.post(URL, json=[1, 2])
    assert (grande.status_code, roto.status_code, lista.status_code) == (413, 400, 400)


async def test_redis_caido_igual_anota_y_responde_200(almacen):
    class RedisCaido:
        async def xadd(self, *a, **k):
            raise ConnectionError("redis caído")

    async with cliente(create_app(config(), almacen, cola=ColaRedis(RedisCaido()))) as c:
        r = await c.post(URL, json=aviso(7))
    assert r.status_code == 200
    assert almacen.filas[1]["estado"] == "PENDIENTE"  # lo entrega el barrido


async def test_postgres_caido_responde_503_para_que_evolution_reintente(almacen):
    almacen.caida = True
    async with cliente(create_app(config(), almacen)) as c:
        r = await c.post(URL, json=aviso())
        s = await c.get("/salud")
    assert r.status_code == 503 and s.status_code == 503


async def test_salud(almacen, cola):
    async with cliente(create_app(config(), almacen, cola=cola)) as c:
        con = (await c.get("/salud")).json()
    async with cliente(create_app(config(), almacen)) as c:
        sin = (await c.get("/salud")).json()
    assert con == {"postgres": True, "redis": True}
    assert sin == {"postgres": True, "redis": None}


async def test_administracion_pide_llave_y_sin_llave_configurada_queda_apagada(almacen, cola):
    h = {"Authorization": f"Bearer {ADMIN}"}
    async with cliente(create_app(config(admin_token=""), almacen)) as c:
        apagada = await c.get("/colas", headers=h)
    async with cliente(create_app(config(), almacen, cola=cola)) as c:
        sin = await c.get("/colas")
        mala = await c.get("/colas", headers={"Authorization": "Bearer otra"})
        await c.post(URL, json=aviso(1))
        ok = await c.get("/colas", headers=h)
    assert (apagada.status_code, sin.status_code, mala.status_code) == (503, 401, 401)
    assert ok.json() == {"conteos": [{"instancia": "johan313", "estado": "PENDIENTE", "cantidad": 1}], "en_fila_redis": 1}


async def test_fallidos_sin_texto_y_reintentar(almacen, cola):
    h = {"Authorization": f"Bearer {ADMIN}"}
    async with cliente(create_app(config(), almacen, cola=cola)) as c:
        await c.post(URL, json=aviso(1, texto="dato privado"))
        almacen.filas[1].update(estado="MUERTO", intentos=5, error="el destino respondió 500")
        lista = (await c.get("/fallidos", headers=h)).json()
        r = await c.post("/fallidos/1/reintentar", headers=h)
        no = await c.post("/fallidos/99/reintentar", headers=h)
    assert lista == [{"id": 1, "instancia": "johan313", "intentos": 5, "ultimo_error": "el destino respondió 500", "recibido_at": None}]
    assert "dato privado" not in str(lista)
    assert r.json() == {"ok": True, "id": 1} and no.status_code == 404
    assert almacen.filas[1]["estado"] == "PENDIENTE"
    assert await cola.largo() == 2


async def test_swagger_y_contrato_openapi(almacen):
    async with cliente(create_app(config(), almacen)) as c:
        docs = await c.get("/docs")
        contrato = (await c.get("/openapi.json")).json()
    assert docs.status_code == 200
    assert contrato["info"]["title"] == "Lion Receptor"
    assert "/hooks/evolution/{instancia}/{token}" in contrato["paths"]
    assert "HTTPBearer" in contrato["components"]["securitySchemes"]


async def test_ciclo_de_vida_arranca_y_detiene_al_mensajero(almacen):
    eventos = []

    class Mensajero:
        def arrancar(self):
            eventos.append("arrancar")

        async def detener(self):
            eventos.append("detener")

    async def abrir():
        eventos.append("abrir")

    async def cerrar():
        eventos.append("cerrar")

    app = create_app(config(), almacen, entregador=Mensajero(), al_arrancar=abrir, al_cerrar=cerrar)
    async with app.router.lifespan_context(app):
        pass
    assert eventos == ["abrir", "arrancar", "detener", "cerrar"]


def test_clave_usa_el_id_del_mensaje_o_la_huella():
    assert clave_evolution(aviso(3), b"x") == "messages.upsert:MSG3"
    assert clave_evolution({"event": "messages.update", "data": {"keyId": "K1"}}, b"x") == "messages.update:K1"
    a = clave_evolution({"event": "connection.update", "data": {"state": "open"}}, b"uno")
    b = clave_evolution({"event": "connection.update", "data": {"state": "open"}}, b"dos")
    assert a.startswith("connection.update:") and a != b
    assert clave_evolution({}, b"x").startswith("evento:")
