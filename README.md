# ThreatDefend

Capco sales demo for **bank-brand impersonation intelligence**. An analyst creates a case from a phishing URL, SMS, screenshot, or live simulation; bounded text engagement extracts mule accounts, wallets, URLs, and handles; a human adjudicates every artefact; STIX 2.1 is handed off to simulated bank controls.

This is a **demo / MVP**, not a production system. All engagement is synthetic or allowlisted. No real scammers, customers, or funds are contacted.

## Background

Hong Kong banks are impersonated at scale — fake sites, SMS, apps, and customer-service handles. The useful output is not “minutes wasted on a scammer.” It is **source-grounded infrastructure intelligence** the bank can actually act on: freeze a mule account, warn a customer, file a report.

The demo imitates the visible shape of products such as Apate Insights and Netcraft Scam Intelligence, with three claims it can show honestly:

1. **Case-level orchestration** — the bank picks the impersonation case and the mission, rather than running a telco firehose.
2. **Grounded extraction** — every artefact links to a source span, a confidence score, and a recorded human decision.
3. **A clean export shim** — STIX 2.1 / TAXII 2.1 into simulated Microsoft Sentinel and Cortex XSOAR consumers.

Full product context lives in [`docs/PRD-bank-impersonation-intel-demo.md`](docs/PRD-bank-impersonation-intel-demo.md).

## Features

| Area | What you can demo |
|---|---|
| **Dashboard** | Case / mission / artefact overview, scam-type and bank charts, labelled fixture metrics, throughput panel marked “THROUGHPUT ONLY” |
| **Cases** | Intake from URL, SMS, screenshot, handle, or simulation; provenance hash; status workflow |
| **Missions** | Persona + allowlisted target + extraction goal; XState lifecycle; kill switch |
| **Simulation** | Roleplay as the scammer against an LLM victim persona; live credential extraction; optional voice (STT/TTS) |
| **Adjudication** | Queue of extracted artefacts; source-span highlight; TypeSafe AI ACCEPT / EDIT / REJECT assist |
| **Export** | STIX 2.1 bundle generation and simulated TAXII publish; bank actions labelled “SIMULATED” |
| **Containment** | Allowlist-only targets, kill switch, demo reset from fixtures |

## Install

### Prerequisites

- Node.js 20.11+ and npm 10+
- Docker and Docker Compose
- An OpenAI-compatible LLM key (simulation chat). TypeSafe and ElevenLabs keys are optional.

### 1. Clone and install

```bash
cd capco-threatdefend
cp .env.example .env
# Set OPENAI_API_KEY, OPENAI_BASE_URL, OPENAI_MODEL
# Set JWT_SECRET and REFRESH_TOKEN_SECRET (32+ characters each)

cd backend && npm install && cd ..
cd frontend && npm install && cd ..
```

### 2. Start everything

```bash
./start.sh
```

This starts PostgreSQL, runs migrations, seeds fixtures if the database is empty, then starts the API and UI.

- UI: http://localhost:5173
- API: http://localhost:3000
- Health: http://localhost:3000/health

```bash
./status.sh    # check processes
./stop.sh      # stop API, UI, and Postgres
```

Manual start (if you prefer two terminals):

```bash
docker compose up -d
cd backend && npx prisma migrate deploy && npm run db:seed && npm run dev
# other terminal
cd frontend && npm run dev
```

### Demo users

| Username | Password | Role |
|---|---|---|
| `analyst1` | `demo123` | Analyst |
| `ops_lead` | `demo123` | Ops lead |
| `demo_operator` | `demo123` | Demo operator |

Environment variables are documented in [`docs/ENV-CONFIGURATION.md`](docs/ENV-CONFIGURATION.md). Scripts are documented in [`docs/SCRIPTS-README.md`](docs/SCRIPTS-README.md).

## Architecture

```mermaid
flowchart LR
  subgraph Client
    UI[React + Vite UI]
  end

  subgraph API["Fastify API :3000"]
    CTRL[Controllers]
    SVC[Services]
    REPO[Repositories]
    MW[Allowlist + kill switch]
  end

  subgraph Data
    PG[(PostgreSQL)]
  end

  subgraph External
    LLM[OpenAI-compatible LLM]
    TS[TypeSafe AI]
    EL[ElevenLabs]
  end

  UI -->|REST| CTRL
  CTRL --> MW
  CTRL --> SVC
  SVC --> REPO
  REPO --> PG
  SVC --> LLM
  SVC --> TS
  SVC --> EL
```

**Stack**

| Layer | Choice |
|---|---|
| UI | React 18, Vite, Tailwind, TanStack Query |
| API | Fastify, TypeScript, Zod |
| Data | PostgreSQL 16, Prisma |
| Orchestration | XState mission machine |
| LLM | OpenAI SDK pointed at `OPENAI_BASE_URL` / `OPENAI_MODEL` from `.env` |
| Adjudication assist | TypeSafe AI (falls back to rules if the key is missing) |
| Voice | ElevenLabs STT/TTS (optional) |

The UI never talks to the LLM. All model calls go through the backend using the root `.env` values (`override: true`), so node/shell defaults cannot silently replace the configured provider.

## Dataflow

```mermaid
sequenceDiagram
  participant Analyst
  participant UI
  participant API
  participant LLM
  participant DB
  participant Bank as Simulated bank / STIX

  Analyst->>UI: Intake case (URL / SMS / screenshot)
  UI->>API: POST /api/cases
  API->>DB: Store case + provenance

  Analyst->>UI: Start mission or simulation
  UI->>API: POST /api/missions or /api/simulation/start
  API->>DB: Allowlist + kill-switch checks

  loop Bounded turns
    Analyst->>UI: Scammer message
    UI->>API: POST /api/simulation/respond
    API->>LLM: Victim persona completion
    LLM-->>API: Victim reply
    API->>DB: Message + extracted artefacts with source spans
    API-->>UI: Reply + live extractions
  end

  Analyst->>UI: Adjudicate artefact
  UI->>API: POST /api/artefacts/:id/adjudicate
  API->>DB: ACCEPT / EDIT / REJECT + reason

  Analyst->>UI: Export
  UI->>API: POST /api/export/stix
  API->>Bank: STIX 2.1 bundle / simulated freeze, warn, report
```

**Closed simulation loop.** Completing a simulation can mint a dashboard **Case** (`SourceType.SIMULATION`) with the captured artefacts, so the walkthrough is: play the scammer → extract infrastructure → review on the dashboard → export.

## Components

### Frontend (`frontend/src`)

| Path | Role |
|---|---|
| `pages/DashboardPage.tsx` | Intelligence overview and fixture-labelled charts |
| `pages/CasesPage.tsx` / `CaseDetailPage.tsx` | Case list, intake, provenance |
| `pages/MissionsPage.tsx` | Mission control |
| `pages/SimulationPage.tsx` | Persona → scenario → chat → debrief |
| `pages/AdjudicationPage.tsx` | Artefact queue and TypeSafe panel |
| `pages/ExportPage.tsx` | STIX export and simulated publish |
| `components/layout/AppLayout.tsx` | Demo banner, sidebar, chrome |
| `lib/api/` | REST client |

### Backend (`backend/src`)

| Path | Role |
|---|---|
| `controllers/` | HTTP adapters for cases, missions, artefacts, simulation, export, dashboard |
| `services/case` | Intake, duplicates, provenance |
| `services/mission` | XState machine, start/halt |
| `services/simulation` | Session, victim persona, extraction, case promotion |
| `services/extraction` | LLM extraction + source-span grounding |
| `services/adjudication` | Human decision + TypeSafe assist |
| `services/export` | STIX 2.1 generator, TAXII stub, bank-action records |
| `services/voice` | ElevenLabs STT/TTS |
| `lib/llm/llm-client.ts` | Single OpenAI-compatible client from `.env` |
| `middleware/` | Allowlist guard, kill switch, errors |
| `repositories/` | Prisma access |

### Data (`backend/prisma`)

Core models: `User`, `Case`, `Mission`, `Persona`, `AllowlistTarget`, `Artefact`, `Adjudication`, `SimulationSession` / `Message` / `Extraction`, `ExportRecord`, `BankActionRecord`, `AuditEvent`.

## Project layout

```
capco-threatdefend/
├── backend/                 Fastify API, Prisma, tests
├── frontend/                React SPA
├── docs/                    PRD, research, env, demo script
├── docker-compose.yml       PostgreSQL 16
├── start.sh / stop.sh       Local demo runners
└── .env.example             Root env template
```

## Further reading

- [Product requirements](docs/PRD-bank-impersonation-intel-demo.md)
- [Simulation addendum](docs/PRD-ADDENDUM-v0.3-Interactive-Simulation.md)
- [Research evidence pack](docs/RESEARCH-EVIDENCE-PACK.md)
- [Hong Kong legal / data background (superseded BRD)](docs/BRD-hk-scam-engagement-poc.md)
- [Environment configuration](docs/ENV-CONFIGURATION.md)
- [Service scripts](docs/SCRIPTS-README.md)
- [Demo script](docs/DEMO-SCRIPT.md)
- [Fixture data generator](docs/DATA-GENERATOR-GUIDE.md)

Internal Capco demonstration. Distribution limited pending FTO review.
