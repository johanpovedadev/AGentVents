# Lion Receptor — que un video viral no haga perder mensajes

Servicio en **Python (FastAPI)** que recibe los avisos de WhatsApp de Evolution API, los guarda en **PostgreSQL**
antes de contestar, los pone en una **cola de Redis** y los entrega a cada agente con **reintentos** y **bandeja de
fallidos**. Decisión completa en [ADR-062](../docs/architecture-decisions.md).

## En fácil

Piensa en la portería de un edificio un día de mudanza masiva:

1. **El portero** (`app.py`) recibe cada paquete, lo anota en la libreta y dice "recibido" al instante.
2. **La libreta** (`almacen.py`, PostgreSQL) no se borra aunque se vaya la luz.
3. **La fila** (`cola.py`, Redis) le pasa al mensajero el número de cada paquete, rápido.
4. **El mensajero** (`entregador.py`) lleva cada paquete a su apartamento (la escucha del 313). Si nadie abre, vuelve
   más tarde; si a la quinta no abren, lo deja en la bandeja de fallidos y avisa a Johan.

```mermaid
flowchart LR
    EVO[Evolution API<br/>WhatsApp] -->|POST aviso| R[Receptor FastAPI<br/>:8110]
    R -->|1. guarda| PG[(PostgreSQL<br/>social.evento_entrante)]
    R -->|2. publica id| RD[[Redis Stream<br/>lion:receptor:eventos]]
    R -->|3. 200 recibido| EVO
    RD --> E[Entregador<br/>4 a la vez]
    PG -.barrido cada 15 s.-> E
    E -->|entrega| ESC[Escucha del 313<br/>:8099]
    E -->|5 fallos| DLQ[Bandeja de fallidos<br/>+ aviso por Jarvis]
```

## Conceptos y dónde están

| En fácil | Término | Dónde |
|---|---|---|
| Anotar antes de responder | *Inbox pattern* / persistir primero | `app.py` → `almacen.guardar` |
| Lo mismo dos veces cuenta una | Idempotencia (`UNIQUE` + `ON CONFLICT DO NOTHING`) | `almacen.py` |
| Dos mensajeros no toman el mismo | Reclamo atómico (`UPDATE ... WHERE ... RETURNING`) | `almacen.tomar` |
| La fila con su grupo de mensajeros | Redis Streams + *consumer group* (`XADD`, `XREADGROUP`, `XACK`) | `cola.py` |
| Volver más tarde, cada vez más tarde | *Retry* con *backoff* (2 s, 10 s, 1 min, 5 min) | `almacen.espera_reintento` |
| La caja de lo que no se pudo entregar | *Dead-letter queue* | estado `MUERTO`, `GET /fallidos` |
| Si Redis se cae, la libreta igual sirve | Degradar con gracia (*graceful degradation*) | barrido en `entregador.py` |
| Pocos a la vez para no ahogar al de adelante | Concurrencia limitada (`asyncio.Semaphore`) | `entregador.py` |
| El menú de la API | OpenAPI / Swagger UI | `/docs` |

## Endpoints (Swagger en `/docs`)

| Método | Ruta | Qué hace |
|---|---|---|
| `POST` | `/hooks/evolution/{instancia}/{token}` | Aviso de Evolution: lo guarda, lo encola y responde en milisegundos |
| `GET` | `/salud` | Postgres y Redis responden (503 si Postgres no) |
| `GET` | `/colas` | Cuántos avisos hay en cada estado (Bearer `RECEPTOR_ADMIN_TOKEN`) |
| `GET` | `/fallidos` | Bandeja de fallidos, **sin el texto de los clientes** |
| `POST` | `/fallidos/{id}/reintentar` | Vuelve a poner en la fila uno de la bandeja |

## Cómo correrlo en tu PC

```bash
python -m venv .venv && .venv/bin/pip install -r receptor/requirements-dev.txt
# Postgres y Redis locales (puertos libres primero: node ../saas-bot/scripts/check-ports.js --new <puerto>)
export DATABASE_URL=postgresql://postgres@127.0.0.1:5432/postgres DATABASE_SSL=false REDIS_URL=redis://127.0.0.1:6379/0
export RECEPTOR_RUTAS='{"johan313":{"tenant_id":1,"token":"una-llave-de-24-o-mas-caracteres","destino":"http://127.0.0.1:8099/evolution/x"}}'
.venv/bin/python -m receptor        # abre http://127.0.0.1:8110/docs
```

## Pruebas

```bash
export RECEPTOR_TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:5432/postgres RECEPTOR_TEST_REDIS_URL=redis://127.0.0.1:6379/0
pytest --cov=receptor        # mínimo 80 % (.coveragerc); en CI corre contra Postgres 16 y Redis 7 de verdad
```

Incluye el **simulacro de avalancha**: 1.000 mensajes con la escucha caída durante 200 de ellos. Resultado: 1.000
entregados, ninguno perdido, ninguno doble.

## En Oracle

Se maneja desde el repo, sin entrar al servidor (ADR-069). El interruptor es `deploy/oracle/receptor.conf`:

| `RECEPTOR_MODO` | Qué hace el servidor en su revisión de cada 10 minutos |
|---|---|
| `apagado` (por defecto) | Nada. Si WhatsApp pasaba por el receptor, lo devuelve directo a la escucha y detiene el receptor. |
| `instalado` | Instala y prende el receptor (entorno de Python, Redis `lion-redis` en 127.0.0.1:6380, llaves en el `.env`, PM2 `agentvents-receptor` en 127.0.0.1:8110). WhatsApp sigue directo. |
| `prendido` | Además pasa el WhatsApp del 313 por el receptor. Si `/salud` no contesta 2 revisiones seguidas, lo devuelve a directo, reinicia el receptor y avisa por Jarvis; cuando vuelve, lo pasa otra vez. |

Modo actual: `instalado` (30 dic 2026). El receptor corre en Oracle y WhatsApp sigue llegando directo a la escucha.

Lo hace `deploy/oracle/vigilar_receptor.sh`, que llama `auto_actualizar.sh` de saas-bot. A mano siguen sirviendo
`instalar_receptor.sh` y `cambiar_webhook_313.sh receptor|directo`, pero el vigilante deja todo como diga el
interruptor en la siguiente vuelta.
