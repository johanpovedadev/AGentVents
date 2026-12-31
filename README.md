# AGentVents

[![CI](https://github.com/johanpovedadev/AGentVents/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/johanpovedadev/AGentVents/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-receiver-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-queue-DC382D?logo=redis&logoColor=white)
![Coverage](https://img.shields.io/badge/coverage-%E2%89%A580%25%20enforced-brightgreen)

**English** · [Español](README.es.md)

A team of AI agents that runs the social media and sales side of a small business: it measures what works on
Instagram, YouTube, TikTok and Facebook, studies viral videos, writes and checks scripts, renders vertical videos,
diagnoses the sales funnel, and never publishes or contacts anyone without human approval.

It is the social and sales module of **Lion Platform**, the multi-tenant CRM behind the WhatsApp booking agents I
build for small businesses in Bogotá, and it runs in production on Oracle Cloud.

## What it does

| Area | What the agents do |
|---|---|
| **Social analytics** | Daily snapshot of own and competitor accounts through official APIs only (Meta Graph, YouTube Data, TikTok). Each post is scored against its own account's median, so a small account is not compared with a big one |
| **Content office** | Finds viral videos in the niche, explains why they worked, writes original scripts, runs them past a *blind judge* and a *fact checker* (no made-up numbers), renders 1080×1920 videos with FFmpeg and a synthetic voice, and leaves them in an approval inbox |
| **Experiments** | Publishes trial reels, measures them at 72 h and estimates which format is winning, with a probability, before scaling it |
| **Sales** | Reads the lead funnel from Lion Platform and produces overdue follow-ups, stalled leads and a funnel diagnosis with Gemini |
| **Message receiver (Python)** | FastAPI service that stores every incoming WhatsApp event in PostgreSQL *before* acknowledging it, queues it in Redis and delivers it to the WhatsApp agents with retries and a dead-letter queue, so a viral spike never loses a message |

## Architecture

```mermaid
flowchart LR
    subgraph Sources
        IG[Instagram / Facebook<br/>Graph API]
        YT[YouTube Data API]
        TT[TikTok API]
        WA[WhatsApp webhooks<br/>Evolution API]
    end
    subgraph AGentVents
        COL[Collectors<br/>Node.js]
        OFF[Content office<br/>agents + FFmpeg]
        SAL[Sales agent<br/>Gemini]
        REC[Receiver<br/>FastAPI]
        Q[(Redis queue)]
    end
    DB[(PostgreSQL<br/>schema social)]
    LP[Lion Platform API<br/>licenses, leads]
    H[Human approval<br/>Telegram]

    IG & YT & TT --> COL --> DB
    DB --> OFF --> H
    LP --> SAL --> H
    WA --> REC --> DB
    REC --> Q --> AG[WhatsApp agents]
    COL -. license check .-> LP
```

## Engineering decisions

- **Multi-tenant, fail closed.** Every client table carries `tenant_id` and every read filters by it. Before serving
  a tenant, the agent checks its license in Lion Platform; if the license service does not answer, nobody is served.
- **Human in the loop.** Anything that changes the outside world (publish, create a lead, send a message) is a
  proposal that waits for an approval, unless explicitly configured otherwise.
- **Missing data is `null`, never 0.** A competitor's reach that the API does not give is unknown, not zero, and no
  number in a report comes from the language model.
- **Official APIs only.** No scraping without a written decision.
- **Store before acknowledging.** The receiver writes the event to PostgreSQL, then answers the webhook, then queues
  it: a crash between steps loses nothing.
- **71 architecture decision records** in [`docs/architecture-decisions.md`](docs/architecture-decisions.md)
  explain each choice, the alternatives and the trade-offs.

## Quality

- **850+ Node.js tests** (`node:test`) plus the receiver's **pytest** suite, which runs against real PostgreSQL 16
  and Redis 7 in CI.
- **Coverage gate of 80 %** (lines, functions and branches) on both suites: CI fails below it.
- **AI is mocked in every test**, so the suite is free, fast (under a minute) and deterministic.
- **Gitflow:** `feature/*` → `develop` → `main`, one pull request per change; numbered SQL migrations.

```bash
pnpm install && pnpm test                                    # Node.js suite with coverage gate
pip install -r receptor/requirements-dev.txt && pytest receptor   # receiver (needs PostgreSQL and Redis)
```

## Tech stack

**Node.js 22** (CommonJS), **Python 3.12** with **FastAPI**, **PostgreSQL 16**, **Redis 7**, **FFmpeg**,
**Gemini** and Google Text-to-Speech, Meta Graph / YouTube Data / TikTok APIs, **GitHub Actions**,
**PM2** and **systemd** on **Oracle Cloud** (auto-deploy from `develop`).

## Project layout

```
services/
  social/      collectors, analytics (median score, best posting hours), viral finder, hook bank
  video/       scripts, voice, subtitles, FFmpeg composition
  oficina/     the agent office: schedule, a supervisor agent that approves or returns each job
  salon/       trial-reel experiments and winner selection
  publisher/   approval inbox and publishing to each network
receptor/      Python FastAPI receiver (PostgreSQL + Redis), its own tests
migrations/    numbered SQL migrations for the "social" schema
test/          Node.js tests
docs/          architecture decisions, requirements, deployment, operations guide
```

## How AI is used to build it

I develop this project with AI coding assistants (Claude Code). I define the problem, the design and the
acceptance criteria, the assistant implements, and I review every pull request and decide what is merged. The
coverage gate, mocked AI in tests and the decision records are what keep that process honest. `AGENTS.md` holds the
technical rules any coding agent must follow in this repository.

## More documentation

- [Operations guide](docs/GUIA_OPERACION.md) (Spanish): every command and scheduled job, feature by feature.
- [Architecture decisions](docs/architecture-decisions.md) · [Requirements](docs/requirements.md) ·
  [Deployment](docs/deployment.md) · [Testing](TESTING.md) · [Receiver](receptor/README.md)

## Author

**Johan Poveda**, backend developer in Bogotá, Colombia.
[GitHub](https://github.com/johanpovedadev) · [LinkedIn](https://www.linkedin.com/in/johan-poveda-788760263)
