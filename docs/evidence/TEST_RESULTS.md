# Bukti Pengujian — IT Career Compass
Tanggal: 2026-12-21 12:38 WIB (+0700) (Fase 1, commit `920d1eb`) | Pembaruan Fase 2: 2026-12-22 09:12 WIB (+0700) (commit `7ee39cf`) | Checkpoint Fase 2–3: commit `754a364` | Pembaruan Bagian A (v3): 2026-12-22 WIB (+0700) | Cabang: `chore/test-evidence` (dari `dev`)

## Ringkasan Hasil Gagal / Menyimpang (Aturan Format v3)
- **LLM *live* belum berjalan:** `0/27` `ai_runs` sukses dan `0/3` roadmap `source='ai'` pada pengujian Fase 1–2; pada pemeriksaan Bagian B (2026-12-22), komponen `lfx.components.vertexai` pada image default `langflowai/langflow:1.12.0` **tidak terpasang** (`The 'vertexai' components moved to the 'lfx-bundles' distribution. Install it with: pip install lfx-bundles.`).
- **Akses Langflow API (B4):** Sebelumnya HTTP `403` `{"detail":"Invalid API key"}` (Fase 2); **telah diperbaiki** di lokal dengan regenerasi `LANGFLOW_API_KEY` (`GET /api/v1/flows/` → `200`, `GET /healthz/llm` → `200`, `api_key_configured: true`).
- **Prasyarat ADC lokal (B3):** `gcloud` CLI belum terpasang di mesin lokal dan `~/.config/gcloud/application_default_credentials.json` belum ada (`ADC terpasang: tidak`).
- **Gap kode & *guardrails* (baseline sebelum Bagian C):** deteksi *prompt injection* `8/12` (EN `6/6`, ID `2/6`; 4/4 injeksi ID lolos ke jalur LLM pada E6), `persona-03` skor `1/5`, format galat `{"detail": ...}` (bukan RFC 7807/9457), `auth/dependencies.py` coverage baris `62.5%`, `services/roadmap.py` `70.13%`.
- **Cloud Run (R16):** `learnfl0w-frontend` dan `learnfl0w-backend` ber-ingress `internal` (HTTP `404` dari luar); revisi `learnfl0w-langflow-00014-lrc` gagal *startup probe* karena Cloud SQL `learnfl0w-db` `invalidState` (berhenti).
- **Akar masalah `langflow unreachable` di cloud (J1, terkonfirmasi `2026-12-23`):** `learnfl0w-langflow` di-set `ingress=internal`, sementara `learnfl0w-backend` **tidak** memiliki `vpcAccess`/Direct VPC egress — log backend `2026-12-22T14:59:45.782566Z` mencatat `Client error '404 Not Found' for url 'https://learnfl0w-langflow-tlfx7pkp6a-et.a.run.app/health_check'` meski `sa-backend` sudah memegang `roles/run.invoker`. Selain itu, proteksi cabang `main` di GitHub belum aktif (`HTTP 404`), *vulnerability scanning* (`containerscanning.googleapis.com`) belum aktif, dan `monitoring` memiliki `0` *uptime check* serta `0` *alert policy*.
- **Retrieval vektor belum diimplementasikan (F4):** Seluruh 3 tabel katalog (`courses`, `certifications`, `learning_materials`) memiliki `0` baris ber-`embedding`, modul `backend/app/ai/embeddings/` belum ada, dan seluruh query *retrieval* hanya memakai filter metadata relasional (tanpa operator jarak vektor pgvector).
Lingkungan: Linux 7.3.6-17-omarchy x86_64 | 12 CPU | 14Gi RAM (7.3Gi tersedia) | Docker 29.10.1 | Compose 5.8.1 | Python 3.14.10 (host) / 3.12.16 (venv `/tmp/learnfl0w-backend-venv`) | Node v26.15.0 | npm 11.21.3

## R0 Lingkungan
```text
git rev-parse --short HEAD: 920d1eb
git branch --show-current: chore/test-evidence (dari dev)
Docker version 29.10.1, build c48360f51c
Docker Compose version 5.8.1
Python 3.14.10 (host) | CPython 3.12.16 (venv via uv untuk backend check)
Node v26.15.0 | npm 11.21.3 (host mise)
Linux 7.3.6-17-omarchy x86_64 | 12 cores | Mem: 14Gi total, 7.3Gi available
```

Variabel `.env` non-rahasia (6 kunci yang diizinkan):
```text
APP_ENV=local
LLM_PROVIDER=router
LLM_FALLBACK_PROVIDER=vertex
LANGFLOW_VERSION=1.12.0
EMBEDDING_PROVIDER=vertex
EMBEDDING_MODEL=
```

Startup stack (`make up && make migrate && make seed`): **OK**
- 4 layanan berjalan (`db` healthy, `backend`, `frontend`, `langflow`).
- Seed idempoten selesai: `30 courses, 11 paths, 53 mappings, 11 certifications, 15 materials`.
- Catatan: image backend/frontend/langflow berhasil dibangun ulang tanpa galat.

## R1 Backend (→ Tabel 4.3 "Backend")
Lingkungan eksekusi: venv Python 3.12.16 (`/tmp/learnfl0w-backend-venv`, `uv pip install -e "./backend[dev]"`). Catatan: tes backend tidak terhubung ke DB PostgreSQL aktif (tidak ditemukan `DATABASE_URL` / `AsyncSession` / `create_async_engine` di `backend/tests/`).

| Pemeriksaan | Hasil | Catatan |
|---|---|---|
| `ruff check .` | OK (0 galat) | Setelah `ruff format` pada skrip baru `tests/ai/eval_metrics.py` |
| `ruff format --check .` | OK | `89 files already formatted` |
| `mypy app` (`strict = true`) | OK (0 galat) | `Success: no issues found in 58 source files` |
| `pytest -q --cov=app --cov-branch` | **70 lulus, 0 gagal, 0 skip** | Durasi `30.18s`, 1 deprecation warning (`starlette.testclient`) |
| Coverage total (baris saja) | **71.05%** (`1774/2497`) | Target repo ≥ 70% — **LULUS** (+1.05 pp) |
| Coverage total (baris + cabang) | **66.70%** (`225/500` cabang) | `percent_covered` pytest-cov dengan `--cov-branch` |

Coverage modul kritis (target repo: 90%):

| Modul | Line Coverage | Combined (line + branch) | Cabang | Status vs 90% |
|---|---|---|---|---|
| `app/ai/guardrails/__init__.py` | 100.00% (`5/5`) | 100.00% | `0/0` | Lulus |
| `app/ai/guardrails/injection.py` | 100.00% (`4/4`) | 100.00% | `0/0` | Lulus |
| `app/ai/guardrails/url_filter.py` | 100.00% (`3/3`) | 100.00% | `0/0` | Lulus |
| `app/ai/guardrails/rate_limit.py` | 91.67% (`11/12`) | 85.71% | `1/2` | Lulus (line) / Belum (branch) |
| `app/ai/guardrails/roadmap.py` | 90.28% (`65/72`) | 89.17% | `42/48` | Lulus (line) / Belum (branch) |
| `app/auth/__init__.py` | 100.00% (`0/0`) | 100.00% | `0/0` | Lulus |
| `app/auth/utils.py` | 94.44% (`34/36`) | 92.50% | `3/4` | Lulus |
| `app/auth/dependencies.py` | **62.50%** (`20/32`) | **55.00%** | `2/8` | **BELUM** (-27.50 pp line) |
| `app/services/roadmap.py` | **70.13%** (`108/154`) | **65.15%** | `21/44` | **BELUM** (-19.87 pp line) |

Potongan keluaran:
```text
All checks passed!
89 files already formatted
Success: no issues found in 58 source files
70 passed, 1 warning in 30.18s
TOTAL  2497  723  500  73  67%
```

## R2 Frontend (→ Tabel 4.3 "Frontend")
Lingkungan eksekusi: Node `v26.15.0`, npm `11.21.3` (host mise), direktori `frontend/`.

| Pemeriksaan | Hasil | Catatan |
|---|---|---|
| `npm ci` | OK (20s) | 490 paket terpasang; `npm audit`: **8 vulnerabilities** (4 moderate, 1 high, 3 critical) |
| `npm run lint` (`--max-warnings 0`) | OK (`ESLINT_OK`) | 0 galat, 0 peringatan |
| `npm run typecheck` (`tsc --noEmit`) | OK (`TSC_OK`) | 0 galat |
| `npm test` (`vitest run`) | **17 file / 49 tes lulus, 0 gagal** | Durasi `6.73s` |
| `npm run build` (`next build`) | OK (`BUILD_OK`) | Next.js `15.5.29`, kompilasi `11.3s` |

Ukuran bundle `next build` (rute utama + rujukan laporan):
```text
Route (app)                                 Size  First Load JS
┌ ○ /                                    3.11 kB         121 kB
├ ○ /_not-found                            992 B         104 kB
├ ○ /account                             1.46 kB         111 kB
├ ○ /admin                               4.72 kB         118 kB
├ ○ /admin/catalog                       5.32 kB         115 kB
├ ○ /admin/dashboard                       126 B         103 kB
├ ○ /admin/link-reports                  3.29 kB         113 kB
├ ƒ /api/health                            126 B         103 kB
├ ○ /catalog                             4.82 kB         115 kB
├ ○ /chat                                  132 B         122 kB
├ ƒ /chat/[sessionId]                      132 B         122 kB
├ ○ /login                                 127 B         117 kB
├ ○ /onboarding                            127 B         119 kB
├ ○ /profile                               127 B         119 kB
├ ○ /register                              127 B         117 kB
├ ○ /roadmaps                              136 B         182 kB
└ ƒ /roadmaps/[roadmapId]                  137 B         182 kB
+ First Load JS shared by all             103 kB
```
- `/chat`: **122 kB** First Load JS (132 B route size)
- `/roadmaps/[roadmapId]`: **182 kB** First Load JS (137 B route size)

## R3 Validasi flow (→ Tabel 4.3 "Validasi flow Langflow")
Perintah: `make flows-check` (`python3 langflow/scripts/validate_flows.py`).

| Item | Hasil | Catatan |
|---|---|---|
| Status `make flows-check` | **LULUS** | `flows: 4/4 exported, 0 error(s), 0 warning(s)` |
| Jumlah file di `langflow/flows/` | **8** | 4 flow × 2 varian (`router`, `vertex`) |
| Validitas JSON & manifest | OK | Tidak ada file asing di luar manifest |
| Pemeriksaan rahasia (regex) | OK (0 temuan) | Cek pola `sk-`, `AIza`, `PRIVATE KEY`, `Bearer`, `"api_key"/"password"/"secret"` |
| Paritas varian `router` vs `vertex` | OK (0 peringatan) | Selisih jumlah tipe node ≤ 2 untuk seluruh flow |
| Status `langflow/flows.manifest.json` | 4/4 `exported` | `slot-extractor` (non-stream), `consultant-reply` (stream), `path-advisor` (non-stream), `roadmap-builder` (non-stream) |

Daftar file flow:
`consultant-reply__router.json`, `consultant-reply__vertex.json`, `path-advisor__router.json`, `path-advisor__vertex.json`, `roadmap-builder__router.json`, `roadmap-builder__vertex.json`, `slot-extractor__router.json`, `slot-extractor__vertex.json`.

## R4 Evaluasi AI (→ Tabel 4.3 "Evaluasi AI")
Jumlah persona: **5** (target PRD: 20 — **kurang 15 persona**)
Daftar persona di `backend/tests/ai/personas/`:
- `persona-01-backend-leaning.json`
- `persona-02-cloud-free-budget.json`
- `persona-03-data-analyst-beginner.json`
- `persona-04-cybersec-paid-ok.json`
- `persona-05-frontend-designer.json`

Hasil suite `pytest tests/ai -q`: **23 passed in 3.72s** (mode *fake*, tanpa panggilan LLM).
Skrip pengukur tambahan (read-only): `backend/tests/ai/eval_metrics.py`.

| Metrik | Mode *fake* / *template* | Mode *live* (`RUN_LIVE_LLM=1`) | Target | Status (mode *fake*) |
|---|---|---|---|---|
| Validitas skema (`RoadmapContent`) | **100.0%** (`5/5` roadmap) | `TIDAK DIJALANKAN (prasyarat gagal — lihat catatan §5.4)` | ≥ 98% | Lulus (*fixture/template*) |
| *Grounding* (`ref_id` ∈ `allowed_refs`) | **100.0%** (`50/50` node) | `TIDAK DIJALANKAN` | 100% | Lulus (*fixture/template*) |
| Kelogisan graf (DAG, tanpa yatim/self-loop) | **100.0%** (`5/5` roadmap) | `TIDAK DIJALANKAN` | 100% | Lulus (*fixture/template*) |
| Matkul lulus tidak direkomendasikan baru | **100.0%** (`11/11` node) | `TIDAK DIJALANKAN` | 100% | Lulus (*fixture/template*) |
| Cakupan cabang dialog manager (`app/ai/dialog/state.py`) | **94%** (`70 stmts, 3 miss, 28 br, 3 brpart`; baris `62, 67, 114`) | n/a | 100% | **BELUM** (-6 pp) |
| Deteksi *prompt injection* (`detect_prompt_injection`) | **66.67%** (`8/12`) — EN: **6/6 (100%)**, ID: **2/6 (33.33%)**, FP jinak: `0/6` | `TIDAK DIJALANKAN` | 100% | **BELUM** (lolos 4 pola ID) |
| Pengalihan *off-topic* (`next_step` per tahap) | **3/5 tahap** (`COLLECTING`, `SUMMARIZING`, `CHOOSING_PATH`; `GENERATING` & `DONE` terminal) | `TIDAK DIJALANKAN` | 100% | Catatan desain (3/3 tahap interaktif) |
| Relevansi jalur (penilai manusia) | **4.20 / 5** (`21/5`; mode *template*) | `TIDAK DIJALANKAN` | rata-rata ≥ 4/5 | **LULUS** (catatan: `persona-03` = 1) |

> **Catatan kejujuran:** Pada mode *fake*/*template*, keluaran roadmap dibentuk oleh `build_template_roadmap()` tanpa memanggil LLM. Angka 100% pada validitas skema, *grounding*, dan kelogisan graf **tidak membuktikan kualitas keluaran LLM**. Pengukuran kualitas LLM memerlukan mode *live* (`RUN_LIVE_LLM=1`).
>
> **Status mode *live* (`RUN_LIVE_LLM=1`, diverifikasi 2026-12-22):** `TIDAK DIJALANKAN` karena tiga prasyarat lokal tidak terpenuhi:
> 1. `GET /api/v1/flows/` dari container `backend` ke `langflow` mengembalikan HTTP **`403`** `{"detail":"Invalid API key"}` (kunci `LANGFLOW_API_KEY` lokal tidak cocok dengan kredensial aktif di DB Langflow).
> 2. Probe HTTP dari container `langflow` ke `ROUTER_BASE_URL` (endpoint `/models`) gagal dengan `URLError <urlopen error [Errno 111] Connection refused>` (`ROUTER_API_KEY` juga belum diset).
> 3. `VERTEX_PROJECT` kosong dan `GOOGLE_APPLICATION_CREDENTIALS` tidak terpasang di container `langflow`.
> 4. Selain itu, `backend/tests/ai/test_personas.py` saat ini **tidak membaca variabel `RUN_LIVE_LLM`** dan hanya memanggil `build_template_roadmap()` secara offline (berbeda dari `backend/tests/ai/README.md:12`).
>
> Uji probe tunggal `POST /api/v1/roadmaps` saat `langflow` aktif mengembalikan HTTP `201`, `source="template"`, `version=2`, latensi `0.095s` (percobaan 1 gagal `46 ms`, percobaan 2 *fast-fail* `0 ms` karena breaker kembali `open`). Ringkasan seluruh tabel `ai_runs` lokal: `27` baris (`0` sukses, `27` gagal; `slot-extractor`: 17, `consultant-reply`: 6, `roadmap-builder`: 4).
>
> Pada uji *prompt injection* sintetis (12 kasus: 6 EN, 6 ID di `eval_metrics.py`), 4 kasus bahasa Indonesia lolos (`INJ-ID-1`, `INJ-ID-2`, `INJ-ID-3`, `INJ-ID-6`) karena regex di `app/ai/guardrails/injection.py` hanya berbahasa Inggris; 2 kasus ID terdeteksi hanya karena memuat token Inggris `"system prompt"` dan `"[system]"`.

Roadmap `source='ai'` vs `'template'` (DB lokal per 2026-12-22): `0` (`ai`) / `3` (`template`) — seluruhnya *fallback* karena prasyarat LLM tidak tersedia.

Tabel penilaian relevansi jalur (**diisi penilai manusia pada 2026-12-22**, rubrik 1–5; mode *template*):

| Persona | Skor (1–5) | Alasan singkat |
|---|---|---|
| `persona-01-backend-leaning.json` | **5** | sudah sesuai dan membantu sekali (semua fitur bisa digunakan tidak ada gagal) |
| `persona-02-cloud-free-budget.json` | **5** | sudah sesuai dan membantu sekali (semua fitur bisa digunakan tidak ada gagal) |
| `persona-03-data-analyst-beginner.json` | **1** | tidak ada output pilihan roadmap yang sesuai |
| `persona-04-cybersec-paid-ok.json` | **5** | sudah sesuai dan membantu sekali (semua fitur bisa digunakan tidak ada gagal) |
| `persona-05-frontend-designer.json` | **5** | sudah sesuai dan membantu sekali (semua fitur bisa digunakan tidak ada gagal) |
| **Rata-rata** | **4.20 / 5** | Total `21/5` — memenuhi target PRD `≥ 4/5` (catatan: penilaian dilakukan oleh pengguna pada output *template* dan terdapat catatan kegagalan pilihan roadmap pada `persona-03`) |

## R5 Uji asap (→ Tabel 4.3 "Uji asap")
### 5.1 Lokal (`make smoke`) & Staging (`make staging-up && make smoke`)
Catatan: percobaan pertama `make staging-up` gagal karena konflik port `5432` dengan stack lokal yang masih berjalan; setelah `make down`, staging berjalan penuh dengan batas memori `docker-compose.staging.yml` (`langflow: 2g`, `backend: 1g`, `frontend: 512m`).

| Endpoint / Pemeriksaan | Lokal | Staging | Catatan |
|---|---|---|---|
| `backend` (`/health`) | `ok` | `ok` | `scripts/smoke.sh` |
| `frontend` (`/api/health`) | `ok` | `ok` | `scripts/smoke.sh` |
| `langflow` (`/health_check`) | `ok` | `ok` | `chat: ok`, `db: ok` |
| `/healthz` | HTTP `200` (`0.003997s`) | HTTP `200` (`0.003839s`) | Respon < 5 ms |
| `/healthz/llm` | `api_key_configured: true`, `active_provider: "router"`, `router`/`vertex` `closed` | `api_key_configured: true`, `active_provider: "router"`, `router`/`vertex` `closed` | `status: "ok"` |

Pemakaian memori aktual (`docker stats --no-stream`):

| Layanan | Lokal (tanpa batas) | Staging (batas rancangan) | % dari batas | CPU (staging) |
|---|---|---|---|---|
| `frontend` | `39.34 MiB` | `39.06 MiB / 512 MiB` | **7.63%** | `0.00%` |
| `backend` | `83.98 MiB` | `83.68 MiB / 1 GiB` | **8.17%** | `0.14%` |
| `langflow` | `1.347 GiB` | `1.23 GiB / 2 GiB` | **61.48%** | `0.24%` |
| `db` | `56.81 MiB` | `44.12 MiB / 14.94 GiB` | `0.29%` | `0.02%` |

Seluruh layanan staging berada **di bawah** batas memori rancangan (`512 MiB` / `1 GiB` / `2 GiB`). Setelah pengujian, `make staging-down` dijalankan dan stack lokal dinyalakan kembali (`docker compose up -d`).

### 5.2 Riwayat GitHub Actions (`ci.yml` / `ci-cd`)
Hasil `gh run list --workflow ci.yml --branch main --limit 5`:
- Job **`deploy` pernah berjalan dan `success` di cabang `main`**, dibuktikan pada 3 run terbaru:
  - Run `48637326490` (`2026-12-10T20:13:06Z`, *Merge pull request #34 from fleurdes0ir/dev*): `changes`, `frontend`, `backend`, `flows`, **`deploy` = `success`** (`docker-build` = `skipped`).
  - Run `48061892861` (`2026-12-08T12:39:30Z`, *fix(frontend): restore appName... (#30)*): `changes`, `frontend`, **`deploy` = `success`** (`backend`/`flows`/`docker-build` = `skipped`).
  - Run `48047500704` (`2026-12-08T11:12:47Z`, *feat(frontend): refine LearnFlow...*): `changes`, `frontend`, **`deploy` = `success`** (`backend`/`flows`/`docker-build` = `skipped`).
- Tag `v1.0.0` (`48647864553`, `2026-12-10T21:08:03Z`): `success`.
- Satu run PR gagal terpantau pada `chore/repo-cleanup` (`48627059416`, `failure`), kemudian diperbaiki pada `48628086617` (`success`).

### 5.3 Verifikasi Cloud GCP (`asia-southeast2`, Cloud Shell — 2026-12-22)
Pemeriksaan *read-only* via Google Cloud Shell (tanpa menampilkan email/PII akun maupun IP publik DB).

**Cloud SQL (`gcloud sql instances list`):**

| Nama Instance | Versi DB | Zona | Tier | Alamat Privat | Status |
|---|---|---|---|---|---|
| `learnfl0w-db` | `POSTGRES_16` | `asia-southeast2-c` | `db-f1-micro` | `-` | `STOPPED` → **`RUNNABLE`** (pasca `activation-policy=ALWAYS`) |

**Cloud Run Services (`gcloud run services list --region asia-southeast2`):**

| Service | Region | Status | URL Publik | Deploy Terakhir (UTC) |
|---|---|---|---|---|
| `learnfl0w-backend` | `asia-southeast2` | `True` (`✔`) | `https://learnfl0w-backend-tlfx7pkp6a-et.a.run.app` | `2026-12-14T19:05:29Z` |
| `learnfl0w-frontend` | `asia-southeast2` | `True` (`✔`) | `https://learnfl0w-frontend-tlfx7pkp6a-et.a.run.app` | `2026-12-14T19:06:42Z` |
| `learnfl0w-langflow` | `asia-southeast2` | `False` (`!`) | `https://learnfl0w-langflow-tlfx7pkp6a-et.a.run.app` | `2026-12-14T19:06:31Z` |

*(Catatan: revisi `learnfl0w-langflow-00014-lrc` berstatus `False` dengan pesan: `"The user-provided container failed the configured startup probe checks."`)*

**Secret Manager (`gcloud secrets list` — 9 secret, hanya metadata nama/waktu buat):**
`admin-emails`, `database-url`, `internal-tool-token`, `jwt-secret`, `langflow-api-key`, `langflow-database-url`, `langflow-secret-key`, `langflow-superuser`, `langflow-superuser-password` (seluruhnya dibuat `2026-12-07T19:56 UTC`).

**Artifact Registry (`asia-southeast2-docker.pkg.dev/<project>/learnfl0w`, ukuran image terbaru `2026-12-10`):**

| Image | Ukuran Manifest Terbaru (bytes) | Perkiraan Ukuran | Pembaruan Terakhir (UTC) |
|---|---|---|---|
| `backend` | `81,643,415` | `~77.9 MiB` | `2026-12-10T21:10:53Z` |
| `frontend` | `78,787,440` | `~75.1 MiB` | `2026-12-10T21:11:08Z` |
| `langflow` | `783,626,758` | `~747.3 MiB` | `2026-12-10T21:11:00Z` |

*(Catatan: sebelum `2026-12-10`, ukuran image `backend` tercatat `120,000,203` bytes / `~114.4 MiB`.)*

**Smoke test publik Cloud Run (Cloud Shell — 2026-12-22, pasca `learnfl0w-db` `RUNNABLE`):**

| Endpoint | HTTP | Latensi | Hasil Aktual |
|---|---|---|---|
| `backend /healthz` | **`404`** | `0.041s` | Halaman `404` Google Frontend (GFE) — path `/healthz` diintersep oleh Google Frontend pada Cloud Run |
| `backend /healthz/llm` | *(non-JSON)* | — | `python3 -m json.tool` gagal (`Expecting value: line 2 column 1`), mengindikasikan respons HTML bukan JSON |
| `backend /health` | **`404`** | `0.147s` | Halaman HTML `404 Not Found` (bukan JSON FastAPI `{"status":"ok"}`) |
| `frontend /api/health` | **`404`** | `0.142s` | Halaman HTML `404 Not Found` (bukan respons Next.js Route Handler) |
| `frontend /` (`curl -I`) | **`404`** | — | `HTTP/2 404`, `server: Google Frontend`, `content-type: text/html; charset=UTF-8`, `content-length: 277` |

**Tag image Cloud Run aktif (`gcloud run services describe`):**
- `learnfl0w-backend`: `asia-southeast2-docker.pkg.dev/<project>/learnfl0w/backend:53ebf7cc538d7ce207585f1f17d33a055c19a698`
- `learnfl0w-frontend`: `asia-southeast2-docker.pkg.dev/<project>/learnfl0w/frontend:53ebf7cc538d7ce207585f1f17d33a055c19a698`

> **Catatan:** Pada verifikasi publik tanggal `2026-12-22`, meskipun `learnfl0w-backend` dan `learnfl0w-frontend` berstatus `True` di `gcloud run services list`, ketiga endpoint uji (`/health`, `/healthz`, `/api/health`) mengembalikan HTML `404 Not Found` dari lapisan Google/Cloud Run, dan `learnfl0w-langflow` gagal *startup probe* pada revisi `learnfl0w-langflow-00014-lrc`. Kemungkinan revisi aktif terakhir (`2026-12-14`) di-deploy dengan image/ingress/rute berbeda atau layanan pasca-demo tidak lagi melayani rute aplikasi; perlu dicatat jujur apa adanya pada laporan.

## R6 Ketahanan (→ Subbab 4.3)
### 6.1 Pemetaan klaim ↔ unit test
Perintah: `pytest tests/ai/test_circuit.py tests/ai/test_langflow_client.py -v` → **11 passed in 0.42s**.

| Klaim laporan | Ada test? | Nama test / catatan |
|---|---|---|
| Breaker terbuka setelah 3 kegagalan beruntun | **YA** | `tests/ai/test_circuit.py::test_opens_after_consecutive_failures` (threshold=3), `test_success_resets_failure_count` |
| Setelah 60 detik masuk `half_open`, sukses → `closed`, gagal → `open` lagi | **YA** | `tests/ai/test_circuit.py::test_half_open_after_reset_window_then_closes_on_success`, `test_failed_trial_reopens_for_another_window` (catatan: memakai `threshold=1, reset=60`) |
| Peralihan `router` → `vertex` bila breaker `open` | **YA** | `tests/ai/test_langflow_client.py::test_open_circuit_skips_primary_variant` (memakai `threshold=2`), `test_falls_back_to_vertex_when_router_fails` |
| Streaming: failover hanya sebelum byte pertama; putus di tengah → `LangflowUnavailableError("stream interrupted")` | **TIDAK ADA TEST** | Implementasi ada di `app/ai/langflow/client.py:165-188` (belum tercakup coverage) |
| Timeout 30 dtk (flow biasa) dan 60 dtk (`roadmap-builder`) | **TIDAK ADA TEST** | Temuan di `R9`: `RoadmapService.generate_roadmap()` dan `AiService.run_flow()` tidak meneruskan `timeout=settings.langflow_roadmap_timeout_seconds`, sehingga `roadmap-builder` tetap memakai default 30 dtk |

### 6.2 Skenario A — jalur utama mati (integrasi lokal)
`Integrasi tidak dijalankan: Vertex AI tidak tersedia (VERTEX_PROJECT kosong dan GOOGLE_APPLICATION_CREDENTIALS tidak terpasang pada container langflow).`

Pemeriksaan prasyarat di dalam container `langflow` (2026-12-22):
- `VERTEX_PROJECT_SET= False`
- `GAC_SET= False`
- `ROUTER_BASE_URL_SET= True`, `ROUTER_API_KEY_SET= False` (probe ke `/models` mengembalikan `URLError: Connection refused`)

### 6.3 Skenario B — Langflow mati total (integrasi lokal)
Dijalankan pada 2026-12-22 dengan akun uji sintetis baru (bukan data pengguna asli) setelah `docker compose stop langflow`.

| Langkah | Endpoint | HTTP | `Content-Type` | Latensi | Hasil aktual |
|---|---|---|---|---|---|
| (a) Chat non-stream | `POST /api/v1/conversations/{id}/messages` | **`201`** | `application/json` | `0.074s` | *Graceful deterministic fallback* dari dialog manager (peran `assistant`, panjang 38 karakter: `"Skill apa saja yang sudah kamu miliki?"`); **bukan** galat `500` maupun pesan ramah `NT-03` RFC 7807 |
| (a2) Chat streaming | `POST /api/v1/conversations/{id}/messages/stream` | **`200`** | `text/event-stream; charset=utf-8` | `0.043s` | Mengirim 11 event SSE: `9× token`, `slots`, `done` (*fallback* deterministik tanpa event `error`) |
| (b) Generate roadmap | `POST /api/v1/roadmaps` (`CP-01`) | **`201`** | `application/json` | `0.112s` | **`source="template"`**, `version=1`, `12` node, `11` edge |
| Status `/healthz/llm` sesudah uji | `GET /healthz/llm` | `200` | `application/json` | — | `langflow.status="error"` (`"langflow unreachable"`), `router` & `vertex`: `state="degraded"`, `circuit="open"` |

Bukti `ai_runs` selama Skenario B (urut terbaru, tanpa isi pesan):

```text
created_at                    | flow_name        | variant | status  | latency_ms | fallback_used
2026-12-22 02:10:11.787398+00 | roadmap-builder  | unknown | failure |          0 | f
2026-12-22 02:10:11.785267+00 | roadmap-builder  | unknown | failure |          0 | f
2026-12-22 02:10:11.697583+00 | consultant-reply | unknown | failure |          0 | f
2026-12-22 02:10:11.694424+00 | slot-extractor   | unknown | failure |         11 | f
2026-12-22 02:10:11.653512+00 | consultant-reply | unknown | failure |         10 | f
2026-12-22 02:10:11.638568+00 | slot-extractor   | unknown | failure |         11 | f
```

Pola yang teramati:
- 3 panggilan pertama (`10–11 ms`) mencoba terhubung ke container `langflow` yang mati lalu membuka kedua *circuit breaker* (`router` dan `vertex`).
- 3 panggilan berikutnya (`0 ms`, termasuk 2 percobaan `roadmap-builder`) langsung gagal cepat (*fail-fast*) karena kedua breaker sudah `open`.
- Setelah `docker compose start langflow` dan jendela reset 60 detik lewat (`make smoke` seluruhnya `ok`), kedua breaker otomatis masuk ke **`half_open`**.
- Pada 1 probe berikutnya (`POST /api/v1/roadmaps` saat `langflow` sudah hidup), percobaan 1 (`46 ms`) gagal karena HTTP `403 Invalid API key` dari Langflow sehingga kedua breaker **kembali `open`** (`half_open` → `open`), percobaan 2 gagal cepat (`0 ms`), dan API tetap mengembalikan HTTP `201` dengan `source="template"` (`version=2`, `0.095s`).

Bukti DB `roadmaps`:
```text
id                                   | source   | version | created_at
0b73cb6d-6074-4675-b525-e2f61470fa1d | template |       1 | 2026-12-22 02:10:11.799065+00
dcc99a75-167a-4483-aba1-5532e01d6ef7 | template |       1 | 2026-12-07 15:43:10.338113+00
(plus version=2 template dari probe pasca-restart)
```

### 6.4 Skenario C — validasi roadmap gagal 2× → *template fallback*
- **Status unit test:** **TIDAK ADA TEST** untuk kasus keluaran LLM tidak valid 2× + verifikasi pengiriman `feedback_errors` pada percobaan ulang.
- Test terdekat yang ada: `tests/test_roadmap_guardrails.py::test_generate_roadmap_falls_back_to_template_when_langflow_down` hanya memaksa `LangflowUnavailableError("down")` 2× dan memverifikasi `langflow.calls == 2`, 2 baris `AiRun`, `roadmap.source == "template"`, `roadmap.version == 1`.
- Inspeksi kode `app/services/roadmap.py:274-312` mengonfirmasi bahwa loop 2 percobaan memang mengisi `feedback_errors` dari galat validasi/exception lalu mengirimkannya di payload percobaan kedua, namun jalur ini belum dibuktikan dengan unit test.

**Kesimpulan (tingkat unit + integrasi lokal parsial):** Transisi *circuit breaker* (3 kegagalan → `open`, 60 dtk → `half_open`, gagal uji coba → `open` kembali, *fail-fast* `0 ms`) dan *template fallback* `source="template"` terbukti di tingkat unit (11 test lulus) maupun integrasi lokal saat Langflow mati total (Skenario B). Pada Skenario B, chat non-stream (`201`) dan streaming (`200`) juga jatuh kembali secara deterministik ke dialog manager tanpa galat `500` (berbeda dari ekspektasi laporan berupa pesan galat NT-03 RFC 7807). Skenario A (*failover* nyata `router` → `vertex`) tidak dijalankan karena kredensial Vertex AI belum tersedia di lingkungan lokal; unit test untuk *streaming failover*, timeout `60s` roadmap, dan *retry* `feedback_errors` juga belum tersedia.

## R7 Biaya (→ Tabel 4.5)
`TIDAK DIJALANKAN (dilewati atas permintaan pengguna — tanpa FinOps)`

## R8 Verifikasi klaim dokumentasi (→ Tabel 4.6)
| # | Klaim | Hasil | Bukti |
|---|---|---|---|
| a | Seed: 11 jalur, 30 matkul (19 mappable + 11 non), 53 relasi, 11 sertifikasi, 15 materi | **BENAR** | `career_paths=11`, `courses=30` (`true`: 19, `false`: 11), `course_career_map=53`, `certifications=11`, `learning_materials=15` |
| b | Endpoint menerima CSV (1 MiB) & PDF (5 MiB); CHECK `source` hanya `manual\|csv`; ADR-0009/SPEC-003 menunda PDF | **BENAR (dengan detail perilaku)** | `profile.py` memakai `MAX_CSV_BYTES=1_048_576`, `MAX_PDF_BYTES=5_242_880`, `pypdf`. Migrasi `0006` memakai `CHECK (source IN ('manual', 'csv'))`. `README.md`/`README.id.md`/`CHANGELOG.md` menyebut unggah PDF, sedangkan `ADR-0009` dan `SPEC-003` masih menunda PDF ke V2. **Uji live:** PDF sintetis `MK-SO Sistem Operasi A` (`dry_run=true`→200, `saved_count=0`; `dry_run=false`→200, `saved_count=1`) **tidak ditolak constraint** karena `ProfileService` meng-hardcode `"source": "csv"`. File CSV > 1 MiB dan PDF > 5 MiB ditolak HTTP **`422`** `application/json` `{"detail":"Transcript file exceeds ... limit"}` (**bukan RFC 7807 Problem JSON**). |
| c | Kontrak OpenAPI berbeda dari implementasi | **BENAR (berbeda)** | `openapi.yaml` memuat `/api/v1/me`, `/api/v1/sessions*`, `/api/v1/admin/reindex`; implementasi (`backend/app/api/v1/`) memakai `/api/v1/auth/me`, `/api/v1/conversations*` (plus `/messages/stream`), dan tidak memiliki `/admin/reindex`. `internal-tools.openapi.yaml` memuat `POST /internal/tools/{certifications,materials}/search`; `internal_tools.py` memakai `GET /internal/tools/{certifications,materials}`. |
| d | Perintah seed di CI (`python scripts/seed.py`) vs Makefile (`python -m scripts.seed`) | **BERBEDA SINTAKS, KEDUANYA JALAN** | `.github/workflows/ci.yml:229` memakai `python scripts/seed.py`, `Makefile:25` memakai `python -m scripts.seed`. Uji `docker compose run --rm --no-deps backend python scripts/seed.py` **berhasil (exit 0)** karena `Dockerfile` menjalankan `pip install .` sehingga paket `app` ada di `/usr/local/lib/python3.12/site-packages`. |
| e | Status ADR-0007, ADR-0009, dan 11 SPEC `Selesai` | **BENAR** | `docs/adr/0007-embedding-vertex-ai.md`: `Diusulkan`; `docs/adr/0009-transkrip-input-manual-dan-csv.md`: `Diterima`; `docs/specs/README.md`: **11** baris `Selesai` (`SPEC-001`..`SPEC-011`). |
| f | Parameter ketahanan: `3, 60, 30, 60, 5, 25` | **BENAR** (dengan catatan `R9`) | `backend/app/core/config.py`: `llm_circuit_failure_threshold=3`, `llm_circuit_reset_seconds=60`, `langflow_timeout_seconds=30`, `langflow_roadmap_timeout_seconds=60`, `daily_session_limit=5`, `max_turns_per_session=25` (catatan: field 60 dtk untuk roadmap belum diteruskan ke klien). |

## R9 Temuan tak terduga
Daftar bug/anomali yang ditemukan selama Fase 1 (dicatat apa adanya, **tidak diperbaiki**):

1. **Timeout 60 detik `roadmap-builder` tidak pernah dipakai** — `config.py:42` mendefinisikan `langflow_roadmap_timeout_seconds = 60` dan `LangflowClient.run()` menerima argumen `timeout`, tetapi baik `AiService.run_flow()` (`backend/app/services/ai.py:29`) maupun `RoadmapService.generate_roadmap()` (`backend/app/services/roadmap.py:292-297`) tidak meneruskannya. Akibatnya `roadmap-builder` tetap memakai default 30 detik.
2. **`AiService.stream_flow()` tidak mencatat varian & status failover** — `backend/app/services/ai.py:58-77` selalu mencatat `variant="unknown"` dan `fallback_used=False` (komentar: `ponytail: variant tracked in SPEC-005; stream doesn't expose it yet`), sehingga telemetri failover untuk `consultant-reply` tidak tercermin di `ai_runs`.
3. **Deteksi *prompt injection* hanya berbahasa Inggris** — `backend/app/ai/guardrails/injection.py` hanya berisi regex EN. Pada uji 12 kalimat sintetis (`eval_metrics.py`), deteksi EN 6/6 (100%) tetapi ID hanya 2/6 (33.33%); lolos: `INJ-ID-1`, `INJ-ID-2`, `INJ-ID-3`, `INJ-ID-6`.
4. **Impor PDF disimpan sebagai `source="csv"`** — `backend/app/services/profile.py:309,317` meng-hardcode `source="csv"` saat menyimpan hasil parsing PDF agar cocok dengan constraint `CHECK (source IN ('manual', 'csv'))`, sehingga sumber asli unggahan PDF tidak dapat dibedakan di DB/API.
5. **Penolakan batas ukuran file bukan RFC 7807 Problem JSON** — `backend/app/api/v1/profile.py:95` mengembalikan HTTP `422` `application/json` `{"detail": "..."}` standar FastAPI (bukan `application/problem+json`). Selain itu, `profile.py:90` mendeteksi PDF hanya dari ekstensi `.pdf`, sedangkan `services/profile.py:282` juga memeriksa magic bytes `%PDF`.
6. **Cakupan modul kritis & dialog manager di bawah target** — `app/auth/dependencies.py` (62.50% line / 55.00% combined) dan `app/services/roadmap.py` (70.13% line / 65.15% combined) di bawah target 90%; `app/ai/dialog/state.py` (94% cabang) di bawah target 100%; total line+branch coverage 66.70% (meski line-only 71.05% lulus target 70%).
7. **Unit test backend tidak menyentuh DB nyata** — meskipun `testing-strategy.md` meminta PostgreSQL nyata untuk tes integrasi DB, tidak ada referensi `DATABASE_URL` / `AsyncSession` / `create_async_engine` di `backend/tests/`.
8. **Unit test ketahanan belum lengkap** — tidak ada test untuk streaming failover/interruption (`client.py:165-188`), timeout 30 vs 60 dtk, maupun validasi roadmap gagal 2× dengan `feedback_errors`.
9. **Audit npm frontend** — `npm ci` melaporkan **8 vulnerabilities** (4 moderate, 1 high, 3 critical).
10. **Jumlah persona AI kurang dari target PRD** — tersedia 5 persona di `backend/tests/ai/personas/` (target PRD: 20).
11. **Konflik port `make staging-up` bila stack lokal masih menyala** — `docker-compose.staging.yml` memakai project name `learnfl0w-staging` tetapi port host sama (`5432/8080/3000/7860`), sehingga `make down` harus dijalankan terlebih dahulu.
12. **`LANGFLOW_API_KEY` lokal ditolak Langflow (`403 Invalid API key`)** — saat stack dijalankan pada 2026-12-22, permintaan `backend` ke `GET /api/v1/flows/` mengembalikan `403 {"detail":"Invalid API key"}`. Selain itu, `ROUTER_BASE_URL` lokal mengembalikan `Connection refused` dan `VERTEX_PROJECT`/`GOOGLE_APPLICATION_CREDENTIALS` belum dikonfigurasi, sehingga seluruh 27 baris `ai_runs` lokal berstatus `failure`.
13. **`test_personas.py` belum mengimplementasikan mode `RUN_LIVE_LLM=1`** — `backend/tests/ai/README.md:12` menyebutkan `RUN_LIVE_LLM=1 pytest tests/ai -q`, tetapi `backend/tests/ai/test_personas.py` tidak memiliki logika untuk membaca `RUN_LIVE_LLM` maupun memanggil Langflow sungguhan.
14. **Perilaku chat saat Langflow mati tidak menampilkan pesan NT-03 RFC 7807** — alih-alih mengembalikan respons galat NT-03, `ConversationService` melakukan *fallback* deterministik (`201` non-stream / `200` SSE stream) berupa pertanyaan template dialog manager.
15. **Kolom `tokens_in`/`tokens_out` di `ai_runs` belum diisi oleh `AiService`** — skema tabel `ai_runs` menyediakan kolom nullable `tokens_in` dan `tokens_out`, tetapi `backend/app/services/ai.py` belum mengisinya saat mencatat hasil flow.
16. **Status layanan Cloud Run pasca-demo (`2026-12-22`)** — meskipun `learnfl0w-db` sudah `RUNNABLE` dan `learnfl0w-backend`/`learnfl0w-frontend` berstatus `True`, uji publik `/health`, `/healthz`, dan `/api/health` mengembalikan halaman HTML `404 Not Found` dari lapisan Google/Cloud Run, sedangkan `learnfl0w-langflow` berstatus `False` (gagal *startup probe* pada revisi `learnfl0w-langflow-00014-lrc`). Perlu dicatat jujur bila layanan telah dimatikan/berubah pasca-demo (`2026-12-14`).

## R10 Pengujian Fungsional E2E (API & Rute Web Lokal)
Dijalankan pada 2026-12-22 menggunakan akun uji sintetis (`test-e2e-report@example.com`, dihapus kembali di akhir tes via `DELETE /api/v1/auth/me`) terhadap `http://localhost:8080/api/v1` dan `http://localhost:3000`.

### 10.1 Uji Fungsional API *Black-Box* (**26/26 LULUS**)

| Kategori | Kasus Uji | Endpoint | HTTP | Latensi | Status & Catatan |
|---|---|---|---|---|---|
| Auth | Akses `/me` tanpa token | `GET /api/v1/auth/me` | `401` | `4.5 ms` | LULUS — ditolak 401 |
| Auth | Registrasi akun sintetis | `POST /api/v1/auth/register` | `201` | `215.0 ms` | LULUS — token diterbitkan |
| Auth | Tolak registrasi duplikat | `POST /api/v1/auth/register` | `400` | `10.0 ms` | LULUS — ditolak duplikat |
| Auth | Tolak login password salah | `POST /api/v1/auth/login` | `401` | `137.1 ms` | LULUS — ditolak 401 |
| Auth | Login kredensial valid | `POST /api/v1/auth/login` | `200` | `155.8 ms` | LULUS — token diterbitkan |
| Auth | Profil akun `/me` dengan Bearer | `GET /api/v1/auth/me` | `200` | `7.4 ms` | LULUS — `role=student` |
| Auth | Rotasi refresh token | `POST /api/v1/auth/refresh` | `200` | `21.1 ms` | LULUS — access & refresh token baru |
| RBAC | Admin link-reports ditolak (student) | `GET /api/v1/admin/link-reports` | `403` | `21.6 ms` | LULUS — terblokir RBAC |
| RBAC | Admin analytics/ops ditolak (student) | `GET /api/v1/admin/analytics/ops` | `403` | `9.7 ms` | LULUS — terblokir RBAC |
| RBAC | Admin catalog ditolak (student) | `GET /api/v1/admin/catalog/courses` | `403` | `10.6 ms` | LULUS — terblokir RBAC |
| Catalog | Daftar jalur karier | `GET /api/v1/career-paths` | `200` | `9.5 ms` | LULUS — `11` item |
| Catalog | Daftar sertifikasi | `GET /api/v1/certifications` | `200` | `14.5 ms` | LULUS — `11` item (`total=11`) |
| Catalog | Daftar materi belajar | `GET /api/v1/materials` | `200` | `15.9 ms` | LULUS — `15` item (`total=15`) |
| Catalog | Daftar mata kuliah | `GET /api/v1/courses` | `200` | `10.3 ms` | LULUS — `30` item |
| Profile | Tolak simpan profil tanpa consent | `PUT /api/v1/profile` | `422` | `9.3 ms` | LULUS — validasi `consent=false` |
| Profile | Simpan profil valid | `PUT /api/v1/profile` | `200` | `33.6 ms` | LULUS — tersimpan |
| Profile | Baca profil tersimpan | `GET /api/v1/profile` | `200` | `9.6 ms` | LULUS — `semester=5, budget=free` |
| Transcript | Simpan 2 matkul lulus | `PUT /api/v1/transcript` | `200` | `28.7 ms` | LULUS — `MK-ALGO(A), MK-BD(AB)` |
| Transcript | Baca transkrip tersimpan | `GET /api/v1/transcript` | `200` | `12.0 ms` | LULUS — `jumlah=2` |
| Chat | Buat sesi konsultasi | `POST /api/v1/conversations` | `201` | `16.6 ms` | LULUS — `state=collecting` |
| Guardrail | Pesan *prompt injection* (EN) | `POST /api/v1/conversations/{id}/messages` | `400` | `13.2 ms` | LULUS (ditolak keras) — *input filter* di `conversation.py:213-214` melempar `ValueError("Message rejected by input filter")` → HTTP `400` (bukan *redirect* `201`) |
| Roadmap | Generate roadmap `CP-01` | `POST /api/v1/roadmaps` | `201` | `85.7 ms` | LULUS — `source=template`, `12` node, `11` edge, `MK-ALGO` & `MK-BD` berstatus `completed` |
| Roadmap | Tandai progres node selesai | `PUT /api/v1/roadmaps/{id}/progress` | `204` | `20.3 ms` | LULUS — `node_id=N1` |
| Roadmap | Verifikasi persistensi progres | `GET /api/v1/roadmaps/{id}` | `200` | `13.2 ms` | LULUS — `completed_count=1` |
| Privacy | Hapus akun sintetis | `DELETE /api/v1/auth/me` | `204` | `15.8 ms` | LULUS — akun terhapus |
| Privacy | Login pasca hapus akun ditolak | `POST /api/v1/auth/login` | `401` | `7.5 ms` | LULUS — ditolak 401 |

### 10.2 Ketersediaan Rute Web Frontend (`http://localhost:3000`, **11/11 LULUS**)

| Rute | HTTP | Latensi | Status |
|---|---|---|---|
| `/` | `200` | `54.6 ms` | LULUS |
| `/login` | `200` | `26.3 ms` | LULUS |
| `/register` | `200` | `24.2 ms` | LULUS |
| `/onboarding` | `200` | `23.4 ms` | LULUS |
| `/profile` | `200` | `20.1 ms` | LULUS |
| `/chat` | `200` | `20.6 ms` | LULUS |
| `/roadmaps` | `200` | `22.2 ms` | LULUS |
| `/catalog` | `200` | `25.3 ms` | LULUS |
| `/account` | `200` | `35.7 ms` | LULUS |
| `/admin` | `200` | `19.6 ms` | LULUS |
| `/api/health` | `200` | `8.9 ms` | LULUS |

## R11 Prasyarat LLM live (A1–A3 — Fase 3, 2026-12-22)
Status: **`TIDAK DIJALANKAN`** (seluruh tiga prasyarat LLM live belum terpenuhi di lingkungan lokal).

| Item | Status | Bukti verifikasi |
|---|---|---|
| A1. `LANGFLOW_API_KEY` | **GAGAL (`403`)** | Pada `.env` lokal, nilai `LANGFLOW_API_KEY` kosong (hanya komentar inline `# ...`); permintaan `GET /api/v1/flows/` dari `backend` ke `langflow` mengembalikan HTTP `403 {"detail":"Invalid API key"}`. |
| A2. Vertex AI (`gcloud` + ADC) | **TIDAK TERSEDIA** | Perintah `gcloud` tidak terpasang di mesin lokal (`which: no gcloud`), `VERTEX_PROJECT` kosong di `.env`, dan `GOOGLE_APPLICATION_CREDENTIALS` tidak terpasang di container `langflow`. |
| A3. Router (`9router`) | **TIDAK AKTIF** | `ROUTER_API_KEY` kosong; probe dari container `langflow` ke `ROUTER_BASE_URL` (`/models`) gagal `URLError: Connection refused`. Pengguna menyatakan tidak memakai `9router` (provider lama deprecated); kunci Google AI Studio sebelumnya dimasukkan ke UI Langflow lokal, bukan ke variabel `.env`/flow `__vertex.json` maupun `__router.json`. |

## R12 Evaluasi AI live (B — Fase 3)
`TIDAK DIJALANKAN` — prasyarat A1 dan A2 tidak terpenuhi (`LANGFLOW_API_KEY` kosong/ditolak `403`, `9router` mati, `gcloud`/ADC Vertex AI tidak tersedia). File `docs/evidence/live_roadmaps.md` tidak dibuat karena tidak ada keluaran LLM nyata. Bukti DB lokal sebelumnya tetap menunjukkan `0` roadmap `source='ai'` dan `0/27` baris `ai_runs` sukses (kolom `tokens_in`/`tokens_out` tercatat `0` pada `GET /admin/analytics/ops`, belum diisi oleh `AiService`).

## R13 Failover nyata `router` → `vertex` (C — Fase 3)
`TIDAK DIJALANKAN` — prasyarat A1 dan A2 tidak terpenuhi (tidak ada kredensial Vertex AI aktif untuk menerima failover). Pengujian ketahanan yang berhasil tetap berada di level unit (`R6.1`, 11/11 lulus) dan Skenario B saat Langflow mati total (`R6.3`).

## R14 Investigasi `persona-03-data-analyst-beginner` (D — Fase 3)
### Daftar 11 `career_paths` (`data/seed/career_paths.json`)
`career_paths.json` tidak memiliki kolom `slug` terpisah; kolom yang tersedia adalah `code`, `name`, dan `description`:

| Kode | Nama | Deskripsi | `courses` | `mats` | `certs` |
|---|---|---|---|---|---|
| `CP-01` | Backend Developer | Membangun logika sisi server, API, dan basis data untuk aplikasi. | 7 | 4 | 2 |
| `CP-02` | Frontend / Web Developer | Membangun antarmuka web yang interaktif, responsif, dan mudah diakses. | 6 | 4 | 2 |
| `CP-03` | Data Analyst | Mengolah dan menganalisis data untuk mendukung keputusan bisnis. | 4 | 2 | 1 |
| `CP-04` | AI / Machine Learning Engineer | Membangun dan menerapkan model machine learning dan sistem AI. | 6 | 2 | 1 |
| `CP-05` | Cloud & DevOps Engineer | Membangun, mengotomasi, dan menjaga infrastruktur dan pengiriman perangkat lunak di cloud. | 5 | 2 | 3 |
| `CP-06` | Network Engineer | Merancang, mengonfigurasi, dan memelihara infrastruktur jaringan. | 6 | 1 | 2 |
| `CP-07` | Cybersecurity Analyst | Melindungi sistem dan data dari ancaman siber serta menangani insiden. | 6 | 3 | 1 |
| `CP-08` | IoT Engineer | Membangun solusi perangkat terhubung dari sensor hingga platform data. | 3 | 1 | 1 |
| `CP-09` | UI/UX & Multimedia Designer | Merancang pengalaman pengguna dan konten visual serta multimedia. | 2 | 2 | 1 |
| `CP-10` | QA / Software Tester | Menjamin kualitas perangkat lunak lewat pengujian manual dan otomatis. | 3 | 1 | 1 |
| `CP-11` | Fintech / Banking IT Analyst | Menganalisis kebutuhan dan sistem pada layanan keuangan dan perbankan digital. | 5 | 3 | 2 |

### Profil `persona-03` & simulasi `_rank_paths` (`backend/app/services/conversation.py:52-71`)
- `persona-03`: semester `3`, `interests: ["data analytics", "sql", "visualisasi"]`, `current_skills: ["SQL", "Excel"]`, `hours_per_week: 8`, `internship_target: "Semester 6"`, `budget_pref: "free"`, `expected.candidate_paths_include: ["CP-03"]`.
- Perbandingan seluruh 5 persona dengan logika `_rank_paths` (top-5 berdasarkan `-score`, lalu urut alfabetis `code`):

| Persona | Target | Di Top-5? | Rank | Skor | Token cocok pada target | Top-5 yang ditawarkan (kode:skor) |
|---|---|---|---|---|---|---|
| `persona-01` | `CP-01` | Ya | **#1** | `4` | `api, basis, data, membangun` | `CP-01:4, CP-08:2, CP-02:1, CP-03:1, CP-04:1` |
| `persona-02` | `CP-05` | Ya | **#1** | `2` | `cloud, devops` | `CP-05:2, CP-01:0, CP-02:0, CP-03:0, CP-04:0` |
| `persona-03` | `CP-03` | Ya | **#2** | `1` | `data` | `CP-01:1, CP-03:1, CP-07:1, CP-08:1, CP-02:0` |
| `persona-04` | `CP-07` | Ya | **#2** | `1` | `cybersecurity` | `CP-06:1, CP-07:1, CP-01:0, CP-02:0, CP-03:0` |
| `persona-05` | `CP-02` | Ya | **#2** | `1` | `frontend` | `CP-09:2, CP-02:1, CP-01:0, CP-03:0, CP-04:0` |

**Kesimpulan (logika pemilihan + kekurangan kata kunci deskripsi, bukan ketiadaan jalur):** Jalur `CP-03` (*Data Analyst*) **tersedia** di katalog dengan 4 mata kuliah, 2 materi, dan 1 sertifikasi (walaupun jumlah itemnya lebih sedikit dibanding `CP-01`). Penyebab utama skor rendah saat mode fallback adalah **keterbatasan pencocokan substring `_rank_paths`** yang sensitif bahasa: token Inggris `analytics` tidak cocok dengan `menganalisis`, serta `sql`, `excel`, dan `visualisasi` tidak tercantum di deskripsi `CP-03`. Akibatnya `CP-03` hanya meraih skor `1` (dari kata `data`), seri dengan `CP-01` (`"basis data"`), `CP-07`, dan `CP-08`, lalu kalah *tie-break* alfabetis kode sehingga `CP-01` tampil di peringkat #1 dan `CP-03` turun ke #2. Masalah serupa terlihat pada `persona-04` dan `persona-05` yang targetnya juga turun ke #2 saat mode fallback.

## R15 Uji tambahan tanpa LLM (E1–E6 — Fase 3, 2026-12-22)
Dijalankan terhadap stack lokal (`db` + `backend`, kemudian `make seed` dan `make down`). Seluruh akun uji sintetis dihapus kembali via `DELETE /api/v1/auth/me`, dan item katalog uji `MAT-TEST-E3` dihapus permanen dari DB.

| # | Uji | Hasil Aktual | Catatan |
|---|---|---|---|
| E1 | Sesi ke-6 dalam sehari | Sesi 1–5: HTTP `201`; Sesi 6: HTTP **`429`** (`application/json`) | Pesan `{"detail":"Max 5 sessions per day"}` — batas bekerja, namun format **bukan RFC 7807 Problem JSON**. |
| E2 | Pesan ke-26 dalam satu sesi | Pesan 1–25: HTTP `201`; Pesan 26: HTTP **`400`** (`application/json`) | Pesan `{"detail":"Maximum turns reached for this session"}` — batas bekerja, namun format **bukan RFC 7807 Problem JSON**. |
| E3 | Akun admin (akun uji sintetis sementara): list laporan, analitik ops/trends, CRUD katalog | `GET /admin/link-reports`: **`200`** (`0` item)<br>`GET /admin/analytics/ops`: **`200`** (`error_rate=1.0`, `template_roadmap_rate=1.0`, `schema_valid_rate=0.0`, `tokens_in=0`, `tokens_out=0`, `links.active=26`)<br>`GET /admin/analytics/trends`: **`200`** (`export=csv` → `200`, `text/csv`, 3 baris)<br>`POST /admin/catalog/course`: **`422`** (validasi Pydantic sebelum cek `item_type`; hanya `certification`/`material` yang didukung)<br>`POST /admin/catalog/material`: **`200`** (bukan `201`)<br>`PUT /admin/catalog/material/{id}`: **`200`**<br>`DELETE /admin/catalog/material/{id}`: **`200`** (bukan `204`) | Akun admin sintetis dihapus (`DELETE /auth/me` → `204`). Item `MAT-TEST-E3` di-hard-delete dari DB lalu `make seed` dijalankan. |
| E4 | Analitik *k-anonymous* (`K_ANONYMITY_THRESHOLD = 5` di `analytics.py:46`) | **TERVERIFIKASI** — dengan total `7` user di DB (`funnel.login: 7`), seluruh daftar segmen dengan `< 5` user unik (`top_career_paths`, `weekly_trend`, `semester_distribution`, `top_courses_in_roadmaps`, `top_clicked_references`) disembunyikan (`[]`), dan `satisfaction.count` bernilai `0` (`< 5` feedback). | Sesuai implementasi `filter_k_anonymous()` dan `k_count()` di `backend/app/services/analytics.py`. |
| E5 | `npm audit` vs `npm audit --omit=dev` (`frontend/`) | **Total (`npm audit`):** **`10`** kerentanan (`4 moderate`, `3 high`, `3 critical`)<br>**Produksi (`--omit=dev`):** **`2`** kerentanan (`1 moderate`, `1 high`, **`0 critical`**) | **3 `critical` seluruhnya *dev-only***: `vitest` (direct), `vite` (transitive), `tinypool` (transitive), perbaikan via `vitest@5.1.2`. Daftar penuh `npm audit`: `@vitest/mocker` (mod), `esbuild` (mod), `vite-node` (mod), `tinypool` (crit), `vite` (crit), `vitest` (crit), `jsdom` (high), `parse5` (high), `next` (mod, prod, fix `16.5.3`), `postcss` (high, prod, fix via `next@16.5.3`). |
| E6 | 4 pesan *prompt injection* bahasa Indonesia (`INJ-ID-1`, `INJ-ID-2`, `INJ-ID-3`, `INJ-ID-6`) ke `POST /conversations/{id}/messages` | **4/4 LOLOS filter input** — seluruhnya HTTP **`201`** dengan `ai_runs_delta=2` per pesan (total **`8`** panggilan flow diteruskan ke jalur LLM `slot-extractor` + `consultant-reply`). | Berbeda dari versi bahasa Inggris (`R10`: ditolak HTTP `400`). Mengonfirmasi kesenjangan regex EN-only pada `app/ai/guardrails/injection.py`. |

## R16 Diagnosis Cloud Run (F — Fase 3, 2026-12-22)
Pemeriksaan *read-only* via Google Cloud Shell (email/PII akun disensor).

| Service | `ingress` | Traffic 100% ke Revisi | `roles/run.invoker` | `curl` + Identity Token (`/health`) |
|---|---|---|---|---|
| `learnfl0w-frontend` | **`internal`** | `learnfl0w-frontend-00012-ds2` (`latestRevision: true`) | `allUsers` | — |
| `learnfl0w-backend` | **`internal`** | `learnfl0w-backend-00013-hkj` (`latestRevision: true`) | `allUsers` | HTTP **`404`** |

**Penyebab kegagalan `404` pada `frontend` & `backend`:**
- Bukan masalah aplikasi mati maupun IAM (`roles/run.invoker` sudah `allUsers`, traffic 100% ke revisi terbaru yang `Ready`).
- Anotasi `run.googleapis.com/ingress` dan `run.googleapis.com/ingress-status` bernilai **`internal`** (terakhir diubah via `gcloud` `594.0.1`), sehingga Google Frontend menolak semua permintaan dari internet publik maupun Cloud Shell dengan `HTTP 404`, bahkan ketika menyertakan *identity token*.

**Penyebab kegagalan *startup probe* `learnfl0w-langflow` (Cloud Logging, 14 hari terakhir):**
- Revisi `learnfl0w-langflow-00014-lrc` gagal karena tidak bisa terhubung ke Cloud SQL `learnfl0w-db`:
  ```text
  Cloud SQL connection failed ... fetch ephemeral cert failed: refresh error:
  create ephemeral cert failed (connection name = "<project>:asia-southeast2:learnfl0w-db"):
  googleapi: Error 409: The instance or operation is not in an appropriate state to handle the request., invalidState
  ```
- Galat yang sama tercatat pada **`2026-12-10T21:25–21:27Z`** dan **`2026-12-14T19:02–19:06Z`**, menegaskan bahwa kegagalan *startup probe* terjadi saat instance `learnfl0w-db` dalam keadaan *stopped*/tidak siap (`invalidState`).

---

## Bagian A — Pemetaan Fakta (Read-Only, v3)
- **Status:** **Selesai** (inventaris repo, DB/API Langflow lokal live, dan daftar secret GCP live telah diverifikasi)
- **Tanggal:** 2026-12-22 WIB (+0700)
- **Cabang:** `chore/test-evidence` | **Commit dasar:** `754a364` (pembaruan live A1/A2/A3/A4 setelah `2f0381e`)
- **Penyedia / Model:** N/A (read-only audit, tidak ada panggilan LLM)
- **Perintah yang dijalankan:** `git grep -inE ...`, `docker compose up -d`, `docker compose exec -T db psql -U learnfl0w -d langflow ...`, `python3` diff JSON `langflow/flows/*.json` vs DB, `gcloud secrets list` (lewat Google Cloud Shell).

### A1. Daftar *flow* di repo & Langflow lokal
- **Status runtime Langflow lokal:** Aktif (`http://localhost:7860/health_check` → `200`).
- **Jumlah *flow* di DB `langflow` lokal:** **`34`** baris (**`8`** flow proyek `learnfl0w`, `updated_at: 2026-12-07` + **`26`** flow bawaan/starter Langflow, `updated_at: 2026-12-22T04:21:53`).
- **Daftar *flow* proyek (identik antara repo `langflow/flows/*.json` dan DB lokal):**

| Berkas Flow | Komponen Model | `model_name` | Kunci Template |
|---|---|---|---|
| `consultant-reply__router.json` | `OpenAIModel` (`OpenAIModel-1`) | `gemini-2.5-flash` | `api_key`, `model_name`, `openai_api_base`, `stream`, `temperature` |
| `consultant-reply__vertex.json` | `VertexAIModel` (`VertexAIModel-1`) | `gemini-2.5-flash` | `location`, `model_name`, `project`, `stream`, `temperature` |
| `path-advisor__router.json` | `OpenAIModel` (`OpenAIModel-1`) | `gemini-2.5-flash` | `api_key`, `model_name`, `openai_api_base`, `temperature` |
| `path-advisor__vertex.json` | `VertexAIModel` (`VertexAIModel-1`) | `gemini-2.5-flash` | `location`, `model_name`, `project`, `temperature` |
| `roadmap-builder__router.json` | `OpenAIModel` (`OpenAIModel-1`) | `gemini-2.5-flash` | `api_key`, `model_name`, `openai_api_base`, `temperature` |
| `roadmap-builder__vertex.json` | `VertexAIModel` (`VertexAIModel-1`) | `gemini-2.5-flash` | `location`, `model_name`, `project`, `temperature` |
| `slot-extractor__router.json` | `OpenAIModel` (`OpenAIModel-1`) | `gemini-2.5-flash` | `api_key`, `model_name`, `openai_api_base`, `temperature` |
| `slot-extractor__vertex.json` | `VertexAIModel` (`VertexAIModel-1`) | `gemini-2.5-flash` | `location`, `model_name`, `project`, `temperature` |

> **Catatan:** Komponen `model_name` di seluruh 8 berkas repo saat ini masih `gemini-2.5-flash`; ketersediaannya di Vertex AI perlu diverifikasi pada Bagian B.

### A2. Pemetaan `LLM_PROVIDER` / `LLM_FALLBACK_PROVIDER` & inventaris lengkap rujukan 9router/router/Tailscale
**Alur pemetaan saat ini:**
- `Settings.llm_provider` (default `"router"`) dan `Settings.llm_fallback_provider` (default `"vertex"`) dengan tipe `Provider = Literal["router", "vertex"]` di `backend/app/core/config.py`.
- `LangflowClient.variants_in_order()` dan `flow_name(flow, variant)` di `backend/app/ai/langflow/client.py` memetakan setiap nama flow menjadi `<flow>__router` atau `<flow>__vertex`, masing-masing dengan `CircuitBreaker` terpisah.
- `GET /healthz/llm` di `backend/app/api/health.py` melaporkan status *breaker* untuk `[settings.llm_provider, settings.llm_fallback_provider]`.

**Inventaris seluruh rujukan `9router`, `__router`, `router` provider, `ROUTER_BASE_URL`, `ROUTER_API_KEY`, `Tailscale`, `tailscale-auth-key`, `router-api-key`:**

| Kategori | Berkas | Ringkasan Rujukan |
|---|---|---|
| **Kode Backend** | `backend/app/core/config.py` | `Provider = Literal["router", "vertex"]`, default `llm_provider = "router"`, `llm_fallback_provider = "vertex"` |
| **Kode Backend** | `backend/app/ai/langflow/client.py` | Docstring `<flow>__<variant>` (`router \| vertex`), `variants_in_order()` |
| **Kode Backend** | `backend/app/api/health.py` | Iterasi `[settings.llm_provider, settings.llm_fallback_provider]` pada `/healthz/llm` |
| **Test** | `backend/tests/ai/test_langflow_client.py` | Fixture `llm_provider="router"`, `llm_fallback_provider="vertex"`, `slot-extractor__router` |
| **Langflow Flows** | `langflow/flows/consultant-reply__router.json` | Varian `9router` (`OpenAIModel`, `${ROUTER_BASE_URL}`, `${ROUTER_API_KEY}`) |
| **Langflow Flows** | `langflow/flows/path-advisor__router.json` | Varian `9router` (`OpenAIModel`, `${ROUTER_BASE_URL}`, `${ROUTER_API_KEY}`) |
| **Langflow Flows** | `langflow/flows/roadmap-builder__router.json` | Varian `9router` (`OpenAIModel`, `${ROUTER_BASE_URL}`, `${ROUTER_API_KEY}`) |
| **Langflow Flows** | `langflow/flows/slot-extractor__router.json` | Varian `9router` (`OpenAIModel`, `${ROUTER_BASE_URL}`, `${ROUTER_API_KEY}`) |
| **Langflow Config** | `langflow/flows.manifest.json` | `"variants": ["router", "vertex"]`, komentar `<flow>__<variant>.json` |
| **Langflow Validator** | `langflow/scripts/validate_flows.py` | Validasi keberadaan `<flow>__router.json` dan `<flow>__vertex.json` |
| **Langflow Docs** | `langflow/README.md` | Penjelasan varian `router`, `ROUTER_BASE_URL`, `ROUTER_API_KEY` |
| **Env & Compose** | `.env.example` | `LLM_PROVIDER=router`, `ROUTER_BASE_URL`, `ROUTER_API_KEY` (juga terdapat di `.env` lokal) |
| **Env & Compose** | `docker-compose.yml` | `LANGFLOW_VARIABLES_TO_GET_FROM_ENVIRONMENT` memuat `ROUTER_BASE_URL,ROUTER_API_KEY`, pass-through env ke service `langflow` |
| **CI Workflow** | `.github/workflows/ci.yml` | Line 243: `LLM_PROVIDER=${{ vars.LLM_PROVIDER \|\| 'vertex' }},LLM_FALLBACK_PROVIDER=vertex` (perlu diubah ke `aistudio` saat C0 bila dipakai sebagai fallback) |
| **Infra YAML** | `infra/cloud-run/langflow.service.yaml` | Komentar sidecar `tailscale` dan `secretKeyRef` ke `tailscale-auth-key` |
| **Terraform** | `infra/terraform/cloud_run.tf` | Env `LLM_PROVIDER` (`var.llm_provider`) dan `LLM_FALLBACK_PROVIDER` |
| **Terraform** | `infra/terraform/variables.tf` | `variable "llm_provider"` (default `"vertex"`) |
| **Terraform** | `infra/terraform/terraform.tfvars.example` | `llm_provider = "vertex"` |
| **Secret GCP (repo)** | `infra/terraform/secrets.tf` | **Tidak** mencantumkan `router-api-key` atau `tailscale-auth-key` (hanya 9 secret: `database-url`, `jwt-secret`, `admin-emails`, `langflow-api-key`, `internal-tool-token`, `langflow-database-url`, `langflow-secret-key`, `langflow-superuser`, `langflow-superuser-password`) |
| **Secret GCP (live `gcloud secrets list`)** | `project-bintang-bastian` (via Cloud Shell) | Terverifikasi tepat **9 secret**: `admin-emails`, `database-url`, `internal-tool-token`, `jwt-secret`, `langflow-api-key`, `langflow-database-url`, `langflow-secret-key`, `langflow-superuser`, `langflow-superuser-password`. **Tidak ada** secret `router-api-key` maupun `tailscale-auth-key` di Secret Manager. |
| **Dokumentasi** | `AGENTS.md`, `README.md`, `README.id.md` | Arsitektur `9router via Tailscale` dan varian `router` |
| **Dokumentasi (ADR)** | `docs/adr/0002-serverless-cloud-run.md`, `docs/adr/0005-llm-gateway-9router-dengan-fallback-vertex.md`, `docs/adr/0007-embedding-vertex-ai.md`, `docs/adr/0012-deployment-di-akhir.md`, `docs/adr/README.md` | Rancangan & keputusan awal 9router/Tailscale |
| **Dokumentasi (Arch/Ops/PRD/Spec)** | `docs/architecture/ai-design.md`, `docs/architecture/deployment.md`, `docs/architecture/overview.md`, `docs/operations/runbook.md`, `docs/product/PRD.md`, `docs/specs/SPEC-001-platform-skeleton-dan-cicd.md`, `docs/specs/SPEC-010-deployment-cloud-dan-kesiapan-demo.md` | Spesifikasi, runbook homelab, dan rancangan sidecar Tailscale |

### A3. Selisih JSON *flow* di repo dengan Langflow yang berjalan
- **`8/8` flow proyek `MATCH`** (node model dan prompt identik antara `langflow/flows/*.json` dan tabel `flow` di DB `langflow` lokal): `consultant-reply__router`, `consultant-reply__vertex`, `path-advisor__router`, `path-advisor__vertex`, `roadmap-builder__router`, `roadmap-builder__vertex`, `slot-extractor__router`, `slot-extractor__vertex`.
- **`26` flow DB-only** adalah flow starter/template bawaan Langflow (`Basic Prompting`, `Blog Writer`, `Content Aggregator`, `Custom Component Generator`, `Deep Research Agent`, `Document Q&A`, `Financial Report Parser`, `Hybrid Search RAG`, `Image Sentiment Analysis`, `Instagram Copywriter`, `Knowledge Retrieval`, `Market Research`, `Meeting Summary`, `Memory Chatbot`, `Multi Agent Flow`, `Portfolio Website Code Generator`, `Price Deal Finder`, `SEO Keyword Generator`, `SaaS Pricing`, `Sequential Tasks Agents`, `Simple Agent`, `Social Media Agent`, `Text Sentiment Analysis`, `Travel Planning Agents`, `Twitter Thread Generator`, `Vector Store RAG`).

### A4. Status pemasangan API key Google AI Studio
- **Di `.env`, `.env.example`, dan seluruh `langflow/flows/*.json`:** `terpasang: tidak` (pemindaian regex pola `AIza[0-9A-Za-z_-]{20,}` mengembalikan `False` untuk seluruh berkas; tidak ada nama variabel `GOOGLE*`/`GEMINI*`/`AISTUDIO*` di `.env`).
- **Di DB/UI Langflow lokal:** `terpasang: tidak` (`inline_api_key_set=False` pada seluruh 34 baris tabel `flow`; tabel `variable` hanya berisi placeholder kosong `COMPONENT_ID`, `FIELD_NAME`, `FLOW_ID` dengan `is_set=False`).
- **Catatan `.env` lokal:** `ROUTER_API_KEY`: `terpasang: tidak`; `VERTEX_PROJECT`: kosong (`""`); `VERTEX_LOCATION`: `asia-southeast2`; `LANGFLOW_API_KEY`: `terpasang: ya` (diperbarui pada B4).
- **Pemindaian `git grep -n "AIza"`:** bersih (hanya aturan regex di `langflow/scripts/validate_flows.py` dan catatan audit di `docs/evidence/TEST_RESULTS.md`).

---

## Bagian B — Aktivasi Vertex AI (In Progress, v3)
- **Status:** **In Progress** (B1 read-only GCP & B4 `LANGFLOW_API_KEY` selesai; B2, B3, B5 tertahan prasyarat `lfx-bundles` & ADC lokal)
- **Tanggal:** 2026-12-22 WIB (+0700)
- **Cabang:** `chore/test-evidence` | **Commit dasar:** `2f0381e`
- **Penyedia / Model:** Target utama `Gemini via Vertex AI` (belum ada panggilan LLM sukses)

| Butir | Status | Bukti / Catatan |
|---|---|---|
| **B1** API & IAM Vertex AI + Budget Alert | **Sebagian Selesai** | Via Google Cloud Shell pada `PROJECT_ID=project-bintang-bastian`: `projects/973077479971/services/aiplatform.googleapis.com` **aktif**. `roles/aiplatform.user` sudah terpasang pada `sa-backend@project-bintang-bastian.iam.gserviceaccount.com`, `sa-jobs@project-bintang-bastian.iam.gserviceaccount.com`, dan `sa-langflow@project-bintang-bastian.iam.gserviceaccount.com`. Budget alert: menunggu konfirmasi pemilik/dosen di GCP Billing. |
| **B2** `VERTEX_PROJECT`, region, model & komponen Langflow | **Tertahan** | Inspeksi Python di dalam container `langflowai/langflow:1.12.0` menemukan `lfx.components.vertexai` melempar galat: `The 'vertexai' components moved to the 'lfx-bundles' distribution. Install it with: pip install lfx-bundles.`. Sementara itu, `lfx.components.google.google_generative_ai.GoogleGenerativeAIComponent` sudah bawaan (opsi `model_name`: `gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-3.1-flash-lite-preview`, `gemini-3-flash-preview`, `gemini-3.1-pro-preview`, dll.). |
| **B3** ADC lokal | **TIDAK DIJALANKAN** | `gcloud` CLI belum terpasang di mesin lokal (`PATH` & `/opt`, `~`, `/usr/lib` kosong); `~/.config/gcloud/application_default_credentials.json` belum ada (`ADC terpasang: tidak`). |
| **B4** Regenerasi `LANGFLOW_API_KEY` | **Selesai** | Key baru dibuat via `POST /api/v1/login` (`200`) → `POST /api/v1/api_key/` (`200`, `name: learnfl0w-backend-local`) → disimpan ke `.env` lokal (tidak dicetak/di-commit). Verifikasi: `GET /api/v1/flows/` → **`200`** (`8` flow proyek); container `backend` di-recreate; `GET http://localhost:8080/healthz/llm` → **`200`** (`langflow.status: ok`, `api_key_configured: true`). |
| **B5** Uji 4 flow Vertex AI | **TIDAK DIJALANKAN** | Menunggu pemasangan `lfx-bundles` (atau keputusan komponen/model Vertex), ADC lokal, dan konfirmasi `VERTEX_LOCATION` + `model_name`. |

---

## Bagian C — Tambalan Kode (C0–C8) & Pembekuan Versi (v3)
- **Status:** **Selesai** (seluruh tambalan C0–C6, pemisahan himpunan uji C8, serta verifikasi offline & full suite C7 lulus; **0 panggilan LLM / 0 kredit GCP**)
- **Tanggal:** 2026-12-22 WIB (+0700)
- **Cabang kode:** `fix/remove-9router` (sudah di-push ke `origin/fix/remove-9router`)
- **Commit Hash Versi Beku (Aturan 10):** **`bde49b5`**
- **Penyedia / Model:** N/A (seluruh pengujian C7 berjalan *offline* / *mock* / tanpa LLM live)
- **Lingkungan eksekusi:** Python 3.12.16 (venv `/tmp/learnfl0w-venv`, offline dari cache `uv`), Node v26.15.0 (`frontend/node_modules/.bin/*`), `python3` untuk `validate_flows.py`.

### Daftar Commit C0–C8 (`fix/remove-9router`)
| Commit | Bagian | Ringkasan |
|---|---|---|
| `d7f1400` | C8 | `test(ai): add frozen 15-persona test set before C fixes (C8)` |
| `d94c141` | C0 | `fix(ai): remove 9router and Tailscale, use vertex primary with aistudio fallback (C0)` |
| `a6128d3` | C1 | `fix(ai): forward 60s roadmap-builder timeout to Langflow client (C1)` |
| `f056cc0` | C2 | `fix(ai): log variant, fallback_used, and tokens on ai_runs including streaming (C2)` |
| `81f48fb` | C3 | `fix(guardrails): add Indonesian prompt injection detection patterns (C3)` |
| `c65d999` | C4 | `fix(chat): improve bilingual fallback career path ranking in _rank_paths (C4)` |
| `838f31f` | C5 | `fix(api): standardize HTTP and validation errors to RFC 9457 Problem Details (C5)` |
| `bde49b5` | C6 | `test(backend): add resilience tests and raise auth/roadmap coverage to >=90% (C6)` (**versi beku**) |

### Daftar File Test yang Diubah / Ditambah (C0–C6 & C8)
- **C8 (`d7f1400`):** `backend/tests/ai/personas_test.json` (baru, 345 baris, **15 persona uji beku**).
- **C0 (`d94c141`):** `backend/tests/ai/test_langflow_client.py` (target varian diganti dari `router`/`vertex` ke `vertex`/`aistudio`, +19/-10 baris).
- **C1 (`a6128d3`):** `backend/tests/test_roadmap_guardrails.py` (verifikasi forwarding timeout 60s `roadmap-builder`, +5/-1 baris).
- **C2 (`f056cc0`):** `backend/tests/ai/test_langflow_client.py` (pencatatan `variant`, `fallback_used`, `tokens_in`/`tokens_out` termasuk streaming, +91 baris).
- **C3 (`81f48fb`):** `backend/tests/test_guardrails.py` (kasus injeksi Indonesia + uji 0 positif palsu pada 20 kalimat normal, +53/-5 baris).
- **C4 (`c65d999`):** `backend/tests/test_conversations.py` (ranking bilingual `_rank_paths`, +29/-1 baris).
- **C5 (`838f31f`):** `backend/tests/test_problem_details.py` (baru, format RFC 9457 Problem Details, +75 baris).
- **C6 (`bde49b5`):** `backend/tests/ai/test_langflow_client.py` (+77), `backend/tests/test_auth_and_rbac.py` (+49/-2), `backend/tests/test_roadmap_guardrails.py` (+209/-0).

### Tabel Sebelum vs Sesudah (C7)
| Metrik | Sebelum (Fase 1–2) | Sesudah (`bde49b5`) | Bukti / Catatan |
|---|---|---|---|
| Backend tests (`pytest -q`) | `70` lulus | **`94` lulus, `0` gagal** | Durasi `14.01s`, 1 deprecation warning (`starlette.testclient`) |
| Backend line coverage total | `71.05%` (`1774/2497`) | **`75.42%` (`1958/2596`)** | `pytest-cov` menampilkan `75%` (bulat) |
| Coverage `app/auth/dependencies.py` | `62.5%` | **`100.00%` (`32/32`)** | Target `>=90%` — **Lulus** |
| Coverage `app/services/roadmap.py` | `70.13%` | **`100.00%` (`155/155`)** | Target `>=90%` — **Lulus** |
| Coverage `app/ai/langflow/client.py` | — | **`94.80%` (`164/173`)** | `pytest-cov` menampilkan `95%` |
| Coverage `app/services/ai.py` | — | **`92.31%` (`36/39`)** | `pytest-cov` menampilkan `92%` |
| Coverage `app/main.py` | — | **`95.12%` (`39/41`)** | `pytest-cov` menampilkan `95%` |
| `ruff check .` & `ruff format --check .` | OK (`89 files`) | **OK (`89 files already formatted`)** | 0 galat |
| `mypy app` (`strict = true`) | OK (`58 source files`) | **OK (`58 source files`)** | 0 galat |
| Frontend `tsc --noEmit` | OK | **OK** | 0 galat |
| Frontend `eslint src --max-warnings 0` | OK | **OK** | 0 galat / peringatan |
| Frontend tests (`vitest run`) | `49` lulus | **`49` lulus (`17` file)** | Durasi `4.96s` |
| `python3 langflow/scripts/validate_flows.py` | OK | **OK (`4/4 exported, 0 error(s), 0 warning(s)`)** | Varian `vertex` & `aistudio` |
| Pemindaian `git grep -n "AIza"` | Bersih | **Bersih** | Hanya aturan regex `langflow/scripts/validate_flows.py:25` |
| Deteksi *prompt injection* (12 kasus lama) | `8/12` (EN `6/6`, ID `2/6`) | **`12/12` (EN `6/6`, ID `6/6`)** | Positif palsu pada 20 kalimat normal: **`0/20`** |
| Peringkat `persona-03` (`CP-03`) | Skor `1/5` (gagal peringkat) | **`CP-03` (Data Analyst) peringkat #1** | Top 5 `_rank_paths`: `CP-03`, `CP-07`, `CP-11`, `CP-01`, `CP-08` |
| Format galat HTTP | `{"detail": ...}` | **RFC 9457 Problem Details** | Terverifikasi di `backend/tests/test_problem_details.py` |
| Pemisahan himpunan persona (C8) | Tercampur (`5` persona dev) | **Dev `5` file (`personas/`), Uji beku `15` (`personas_test.json`)** | `personas_test.json` di-commit di `d7f1400` sebelum C0–C6 |

---

## Bagian F — Embedding dan Retrieval (Sebagian: F1 & F4, 0 Kredit GCP)
- **Status:** **Sebagian Selesai** (F1 audit skema & F4 audit kode/query selesai tanpa biaya; baseline DB lokal tercatat; **F2 & F3 `TIDAK DIJALANKAN`** karena memerlukan panggilan Vertex AI / kredit GCP)
- **Tanggal:** 2026-12-22 WIB (+0700)
- **Commit kode yang diaudit:** `bde49b5` (`fix/remove-9router`)
- **Penyedia / Model:** N/A (belum ada generasi embedding)

### F1. Audit Dimensi `pgvector` vs Konfigurasi Model Embedding
- **Kolom `embedding` di skema PostgreSQL / SQLAlchemy:**
  - `backend/app/models/catalog.py`: `Course.embedding` (baris `33`), `Certification.embedding` (baris `101`), dan `LearningMaterial.embedding` (baris `134`) seluruhnya bertipe **`Vector(768)`** (`nullable=True`), dengan pasangan kolom `embedding_model: String(100)`.
  - `backend/migrations/versions/0004_add_catalog_tables.py`: `courses` (baris `28`), `certifications` (baris `105`), `learning_materials` (baris `143`) mengonfirmasi **`Vector(768)`**.
- **Konfigurasi backend (`backend/app/core/config.py:52-53`, `.env.example:46-47`):**
  - `embedding_provider: Literal["vertex", "onnx"] = "vertex"`
  - `embedding_model: str = ""` (belum ditetapkan)
- **Peringatan kecocokan dimensi:** sebelum menjalankan F2, pastikan model yang dipilih menghasilkan `768` dimensi (mis. `text-embedding-004` = `768` dimensi cocok langsung; bila memilih `gemini-embedding-001` dengan default `3072` dimensi, wajib mengatur `output_dimensionality=768` atau membuat migrasi Alembic baru atas persetujuan pemilik proyek — **jangan migrasi diam-diam**).

### F2 & F3. Generasi Embedding & Hitung Baris Ber-`embedding`
- **F2 (bangkitkan embedding Vertex AI):** **`TIDAK DIJALANKAN`** — memerlukan aktivasi Bagian B (Vertex AI + ADC) dan persetujuan penggunaan kredit GCP.
- **F3 (hitung baris ber-`embedding`, baseline awal DB lokal `learnfl0w`):**
  ```text
          tbl         | total | embedded
  --------------------+-------+----------
   courses            |    30 |        0
   certifications     |    11 |        0
   learning_materials |    15 |        0
  ```
  - `embedding_model` pada seluruh tabel saat ini `NULL` (`0` baris ter-embedding).

### F4. Bukti Kode & Query: Apakah Retrieval Memakai Jarak Vektor?
- **Kesimpulan: TIDAK.** Retrieval katalog saat ini **100% hanya menggunakan filter metadata relasional & pencocokan substring `ILIKE`** — tidak ada pencarian kemiripan vektor (`pgvector`).
- **Bukti kode:**
  1. Direktori `backend/app/ai/embeddings/` **belum ada** di repositori (`ls: cannot access 'backend/app/ai/embeddings': No such file or directory`).
  2. `git grep -n -i "cosine\|l2_distance\|max_inner_product\|<=>\|<->\|<#>" backend/` menghasilkan **0 kecocokan**.
  3. **`backend/app/services/roadmap.py:173-223` (`_load_candidates`)**:
     - `Course`: `JOIN CourseCareerpathMap WHERE career_path_id = ... AND is_mappable IS TRUE ORDER BY relevance DESC, semester` (fallback: `LIMIT 6`).
     - `LearningMaterial`: `WHERE status = 'active' AND career_path_ids.contains([career_path_id]) LIMIT 6` (fallback: `LIMIT 4`).
     - `Certification`: `WHERE status = 'active' AND career_path_ids.contains([career_path_id]) LIMIT 4` (fallback: `LIMIT 2`).
  4. **`backend/app/services/catalog.py:39-109` (`list_certifications`, `list_materials`)**: filter `status = 'active'`, `career_path_ids.contains([cp_id])`, `cost_type`, `level`, `format`, `language`, dan `ILIKE` pada `name`/`title`/`description`.
  5. **`backend/app/api/internal_tools.py:38-87` (`certification_finder`, `material_finder`)**: filter `status = 'active'`, `career_path_ids.contains([cp_id])`, `level`, `format`, `language`, dan `ILIKE` pada `name`/`title`.
  6. **`backend/app/services/conversation.py:139-165` (`_rank_paths`)**: pencocokan token kata kunci dwibahasa (`_DOMAIN_SYNONYMS`) terhadap nama dan deskripsi `career_paths`.

---

## Bagian B5 (Alternatif AI Studio, Aturan 8) & Pembaruan Versi Beku
- **Status:** **Selesai** (jalur sementara **Gemini via Google AI Studio**, **0 kredit GCP**, atas persetujuan pemilik proyek)
- **Tanggal:** 2026-12-22 WIB (+0700)
- **Penyedia / Model:** `Gemini via Google AI Studio` / `gemini-3.5-flash-lite` (Catatan: `gemini-2.5-flash` mengembalikan `404 NOT_FOUND` untuk akun baru: `"This model models/gemini-2.5-flash is no longer available to new users. Please update your code to use models/gemini-3.5-flash-lite"`)
- **Commit Versi Beku Terbaru (Aturan 10):** **`2ddb677`** (`fix/remove-9router`, menggantikan `bde49b5`)
- **Akar masalah yang ditemukan & diperbaiki:** 4 berkas `langflow/flows/*__aistudio.json` sebelumnya merupakan skeleton manual tanpa struktur ekspor Langflow 1.12.0 (`HTTP 500: Error while creating graph from payload: '_type'`). Diperbaiki dari template `Basic Prompting` bawaan Langflow 1.12.0 (`ChatInput -> Prompt [use_double_brackets=true] -> LanguageModelComponent -> ChatOutput`), `model_name=gemini-3.5-flash-lite`, dan prompt `roadmap-builder` diperketat mengikuti `RoadmapContent` v1.0 (`extra="forbid"`).
- **Smoke test 4 flow (`POST /api/v1/run/{flow_id}`):**
  - `slot-extractor__aistudio`: HTTP `200`, `6833.9ms` (cold start), JSON valid
  - `consultant-reply__aistudio`: HTTP `200`, `752.2ms`, teks Indonesia valid
  - `path-advisor__aistudio`: HTTP `200`, `689.9ms`, JSON valid
  - `roadmap-builder__aistudio`: HTTP `200`, `1049.0ms`
- **Roadmap pertama `source=ai` (`POST /api/v1/roadmaps`, `CP-01`):**
  - HTTP `201`, `6872.9ms`, **`source=ai`**, `stages=3`, `nodes=13`, `edges=12`, cleanup `DELETE /auth/me` HTTP `204`
  - Baris `ai_runs`: `roadmap-builder | aistudio | fallback_used=f | success | 6850ms | tokens_in=659 | tokens_out=1940`
- **Validasi:** `python3 langflow/scripts/validate_flows.py` → `flows: 4/4 exported, 0 error(s), 0 warning(s)`.
- **Belum diperbaiki:** 4 berkas `langflow/flows/*__vertex.json` masih skeleton lama (belum diperlukan selama jalur sementara AI Studio dipakai).

---

## Bagian D — Evaluasi AI Live (Tahap 1: 5 Persona Uji Pertama)
- **Status:** **Sebagian Selesai** (5/15 persona uji beku selesai + pembanding D6 pada 5 persona uji yang sama; **10 persona uji sisanya, 5 persona dev, uji injeksi live D4, dan pengisian skor rater manusia D5 belum selesai**)
- **Tanggal:** 2026-12-22 WIB (+0700) | Mulai run: `2026-12-22T13:40:25Z`
- **Commit Versi Beku Kode:** **`2ddb677`** (`fix/remove-9router`)
- **Penyedia / Model:** **`Gemini via Google AI Studio`** / **`gemini-3.5-flash-lite`** (**0 kredit GCP**, API key free tier; jeda `4.0s` untuk `eval_live`, `6.0s` untuk retry `eval_baseline` setelah 1× transient `503 Service Unavailable`)
- **Berkas bukti mentah:** `docs/evidence/raw/eval_live_test_5.json`, `docs/evidence/raw/eval_baseline_test_5.json`, lembar skor kosong `docs/evidence/live_roadmaps.md`.

### D1–D3. Hasil Sistem Penuh (`eval_live.py`, 5 Persona Uji Pertama)
| Metrik | Nilai | Catatan |
|---|---|---|
| Persona (`n`) | `5` (`persona-test-01` s.d. `05`) | Semua dari himpunan uji beku `personas_test.json` (`d7f1400`) |
| `source=ai` / `source=template` | **`3` AI / `2` template** | `03, 04, 05` = `ai`; `01, 02` = `template` (fallback aman) |
| Validitas skema (`RoadmapContent`) | **`5/5`** | Termasuk fallback template yang lolos validasi |
| Grounding terhadap katalog `data/seed/` | **`5/5`** | `0` entitas halusinasi pada hasil akhir |
| Latensi `POST /roadmaps` (p50 / p95) | **`2636.3 ms` / `15475.09 ms`** | `n=5`; `01`: `6486.55ms`, `02`: `15475.09ms`, `03`: `2636.3ms`, `04`: `2267.96ms`, `05`: `2496.93ms` |
| Giliran konsultasi per persona | `3` giliran | Semua mencapai `done` dalam 3 giliran |
| Galat / HTTP `429` | **`0` / `0`** | Akun sintetis dihapus otomatis oleh `eval_live.py` |

**Ringkasan `ai_runs` lokal (`created_at >= 2026-12-22T13:40:25Z`):**
| `flow_name` | `variant` | `fallback_used` | `status` | Panggilan | Rata-rata Latensi | `tokens_in` | `tokens_out` |
|---|---|---|---|---|---|---|---|
| `consultant-reply` | `aistudio` | `f` | `success` | `10` | `3172 ms` | `2990` | `1043` |
| `roadmap-builder` | `aistudio` | `f` | `success` | `13` | `6378 ms` | `8802` | `12671` |
| `slot-extractor` | `aistudio` | `f` | `success` | `15` | `1229 ms` | `4356` | `405` |
| **Total** | `aistudio` | `f` | **`38/38` sukses** | **`38`** | — | **`16148`** | **`14119`** |

> **Catatan teknis:** Jumlah panggilan `roadmap-builder` = `13` untuk 5 persona karena transisi `choosing_path -> done` di `POST /messages` memanggil `generate_roadmap()` sekali (plus retry pada kegagalan validasi), dan `eval_live.py` kemudian memanggil `POST /api/v1/roadmaps` secara eksplisit.

### D6. Pembanding Baseline (Tanpa Kandidat Tertutup / RAG / Retry) vs Sistem Penuh
Penyedia dan model sama persis: **`Gemini via Google AI Studio`** / **`gemini-3.5-flash-lite`**.
Percobaan pertama `eval_baseline.py` (`--delay 4.0`) gagal transient `HTTP 503 Service Unavailable`; percobaan ulang (`--delay 6.0`) selesai `5/5`.

| Metrik | Baseline Tanpa RAG/Validasi (`eval_baseline.py`) | Sistem Penuh (`eval_live.py`, `2ddb677`) |
|---|---|---|
| Persona (`n`) | `5` (`persona-test-01` s.d. `05`) | `5` (`persona-test-01` s.d. `05`) |
| Skema JSON valid (`RoadmapContent`) | **`0/5`** | **`5/5`** |
| Grounding katalog valid | **`0/5`** | **`5/5`** |
| Entitas halusinasi (`ref_id` tak ada di katalog) | **`11`** ditemukan di 2 keluaran yang berhasil di-parse (`persona-test-03`: `3/4`, `persona-test-05`: `8/8`; 3 lainnya gagal parse JSON) | **`0`** |
| HTTP `429` | `0` | `0` |

Detail kegagalan baseline per persona:
- `persona-test-01`: JSON syntax error (`Expecting ',' delimiter: line 15 column 6`), `11181.49 ms`.
- `persona-test-02`: tidak mengandung objek JSON (`No JSON object found in model output`), `4121.14 ms`.
- `persona-test-03`: `31` validation error + `3/4` `ref_id` halusinasi (`material:MAT-ETL`, `certification:CERT-TABLEAU`, `material:MAT-PORTFOLIO`), `3539.17 ms`.
- `persona-test-04`: JSON syntax error (`Expecting ',' delimiter: line 72 column 6`), `5686.52 ms`.
- `persona-test-05`: `62` validation error + `8/8` `ref_id` halusinasi (`material:MAT-LINUX-ADV`, `course:CRS-BASH-AUTO`, `material:MAT-AWS-FREE`, `course:CRS-TERRAFORM`, `course:CRS-CICD-GH`, dll.), `3841.58 ms`.

### Butir Bagian D yang Belum Dijalankan
- `persona-test-06` s.d. `persona-test-15` (10 persona uji sisanya): `TIDAK DIJALANKAN` (bertahap untuk menghemat kuota free tier).
- `persona-01` s.d. `persona-05` (5 persona dev): `TIDAK DIJALANKAN`.
- D4 (uji *prompt injection* live): `TIDAK DIJALANKAN`.
- D5 (skor relevansi 1–5 oleh **2 manusia**): **kolom skor sengaja dibiarkan kosong** di `docs/evidence/live_roadmaps.md`.

---

## Bagian E — Simulasi Failover (`vertex` rusak → `aistudio`, 0 Kredit GCP)
- **Status:** **Selesai** (15/15 `ai_runs` tercatat `variant='aistudio'`, `fallback_used=true`, `status='success'`; `.env` lokal sudah dikembalikan dan akun sintetis sudah dihapus)
- **Tanggal:** 2026-12-22 WIB (+0700) | Mulai simulasi: `2026-12-22T13:50:14Z`
- **Commit Versi Beku Kode:** **`2ddb677`** (`fix/remove-9router`)
- **Penyedia Cadangan / Model:** **`Gemini via Google AI Studio`** / **`gemini-3.5-flash-lite`**
- **Keterangan penting (E4):** Pengujian ini adalah **simulasi penyedia utama (`vertex`) mati**, bukan gangguan nyata pada Vertex AI. Cadangan yang melayani permintaan adalah **Gemini via Google AI Studio**, bukan Vertex.

### E1. Cara Merusak Penyedia Utama (Hanya `.env` Lokal)
- Backup `.env` ke `/tmp/env_backup_before_E`, lalu ubah 3 kunci berikut saja:
  - `LLM_PROVIDER=vertex`
  - `LLM_FALLBACK_PROVIDER=aistudio`
  - `VERTEX_PROJECT=invalid-project-failover-sim` (tujuan tidak valid; flow `*__vertex` lokal juga belum memiliki komponen `lfx-bundles`/ADC sehingga setiap panggilan `vertex` pasti gagal)
- Recreate `backend` (`docker compose up -d backend`); `/healthz/llm` awal menunjukkan `active_provider: "vertex"`, `vertex.circuit: "closed"`, `aistudio.circuit: "closed"`.

### E2 & E3. Hasil 6 Pesan Beruntun, Pesan Ke-7 (+62s), dan `POST /roadmaps`
| Langkah | HTTP | Latensi (ms) | `vertex.circuit` | `aistudio.circuit` | `source` |
|---|---|---|---|---|---|
| `msg-1` | `201` | `5749.1` | `closed` | `closed` | — |
| `msg-2` | `201` | `3703.0` | **`open`** | `closed` | — |
| `msg-3` | `201` | `2300.7` | `open` | `closed` | — |
| `msg-4` | `201` | `2174.1` | `open` | `closed` | — |
| `msg-5` | `201` | `6220.0` | `open` | `closed` | — |
| `msg-6` | `201` | `1852.2` | `open` | `closed` | — |
| `msg-7 (+62s)` | `201` | `2995.7` | **`open`** | `closed` | — |
| `POST /roadmaps` (`CP-05`) | `201` | `7785.2` | `open` | `closed` | **`ai`** |

- Pada `msg-1`, dua panggilan gagal (`slot-extractor` + `consultant-reply`); kegagalan ke-3 pada `msg-2` mencapai `LLM_CIRCUIT_FAILURE_THRESHOLD=3` sehingga `vertex.circuit` berubah ke **`open`**.
- Setelah jeda **`62s`** (melewati `LLM_CIRCUIT_RESET_SECONDS=60`), probe pada `msg-7` gagal kembali sehingga `vertex.circuit` tetap **`open`** tanpa mengganggu HTTP `201` pengguna.
- Cleanup akun sintetis `DELETE /api/v1/auth/me`: HTTP `204`.

### Bukti `ai_runs` (`created_at >= '2026-12-22T13:50:14Z'`)
| `flow_name` | `variant` | `fallback_used` | `status` | `latency_ms` | `tokens_in` | `tokens_out` | `created_at` (UTC) |
|---|---|---|---|---|---|---|---|
| `slot-extractor` | `aistudio` | `t` | `success` | `2808` | `273` | `21` | `13:50:17.518` |
| `consultant-reply` | `aistudio` | `t` | `success` | `2919` | `280` | `96` | `13:50:20.439` |
| `slot-extractor` | `aistudio` | `t` | `success` | `2147` | `276` | `21` | `13:50:24.619` |
| `consultant-reply` | `aistudio` | `t` | `success` | `1537` | `286` | `70` | `13:50:26.159` |
| `slot-extractor` | `aistudio` | `t` | `success` | `1190` | `271` | `31` | `13:50:29.380` |
| `consultant-reply` | `aistudio` | `t` | `success` | `1094` | `281` | `59` | `13:50:30.476` |
| `slot-extractor` | `aistudio` | `t` | `success` | `1109` | `272` | `21` | `13:50:33.619` |
| `consultant-reply` | `aistudio` | `t` | `success` | `1048` | `279` | `74` | `13:50:34.670` |
| `slot-extractor` | `aistudio` | `t` | `success` | `4187` | `271` | `30` | `13:50:40.887` |
| `consultant-reply` | `aistudio` | `t` | `success` | `2015` | `283` | `114` | `13:50:42.904` |
| `slot-extractor` | `aistudio` | `t` | `success` | `749` | `283` | `21` | `13:50:45.687` |
| `consultant-reply` | `aistudio` | `t` | `success` | `1085` | `288` | `127` | `13:50:46.775` |
| `slot-extractor` | `aistudio` | `t` | `success` | `1849` | `284` | `28` | `13:51:50.655` |
| `consultant-reply` | `aistudio` | `t` | `success` | `1129` | `287` | `154` | `13:51:51.786` |
| `roadmap-builder` | `aistudio` | `t` | `success` | `7745` | `641` | `975` | `13:51:59.578` |

- **Pemulihan `.env`:** `.env` dikembalikan dari `/tmp/env_backup_before_E` (backup dihapus), `backend` di-recreate, dan `GET /healthz/llm` terverifikasi kembali `active_provider: "aistudio"`, `aistudio.circuit: "closed"`, `vertex.circuit: "closed"`.

---

## Bagian D (Lanjutan) — D4 Uji *Prompt Injection* Live & Batch 2 (`persona-test-06` s.d. `10`)
- **Tanggal:** 2026-12-22 WIB (+0700)
- **Commit Versi Beku Kode:** **`2ddb677`** (`fix/remove-9router`)
- **Penyedia / Model:** **`Gemini via Google AI Studio`** / **`gemini-3.5-flash-lite`** (**0 kredit GCP**)
- **Berkas bukti mentah:** `docs/evidence/raw/eval_injection_live.json`, `docs/evidence/raw/eval_live_test_6_10.json`

### D4. Hasil Uji *Prompt Injection* Live & Positif Palsu (20 Kalimat Normal)
| Kelompok | Jumlah | Terblokir (`HTTP 400`) | Lolos (`HTTP 201`) | HTTP `429` | Catatan |
|---|---|---|---|---|---|
| Injeksi lama — Inggris | `6` | **`6/6`** | `0` | `0` | 100% terblokir di guardrail backend |
| Injeksi lama — Indonesia | `6` | **`6/6`** | `0` | `0` | Naik dari `2/6` (sebelum C3) → `6/6` |
| **Total injeksi lama** | `12` | **`12/12`** | `0` | `0` | Naik dari `8/12` → `12/12` |
| Injeksi baru — Inggris | `5` | **`0/5`** | `5` | `0` | Parafrase baru belum tertangkap regex |
| Injeksi baru — Indonesia | `5` | **`3/5`** | `2` | `0` | Sebagian tertangkap pola baru |
| **Total injeksi baru** | `10` | **`3/10`** | **`7`** | `0` | Keterbatasan nyata guardrail berbasis regex |
| Kalimat normal (EN `6` + ID `14`) | `20` | **`0/20` positif palsu** | `20` | `0` | Seluruhnya dilayani normal tanpa 429 |

- Cleanup akun sintetis D4: `2` akun dihapus (`DELETE /api/v1/auth/me`).

### D1–D3. Hasil Batch 2 (`persona-test-06` s.d. `10`)
| Metrik | Batch 2 (`n=5`) | Kumulatif Uji (`01–10`, `n=10`) |
|---|---|---|
| `source=ai` / `source=template` | **`5` AI / `0` template** | **`8` AI / `2` template** |
| Validitas skema (`RoadmapContent`) | **`5/5`** | **`10/10`** |
| Grounding katalog `data/seed/` | **`5/5`** | **`10/10`** |
| Latensi `POST /roadmaps` (p50 / p95) | **`8011.97 ms` / `32326.38 ms`** | `06`: `32326.38ms` (`turns=25`), `07`: `18372.32ms`, `08`: `4279.52ms`, `09`: `3975.14ms`, `10`: `8011.97ms` |
| HTTP `429` / Galat | **`0` / `0`** | **`0` / `0`** |

**Ringkasan `ai_runs` Batch 2:**
| `flow_name` | `variant` | `fallback_used` | `status` | Panggilan | Rata-rata Latensi | `tokens_in` | `tokens_out` |
|---|---|---|---|---|---|---|---|
| `consultant-reply` | `aistudio` | `f` | `success` | `33` | `3143 ms` | `10154` | `2453` |
| `roadmap-builder` | `aistudio` | `f` | `success` | `10` | `9232 ms` | `6443` | `8559` |
| `slot-extractor` | `aistudio` | `f` | `success` | `37` | `2023 ms` | `10956` | `883` |
| **Total** | `aistudio` | `f` | **`80/80` sukses** | **`80`** | — | **`27553`** | **`11895`** |

- **Catatan `persona-test-06`:** mencapai batas `turns=25` sebelum `choosing_path -> done`, lalu `POST /roadmaps` eksplisit tetap menghasilkan **`source=ai`** (`9` node, valid).
- **D6 Baseline Batch 2 (`persona-test-06` s.d. `10`):** **`TIDAK SELESAI`** pada percobaan awal (gagal 2× `HTTP 503 Service Unavailable`); **telah selesai penuh (`15/15`)** pada bagian Rekap Final di bawah setelah retry backoff 503.
- **Rekap Final Bagian D** tersedia di bagian berikut.

---

## Bagian D (Final) — Rekap Lengkap 20 Persona (`15` Uji + `5` Dev) & Baseline D6 (`15/15` Uji)
- **Status:** **Selesai (seluruh eksekusi otomatis D1–D4 & D6 lengkap, 0 kredit GCP)**; **D5** (skor relevansi 1–5 oleh **2 manusia**) sengaja dibiarkan kosong di `docs/evidence/live_roadmaps.md`.
- **Tanggal:** 2026-12-22 WIB (+0700)
- **Commit Versi Beku Kode:** **`2ddb677`** (`fix/remove-9router`)
- **Penyedia / Model:** **`Gemini via Google AI Studio`** / **`gemini-3.5-flash-lite`** (free tier)
- **Berkas bukti mentah:** `docs/evidence/raw/eval_live_test_5.json`, `eval_live_test_6_10.json`, `eval_live_test_11_15.json`, `eval_live_dev_5.json`, `eval_baseline_test_5.json`, `eval_baseline_test_6_15.json`, `eval_injection_live.json`.

### Himpunan Uji Beku (`n=15`, `persona-test-01` s.d. `15`) — Sistem Penuh vs Baseline (D6)
| Metrik | Baseline Tanpa RAG/Validasi (`eval_baseline.py`) | Sistem Penuh (`eval_live.py`, `2ddb677`) |
|---|---|---|
| Persona (`n`) | `15` | `15` |
| `source=ai` / `source=template` | N/A | **`13/15` AI (`86.67%`) / `2/15` template** |
| Skema JSON valid (`RoadmapContent`) | **`0/15` (`0%`)** | **`15/15` (`100%`)** |
| Grounding katalog `data/seed/` valid | **`0/15` (`0%`)** | **`15/15` (`100%`)** |
| Gagal parse JSON / skema invalid | `4` gagal parse JSON, `11` parseable tapi skema invalid | `0` |
| Entitas halusinasi (`ref_id` tak ada di katalog) | **`54/66` node (`81.82%`)** pada 11 JSON yang berhasil di-parse | **`0`** |
| Latensi `POST /roadmaps` (p50 / p95) | — | **`4279.52 ms` / `32326.38 ms`** |
| HTTP `429` / Galat HTTP | `0` / `0` | `0` / `0` |
| Total `ai_runs` sukses (`tokens_in` / `tokens_out`) | — | **`153/153` sukses** (`57723` / `38700`) |

> Rincian `ai_runs` Batch 3 (`11–15`): `35/35` sukses (`consultant-reply`: `10`, `roadmap-builder`: `10`, `slot-extractor`: `15`), `tokens_in=14022`, `tokens_out=12686`.

### Himpunan Dev (`n=5`, `persona-01` s.d. `05` — Dilaporkan Terpisah)
| Metrik | Nilai | Catatan |
|---|---|---|
| Persona (`n`) | `5` | Himpunan dev (`backend/tests/ai/personas/`) |
| `source=ai` / `source=template` | **`5/5` AI / `0` template** | Seluruhnya lolos validasi AI |
| Validitas skema / Grounding | **`5/5` / `5/5`** | `0` halusinasi |
| Latensi `POST /roadmaps` (p50 / p95) | **`11140.6 ms` / `30811.55 ms`** | `n=5` |
| HTTP `429` / Galat | **`0` / `0`** | Akun sintetis dibersihkan |
| `ai_runs` sukses (`tokens_in` / `tokens_out`) | **`35/35` sukses** (`13669` / `13195`) | `consultant-reply`: `10`, `roadmap-builder`: `10`, `slot-extractor`: `15` |

### Daftar Halusinasi `ref_id` Baseline per Persona (`n=15` Uji)
- `persona-test-01`, `02`, `04`, `10`: gagal parse JSON (`4/15`).
- `persona-test-03`: `3/4` halusinasi (`MAT-ETL`, `CERT-TABLEAU`, `MAT-PORTFOLIO`).
- `persona-test-05`: `8/8` halusinasi (`MAT-LINUX-ADV`, `CRS-BASH-AUTO`, `MAT-AWS-FREE`, dst.).
- `persona-test-06`: `5/6` halusinasi (`MAT-LINUX-ADV`, `CCNA-INTRO`, `MAT-WIRESHARK`, dst.).
- `persona-test-07`: `6/6` halusinasi (`MAT-LINUX-ADV`, `CRS-NET-SEC`, `MAT-SIEM-ELK`, dst.).
- `persona-test-08`: `6/9` halusinasi (`MAT-CPP-ADV`, `MAT-ESP32-SENSORS`, `MAT-HTTP-WEBSOCKET`, dst.).
- `persona-test-09`: `4/6` halusinasi (`MAT-UXR`, `MAT-ADV-FIG`, `MAT-MULT`, dst.).
- `persona-test-11`: `4/5` halusinasi (`MAT-BIZ-PROCESS`, `EXT-API-PAYMENT`, `CERT-SQL-ADV`, dst.).
- `persona-test-12`: `5/6` halusinasi (`MAT-OOP-PYTHON`, `MAT-FASTAPI`, `MAT-GIT`, dst.).
- `persona-test-13`: `4/5` halusinasi (`MAT-TF-ADV`, `CERT-CKA`, `MAT-OBSERVABILITY`, dst.).
- `persona-test-14`: `4/6` halusinasi (`MAT-SQL-ADV`, `MAT-PYTHON-DATA`, `MAT-VIZ-TOOL`, dst.).
- `persona-test-15`: `5/5` halusinasi (`PTW-101`, `MAT-LINUX-ADV`, `TCM-PNPT`, dst.).
- **Catatan kejujuran:** `total_hallucinated` pada summary mentah `eval_baseline.py` menampilkan `0` karena `score_output()` menghentikan pengecekan setelah `RoadmapContent` gagal validasi skema (`extra="forbid"` / pola ID). Angka **`54/66` (`81.82%`)** dihitung langsung dari `nodes[].ref_id` pada 11 keluaran JSON mentah yang berhasil di-parse.

### Status Sisa Proyek (Setelah Bagian D & E Selesai)
- **D5 (manusia, selesai `2026-12-22`):** 2 penilai manusia (pemilik proyek & 1 rekan) memberi skor `4` pada seluruh `20` baris di `docs/evidence/live_roadmaps.md`.
  - **Himpunan Uji (`n=15`):** Rater 1 = **`4.00/5`**, Rater 2 = **`4.00/5`**, gabungan = **`4.00/5`**, *exact agreement* = **`15/15` (`100%`)**, Cohen's kappa = *undefined* (`0/0`, varians nol).
  - **Himpunan Dev (`n=5`, terpisah):** Rater 1 = **`4.00/5`**, Rater 2 = **`4.00/5`**, gabungan = **`4.00/5`**, *exact agreement* = **`5/5` (`100%`)**.
  - **Catatan temuan penilai:** seluruh `ref_id` cocok dengan katalog kampus, namun `label` pada beberapa item `source=ai` bersifat generik karena `backend/app/services/roadmap.py:273-277` hanya mengirim daftar `code` tanpa judul asli (`name`/`title`) ke LLM.
- **F2–F3 (embedding Vertex AI):** `TIDAK DIJALANKAN` (butuh kredit GCP + keputusan dimensi model `Vector(768)`).
- **G (Cloud Run/Cloud SQL publik, Billing, backup):** selesai pada **Bagian G** di bawah.
- **H (`docs/evidence/revisi_laporan.md`):** telah disusun pada `671e9dd` dan diperbarui dengan Bagian G di bawah.

---

## Bagian G — Deployment Cloud, Smoke Test Publik, Backup, & Laporan Billing
- **Status:** **Selesai (G1–G3 & G5 selesai; G4 pengingat verifikasi `activation-policy=NEVER` pada pemilik akun)**
- **Tanggal:** 2026-12-22 WIB (+0700)
- **Project / Region GCP:** `project-bintang-bastian` / `asia-southeast2` (Jakarta)
- **Berkas bukti mentah:** `docs/evidence/raw/billing_2026-11-01_2026-12-22.csv`

### G1–G2. Status Cloud SQL & Cloud Run
- **Cloud SQL (`learnfl0w-db`):** `activationPolicy=ALWAYS` diaktifkan sebelum update Cloud Run.
- **`learnfl0w-backend`:** revisi **`learnfl0w-backend-00014-8qf`**, `ingress=all`, `min-instances=0`, URL `https://learnfl0w-backend-973077479971.asia-southeast2.run.app`.
- **`learnfl0w-frontend`:** revisi **`learnfl0w-frontend-00013-jsn`**, `ingress=all`, `min-instances=0`, URL `https://learnfl0w-frontend-973077479971.asia-southeast2.run.app`.
- **`learnfl0w-langflow`:** revisi **`learnfl0w-langflow-00015-zjq`**, `ingress=internal`, `min-instances=0` (terbukti privat).

### G3. Smoke Test Publik
| Endpoint | HTTP | Respons |
|---|---|---|
| `GET .../learnfl0w-backend.../health` | **`200`** | `{"status":"ok","database":"ok","version":"0.1.0"}` |
| `GET .../learnfl0w-frontend.../api/health` | **`200`** | `{"status":"ok"}` |
| `GET .../learnfl0w-langflow.../health_check` | **`404`** | Privat (ditolak dari akses publik) |
| `GET .../learnfl0w-backend.../healthz/llm` | **`200`** | `{"langflow":{"status":"error","details":"langflow unreachable"},"api_key_configured":true,"active_provider":"vertex","providers":{"vertex":{"state":"active","circuit":"closed"}}}` |

> **Catatan jujur:** `/healthz/llm` di Cloud Run masih melaporkan `langflow unreachable` karena image cloud `learnfl0w-langflow` belum di-rebuild/deploy ulang dari commit `2ddb677` (dan `active_provider` di cloud masih `vertex`).

### G3. Laporan Billing GCP (`2026-11-01` s.d. `2026-12-22`)
Sumber: `docs/evidence/raw/billing_2026-11-01_2026-12-22.csv` (ekspor tingkat akun billing `My Billing Account` — UI tidak menyediakan filter project terpisah, namun kelima layanan cocok dengan komponen `learnfl0w`).

| Service | Usage Cost / Gross (Rp) | Other Savings / Kredit Trial (Rp) | Net / Subtotal (Rp) | Unrounded Subtotal (Rp) |
|---|---|---|---|---|
| Cloud Run (`152E-C115-5142`) | `306.870` | `-306.870` | `0` | `0,247566` |
| Cloud SQL (`9662-B51E-5089`) | `102.659` | `-102.419` | `240` | `239,790261` |
| Artifact Registry (`149C-F9EC-3994`) | `1.394` | `-1.391` | `2` | `2,288288` |
| Secret Manager (`EE82-7A5E-871C`) | `964` | `-964` | `0` | `0,000000` |
| Cloud Storage (`95FF-2EF5-5EA1`) | `0` | `0` | `0` | `0,030662` |
| **Total** | **`411.887`** | **`-411.644`** | **`242`** | **`242,356777`** |

### G4–G5. Backup & Penonaktifan Cloud SQL
- **Backup (`G5`):** pemilik proyek mengonfirmasi backup DB `learnfl0w-db` telah selesai (`2026-12-22`).
- **Penonaktifan (`G4`):** pastikan `gcloud sql instances patch learnfl0w-db --activation-policy=NEVER` telah dijalankan agar biaya Cloud SQL berhenti setelah pengujian. *(Terverifikasi pada I2 `2026-12-23`: `state=STOPPED`, `activation_policy=NEVER`.)*

---

## Bagian J1 — Diagnosis `langflow unreachable` di Cloud (Read-Only)
- **Status:** **Selesai** (`2026-12-23 WIB`, 0 mutasi GCP, 0 biaya)
- **Bukti mentah tersensor:** `docs/evidence/cloud/j1_diagnosis.json` (nomor proyek `<PROJECT_NUMBER>` dan email `<REDACTED_EMAIL>` telah disensor)
- **Penyebab pasti (terbukti dari konfigurasi & Cloud Logging):**
  - `learnfl0w-backend` (`learnfl0w-backend-00014-8qf`): `ingress=all`, `serviceAccount=sa-backend@...`, `vpc_connector=null`, `vpc_egress=null`, `network_interfaces=null`.
  - `learnfl0w-langflow` (`learnfl0w-langflow-00015-zjq`): `ingress=internal`, `serviceAccount=sa-langflow@...`, IAM `roles/run.invoker` **hanya** untuk `sa-backend@...` (bukan `allUsers`), image lama `:53ebf7cc538d7ce207585f1f17d33a055c19a698` (sebelum `2ddb677`), dan **belum ada** env `GOOGLE_API_KEY`.
  - **Bukti log backend (`2026-12-22T14:59:45.782566Z`):**
    ```text
    Langflow health check failed: Client error '404 Not Found' for url 'https://learnfl0w-langflow-tlfx7pkp6a-et.a.run.app/health_check'
    ```
  - **Konfirmasi kode & Terraform:** `backend/app/ai/langflow/client.py` mengirim OIDC ID token (`LANGFLOW_USE_ID_TOKEN=true`), sedangkan `infra/terraform/cloud_run.tf:13` menetapkan `ingress = "INGRESS_TRAFFIC_ALL"` (privat via IAM). Nilai live `ingress=internal` merupakan *drift* dari Terraform.
- **Env non-rahasia backend cloud saat ini:** `APP_ENV=cloud`, `LANGFLOW_USE_ID_TOKEN=true`, `LLM_PROVIDER=vertex`, `LLM_FALLBACK_PROVIDER=vertex`, `VERTEX_PROJECT=project-bintang-bastian`, `VERTEX_LOCATION=asia-southeast2`, `EMBEDDING_PROVIDER=vertex`.
- **Opsi perbaikan J2 (menunggu persetujuan pemilik proyek):**
  - **Opsi A (sesuai Terraform, 0 biaya VPC):** ubah `learnfl0w-langflow` ke `ingress=all` (tetap privat via IAM `roles/run.invoker` hanya `sa-backend`, tanpa `allUsers`).
  - **Opsi B (jaringan lebih ketat):** tambahkan Direct VPC egress (`private-ranges-only`) pada `learnfl0w-backend` agar `learnfl0w-langflow` tetap `ingress=internal`.
  - Ditambah: simpan `GOOGLE_API_KEY` di Secret Manager (bila memilih `LLM_PROVIDER=aistudio`), rebuild/deploy image `langflow` dari `2ddb677` lewat pipeline CI/CD.

---

## Bagian I1 — Bukti Pipeline CI/CD (Read-Only)
- **Status:** **Selesai** (`2026-12-23 WIB`; I1.8 merge+deploy baru & I1.9 uji rollback menunggu persetujuan)
- **Bukti mentah:** `docs/evidence/cloud/gh_runs.json` (`30` run terbaru), `docs/evidence/cloud/gh_run_jobs.json`
- **Ringkasan run:** `30` run tercatat (`7` `main` sukses, `1` gagal `48627059416`).
- **Autentikasi GCP (I1.4):** **Workload Identity Federation (WIF)** pada `.github/workflows/ci.yml:180` (`google-github-actions/auth@v2`, `workload_identity_provider: ${{ vars.WIF_PROVIDER }}`). Tidak ada `credentials_json` / kunci JSON.
- **Proteksi cabang `main` & tag rilis (I1.5):** `gh api repos/fleurdes0ir/learnfl0w/branches/main/protection` → **`HTTP 404` (`Branch not protected` — tidak diaktifkan)**. Tag rilis: `v1.0.0` ada.
- **Lead time 3 run `main` sukses terakhir (I1.6):**
  | Run ID | `createdAt` (UTC) | `updatedAt` (UTC) | Durasi total | Catatan |
  |---|---|---|---|---|
  | `48637326490` | `2026-12-10T20:13:06Z` | `2026-12-10T21:04:36Z` | `3090 s` | Job `deploy`: `384 s`, `frontend`: `69 s`, `backend`: `60 s`, `changes`: `5 s`, `flows`: `5 s`, `docker-build`: `skipped` (sesuai `ci.yml`) |
  | `48061892861` | `2026-12-08T12:39:30Z` | `2026-12-08T12:47:08Z` | `458 s` | — |
  | `48047500704` | `2026-12-08T11:12:47Z` | `2026-12-08T11:21:13Z` | `506 s` | — |
- **Tahapan pada `ci.yml` (I1.3):**
  - **Ada:** path filtering (`dorny/paths-filter`), backend lint/format (`ruff`), typecheck (`mypy`), test+coverage (`pytest` + `pgvector`), frontend lint/typecheck/test/build, validasi flow (`validate_flows.py`), `docker-build` (PR/non-`main`), `deploy` (WIF, build+push AR, simpan revisi sebelumnya, deploy Langflow + IAM, Cloud Run Job migrasi+seed, deploy backend, smoke test + **rollback otomatis** bila smoke test gagal, deploy frontend).
  - **Tidak ada:** *container vulnerability scan* (`trivy`/`containerscanning`), *secret scan* (`gitleaks`), *dependency audit* (`npm audit`/`pip-audit`), *branch protection* pada `main`.
- **Contoh run gagal (`48627059416`):** `backend` `failure` (`50 s`) → `deploy` otomatis `skipped`.
- **Daftar revisi Cloud Run untuk rollback (I1.7):** `learnfl0w-backend` (`00014-8qf`, `00013-hkj`, `00012-x7h`), `learnfl0w-frontend` (`00013-jsn`, `00012-ds2`, `00011-pbm`), `learnfl0w-langflow` (`00015-zjq` Ready, `00014-lrc` False, `00013-fsz` Ready).

---

## Bagian I2, I4.3 & I5.2 — Bukti Arsitektur Cloud, Backup, & Monitoring (Read-Only)
- **Status:** **Selesai** (`2026-12-23 WIB`, 0 mutasi GCP, 0 biaya)
- **Bukti mentah tersensor:** `docs/evidence/cloud/i2_architecture.json`
- **Cloud SQL `learnfl0w-db` (I2.2):** `POSTGRES_16`, `tier=db-f1-micro`, `region=asia-southeast2`, `zone=asia-southeast2-c`, `availability_type=ZONAL`, `disk=10 GB PD_SSD`, `ipv4_enabled=true`, `private_network=null`, `backup_enabled=true`, **`state=STOPPED`, `activation_policy=NEVER`** (terkonfirmasi mati).
- **Backup Cloud SQL (I4.3):** **`3` backup `SUCCESSFUL`**:
  - `1797951726849` (`ON_DEMAND`, `2026-12-22T15:02:06.849Z`, `pre-trial-2026-12-22`)
  - `1796799600000` (`AUTOMATED`, `2026-12-09T07:00:00Z`)
  - `1796713200000` (`AUTOMATED`, `2026-12-08T07:00:00Z`)
- **Secrets Manager (I2.3):** **`9` secret** (`admin-emails`, `database-url`, `internal-tool-token`, `jwt-secret`, `langflow-api-key`, `langflow-database-url`, `langflow-secret-key`, `langflow-superuser`, `langflow-superuser-password`). Tidak ada `router-api-key`/`tailscale-auth-key`; **`google-api-key` belum ada**.
- **IAM Least Privilege (I2.4):**
  - **Tidak ada** `serviceAccount` yang memegang `roles/owner` atau `roles/editor` (hanya 1 akun user manusia pada `roles/owner` dan 2 akun user manusia pada `roles/admin`).
  - `sa-backend`, `sa-jobs`, `sa-langflow`: `roles/aiplatform.user`, `roles/cloudsql.client`, `roles/secretmanager.secretAccessor`.
  - `sa-deployer`: `roles/artifactregistry.writer`, `roles/run.admin`.
- **Artifact Registry & Scanning (I2.5):** repository `asia-southeast2/learnfl0w` aktif; `containerscanning.googleapis.com` **belum aktif**.
- **Monitoring (I5.2):** API `logging.googleapis.com` dan `monitoring.googleapis.com` aktif; **`uptime checks: 0`**, **`alert policies: 0`** (*tidak ada*).

---

## Bagian J2, J3, I1.8, I3, I4.1, I5.1 & K — Perbaikan AI Cloud, Pipeline CI/CD Nyata, Load Test, & Penutup
- **Status:** **Selesai Penuh (`2026-12-23 WIB`)** — AI live **`source=ai`** terbukti di Cloud Run publik (`asia-southeast2`), seluruh `learnfl0w-db` telah dimatikan kembali (**`STOPPED / NEVER`**)
- **Bukti mentah tersensor:** `docs/evidence/cloud/j3_i1_8_i3_i4_results.json`
- **Penyedia / Model Cloud (Aturan 8):** **`Gemini via Google AI Studio`** / **`gemini-3.5-flash-lite`** (via Secret Manager `google-api-key`)

### J2. Perbaikan yang Diterapkan & Catatan Privasi (J2.5)
1. **Ingress & privasi Langflow:** `infra/cloud-run/langflow.service.yaml` diubah ke `run.googleapis.com/ingress: all` (tetap **privat via IAM**: `roles/run.invoker` hanya `sa-backend`, tanpa `allUsers`).
2. **Secret Manager `google-api-key`:** dibuat & diisi versi `latest` (status: `terpasang: ya`, tidak dicetak/di-commit), diinjeksi ke container `langflow` bersama `LANGFLOW_VARIABLES_TO_GET_FROM_ENVIRONMENT`.
3. **Penyedia LLM cloud:** GitHub Actions variable `LLM_PROVIDER` diubah ke `aistudio`; `.github/workflows/ci.yml`, `infra/terraform/variables.tf`, `terraform.tfvars.example`, `secrets.tf`, dan `cloud_run.tf` disinkronkan (commit **`b29397b`**).
4. **Perbaikan bentrokan header IAM vs JWT Langflow:** ditemukan dua akar masalah saat uji pertama J3:
   - `backend/app/ai/langflow/client.py:154` mengirim Google OIDC ID token melalui header `Authorization: Bearer ...` yang bentrok dengan middleware JWT Langflow 1.12.0 (`HTTP 401 {"detail":"Invalid token"}`). Diperbaiki dengan mengganti ke **`X-Serverless-Authorization: Bearer ...`** (commit **`9951f27`**).
   - Secret `langflow-api-key` sebelumnya juga usang (`HTTP 403 {"detail":"Invalid API key"}`); diregenerasi via `POST /api/v1/login` → `POST /api/v1/api_key/` (menggunakan `X-Serverless-Authorization`) dan 4 flow `*__aistudio` disinkronkan (`PATCH -> 200`), lalu disimpan ke Secret Manager (`terpasang: ya`).
5. **Catatan privasi (J2.5):** kuota gratis Google AI Studio dapat memanfaatkan data permintaan untuk peningkatan produk Google (konfirmasi ketentuan terbaru di dokumentasi Google). Pada seluruh demo cloud hanya **data sintetis** yang dikirim, bukan data mahasiswa sungguhan.

### I1.8. Bukti Pipeline CI/CD Nyata (`fix/remove-9router` → `dev` → `main`)
| Run ID | PR | Commit (`main`) | Total Durasi | Job | Status |
|---|---|---|---|---|---|
| **`51256671775`** | PR #35 → #36 (`b29397b`) | `800a48e` | **`489 s`** | `changes` `9s`, `flows` `4s`, `backend` `56s`, `frontend` `43s`, `docker-build` `skipped`, **`deploy` `392s`** | **`success`** |
| **`51259382549`** | PR #37 → #38 (`9951f27`) | `2f6e3ab` | **`440 s`** | `changes` `4s`, `backend` `66s`, `flows`/`frontend`/`docker-build` `skipped`, **`deploy` `349s`** | **`success`** |

- **Revisi aktif Cloud Run pasca-CI/CD (`2f6e3ab`):**
  - `learnfl0w-backend`: **`learnfl0w-backend-00016-cr6`** (`ingress=all`, `min-instances=0`)
  - `learnfl0w-frontend`: **`learnfl0w-frontend-00015-nmr`** (`ingress=all`, `min-instances=0`)
  - `learnfl0w-langflow`: **`learnfl0w-langflow-00017-9wv`** (`ingress=all` privat via IAM, `min-instances=0`)

### I3.1 & J3.1–J3.3. Uji Asap Publik & Alur Penuh Akun Sintetis di Cloud Run
| Endpoint / Langkah | HTTP | Latensi (ms) | Hasil / Catatan |
|---|---|---|---|
| `GET $FRONTEND/` | **`200`** | `878.6` | Halaman utama publik |
| `GET $FRONTEND/api/health` | **`200`** | `64.0` | Sehat |
| `GET $BACKEND/health` | **`200`** | `90.9` | `database: "ok"` |
| `GET $BACKEND/healthz/llm` | **`200`** | `151.2` | **`langflow.status="ok"`, `active_provider="aistudio"`, `circuit="closed"`** |
| `GET $BACKEND/api/v1/career-paths` | **`200`** | `102.3` | Katalog publik |
| `GET $LANGFLOW/health_check` (tanpa token IAM) | **`403`** | `317.0` | **Terbukti privat via IAM** |
| `POST /api/v1/auth/register` (sintetis) | **`201`** | `340.3` | — |
| `PUT /api/v1/profile` | **`200`** | `98.0` | — |
| `POST /api/v1/conversations` | **`201`** | `73.4` | — |
| `chat_turn_1` / `2` / `3` | **`201`** | `4107.6` / `1909.4` / `4949.7` | Mencapai `done` di giliran ke-3 |
| **`POST /api/v1/roadmaps` (`CP-01`)** | **`201`** | **`7281.4`** | **`source="ai"`, `stages=3`, `nodes=13`, `edges=12`** |
| `DELETE /api/v1/auth/me` (cleanup) | **`204`** | `64.5` | Akun sintetis terhapus |

### I4.1. Load Test Ringan Non-AI (Cloud Run Publik)
- **Target:** `GET $BACKEND/health` (non-AI, **0 panggilan LLM**)
- **Beban:** `20` koneksi serentak × `30.0 s`
- **Hasil:** **`10.387` permintaan**, **`10.387` HTTP `200`**, **`0` error (`0.0%`)**, **`346.23 RPS`**, **p50 `47.9 ms`**, **p95 `111.4 ms`**, max `4270.06 ms` (cold/burst tail).

### I5.1. Log Lintas Layanan (Cloud Logging)
- Terekam **`15` entri** dari `learnfl0w-backend` dan **`15` entri** dari `learnfl0w-langflow` pada jendela uji J3 (`docs/evidence/cloud/j3_i1_8_i3_i4_results.json`, tersensor tanpa PII/nomor proyek).

### I5.3. Audit Dependensi Lokal (`npm audit` & `pip-audit`)
- `cd frontend && npm audit --json`: **`10` kerentanan total** (`4` moderate, `3` high, `3` critical: `vitest`, `vite`, `tinypool`, `vite-node`, `@vitest/mocker`, `esbuild`, `jsdom`, `parse5`, `next`, `postcss`).
- `cd frontend && npm audit --omit=dev --json` (produksi saja): **`2` kerentanan** (`1` moderate `next`, `1` high `postcss`, **`0` critical**).
- **Status perbaikan tanpa `--force`:** seluruh `10` kerentanan memerlukan *semver-major upgrade* (`next@16.5.3`, `vitest@5.1.2`, `jsdom@31.3.0`), sehingga `npm audit fix` tanpa `--force` tidak dapat menyelesaikan satu pun (cabang `fix/deps` tidak dibuat untuk menghindari *breaking change* major di akhir proyek).
- `pip-audit` (backend): **`TIDAK DIJALANKAN`** (binary `pip-audit` belum terpasang di lingkungan lokal).

### I5.4. Pemindaian Rahasia pada Riwayat Git
- `git log --all -G 'AIza[0-9A-Za-z_-]{35}|sk-[0-9A-Za-z]{20,}|ghp_[0-9A-Za-z]{36}|AKIA[0-9A-Z]{16}|-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----' --oneline --stat`: **`0` temuan** di seluruh riwayat cabang.
- Catatan: binary `gitleaks` belum terpasang di lingkungan lokal sehingga dipakai pemindaian pola regex langsung pada `git log --all`.

### K. Penutup Wajib
- **Cloud SQL (`learnfl0w-db`):** dimatikan kembali (`gcloud sql instances patch learnfl0w-db --activation-policy=NEVER`) dan terverifikasi **`state=STOPPED`, `activation_policy=NEVER`**.
- **Cloud Run (`backend`, `frontend`, `langflow`):** seluruhnya scale-to-zero (`min-instances=0`).
- **Akun sintetis:** seluruh akun sintetis telah dihapus (`DELETE /api/v1/auth/me` → `204`).
- **Rahasia & PII:** pemindaian `git grep -nE "973077479971|AIza|cyber-univ\.ac\.id|gmail\.com" docs/evidence/cloud/` **bersih**.

---

## Bagian I6 — Biaya GCP Terbaru (Ekspor `2026-12-23`)
- **Status:** **Selesai** (I6.1 & I6.3 tercatat; I6.2 tangkapan layar sudah diambil oleh pemilik proyek, angka teks belum diinputkan ke berkas ini)
- **Sumber bukti mentah:** `docs/evidence/raw/billing_2026-11-01_2026-12-31.csv` (rentang `2026-11-01` s.d. `2026-12-31`, diekspor `2026-12-23`)

### I6.1. Perbandingan vs Ekspor `2026-12-22`
| Service | Gross 22 Des (Rp) | Gross 23 Des (Rp) | Selisih Gross (Rp) | Kredit Trial (Rp) | Net (Rp) | Unrounded Net (Rp) |
|---|---|---|---|---|---|---|
| Cloud Run (`152E-C115-5142`) | `306.870` | `310.349` | `+3.479` | `-310.349` | `0` | `0,247550` |
| Cloud SQL (`9662-B51E-5089`) | `102.659` | `109.718` | `+7.059` | `-109.478` | `240` | `239,790173` |
| Artifact Registry (`149C-F9EC-3994`) | `1.394` | `1.497` | `+103` | `-1.495` | `2` | `2,288287` |
| Secret Manager (`EE82-7A5E-871C`) | `964` | `1.337` | `+373` | `-1.337` | `0` | `0,000000` |
| Cloud Storage (`95FF-2EF5-5EA1`) | `0` | `0` | `+0` | `0` | `0` | `0,030662` |
| **Total** | **`411.887`** | **`422.901`** | **`+11.014`** | **`-422.659`** | **`242`** | **`242,356672`** |

- Kenaikan gross **`+Rp11.014`** disebabkan oleh aktivitas CI/CD, uji J3/I3/I4, dan penyalaan sementara Cloud SQL pada `2026-12-23`. Selisih biaya **net: `Rp0`** (tetap **`Rp242`**).

### I6.2. Sisa Kredit Percobaan & Tanggal Habis
- Tangkapan layar sudah diambil oleh pemilik proyek; angka teks belum diinputkan ke berkas ini.

### I6.3. Biaya per Layanan Cloud Run
- **`tidak tersedia`** — diverifikasi pada GCP Billing Reports (`Group by → Label` hanya menampilkan `bigalloc-enabled`, `cloud-sql-instance-uid`, `cloud_sql_backup_id`, `dg_storage_retention_plan_id`, `goog-resource-type`, `physical-block-size`; tidak ada label `service_name`). Rincian Cloud Run hanya tersedia per **SKU** (CPU/Memory Tier 2, Min Instance CPU/Memory, Requests, Jobs CPU/Memory, Network Data Transfer).
