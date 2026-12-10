# Changelog

Semua perubahan penting pada proyek ini dicatat di sini.
Format mengikuti [Keep a Changelog](https://keepachangelog.com/id-ID/1.1.0/) dan proyek ini menggunakan [Semantic Versioning](https://semver.org/lang/id/).

## [Unreleased]

## [1.0.0] - 2026-12-11

### Added
- **Autentikasi & RBAC:** Registrasi/login email + password (Argon2id), JWT access token + refresh token, pembatasan percobaan login, dan peran `student` / `admin`.
- **Profil & Transkrip Mahasiswa:** Input mata kuliah manual, impor CSV, serta unggah transkrip PDF.
- **Konsultasi AI Hybrid:** Dialog manager deterministik dengan slot-filling, streaming SSE, `LangflowClient` + circuit breaker, dan batas sesi harian.
- **Generator Roadmap & Guardrails:** Pemilihan jalur karir (`path-advisor`), penyusunan roadmap (`roadmap-builder`), validasi ketat Pydantic + katalog, dan fallback ke roadmap templat.
- **Frontend Next.js & Roadmap Viewer:** UI lengkap berbasis App Router, TypeScript strict, klien API bertipe dari OpenAPI, dan visualisasi node-edge interaktif (`@xyflow/react`).
- **Katalog, Progres, Umpan Balik & Admin:** Pencarian katalog terkurasi, pelacakan progres node, riwayat sesi, rating, pelaporan tautan rusak, analitik tren k-anonymous, dan metrik operasional admin.
- **Lapisan AI Langflow:** Image kustom (`LANGFLOW_VERSION=1.12.0`), 8 flow terekspor (`slot-extractor`, `consultant-reply`, `path-advisor`, `roadmap-builder` pada varian `router` dan `vertex`), skrip validasi/impor, serta evaluasi persona AI.
- **Data Seed Katalog:** 11 jalur karir, 30 mata kuliah, pemetaan relevansi matkul-jalur, 11 sertifikasi, dan 15 materi belajar terkurasi.
- **Infrastruktur & CI/CD:** Terraform GCP serverless (Cloud Run v2, Cloud SQL + pgvector, Secret Manager, Artifact Registry, WIF, Cloud Scheduler) dan workflow terpadu `.github/workflows/ci.yml` + `branch-policy.yml`.
