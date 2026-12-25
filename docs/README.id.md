[English](../README.md) | Bahasa Indonesia

# IT Career Compass

> Platform pemetaan karir berbasis Agentic AI untuk mahasiswa Teknologi Informasi, dikembangkan oleh tim **LearnFl0w**.

| | |
|---|---|
| **Versi** | v1.0 |
| **Stack** | Next.js · FastAPI · Langflow · PostgreSQL + pgvector · GCP |
| **Dokumen utama** | [PRD](product/PRD.md) · [Arsitektur](architecture/overview.md) · [Spec](specs/README.md) · [OpenAPI](../contracts/openapi.yaml) |

## Ringkasan

Mahasiswa TI sering kesulitan menghubungkan mata kuliah yang diambil dengan arah karir sebelum magang maupun lulus. **IT Career Compass** memandu mahasiswa lewat **konsultasi AI interaktif**, lalu menghasilkan **roadmap karir visual** (node-edge) yang menghubungkan:

- tahapan belajar terstruktur,
- mata kuliah di kampus (lengkap dengan status dan nilai dari transkrip),
- materi belajar terkurasi, dan
- sertifikasi (gratis maupun berbayar).

Seluruh rekomendasi bersumber dari **katalog terkurasi** (RAG + guardrails Pydantic/katalog), dengan roadmap templat sebagai cadangan—bukan entitas atau tautan karangan model.

## Fitur (v1.0)

- **Autentikasi & RBAC:** Registrasi dan login email + password (Argon2id), JWT access token berumur pendek, dan refresh token.
- **Profil & Transkrip Mahasiswa:** Pengelolaan profil akademik dengan input manual, impor CSV, serta unggah transkrip PDF.
- **Konsultasi AI Hybrid:** Dialog manager deterministik + slot-filling yang terhubung dengan flow Langflow streaming (SSE).
- **Roadmap Viewer Interaktif:** Graf karir node-edge berbasis React Flow (`@xyflow/react`) dengan validasi guardrails katalog dan fallback templat.
- **Progres, Riwayat & Umpan Balik:** Pelacakan progres node, riwayat konsultasi/roadmap, rating pengguna, dan pelaporan tautan rusak.
- **Katalog Terkurasi:** Pencarian mata kuliah kampus, materi belajar, dan sertifikasi.
- **Dashboard Admin:** Pengelolaan katalog, analitik tren k-anonymous, dan metrik operasional.

## Arsitektur Singkat

```mermaid
flowchart LR
    U[Browser] --> FE[Frontend<br/>Next.js]
    U --> BE[Backend<br/>FastAPI + dialog manager]
    BE --> DB[(PostgreSQL<br/>+ pgvector)]
    BE --> LF[Langflow<br/>flow AI, privat]
    LF --> R[9router via Tailscale]
    LF -.fallback.-> V[Vertex AI]
```

Detail: [docs/architecture/overview.md](architecture/overview.md).

## Tech Stack

| Lapisan | Teknologi |
|---|---|
| Frontend | Next.js (App Router), TypeScript strict, React Flow (`@xyflow/react`) |
| Backend | Python 3.12, FastAPI, SQLAlchemy 2 (async, psycopg 3), Alembic, Pydantic v2 |
| AI | Langflow (varian flow `router` + `vertex`) dipanggil FastAPI dengan circuit breaker & guardrails |
| Data | PostgreSQL 16 + pgvector |
| Cloud & IaC | GCP Cloud Run, Cloud SQL, Vertex AI, Secret Manager, Artifact Registry, Terraform |
| CI/CD | GitHub Actions + Workload Identity Federation ([ci.yml](../.github/workflows/ci.yml)) |

## Cara Mencoba (Lokal)

**Prasyarat:** Docker 24+ (Compose v2) dan GNU Make. *(Python 3.12 dan Node.js 22 hanya diperlukan bila menjalankan layanan tanpa Docker.)*

### 1. Clone dan siapkan konfigurasi

```bash
git clone https://github.com/fleurdes0ir/learnfl0w.git
cd learnfl0w
cp .env.example .env
```

Tinjau dan sesuaikan variabel utama di `.env`:

| Variabel | Keterangan |
|---|---|
| `JWT_SECRET` | String acak minimal 32 byte untuk penandatanganan JWT |
| `ADMIN_EMAILS` | Daftar email (dipisah koma) yang otomatis mendapat peran `admin` saat daftar |
| `LANGFLOW_SUPERUSER_PASSWORD` | Password login ke UI Langflow lokal |
| `LANGFLOW_SECRET_KEY` | String acak tetap untuk enkripsi variabel Langflow |
| `INTERNAL_TOOL_TOKEN` | Token bersama antara Langflow dan endpoint `/internal/tools/*` FastAPI |
| `LLM_PROVIDER` | Varian flow utama: `router` (`ROUTER_BASE_URL` + `ROUTER_API_KEY` kompatibel OpenAI) atau `vertex` (`VERTEX_PROJECT` + `VERTEX_LOCATION`) |

### 2. Jalankan layanan, migrasi, dan seed katalog

```bash
make up
make migrate
make seed
```

### 3. Hubungkan API key Langflow

1. Buka Langflow di <http://localhost:7860> dan login dengan `LANGFLOW_SUPERUSER` / `LANGFLOW_SUPERUSER_PASSWORD`.
2. Masuk ke **Settings > API keys**, buat API key baru, lalu isi `LANGFLOW_API_KEY` di `.env`.
3. Mulai ulang container backend agar membaca API key baru:

```bash
docker compose up -d backend
```

### 4. Verifikasi dan buka aplikasi

```bash
make smoke
```

- **Frontend:** <http://localhost:3000> — daftar sebagai mahasiswa, atau daftar dengan email di `ADMIN_EMAILS` untuk membuka `/admin`.
- **Dokumentasi API (Swagger):** <http://localhost:8080/docs>
- **Langflow UI:** <http://localhost:7860>

## Perintah Umum

| Perintah | Fungsi |
|---|---|
| `make up` / `make down` | Menyalakan / mematikan stack Docker Compose lokal |
| `make logs` | Melihat log layanan |
| `make migrate` | Menerapkan migrasi database Alembic |
| `make seed` | Memuat data katalog terkurasi dari `data/seed/` |
| `make check` | Gerbang kualitas: lint + typecheck + test + `flows-check` |
| `make test` | Menjalankan seluruh test backend (`pytest`) dan frontend (`vitest`) |
| `make lint` / `make format` | Cek / rapikan kode (`ruff`, `eslint`, `prettier`) |
| `make flows-check` | Validasi JSON flow Langflow yang diekspor dan variannya |
| `make staging-up` | Menjalankan staging lokal yang meniru cloud (dari cabang `dev`) |
| `make smoke` | Pemeriksaan kesehatan seluruh layanan |

## Struktur Repositori

```text
.
├── AGENTS.md           # aturan untuk AI coding agent
├── backend/            # API FastAPI, dialog manager, klien Langflow, guardrails
├── langflow/           # image Langflow kustom, flow terekspor, skrip validasi
├── frontend/           # Web app Next.js & roadmap viewer React Flow
├── data/seed/          # data awal katalog (matkul, materi, sertifikasi)
├── docs/               # PRD, spec, ADR, kontrak OpenAPI, arsitektur, runbook
├── infra/              # Terraform IaC GCP dan template Cloud Run
├── scripts/            # skrip smoke test dan bantu
└── .github/            # workflow CI/CD terpadu dan template issue/PR
```

## Dokumentasi & Kebijakan

- **Indeks dokumentasi lengkap:** [docs/README.md](README.md)
- **Panduan kontribusi:** [.github/CONTRIBUTING.md](../.github/CONTRIBUTING.md)
- **Catatan perubahan:** [CHANGELOG.md](../CHANGELOG.md)
- **Kebijakan keamanan:** [.github/SECURITY.md](../.github/SECURITY.md)

## Tim

| Peran | Nama |
|---|---|
| Backend, AI & Deployment | Anaya |
| Frontend | Bastian |

## Lisensi

[MIT](../LICENSE)
