# Outline UAS Cloud Computing: AksaraNetra

Sumber: Laporan Project UAS (PDF) dan PPT (PDF), Kelompok Kami Mau A, Desember 2026.

---

# BAGIAN 1: OUTLINE LAPORAN

## Bagian Awal

- **Cover**: Laporan Project UAS Cloud Computing
  - Judul: *AksaraNetra: Sistem Audit dan Perbaikan Aksesibilitas Otomatis bagi Pengguna Tunanetra pada Infrastruktur Cloud*
  - Kelompok Kami Mau A: Muhamad Rafi Fernanda (13240002), Muhammad Farid Farhan (13240014)
  - Prodi Teknologi Informasi, Universitas Siber Indonesia, Desember 2026
- **Kata Pengantar**
  - Syukur dan dokumentasi proyek: arsitektur, IaC, chaos testing, FinOps
  - Basis data: snapshot repositori 22 November 2026
  - Ucapan terima kasih: Dedi Dwi Saputra, S.T., M.Kom. (dosen), pimpinan prodi, rekan penguji
  - Pengakuan keterbatasan teknis secara terbuka (dibahas di Bab IV)
- **Daftar Isi**
- **Daftar Gambar**: Gambar 3.1 (topologi arsitektur), Gambar 3.2 (sequence antrean, lease fencing, penyajian artefak GCS)
- **Daftar Tabel**: Tabel 1.1, 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 4.4

---

## BAB I PENDAHULUAN

### 1.1 Latar Belakang
- Data BPS 2024: 72,78% penduduk mengakses internet (naik dari 69,21% di 2023); kepemilikan ponsel 68,65%
- Digitalisasi belum menjamin akses setara bagi disabilitas
- Landasan hukum: UU No. 8 Tahun 2016 dan PP No. 42 Tahun 2020
- Hambatan pengguna screen reader: gambar tanpa alt text, tombol tanpa nama, form tanpa label
- Standar WCAG: Perceivable, Operable, Understandable, Robust
- Studi empiris:
  - Amaliah dkk. (2023): 34 situs provinsi, 2.088 pelanggaran dalam 24 jenis
  - Fithriyaningrum dkk. (2021): tinjauan literatur sistematis
  - Lestari dkk. (2024): portal kementerian
- Gap solusi: alat yang ada hanya audit tanpa perbaikan, atau mode baca tanpa pembenahan semantik
- Solusi AksaraNetra:
  - Input URL, lalu Chromium headless (Playwright) + axe-core (WCAG 2.0/2.1 A dan AA)
  - Perbaikan hanya pada elemen aman, dengan verifikasi dan rollback
  - Output: mode Reader dan laporan audit, diproses di salinan halaman
- Tantangan infrastruktur: beban CPU/memori headless browser, kegagalan render, isolasi jaringan untuk URL masukan user
- Pendekatan: GCP Jakarta, Terraform 5 modul, RMIG privat, Cloud SQL PG16 Regional HA (row locking + lease fencing), GCS privat

### 1.2 Rumusan Masalah (5 pertanyaan)
1. Alur mesin audit (perbaikan selektif, rollback, Reader, laporan aman)
2. Desain infrastruktur deklaratif 5 modul Terraform dengan RMIG privat yang tahan gangguan dan elastis
3. Konsistensi artefak lintas zona di GCS dan koordinasi antrean (row locking dan lease fencing)
4. Hasil verifikasi perangkat lunak dan ketahanan multi-zona (chaos testing)
5. Estimasi biaya bulanan (FinOps)

### 1.3 Tujuan
- **1.3.1 Tujuan Umum**: membangun dan mengevaluasi aplikasi audit dan perbaikan aksesibilitas di atas cloud yang andal, aman, dan terukur biayanya
- **1.3.2 Tujuan Khusus** (5 sasaran):
  1. Alur audit dengan validasi URL ketat, rollback per elemen, mode Reader, dan laporan
  2. Topologi 5 modul Terraform di Jakarta, RMIG privat di balik Global External HTTPS ALB
  3. GCS privat tanpa kunci statis dan lease fencing di Cloud SQL HA
  4. Verifikasi perangkat lunak dan chaos testing
  5. FinOps untuk 1.000 kunjungan dan 200 audit per hari, plus proyeksi optimasi

### 1.4 Manfaat
- **1.4.1 Teoritis**: model alur terpadu audit, fix, verifikasi, rollback; studi kasus beban headless browser dengan antrean berbasis PostgreSQL tanpa message broker
- **1.4.2 Praktis**: jalur akses alternatif bagi tunanetra; laporan prioritas bagi pengelola situs; acuan teknis bagi developer (modul Terraform, kapasitas, chaos test, FinOps)
- **1.4.3 Akademis**: contoh penerapan materi Cloud Computing (IaC, MIG, HA DB, object storage privat, isolasi jaringan, FinOps); titik awal bagi peneliti berikutnya

### 1.5 Batasan Masalah (6 poin)
1. Hanya URL publik HTTP/HTTPS port standar; tolak lokal, privat, metadata. First-party script diizinkan sementara pada SPA hydration window
2. Audit hanya yang bisa diuji otomatis (axe-core), bukan klaim konformitas penuh. Usability testing dengan tunanetra belum dilakukan. Perbaikan otomatis hanya pada elemen aman
3. Kapasitas: skenario 1.000 kunjungan dan 200 audit per hari dengan rate limit per IP. Beban di atas batas autoscaling di luar cakupan
4. Unit test fase SQLite dipisah dari contract test fase HA. Chaos test hanya satu skenario (bukan klaim SLA)
5. FinOps: 730 jam per bulan, steady-state, tanpa kredit, tanpa lonjakan autoscaling, tanpa pajak, belum dicocokkan dengan tagihan aktual
6. Snapshot dibekukan pada 22 November 2026. Gap kesiapan produksi dibahas terbuka di Bab IV

### 1.6 Analisis Kesenjangan
- **1.6.1 Kondisi Ideal**
  - Portal publik setara bagi tunanetra (WCAG A/AA, UU 8/2016, PP 42/2020)
  - Infrastruktur stabil lintas zona tanpa SPOF, deklaratif, privat, artefak terpisah dari disk lokal, biaya transparan
- **1.6.2 Kondisi Aktual**
  - Kepatuhan rendah, ribuan pelanggaran berulang
  - Perbaikan di sisi pengelola lambat
  - Alat yang ada parsial
  - Chromium dan Playwright menyita CPU dan memori
- **1.6.3 Kesenjangan (Tabel 1.1)**, 5 aspek:
  - Aksesibilitas halaman layanan publik
  - Kecepatan tindak lanjut perbaikan
  - Keterpaduan alat bantu pengguna
  - Batas keandalan evaluasi otomatis
  - Ketahanan infrastruktur beban berat
- **1.6.4 Solusi yang Ditawarkan**
  - Lapisan aplikasi:
    1. Mesin audit + perbaikan selektif + rollback
    2. Mode Reader
    3. Laporan audit
  - Lapisan infrastruktur:
    1. RMIG privat di balik ALB (auto-healing, autoscaling, rolling replace)
    2. Cloud SQL HA dengan row locking dan lease fencing
    3. GCS privat dengan token IMDS
    4. Cloud NAT dan Private Google Access

---

## BAB II TINJAUAN PUSTAKA

### 2.1 Aksesibilitas Web dan Standar WCAG pada Layanan Publik
- Definisi aksesibilitas dan dasar hukum (UU 8/2016, PP 42/2020)
- WCAG 2.0/2.1 level A/AA dan 4 prinsip
- Alasan perlu headless browser (DOM dinamis)
- Keterbatasan audit otomatis: hanya sebagian kriteria, tetap perlu manual dan usability testing

### 2.2 Komputasi Awan GCP dan Regional Managed Instance Group
- Compute Engine, general-purpose machine family
- Global External HTTPS ALB: distribusi lintas zona, tanpa sticky session
- RMIG: instance template seragam, sebaran lintas zona, auto-healing berbasis health check, autoscaling
- Rolling replace (server baru dibuat dulu, baru yang lama dihentikan)
- Konsekuensi: node harus stateless

### 2.3 Infrastructure as Code Deklaratif dengan Terraform
- Definisi IaC dan model deklaratif
- Pemecahan modul dan graf dependensi eksplisit
- Mengurangi configuration drift
- Siklus hidup dan teardown terurut

### 2.4 Cloud SQL PostgreSQL Regional HA dan Lease Fencing
- Pemisahan DB relasional dan object storage
- HA: primary dan standby di dua zona, replikasi sinkron, auto failover, PITR
- `FOR UPDATE SKIP LOCKED` (atomic row locking) untuk antrean tanpa broker
- Lease berbatas waktu + heartbeat, basis waktu server DB, fencing token

### 2.5 GCS Privat, Autentikasi IMDS, dan Isolasi Jaringan
- Pola upload-before-commit dan objek unik per percobaan
- Token OAuth 2.0 dari IMDS (tanpa kunci JSON statis)
- Subnet privat, Private Google Access, Cloud NAT
- Authenticated reverse proxy (HMAC), CSP ketat, anti MIME sniffing (cegah stored XSS)

### 2.6 Pemodelan Biaya Operasional Cloud (FinOps)
- Definisi FinOps dan basis 730 jam per bulan
- Penggerak biaya: compute, disk, DB HA, load balancer, NAT, storage
- Efek PGA, lifecycle retensi, versioning dan soft delete off
- CUD dan sifat estimasi

---

## BAB III ANALISIS DAN PERANCANGAN SISTEM

### 3.1 Profil Beban Kerja dan Alur Aplikasi AksaraNetra
- Komponen: Next.js (frontend), Laravel (API), antrean di DB, worker Chromium + Playwright + axe-core
- Render DOM pada viewport 1440 x 1000
- Output 4 artefak: halaman Reader, DOM terperbaiki, laporan PDF, screenshot
- 4 batas operasional (mode hemat sumber daya):
  - HTML maks 5 MiB, maks 1 redirect pada host yang sama
  - Heap Node 192 MB, Chromium 160 MB (1 renderer)
  - Screenshot maks 2.400 px, timeout audit 180 detik
  - Browser pool didaur ulang tiap 50 pemakaian atau idle 30 detik

### 3.2 Topologi Arsitektur dan Dekomposisi Lima Modul Terraform
- Domain `aksaranetra.rafifernanda.site`, region asia-southeast2
- Cloudflare DNS-only, IPv4 global statis ALB
- Frontend :3000 dan API :8787
- Terraform >= 1.6.0, provider Google >= 5.30.0
- **Tabel 3.1** (5 modul): `vpc`, `cloud_sql`, `mig`, `alb`, `gcs`
- 1 node = 3 container (worker dengan shared memory 1 GB, API, frontend)
- Shielded VM, OS Login, create-before-destroy
- **Gambar 3.1**: topologi
- **Tabel 3.2** (spesifikasi final):
  - 2-3 node e2-medium (Ubuntu 22.04, 2 shared vCPU, 4 GiB, disk 30 GB)
  - Autoscaler CPU 70%, cooldown 120 detik
  - Health check interval 10 detik, gagal 3 kali, initial delay 300 detik
  - Rolling replace: max surge 2, max unavailable 0
  - Cloud SQL: 1 vCPU, 3,75 GiB, SSD 10-50 GB, SSL wajib, backup harian + PITR 7 hari
  - GCS: STANDARD, retensi 7 hari, versioning off, soft delete 0 detik
  - ALB: IPv4 global statis, Managed SSL, redirect 301, rute :3000 dan :8787

### 3.3 Desain Persistensi GCS Privat dan Koordinasi Lease Fencing
- Token IMDS: timeout koneksi 1 detik, tolak redirect, refresh 30 detik sebelum kedaluwarsa
- File sementara Playwright di disk lokal, lalu upload-before-commit dengan precondition objek belum ada
- Heartbeat sebelum, selama, dan sesudah upload
- Satu job audit per server
- 5 tahap lease:
  1. Token acak 48 hex, berlaku 45 detik
  2. Kedaluwarsa dihitung dari waktu server DB
  3. Heartbeat tiap 10 detik
  4. Update status wajib cocok dengan token aktif
  5. Recovery: kembali ke antrean jika percobaan < 2, selain itu gagal permanen
- **Gambar 3.2**: sequence (jalur normal vs failover)

### 3.4 Keamanan Jaringan, Pengiriman Artefak, dan Perencanaan Kapasitas
- Subnet privat tanpa IP publik; Cloud NAT untuk egress; PGA untuk GCS dan Artifact Registry
- Firewall: health check Google, SSH via IAP, intra-subnet; peering Cloud SQL dilepas rapi saat teardown
- Validasi URL: tolak IP literal, lokal, privat, metadata, dan DNS rebinding
- Buffered reverse proxy, token HMAC, 4 file resmi, CSP + nosniff
- Rate limit per IP dengan HTTP 429
- **Tabel 3.3** (kapasitas):
  - 5 audit per jam per IP
  - 45-60 detik per audit (60-80 per jam per slot)
  - 2 node steady-state: 480-800 audit per hari
  - Teoretis 2 node: 2.880 per hari; burst 3 node: sekitar 180 per jam
  - Beban terkalibrasi: 200 audit per hari, puncak 20-25 per jam
  - GCS: 1.400 set x 5 MiB = 6,84 GiB, dibulatkan 10 GiB

---

## BAB IV HASIL DAN PEMBAHASAN

### 4.1 Implementasi IaC, Audit Statis Terraform, dan Verifikasi Produksi
- Audit statis: PASSED WITH WARNINGS; bug logika status Managed SSL diperbaiki
- Temuan: integrasi kunci aplikasi dan GCS di startup script; risiko HTTP 409 pada nama Cloud SQL saat re-provisioning
- Verifikasi Console 21 November 2026: forwarding rule HTTPS aktif, trafik ke node zona A, request dari Asia, Amerika, Eropa, SSL terkelola berfungsi

### 4.2 Pengujian Perangkat Lunak dan Pengamatan Mesin Audit
- Fase SQLite: 178 test, 933 asersi, line coverage 79,47% (863/1.086), modul inti 93,18-100%, 10/10 mutation tertangkap (mock auditor, tanpa Chromium)
- Fase HA (contract test):
  - PostgreSQL 16 di CI + mock GCS: klaim eksklusif, tolak fencing token basi, batas 2 percobaan, upload bersyarat, degradasi 503
  - 42 uji paritas API, 5 kontrak frontend Next.js, 8 skenario entrypoint
- Observasi awal mesin audit:
  - sulselprov.go.id: 3 uji, 13 menjadi 2 temuan (-84,62%), 20 elemen DOM stabil
  - kepriprov.go.id: 2 uji, 8 elemen DOM stabil
  - Dicatat sebagai pengamatan awal, bukan penilaian menyeluruh

### 4.3 Pengujian Ketahanan Multi-Zona RMIG (Chaos Testing, 21 November 2026)
- Timeline:
  - Job diterima detik ke-10,24
  - Node zona A dimatikan detik ke-75,29
  - Recovery dimulai detik ke-90,65
  - Node aktif kembali detik ke-100,98
- 893/893 probe HTTP 200, galat 0,0%, HTTP RTO 0,0 detik
- Catatan: RTO hanya untuk endpoint HTTP; job di node mati menunggu lease 45 detik
- **Tabel 4.1** (latensi):

| Persentil | Normal (2 node) | Failover (1 node) | Perubahan |
|---|---|---|---|
| p50 | 131,94 ms | 132,32 ms | +0,3% |
| p90 | 149,54 ms | 191,35 ms | +28,0% |
| p95 | 175,53 ms | 241,83 ms | +37,8% |
| p99 | 266,49 ms | 379,31 ms | +42,3% |

- Penyebab kenaikan tail latency: jendela health check LB 30 detik dan antrean pada satu node
- RPO: UNVERIFIED (progres 0%) karena skrip polling tanpa header otorisasi (HTTP 404), bukan kegagalan DB
- **Tabel 4.2**: rekap seluruh lapisan pengujian (unit, contract, paritas API, observasi audit, chaos)

### 4.4 Estimasi Biaya Operasional Bulanan (FinOps) Region Jakarta
- **Tabel 4.3** (730 jam, steady-state 2 node):

| Komponen | USD/bulan |
|---|---|
| Compute 2 x e2-medium | 65,78 |
| Disk 60 GB pd-standard | 3,12 |
| Cloud SQL PG16 Regional HA | 128,22 |
| SSD DB 10 GiB | 4,42 |
| Global ALB (1 forwarding rule) | 18,25 |
| Cloud NAT gateway | 2,04 |
| IP Cloud NAT | 3,65 |
| Data processing NAT (~3,3 GiB) | ~0,15 |
| GCS 10 GiB | 0,23 |
| **Total** | **~225,86** |

- Cloud SQL + SSD = US$132,64 (58,7%); compute US$65,78; ALB US$18,25
- PGA menekan biaya pemrosesan NAT
- CUD 1 tahun: sekitar 37% pada komponen compute
- Belum termasuk node ketiga, fluktuasi egress, dan pajak

### 4.5 Evaluasi Kesenjangan Teknis dan Batasan Implementasi (Tabel 4.4)
6 gap pada snapshot 22 November 2026:
1. **Disk lokal**: direktori sementara audit sukses belum dihapus langsung setelah upload
2. **Startup script**: SSL DB belum strict, belum ada penanda mode HA, belum ada Ops Agent
3. **Kredensial, CORS, API URL**: kredensial statis, CORS longgar, alamat API frontend diinjeksi runtime padahal dibekukan saat build Next.js. Remediasi: Secret Manager, CORS HTTPS saja, sinkron saat build
4. **IAM objek**: binding level proyek di modul compute (melanggar least privilege). Pertahankan level bucket saja
5. **CI/CD**: belum memicu rolling replace, masih SSH ke satu server statis
6. **Uptime check**: mengharapkan string, API mengembalikan boolean; target belum sesuai nama RMIG

3 batasan metodologis:
- Chaos test hanya satu kejadian (bukan SLA, bukan beban di atas 3 node)
- RPO end-to-end belum terverifikasi
- FinOps belum dicocokkan dengan faktur aktual

---

## BAB V PENUTUP

### 5.1 Kesimpulan (5 poin)
1. Mesin audit: perbaikan selektif + rollback, mode Reader, 4 artefak, penurunan pelanggaran 84,62% di sulselprov.go.id
2. Arsitektur 5 modul Terraform: RMIG privat 2-3 node, autoscaler CPU 70%, Cloud NAT, PGA, Shielded VM, IAP
3. GCS privat + token IMDS + upload-before-commit + proxy HMAC + CSP; lease 48 hex / 45 detik
4. Testing: 178 test, coverage 79,47%, 893 probe sukses, p99 +42,3%, RPO UNVERIFIED
5. FinOps ~US$225,86 per bulan; CUD 1 tahun berpotensi memangkas sekitar 37% biaya compute

### 5.2 Saran (5 langkah prioritas)
1. Hapus direktori sementara setelah upload dan pencatatan manifes
2. Hardening startup script: SSL strict, penanda HA, Ops Agent, Secret Manager, CORS, API URL saat build
3. Cabut IAM level proyek; CI/CD memicu rolling replace; perbaiki uptime check
4. Perbaiki skrip RPO; uji beban hingga 3 node; audit FinOps terhadap faktur
5. Pemeriksaan manual dan usability testing bersama tunanetra pengguna screen reader

## Daftar Pustaka (17 referensi)
- [1] BPS, Statistik Telekomunikasi Indonesia 2024
- [2]-[7] Jurnal aksesibilitas web (Khan dkk.; Amaliah dkk.; Fithriyaningrum dkk.; Lestari dkk.); [3] UU 8/2016; [4] PP 42/2020
- [8] Terraform Registry (RMIG)
- [9]-[11], [13]-[17] Dokumentasi Google Cloud (instance groups, updating MIGs, Cloud SQL HA, PGA, pricing, ALB, Cloud NAT, general-purpose machines)
- [12] Dokumentasi PostgreSQL (explicit locking, SKIP LOCKED)

---

# BAGIAN 2: OUTLINE PPT (10 slide)

| # | Judul Slide | Poin Isi |
|---|---|---|
| 1 | Cover | AksaraNetra, "Web Accessibility Auditor & Infra Cloudnya". Tagline: membantu pengelola web mengecek aksesibilitas dan menyediakan mode Reader bagi tunanetra. Kelompok Kami Mau A, Des 2026 |
| 2 | Apa itu AksaraNetra? | (1) Banyak web layanan publik sulit diakses screen reader. (2) Audit otomatis dengan axe-core + IBM ACE, WCAG 2.0-2.2 Level A dan AA. (3) Pengelola dapat skor, daftar perbaikan, laporan unduhan, badge publik; tunanetra dapat Mode Reader. Diagram: Input URL, Audit, (Skor/Laporan/Badge) dan (Mode Reader) |
| 3 | Kebutuhan AksaraNetra di GCP | (1) Chromium asli via Playwright. (2) Satu audit bisa sampai 240 detik, jadi harus lewat antrean. (3) File laporan dan screenshot aman di luar server. (4) Layanan tetap hidup walau satu server bermasalah |
| 4 | Gambaran Besar Infrastruktur | Cloudflare + GCP LB, RMIG (Server Zona A dan B), Cloud SQL HA, GCS. Minimal 2 server kembar di zona berbeda (asia-southeast2). Cloud SQL menyimpan status antrean dan skor, backup otomatis. GCS menyimpan laporan dan screenshot |
| 5 | Isi di Dalam Setiap Server | 3 service Docker: (1) Next.js (tampilan), (2) Laravel API + worker (antrean dan hasil), (3) Node.js + Playwright + Chromium (mesin audit). Alur: Next.js, Laravel API, Laravel Worker, Playwright + Chromium |
| 6 | Cara Kerja Server Kembar (Regional MIG) | (1) Satu template, disebar merata lintas zona Jakarta. (2) Swap 2 GB untuk Chromium. (3) Auto-replace server macet; autoscale 2 menjadi 3 node saat antrean ramai |
| 7 | Data & File Terpisah dari Server | Server stateless (bebas restart/diganti). Status job dan skor ke Cloud SQL. PDF, CSV, JSON, screenshot diunggah ke GCS lalu file lokal dihapus. Diagram: Server VM ke Cloud SQL HA / GCS / hapus file lokal |
| 8 | Antrean Aman dengan Lease Fencing | DB memberi tiket waktu (lease) saat worker ambil tugas. Worker mati dan tiket habis, tugas dibuka untuk worker lain. Mencegah tugas nyangkut atau dikerjakan dua kali. Diagram sequence: Worker A mati, Worker B ambil alih |
| 9 | Otomatisasi Deploy & Keamanan | (1) Terraform: jaringan, server, DB, storage sebagai kode. (2) GitHub Actions: rolling replace tanpa memutus layanan. (3) HTTPS penuh, SSRF Guard, Cloud Ops Agent |
| 10 | Thank You | AksaraNetra Web Accessibility Auditor, Kelompok Kami Mau A |

---

# BAGIAN 3: INKONSISTENSI LAPORAN vs PPT (bereskan sebelum presentasi)

| Topik | Laporan | PPT | Risiko |
|---|---|---|---|
| Hapus file lokal | Gap #1: belum dihapus langsung setelah upload sukses | Slide 7: langsung menghapus file lokal | PPT mengklaim hal yang laporan akui belum ada |
| CI/CD rolling replace | Gap #5: belum memicu rolling replace, masih SSH ke server statis | Slide 9: GitHub Actions menjalankan rolling replace | Kontradiksi langsung |
| Cloud Ops Agent | Gap #2: belum terpasang | Slide 9: sudah dipakai memantau server | Kontradiksi langsung |
| Mesin audit | Hanya axe-core | axe-core + IBM ACE | Salah satu salah, atau laporan tertinggal dari kode |
| Versi WCAG | 2.0 dan 2.1 | 2.0-2.2 | Sama seperti di atas |
| Timeout audit | 180 detik | 240 detik | Angka berbeda |
| Output artefak | Reader HTML, DOM terperbaiki, PDF, screenshot | PDF, CSV, JSON, screenshot | Daftar artefak berbeda |
| Swap 2 GB, skor, badge publik | Tidak disebut | Disebut | Fitur tidak terdokumentasi di laporan |

Tindakan:
- Pilih satu sumber kebenaran (kode di repo), samakan laporan dan PPT
- Fitur yang belum ada (gap #1, #2, #5) ditulis "direncanakan" di PPT, bukan diklaim sudah jalan

Kekurangan struktural PPT: tidak ada slide untuk hasil pengujian, FinOps, dan batasan. Tambahkan minimal:
1. **Hasil Chaos Testing**: 893/893 probe HTTP 200, p99 +42,3%, RPO UNVERIFIED
2. **Estimasi Biaya**: ~US$225,86 per bulan, Cloud SQL 58,7%
3. **Keterbatasan & Rencana Perbaikan**: 6 gap dan 5 saran

Typo di laporan: "Jakarta,05 Desember 2026" (kurang spasi setelah koma).
