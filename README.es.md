# AGentVents

[![CI](https://github.com/johanpovedadev/AGentVents/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/johanpovedadev/AGentVents/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-receptor-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-cola-DC382D?logo=redis&logoColor=white)
![Cobertura](https://img.shields.io/badge/cobertura-%E2%89%A580%25%20obligatoria-brightgreen)

[English](README.md) · **Español**

Un equipo de agentes de IA que lleva la parte de redes y ventas de un negocio pequeño: mide qué funciona en
Instagram, YouTube, TikTok y Facebook, estudia videos virales, escribe y revisa guiones, arma videos verticales,
diagnostica el embudo de ventas y nunca publica ni le escribe a nadie sin la aprobación de una persona.

Es el módulo de redes y ventas de **Lion Platform**, el CRM multi-tenant detrás de los agentes de citas por WhatsApp
que construyo para negocios pequeños en Bogotá, y corre en producción en Oracle Cloud.

## Qué hace

| Área | Qué hacen los agentes |
|---|---|
| **Analítica de redes** | Foto diaria de las cuentas propias y de la competencia, solo por APIs oficiales (Meta Graph, YouTube Data, TikTok). Cada publicación se compara con la mediana de su propia cuenta, así una cuenta pequeña no se mide contra una grande |
| **Oficina de contenido** | Busca videos virales del nicho, explica por qué funcionaron, escribe guiones propios, los pasa por un *juez ciego* y un *verificador de datos* (sin cifras inventadas), arma videos de 1080×1920 con FFmpeg y voz sintética, y los deja en una bandeja de aprobación |
| **Experimentos** | Publica reels de prueba, los mide a las 72 h y calcula qué formato va ganando, con una probabilidad, antes de repetirlo |
| **Ventas** | Lee el embudo de prospectos de Lion Platform y saca seguimientos vencidos, prospectos estancados y un diagnóstico del embudo con Gemini |
| **Receptor de mensajes (Python)** | Servicio en FastAPI que guarda cada evento de WhatsApp en PostgreSQL *antes* de responder, lo encola en Redis y lo entrega a los agentes de WhatsApp con reintentos y bandeja de fallidos, para que un pico viral no haga perder ningún mensaje |

## Arquitectura

```mermaid
flowchart LR
    subgraph Fuentes
        IG[Instagram / Facebook<br/>Graph API]
        YT[YouTube Data API]
        TT[TikTok API]
        WA[Webhooks de WhatsApp<br/>Evolution API]
    end
    subgraph AGentVents
        COL[Recolectores<br/>Node.js]
        OFF[Oficina de contenido<br/>agentes + FFmpeg]
        SAL[Agente de ventas<br/>Gemini]
        REC[Receptor<br/>FastAPI]
        Q[(Cola en Redis)]
    end
    DB[(PostgreSQL<br/>esquema social)]
    LP[API de Lion Platform<br/>licencias, prospectos]
    H[Aprobación humana<br/>Telegram]

    IG & YT & TT --> COL --> DB
    DB --> OFF --> H
    LP --> SAL --> H
    WA --> REC --> DB
    REC --> Q --> AG[Agentes de WhatsApp]
    COL -. revisa licencia .-> LP
```

## Decisiones de ingeniería

- **Multi-tenant y falla cerrado.** Toda tabla de clientes lleva `tenant_id` y toda lectura filtra por él. Antes de
  atender a un negocio, el agente revisa su licencia en Lion Platform; si el servicio de licencias no responde, no
  se atiende a nadie.
- **Humano en el ciclo.** Todo lo que cambia algo afuera (publicar, crear un prospecto, mandar un mensaje) es una
  propuesta que espera aprobación, salvo que se configure lo contrario a propósito.
- **Dato ausente = `null`, nunca 0.** El alcance de un competidor que la API no da es desconocido, no cero, y ninguna
  cifra de un informe sale del modelo de lenguaje.
- **Solo APIs oficiales.** Nada de *scraping* sin una decisión escrita.
- **Guardar antes de responder.** El receptor escribe el evento en PostgreSQL, luego responde el webhook y luego lo
  encola: si algo se cae entre un paso y otro, no se pierde nada.
- **71 registros de decisiones de arquitectura (ADR)** en
  [`docs/architecture-decisions.md`](docs/architecture-decisions.md) explican cada decisión, las alternativas y lo
  que se sacrificó.

## Calidad

- **850+ pruebas en Node.js** (`node:test`) más la suite de **pytest** del receptor, que en la CI corre contra
  PostgreSQL 16 y Redis 7 reales.
- **Cobertura mínima de 80 %** (líneas, funciones y ramas) en las dos suites: la CI falla si baja.
- **La IA está simulada en todas las pruebas**, así que la suite es gratis, rápida (menos de un minuto) y siempre da
  el mismo resultado.
- **Gitflow:** `feature/*` → `develop` → `main`, un pull request por cambio; migraciones SQL numeradas.

```bash
pnpm install && pnpm test                                    # suite de Node.js con cobertura mínima
pip install -r receptor/requirements-dev.txt && pytest receptor   # receptor (necesita PostgreSQL y Redis)
```

## Tecnologías

**Node.js 22** (CommonJS), **Python 3.12** con **FastAPI**, **PostgreSQL 16**, **Redis 7**, **FFmpeg**,
**Gemini** y Google Text-to-Speech, APIs de Meta Graph / YouTube Data / TikTok, **GitHub Actions**,
**PM2** y **systemd** en **Oracle Cloud** (despliegue automático desde `develop`).

## Estructura

```
services/
  social/      recolectores, analítica (puntaje por mediana, mejores horas), buscador de virales, banco de ganchos
  video/       guiones, voz, subtítulos, armado con FFmpeg
  oficina/     la oficina de agentes: horario y un agente jefe que aprueba o devuelve cada trabajo
  salon/       experimentos con reels de prueba y elección del ganador
  publisher/   bandeja de aprobación y publicación en cada red
receptor/      receptor en Python con FastAPI (PostgreSQL + Redis), con sus propias pruebas
migrations/    migraciones SQL numeradas del esquema "social"
test/          pruebas de Node.js
docs/          decisiones de arquitectura, requisitos, despliegue y guía de operación
```

## Cómo se usa la IA para construirlo

Desarrollo este proyecto con asistentes de IA para programar (Claude Code). El problema, el diseño y los criterios
de aceptación los defino yo, el asistente implementa, y yo reviso cada pull request y decido qué entra. La cobertura
mínima, la IA simulada en las pruebas y los registros de decisiones son lo que mantiene ese proceso honesto.
`AGENTS.md` tiene las reglas técnicas que debe seguir cualquier agente de programación en este repositorio.

## Más documentación

- [Guía de operación](docs/GUIA_OPERACION.md): cada comando y tarea programada, función por función.
- [Decisiones de arquitectura](docs/architecture-decisions.md) · [Requisitos](docs/requirements.md) ·
  [Despliegue](docs/deployment.md) · [Pruebas](TESTING.md) · [Receptor](receptor/README.md)

## Autor

**Johan Poveda**, desarrollador backend en Bogotá, Colombia.
[GitHub](https://github.com/johanpovedadev) · [LinkedIn](https://www.linkedin.com/in/johan-poveda-788760263)
