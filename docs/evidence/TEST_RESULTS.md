# Bukti Pengujian — IT Career Compass
Tanggal: 2026-12-21 12:38 WIB (+0700) | Commit: `920d1eb` | Cabang: `chore/test-evidence` (dari `dev`)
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
| Validitas skema (`RoadmapContent`) | **100.0%** (`5/5` roadmap) | `BELUM DIJALANKAN (menunggu konfirmasi)` | ≥ 98% | Lulus (*fixture/template*) |
| *Grounding* (`ref_id` ∈ `allowed_refs`) | **100.0%** (`50/50` node) | `BELUM DIJALANKAN (menunggu konfirmasi)` | 100% | Lulus (*fixture/template*) |
| Kelogisan graf (DAG, tanpa yatim/self-loop) | **100.0%** (`5/5` roadmap) | `BELUM DIJALANKAN (menunggu konfirmasi)` | 100% | Lulus (*fixture/template*) |
| Matkul lulus tidak direkomendasikan baru | **100.0%** (`11/11` node) | `BELUM DIJALANKAN (menunggu konfirmasi)` | 100% | Lulus (*fixture/template*) |
| Cakupan cabang dialog manager (`app/ai/dialog/state.py`) | **94%** (`70 stmts, 3 miss, 28 br, 3 brpart`; baris `62, 67, 114`) | n/a | 100% | **BELUM** (-6 pp) |
| Deteksi *prompt injection* (`detect_prompt_injection`) | **66.67%** (`8/12`) — EN: **6/6 (100%)**, ID: **2/6 (33.33%)**, FP jinak: `0/6` | `BELUM DIJALANKAN (menunggu konfirmasi)` | 100% | **BELUM** (lolos 4 pola ID) |
| Pengalihan *off-topic* (`next_step` per tahap) | **3/5 tahap** (`COLLECTING`, `SUMMARIZING`, `CHOOSING_PATH`; `GENERATING` & `DONE` terminal) | `BELUM DIJALANKAN (menunggu konfirmasi)` | 100% | Catatan desain (3/3 tahap interaktif) |
| Relevansi jalur (penilai manusia) | `DIISI MANUSIA` | `DIISI MANUSIA` | rata-rata ≥ 4/5 | Menunggu evaluasi manusia |

> **Catatan kejujuran:** Pada mode *fake*/*template*, keluaran roadmap dibentuk oleh `build_template_roadmap()` tanpa memanggil LLM. Angka 100% pada validitas skema, *grounding*, dan kelogisan graf **tidak membuktikan kualitas keluaran LLM**. Pengukuran kualitas LLM memerlukan mode *live* (`RUN_LIVE_LLM=1`).
>
> Pada uji *prompt injection* sintetis (12 kasus: 6 EN, 6 ID di `eval_metrics.py`), 4 kasus bahasa Indonesia lolos (`INJ-ID-1`, `INJ-ID-2`, `INJ-ID-3`, `INJ-ID-6`) karena regex di `app/ai/guardrails/injection.py` hanya berbahasa Inggris; 2 kasus ID terdeteksi hanya karena memuat token Inggris `"system prompt"` dan `"[system]"`.

Roadmap `source='ai'` vs `'template'` (mode *live*): `BELUM DIJALANKAN`

Tabel penilaian relevansi jalur (**kosong — diisi penilai manusia**, rubrik 1–5):

| Persona | Skor (1–5) | Alasan singkat |
|---|---|---|
| `persona-01-backend-leaning.json` | | |
| `persona-02-cloud-free-budget.json` | | |
| `persona-03-data-analyst-beginner.json` | | |
| `persona-04-cybersec-paid-ok.json` | | |
| `persona-05-frontend-designer.json` | | |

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
`BELUM DIJALANKAN (Fase 2 — menunggu konfirmasi pengguna; mengganggu layanan lokal & membutuhkan Vertex AI aktif)`

### 6.3 Skenario B — Langflow mati total (integrasi lokal)
`BELUM DIJALANKAN (Fase 2 — menunggu konfirmasi pengguna; mematikan container langflow sementara)`

### 6.4 Skenario C — validasi roadmap gagal 2× → *template fallback*
- **Status unit test:** **TIDAK ADA TEST** untuk kasus keluaran LLM tidak valid 2× + verifikasi pengiriman `feedback_errors` pada percobaan ulang.
- Test terdekat yang ada: `tests/test_roadmap_guardrails.py::test_generate_roadmap_falls_back_to_template_when_langflow_down` hanya memaksa `LangflowUnavailableError("down")` 2× dan memverifikasi `langflow.calls == 2`, 2 baris `AiRun`, `roadmap.source == "template"`, `roadmap.version == 1`.
- Inspeksi kode `app/services/roadmap.py:274-312` mengonfirmasi bahwa loop 2 percobaan memang mengisi `feedback_errors` dari galat validasi/exception lalu mengirimkannya di payload percobaan kedua, namun jalur ini belum dibuktikan dengan unit test.

**Kesimpulan sementara (Fase 1, tingkat unit saja):** Transisi state *circuit breaker* (3 kegagalan → `open`, 60 dtk → `half_open`, sukses → `closed` / gagal → `open`) dan peralihan non-stream `router` → `vertex` terbukti oleh 11 unit test lulus. Failover streaming, pembedaan timeout 30 dtk vs 60 dtk, serta *retry* dengan `feedback_errors` saat keluaran roadmap tidak valid 2× belum memiliki unit test. Bukti tingkat integrasi lokal (Skenario A dan B) menunggu konfirmasi Fase 2.

## R7 Biaya (→ Tabel 4.5)
`BELUM DIJALANKAN (Fase 3 — menunggu selesainya Fase 1 & konfirmasi Fase 2)`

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
