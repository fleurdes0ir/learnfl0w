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
_Belum ditulis._

## R2 Frontend (→ Tabel 4.3 "Frontend")
_Belum ditulis._

## R3 Validasi flow (→ Tabel 4.3 "Validasi flow Langflow")
_Belum ditulis._

## R4 Evaluasi AI (→ Tabel 4.3 "Evaluasi AI")
_Belum ditulis._

## R5 Uji asap (→ Tabel 4.3 "Uji asap")
_Menunggu hasil staging smoke test._

## R6 Ketahanan (→ Subbab 4.3)
_Belum ditulis._

## R7 Biaya (→ Tabel 4.5)
`BELUM DIJALANKAN (Fase 3 — menunggu selesainya Fase 1 & konfirmasi Fase 2)`

## R8 Verifikasi klaim dokumentasi (→ Tabel 4.6)
_Belum ditulis._

## R9 Temuan tak terduga
_Belum ditulis._
