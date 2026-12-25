English | [Bahasa Indonesia](docs/README.id.md)

# IT Career Compass

> AI-powered career-mapping platform for IT students, built by **LearnFl0w**.

| | |
|---|---|
| **Version** | v1.0 |
| **Stack** | Next.js · FastAPI · Langflow · PostgreSQL + pgvector · GCP |
| **Docs** | [PRD](docs/product/PRD.md) · [Architecture](docs/architecture/overview.md) · [Specs](docs/specs/README.md) · [OpenAPI](contracts/openapi.yaml) |

## Overview

IT students often struggle to connect coursework with industry career paths before internships and graduation. **IT Career Compass** guides students through an interactive AI consultation and generates a visual node-edge career roadmap linking:

- structured learning stages,
- campus courses (matched with status and grades from their transcript),
- curated learning materials, and
- certifications (free and paid).

Every recommendation is grounded in a **curated catalog** (RAG + Pydantic/catalog guardrails), with template fallback if validation fails—never invented entities or hallucinated URLs.

## Features (v1.0)

- **Authentication & RBAC:** Email/password registration and login with Argon2id hashing, short-lived JWT access tokens, and refresh tokens.
- **Student Profile & Transcript:** Academic profile management with manual course entry, CSV import, and PDF transcript upload.
- **Hybrid AI Consultation:** Deterministic dialog manager + slot-filling paired with streaming Langflow flows (SSE).
- **Interactive Roadmap Viewer:** Node-edge career graph powered by React Flow (`@xyflow/react`), backed by catalog-verified guardrails and career-path templates.
- **Progress, History & Feedback:** Node completion tracking, saved consultation/roadmap history, user ratings, and broken-link reporting.
- **Curated Catalog Browser:** Searchable campus courses, learning materials, and certifications.
- **Admin Dashboard:** Catalog management, k-anonymous trend analytics, and operational metrics.

## Architecture

```mermaid
flowchart LR
    U[Browser] --> FE[Frontend<br/>Next.js]
    U --> BE[Backend<br/>FastAPI + dialog manager]
    BE --> DB[(PostgreSQL<br/>+ pgvector)]
    BE --> LF[Langflow<br/>AI flows, private]
    LF --> R[9router via Tailscale]
    LF -.fallback.-> V[Vertex AI]
```

Details: [docs/architecture/overview.md](docs/architecture/overview.md).

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js (App Router), TypeScript strict, React Flow (`@xyflow/react`) |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2 (async, psycopg 3), Alembic, Pydantic v2 |
| AI Layer | Langflow (`router` + `vertex` flow variants) invoked by FastAPI with circuit breaker & guardrails |
| Data | PostgreSQL 16 + pgvector |
| Cloud & IaC | GCP Cloud Run, Cloud SQL, Vertex AI, Secret Manager, Artifact Registry, Terraform |
| CI/CD | GitHub Actions + Workload Identity Federation ([ci.yml](.github/workflows/ci.yml)) |

## Quickstart (Try It Locally)

**Prerequisites:** Docker 24+ (Compose v2) and GNU Make. *(Python 3.12 and Node.js 22 are only needed if running services outside Docker.)*

### 1. Clone and configure environment

```bash
git clone https://github.com/fleurdes0ir/learnfl0w.git
cd learnfl0w
cp .env.example .env
```

Review and update the key variables in `.env`:

| Variable | Description |
|---|---|
| `JWT_SECRET` | Random string (at least 32 bytes) for JWT signing |
| `ADMIN_EMAILS` | Comma-separated emails automatically granted the `admin` role on registration |
| `LANGFLOW_SUPERUSER_PASSWORD` | Password for local Langflow UI login |
| `LANGFLOW_SECRET_KEY` | Fixed random secret for Langflow variable encryption |
| `INTERNAL_TOOL_TOKEN` | Shared token between Langflow and FastAPI `/internal/tools/*` |
| `LLM_PROVIDER` | Primary flow variant: `router` (OpenAI-compatible `ROUTER_BASE_URL` + `ROUTER_API_KEY`) or `vertex` (`VERTEX_PROJECT` + `VERTEX_LOCATION`) |

### 2. Start services, run migrations, and seed the catalog

```bash
make up
make migrate
make seed
```

### 3. Connect Langflow API key

1. Open Langflow at <http://localhost:7860> and sign in with `LANGFLOW_SUPERUSER` / `LANGFLOW_SUPERUSER_PASSWORD`.
2. Go to **Settings > API keys**, create a new key, and set `LANGFLOW_API_KEY` in `.env`.
3. Recreate the backend container so it picks up the key:

```bash
docker compose up -d backend
```

### 4. Verify and explore

```bash
make smoke
```

- **Frontend:** <http://localhost:3000> — register a student account, or register with an email in `ADMIN_EMAILS` to access `/admin`.
- **Backend API (Swagger):** <http://localhost:8080/docs>
- **Langflow UI:** <http://localhost:7860>

## Common Commands

| Command | Purpose |
|---|---|
| `make up` / `make down` | Start / stop the local Docker Compose stack |
| `make logs` | Tail service logs |
| `make migrate` | Apply Alembic database migrations |
| `make seed` | Load curated catalog data from `data/seed/` |
| `make check` | Quality gate: lint + typecheck + test + `flows-check` |
| `make test` | Run backend (`pytest`) and frontend (`vitest`) tests |
| `make lint` / `make format` | Check / format code (`ruff`, `eslint`, `prettier`) |
| `make flows-check` | Validate exported Langflow flow JSONs and variants |
| `make staging-up` | Run production-like local staging (from `dev`) |
| `make smoke` | Run health smoke tests across services |

## Repository Structure

```text
.
├── AGENTS.md           # guidelines for AI coding agents
├── backend/            # FastAPI app, dialog manager, Langflow client, guardrails
├── langflow/           # custom Langflow image, exported flows, validation scripts
├── frontend/           # Next.js web app & React Flow roadmap viewer
├── data/seed/          # curated catalog seed files (courses, materials, certs)
├── docs/               # PRD, specs, ADRs, OpenAPI contracts, architecture, runbook
├── infra/              # GCP Terraform IaC and Cloud Run templates
├── scripts/            # smoke test and helper scripts
└── .github/            # unified CI/CD workflow and issue/PR templates
```

## Documentation & Policies

- **Full documentation index:** [docs/README.md](docs/README.md)
- **Contributing guide:** [.github/CONTRIBUTING.md](.github/CONTRIBUTING.md)
- **Changelog:** [CHANGELOG.md](CHANGELOG.md)
- **Security policy:** [.github/SECURITY.md](.github/SECURITY.md)

## Team

| Role | Name |
|---|---|
| Backend, AI & Deployment | Anaya |
| Frontend | Bastian |

## License

[MIT](LICENSE)
