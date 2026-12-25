# Backend

API, dialog manager, dan klien Langflow untuk IT Career Compass (FastAPI, SQLAlchemy async). Alur LLM dijalankan oleh Langflow (lihat `../langflow/`).

Aturan pengembangan: [AGENTS.md](AGENTS.md) dan [docs/engineering/coding-standards.md](../docs/engineering/coding-standards.md). Kontrak API: [contracts/openapi.yaml](../contracts/openapi.yaml).

## Struktur

```text
app/
├── main.py            # factory aplikasi FastAPI
├── api/               # health di root, internal_tools, v1/router.py (agregator)
├── core/              # konfigurasi (Settings), logging
├── db/                # base model, sesi async, registry (auto-discovery)
├── auth/              # hash password, JWT, RBAC
├── ai/                # dialog/, langflow/, guardrails/, schemas/, models.py, service.py
└── modules/           # accounts, analytics, catalog, conversations, profile, roadmaps
migrations/            # Alembic
scripts/               # seed dan skrip bantu
tests/                 # pytest (tests/ai: dialog, circuit breaker, klien Langflow, evaluasi)
```

## Menjalankan Tanpa Docker

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -e ".[dev]"
cp ../.env.example ../.env        # lalu isi nilainya
uvicorn app.main:app --reload --port 8080
```

Dokumentasi interaktif: <http://localhost:8080/docs>.

## Perintah

| Perintah | Fungsi |
|---|---|
| `pytest -q` | Menjalankan test |
| `ruff check . && ruff format --check .` | Lint dan cek format |
| `mypy app` | Cek tipe |
| `alembic revision --autogenerate -m "pesan"` | Membuat migrasi |
| `alembic upgrade head` | Menerapkan migrasi |
| `python -m scripts.seed` | Memuat data katalog |
