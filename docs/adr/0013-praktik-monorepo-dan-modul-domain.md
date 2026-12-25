# ADR-0013: Praktik Monorepo, Folder Kontrak, dan Modul Domain Backend

> **Status:** Diterima
> **Tanggal:** 2026-12-25 | **Pengambil keputusan:** Anaya, Bastian

## Konteks

ADR-0001 menetapkan satu monorepo dengan folder `backend/`, `frontend/`, `infra/`, `docs/`, dan `data/`. Keputusan itu tetap berlaku. Setelah demo, riwayat git menunjukkan konflik merge berulang pada berkas pusat: `docs/evidence/TEST_RESULTS.md` (21 perubahan), `frontend/src/lib/i18n/id.ts` (11), `backend/app/models/__init__.py` (10), dan `backend/app/api/v1/router.py` (8). Kontrak mesin (`openapi.yaml`, `roadmap.schema.json`) berada di `docs/api/` padahal dipakai sebagai input build. Backend tersusun per lapisan, sehingga satu fitur menyentuh empat folder dan dua registri pusat.

Rencana pelaksanaan lengkap ada di [`docs/engineering/restructure-plan.md`](../engineering/restructure-plan.md).

## Faktor Keputusan

- Konflik merge harus berkurang saat banyak developer dan AI agent bekerja paralel.
- Repositori harus rapi dan mengikuti praktik industri.
- Tidak ada perubahan perilaku, API, atau skema database.
- Risiko pemindahan harus kecil: cabang terbuka tetap bisa di-rebase, deployment cloud tidak perlu diuji ulang.

## Opsi yang Dipertimbangkan

### Opsi A: Tetap seperti sekarang, hanya aturan proses
- Kelebihan: tanpa perubahan berkas.
- Kekurangan: hotspot konflik tetap ada; kontrak tetap tercampur dengan dokumen.

### Opsi B: Pertahankan tata letak per layanan, terapkan praktik industri di dalamnya
- Kelebihan: hotspot konflik tertangani (modul domain, auto-discovery model, i18n per fitur, log evidence per run, CI per layanan); folder aplikasi tidak dipindah; tanpa dependensi baru.
- Kekurangan: pemindahan modul backend butuh beberapa PR; struktur `apps/` yang populer di ekosistem JavaScript tidak diikuti.

### Opsi C: Pindah ke `apps/` + `packages/`
- Kelebihan: mengikuti konvensi Nx dan Turborepo.
- Kekurangan: semua cabang terbuka rusak; banyak path di compose, Dockerfile, CI, dan dokumen harus diubah; deployment cloud belum bisa diuji ulang. Hampir tidak menambah pengurangan konflik dibanding Opsi B.

### Opsi D: Polyrepo
- Kelebihan: akses per repositori terpisah.
- Kekurangan: sudah ditolak di ADR-0001; kontrak API mudah menyimpang.

## Keputusan

Memakai **Opsi B**. Folder `backend/`, `frontend/`, dan `langflow/` tetap di tempatnya. Kontrak mesin pindah ke `contracts/` di root. Backend disusun ulang menjadi `app/modules/<domain>/` dengan registri model otomatis. String frontend dipecah per fitur. CI dipecah per layanan dengan satu pemeriksaan wajib `ci-ok`. `make` tetap menjadi satu-satunya task runner.

## Konsekuensi

- Positif: konflik pada registri dan berkas bersama berkurang; review per pemilik folder; kontrak punya kepemilikan bersama yang eksplisit; risiko pemindahan rendah.
- Negatif: auto-discovery model kurang eksplisit, sehingga perlu pemeriksaan `alembic revision --autogenerate` yang kosong; dokumen yang menyebut path lama wajib diperbarui.
- ADR-0001 tidak digantikan, tetapi diperluas oleh ADR ini.
