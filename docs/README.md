# Indeks Dokumentasi

> **Status:** Aktif | **Pemilik:** LearnFl0w | **Diperbarui:** 2026-12-11

Semua dokumentasi proyek berada di folder ini, dikelompokkan per topik. File komunitas (`README.md`, `CHANGELOG.md`) tetap di root repositori; `CONTRIBUTING.md` dan `SECURITY.md` di `.github/`.

## Peta Dokumen

| Folder | Isi | Untuk siapa |
|---|---|---|
| [`product/`](product/PRD.md) | PRD: visi, scope, kebutuhan fungsional dan non-fungsional | Semua |
| [`architecture/`](architecture/overview.md) | Gambaran sistem, model data, desain AI, deployment | Developer |
| [`adr/`](adr/0000-template.md) | Architecture Decision Record: alasan keputusan teknis | Developer |
| [`specs/`](specs/README.md) | Spec per fitur dengan acceptance criteria dan tugas | Developer, AI agent |
| [`../contracts/`](../contracts/README.md) | Kontrak mesin: OpenAPI publik, OpenAPI tool internal, JSON Schema roadmap | Backend, Frontend, AI |
| [`api/`](api/langflow-flows.md) | Kontrak prosa flow Langflow | Backend, AI |
| [`engineering/`](engineering/coding-standards.md) | Standar kode, strategi test, alur Git | Developer, AI agent |
| [`operations/`](operations/runbook.md) | Runbook operasional | Tim deployment |

## Urutan Membaca (Anggota Baru)

1. [PRD](product/PRD.md) bagian 1 sampai 3
2. [Gambaran arsitektur](architecture/overview.md)
3. [Daftar spec](specs/README.md)
4. [Standar kode](engineering/coding-standards.md)

## Konvensi Dokumen

- **Format:** Markdown, satu topik per file, nama file `kebab-case`.
- **Header:** setiap dokumen diawali baris `Status | Pemilik | Diperbarui`.
- **Status:** `Draft`, `Aktif`, `Usang`. ADR memakai `Diusulkan`, `Diterima`, `Digantikan`.
- **Diagram:** ditulis sebagai kode (Mermaid), bukan gambar.
- **Tautan:** relatif terhadap file, bukan URL absolut.
- **Bahasa:** `AGENTS.md` dan `docs/engineering/` dalam bahasa Inggris (dibaca oleh agent dan terkait kode). Dokumen lain dalam bahasa Indonesia.
- **Sumber kebenaran:**
  - perilaku produk: PRD dan spec,
  - kontrak HTTP: `contracts/openapi.yaml`,
  - alasan keputusan: ADR.
  Bila ada konflik, perbaiki dokumen yang salah pada PR yang sama.
