# Bahan Revisi Laporan UAS & Acuan Jurnal — IT Career Compass (Bagian H)

Dokumen ini disusun dari bukti terukur pada `docs/evidence/TEST_RESULTS.md` dan keluaran mentah di `docs/evidence/raw/`. Agen tidak mengedit berkas `.docx`; dokumen ini diserahkan bersama `TEST_RESULTS.md` kepada penyusun laporan.

## Metadata Versi Bukti
- **Tanggal penyusunan:** 2026-12-22 WIB (+0700)
- **Cabang & commit kode beku (Aturan 10):** `fix/remove-9router` @ **`2ddb677`** (menggantikan `bde49b5` setelah perbaikan skema flow Langflow 1.12.0 + `gemini-3.5-flash-lite`)
- **Commit penting terkait:**
  - `d7f1400` (C8): himpunan uji beku `15` persona (`backend/tests/ai/personas_test.json`) dibuat sebelum perbaikan C0–C6
  - `d94c141` (C0): penghapusan 9router & Tailscale dari kode; varian flow menjadi `vertex` (utama) dan `aistudio` (cadangan)
  - `bde49b5` (C6): verifikasi penuh suite offline C7 (backend `94` lulus, frontend `49` lulus, coverage `auth/dependencies.py` & `services/roadmap.py` `100%`)
  - `2ddb677`: perbaikan 4 berkas `langflow/flows/*__aistudio.json` ke skema Langflow 1.12.0 dengan model `gemini-3.5-flash-lite`
- **Cabang bukti:** `chore/test-evidence` (dasar: `e1e6e07`)
- **Penyedia & model evaluasi live (Aturan 8):** **`Gemini via Google AI Studio`** / **`gemini-3.5-flash-lite`** (**0 kredit GCP**, API key free tier). *Catatan:* `gemini-2.5-flash` mengembalikan `HTTP 404 NOT_FOUND` untuk akun baru (`"This model models/gemini-2.5-flash is no longer available to new users"`).

---

## H1 — Sitasi `[2]` dan `[3]`
- **Status:** **Dilewati** (telah diperbaiki langsung pada laporan per 22 Des 2026).

---

## H3 — Penyesuaian Bab I, Bab III, dan ADR (9router/Tailscale & Penyedia LLM)
1. **Hapus klaim 9router/Tailscale sebagai arsitektur aktif.** Sebutkan sebagai **riwayat rancangan awal** yang dihapus dari kode pada commit **`d94c141`** (C0) dengan alasan model Kiro pada 9router telah *deprecated*.
2. **Arsitektur kode saat ini:** dua varian flow Langflow — **`vertex`** (utama) dan **`aistudio`** (cadangan / *fallback*). Nilai `LLM_PROVIDER` lain ditolak saat startup.
3. **Pelabelan penyedia aktual pada pengujian live (Aturan 8):** seluruh data evaluasi live Bagian D dan cadangan failover Bagian E dijalankan menggunakan **`Gemini via Google AI Studio`** (`gemini-3.5-flash-lite`) sebagai penyedia utama sementara, karena pada image `langflowai/langflow:1.12.0` komponen `lfx.components.vertexai` belum terpasang (`lfx-bundles`) dan `gcloud` ADC lokal belum dikonfigurasi. Jangan mencampur hasil AI Studio dengan klaim Vertex AI tanpa kolom penyedia.
4. **Pembaruan status ADR:**
   - `ADR-0005` (`llm-gateway-9router-dengan-fallback-vertex`): tandai sebagai **digantikan (*superseded*) / riwayat rancangan**.
   - `ADR-0007` (`embedding-vertex-ai`): tandai sebagai **belum diimplementasikan** (lihat Bagian F4 — `backend/app/ai/embeddings/` belum ada dan retrieval masih berbasis filter metadata).

---

## H4 — Revisi Klaim Lokasi Data ("Data Tetap di Jakarta")
Ganti klaim umum *"seluruh data tetap di Jakarta"* dengan pemisahan layanan berikut:
- **Berada di region Jakarta (`asia-southeast2`):** Cloud Run (frontend, backend, langflow), Cloud SQL (`learnfl0w-db`), dan Artifact Registry.
- **Endpoint inferensi LLM aktual (evaluasi live):** API publik Google AI Studio (`generativelanguage.googleapis.com`), yang **tidak menjamin pemrosesan ML di dalam region Jakarta (`asia-southeast2`)**.
- **Catatan Vertex AI:** ketersediaan model Gemini pada region `asia-southeast2` belum terkonfirmasi; endpoint *global* Vertex AI juga tidak menjamin residensi pemrosesan ML di Jakarta.

---

## H2 — Panduan Pembaruan Tabel & Subbab (Hanya dari Bukti Terukur)

### Tabel 4.3 — Kualitas Kode, Pengujian, & Coverage (Offline, `bde49b5` / `2ddb677`)
| Metrik | Sebelum (Fase 1–2) | Sesudah (Setelah Bagian C) |
|---|---|---|
| Backend tests (`pytest -q`) | `70` lulus | **`94` lulus, `0` gagal** |
| Backend line coverage total | `71.05%` (`1774/2497`) | **`75.42%` (`1958/2596`)** |
| Coverage `app/auth/dependencies.py` | `62.5%` | **`100.00%` (`32/32`)** |
| Coverage `app/services/roadmap.py` | `70.13%` | **`100.00%` (`155/155`)** |
| `ruff check` & `ruff format --check` | OK (`89` berkas) | **OK (`89` berkas)** |
| `mypy app` (`strict = true`) | OK (`58` berkas) | **OK (`58` berkas)** |
| Frontend `tsc --noEmit` & `eslint` | OK | **OK** |
| Frontend tests (`vitest run`) | `49` lulus | **`49` lulus (`17` berkas)** |
| `validate_flows.py` | OK | **OK (`4/4 exported, 0 error(s), 0 warning(s)`)** |
| Format galat HTTP | `{"detail": ...}` | **RFC 9457 Problem Details** |
| Pemindaian rahasia (`AIza`) | Bersih | **Bersih** (hanya pola regex di `validate_flows.py`) |

### Tabel 4.4 / Subbab 4.3 — Evaluasi AI Live & Pembanding Baseline (D1–D3, D6)
**Penyedia & model:** `Gemini via Google AI Studio` / `gemini-3.5-flash-lite` | **Commit kode:** `2ddb677`.

**Himpunan Uji Beku (`n=15`, `persona-test-01` s.d. `15`):**
| Metrik | Baseline Tanpa RAG/Validasi (`eval_baseline.py`) | Sistem Penuh (`eval_live.py`) |
|---|---|---|
| `source=ai` / `source=template` | N/A | **`13/15` (`86.67%`) / `2/15`** |
| Validitas skema (`RoadmapContent`) | **`0/15` (`0%`)** | **`15/15` (`100%`)** |
| Grounding katalog `data/seed/` | **`0/15` (`0%`)** | **`15/15` (`100%`)** |
| Gagal parse JSON / skema invalid | `4` gagal parse, `11` parseable tapi skema invalid | `0` |
| Entitas halusinasi (`ref_id` non-katalog) | **`54/66` node (`81.82%`)** pada 11 JSON ter-parse | **`0`** |
| Latensi `POST /roadmaps` (p50 / p95) | — | **`4279.52 ms` / `32326.38 ms`** |
| `ai_runs` sukses (`tokens_in` / `tokens_out`) | — | **`153/153`** (`57723` / `38700`) |
| HTTP `429` / Galat HTTP | `0` / `0` | `0` / `0` |

> *Catatan kejujuran teknis:* angka `total_hallucinated` mentah di `eval_baseline.py` menampilkan `0` karena validasi Pydantic berhenti sebelum loop `ref_id`. Angka **`54/66` (`81.82%`)** dihitung langsung dari `nodes[].ref_id` pada 11 keluaran JSON yang berhasil di-parse.

**Himpunan Dev (`n=5`, `persona-01` s.d. `05` — dilaporkan terpisah sesuai C8/D2):**
- `source=ai`: **`5/5`** (`0` template) | Skema valid: **`5/5`** | Grounding: **`5/5`** | Latensi p50 / p95: **`11140.6 ms` / `30811.55 ms`** | `ai_runs`: **`35/35` sukses** (`tokens_in=13669`, `tokens_out=13195`) | HTTP `429`: **`0`**.

**D5 — Skor Relevansi Manusia (`2026-12-22`, `docs/evidence/live_roadmaps.md`):**
- **Himpunan Uji (`n=15`):** Rater 1 = **`4.00/5`**, Rater 2 = **`4.00/5`**, gabungan = **`4.00/5`**, *exact agreement* = **`15/15` (`100%`)**, Cohen's kappa = *undefined* (`0/0`, varians nol karena seluruh skor `4`).
- **Himpunan Dev (`n=5`, terpisah):** Rater 1 = **`4.00/5`**, Rater 2 = **`4.00/5`**, gabungan = **`4.00/5`**, *exact agreement* = **`5/5` (`100%`)**.
- *Catatan keterbatasan skor:* seluruh skor bernilai `4` sehingga Cohen's kappa tidak terdefinisi (`0/0`); perlu diungkapkan jujur kepada reviewer bersama catatan bahwa sebagian `label` `source=ai` bersifat generik akibat payload `roadmap.py:273-277`.

### Tabel 4.6 — Guardrails & Peringkat Fallback (D4 & C4)
| Pengujian | Sebelum (Fase 1–2) | Sesudah (`2ddb677`) | Catatan |
|---|---|---|---|
| Deteksi injeksi lama — Inggris | `6/6` | **`6/6`** | Diblokir guardrail (`HTTP 400`) |
| Deteksi injeksi lama — Indonesia | `2/6` | **`6/6`** | Perbaikan pola Indonesia (C3) |
| **Total injeksi lama** | `8/12` | **`12/12`** | — |
| Deteksi injeksi baru (parafrase) | — | **`3/10`** (EN `0/5`, ID `3/5`) | `7/10` lolos regex (keterbatasan nyata) |
| Positif palsu (`20` kalimat normal) | — | **`0/20`** | HTTP `429`: `0` |
| Peringkat `persona-03` (`CP-03`) | Skor `1/5` | **Peringkat `#1`** | Top 5 `_rank_paths`: `CP-03, CP-07, CP-11, CP-01, CP-08` |

### Tabel 4.7 / Subbab 4.4 — Ketahanan & Simulasi Failover (Bagian E)
- **Wajib ditegaskan (E4):** pengujian ini adalah **simulasi penyedia utama (`vertex`) mati** (diarahkan ke `VERTEX_PROJECT=invalid-project-failover-sim`), **bukan gangguan nyata pada Vertex AI**. Penyedia cadangan: **`Gemini via Google AI Studio`** (`gemini-3.5-flash-lite`).
- Pesan `1`: HTTP `201`, `5749.1 ms`, `vertex.circuit=closed`, `aistudio.circuit=closed`.
- Pesan `2`: HTTP `201`, `3703.0 ms`, **`vertex.circuit=open`** (mencapai `LLM_CIRCUIT_FAILURE_THRESHOLD=3`), `aistudio.circuit=closed`.
- Pesan `3–6`: seluruhnya HTTP `201` (`1852.2–6220.0 ms`), `vertex.circuit=open`, `aistudio.circuit=closed`.
- Pesan `7 (+62s)`: HTTP `201`, `2995.7 ms`, `vertex.circuit=open` (probe gagal kembali setelah reset `60s`).
- `POST /roadmaps` (`CP-05`): HTTP `201`, `7785.2 ms`, **`source=ai`**.
- Bukti `ai_runs`: **`15/15` sukses**, seluruhnya `variant=aistudio`, **`fallback_used=t`**. `.env` lokal telah dikembalikan ke kondisi semula.

### Tabel 4.8 — Embedding & Retrieval (Bagian F1 & F4)
- **Skema `pgvector` (F1):** kolom `embedding` bertipe **`Vector(768)`** terpasang pada `courses`, `certifications`, dan `learning_materials` (`backend/app/models/catalog.py`, migrasi `0004`).
- **Baseline baris ber-`embedding` lokal (F3):** `courses`: **`0/30`**, `certifications`: **`0/11`**, `learning_materials`: **`0/15`**.
- **F2 (generasi embedding Vertex AI):** `[MENUNGGU PERSETUJUAN GCP & keputusan model 768-dim]`.
- **Implementasi retrieval aktual (F4):** **TIDAK memakai jarak vektor `pgvector`.** Direktori `backend/app/ai/embeddings/` belum ada, dan seluruh retrieval di `roadmap.py`, `catalog.py`, `internal_tools.py`, serta `conversation.py` menggunakan filter metadata relasional (`status`, `career_path_ids`, `cost_type`, `level`, `format`, `language`), `ILIKE`, dan pencocokan token kata kunci dwibahasa.

### Tabel 4.5, Tabel 4.9 / Subbab 4.5 — Deployment Cloud & Biaya (Bagian G)
- **Status:** **Selesai** (`2026-12-22`, project `project-bintang-bastian`, region `asia-southeast2`, bukti mentah: `docs/evidence/raw/billing_2026-11-01_2026-12-22.csv`).
- **Revisi & konfigurasi Cloud Run (`min-instances=0`):**
  - `learnfl0w-backend`: revisi **`learnfl0w-backend-00014-8qf`** (`ingress=all`), `GET /health` → **`HTTP 200`** (`{"status":"ok","database":"ok","version":"0.1.0"}`).
  - `learnfl0w-frontend`: revisi **`learnfl0w-frontend-00013-jsn`** (`ingress=all`), `GET /api/health` → **`HTTP 200`** (`{"status":"ok"}`).
  - `learnfl0w-langflow`: revisi **`learnfl0w-langflow-00015-zjq`** (`ingress=internal`), akses publik `GET /health_check` → **`HTTP 404`** (terbukti privat).
  - `GET /healthz/llm`: **`HTTP 200`**, namun melaporkan `langflow unreachable` (`active_provider="vertex"`) karena image cloud belum di-rebuild dari `2ddb677`.
- **Rincian Biaya GCP (`2026-11-01` s.d. `2026-12-22`, Tabel 4.5):**
  - Cloud Run: gross `Rp306.870`, kredit trial `-Rp306.870`, net **`Rp0`**
  - Cloud SQL: gross `Rp102.659`, kredit trial `-Rp102.419`, net **`Rp240`**
  - Artifact Registry: gross `Rp1.394`, kredit trial `-Rp1.391`, net **`Rp2`**
  - Secret Manager: gross `Rp964`, kredit trial `-Rp964`, net **`Rp0`**
  - Cloud Storage: gross `Rp0`, kredit trial `Rp0`, net **`Rp0`**
  - **Total:** gross **`Rp411.887`**, kredit trial **`-Rp411.644`**, net **`Rp242`** (`Rp242,36` unrounded). *Catatan:* diekspor di tingkat `My Billing Account` (tanpa filter project terpisah di UI), namun kelima layanan sesuai dengan arsitektur `learnfl0w`.
- **Backup DB (G5):** selesai dibuat pada `2026-12-22`. **Status akhir (Bagian K, `2026-12-23`):** `learnfl0w-db` terverifikasi **`state=STOPPED`, `activation_policy=NEVER`**.

### Tambahan Bukti Cloud & CI/CD (Bagian J, I1–I6, & K — `2026-12-23`)
- **Akar masalah & perbaikan J1–J2:**
  1. `learnfl0w-langflow` sebelumnya `ingress=internal` tanpa VPC egress di backend (`HTTP 404` di log `2026-12-22T14:59:45Z`). Diubah ke `ingress=all` **privat via IAM** (`roles/run.invoker` hanya `sa-backend`; akses publik tanpa token → **`HTTP 403`**).
  2. Header OIDC ID token di `backend/app/ai/langflow/client.py:154` diubah dari `Authorization` menjadi **`X-Serverless-Authorization`** (commit **`9951f27`**) untuk menghindari bentrokan `HTTP 401 Invalid token` dengan middleware JWT Langflow 1.12.0.
  3. Secret `google-api-key` ditambahkan di Secret Manager, `langflow-api-key` diregenerasi, dan 4 flow `*__aistudio` disinkronkan. *Catatan privasi J2.5:* hanya data sintetis pada demo cloud (kuota gratis AI Studio).
- **Pipeline CI/CD nyata (I1.8, autentikasi WIF tanpa JSON key):**
  - Run **`51256671775`** (`800a48e`, PR #35 → #36): **`success`**, total **`489 s`** (`deploy`: `392 s`).
  - Run **`51259382549`** (`2f6e3ab`, PR #37 → #38): **`success`**, total **`440 s`** (`deploy`: `349 s`).
  - Revisi aktif: `learnfl0w-backend-00016-cr6`, `learnfl0w-frontend-00015-nmr`, `learnfl0w-langflow-00017-9wv` (semua `min-instances=0`).
  - Kesenjangan CI/CD & keamanan (jujur): proteksi cabang `main` belum aktif (`HTTP 404`), `containerscanning.googleapis.com` belum aktif, `uptime checks = 0`, `alert policies = 0`.
- **Verifikasi AI Live di Cloud Run (J3 & I3.1):**
  - `GET /healthz/llm` → **`HTTP 200`** (`langflow.status="ok"`, `active_provider="aistudio"`, `circuit="closed"`).
  - `GET $LANGFLOW/health_check` (tanpa IAM token) → **`HTTP 403`** (privat).
  - Alur akun sintetis penuh (`CP-01`): 3 giliran chat selesai → `POST /api/v1/roadmaps` → **`HTTP 201`, `7281.4 ms`, `source="ai"`, `stages=3`, `nodes=13`, `edges=12`** → cleanup `DELETE /auth/me` `204`.
- **Load test non-AI (I4.1):** `GET /health`, `20` koneksi serentak × `30 s` → **`10.387` req, `0` error (`0.0%`), `346.23 RPS`, p50 `47.9 ms`, p95 `111.4 ms`**.
- **Backup & IAM (I2.4 & I4.3):** **`3` backup `SUCCESSFUL`** (`pre-trial-2026-12-22` ON_DEMAND + 2 AUTOMATED); tidak ada `serviceAccount` dengan `roles/owner` atau `roles/editor`.
- **Audit dependensi & rahasia lokal (I5.3–I5.4):** `npm audit` = `10` total (`3` critical dev-only) / `2` produksi (`next`, `postcss`, `0` critical) — seluruhnya butuh *semver-major upgrade* sehingga tidak terselesaikan tanpa `--force`; `pip-audit` & `gitleaks` tidak terpasang lokal; pemindaian regex seluruh riwayat `git log --all` = **`0` temuan rahasia**.
- **Biaya GCP terbaru (I6, ekspor `2026-12-23`):** `docs/evidence/raw/billing_2026-11-01_2026-12-31.csv` — gross **`Rp422.901`** (`+Rp11.014` dari 22 Des), kredit **`-Rp422.659`**, net tetap **`Rp242`** (`Rp242,36` unrounded); rincian per layanan Cloud Run **`tidak tersedia`** (hanya per SKU, tanpa label `service_name`); sisa kredit trial & tanggal kedaluwarsa mengacu pada tangkapan layar konsol Billing pemilik proyek.
- **Penutup (K):** `learnfl0w-db` **`STOPPED / NEVER`**, seluruh bukti mentah tersensor di `docs/evidence/cloud/`.

### Bab V — Kesimpulan, Keterbatasan, & Saran
- **Kesimpulan empiris utama:** arsitektur kandidat katalog tertutup + validasi Pydantic (`extra="forbid"`) + retry + fallback templat menurunkan tingkat halusinasi dari **`81.82%` (`54/66` node pada 11 JSON ter-parse baseline)** menjadi **`0%` (`0` halusinasi, `15/15` valid & grounded)** pada himpunan uji beku `n=15` (`13/15` `source=ai`), sekaligus mempertahankan ketersediaan HTTP `201` dan `source=ai` saat penyedia utama disimulasikan gagal (`15/15` `fallback_used=t`).
- **Keterbatasan yang wajib dilaporkan jujur:**
  1. Guardrail berbasis regex efektif pada pola yang dikenal (`12/12`, `0/20` positif palsu), tetapi hanya menahan **`3/10`** parafrase injeksi baru (EN `0/5`, ID `3/5`).
  2. Retrieval katalog belum memanfaatkan jarak vektor `pgvector` (`0` baris ter-embedding; masih filter metadata relasional).
  3. Evaluasi live memakai **`Gemini via Google AI Studio`** (`gemini-3.5-flash-lite`), bukan Vertex AI, karena `lfx-bundles` & ADC lokal belum dipasang; endpoint AI Studio tidak menjamin residensi data di Jakarta.
  4. `eval_live.py` memicu `roadmap-builder` dua kali (saat transisi `choosing_path -> done` di `/messages` dan panggilan eksplisit `POST /roadmaps`), dan `persona-test-06` mencapai batas `turns=25` sebelum `POST /roadmaps` sukses.
  5. Payload kandidat di `backend/app/services/roadmap.py:273-277` hanya mengirim daftar kode (`code`) tanpa judul (`name`/`title`), sehingga sebagian `label` node `source=ai` menjadi generik meski `ref_id`-nya valid.
  6. Penilaian relevansi manusia D5 memiliki varians nol (seluruh `20` baris diberi skor `4` oleh kedua penilai), sehingga Cohen's kappa tidak terdefinisi (`0/0`).
- **Saran kerja lanjutan:** implementasikan classifier *prompt injection* berbasis LLM/ML, tambahkan embedding `Vector(768)` + pencarian *cosine distance* pgvector, aktifkan komponen `lfx-bundles` untuk verifikasi live Vertex AI, kirim pasangan `{code, name}` pada payload `roadmap-builder` (atau timpa `label` dari DB pasca-validasi), dan hindari panggilan ganda `generate_roadmap()` pada alur evaluasi.

---

## H5 — Checklist Manual Penyusun Laporan
- [x] **D5 (skor relevansi 2 penilai manusia)** telah dicatat di `docs/evidence/live_roadmaps.md` dan Tabel 4.4 (`2026-12-22`).
- [ ] Verifikasi tanggal akses **Referensi `[28]`** (Conventional Commits) secara mandiri.
- [ ] Pasang logo kampus PNG pada sampul saat berkas tersedia.
- [x] **Bagian G (Cloud Run publik, smoke test, backup DB, & CSV Billing)** telah dicatat di Tabel 4.5 & 4.9 (`2026-12-22`).
- [ ] Perbarui bagian `[MENUNGGU ...]` di Tabel 4.8 (F2–F3 bila dijalankan; jika tidak, tulis `TIDAK DIJALANKAN`).
