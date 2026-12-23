# Teknologi, Jurnal Pendukung, Timeline, & Kerapihan Source Code

Dokumen pendukung untuk **Poin 8 Lembar Panduan Seminar Rancangan Proyek Tugas Akhir**.

---

## 1. Stack Teknologi yang Digunakan

| Lapisan | Teknologi | Peran dalam Sistem |
|---|---|---|
| **Bahasa Pemrograman** | **TypeScript** | *Type-safety* penuh antara frontend, server functions, dan skema database |
| **Framework Full-Stack** | **React 19 + TanStack Start** | SSR, *file-based routing*, dan `createServerFn` untuk RPC yang aman |
| **Styling & UI** | **Tailwind CSS v4 + Radix UI + Lucide** | Antarmuka responsif, aksesibel, konsisten dengan *Design System* PayPTD / PTDARRAHMAN |
| **ORM & Database** | **Drizzle ORM + Cloudflare D1 (SQLite)** | Basis data relasional *serverless* di edge (16 tabel inti), lokal pakai SQLite |
| **Payment Gateway (Target)** | **Midtrans Snap / Core API** | Otomatisasi pembayaran online (QRIS, Virtual Account, E-Wallet) via webhook |
| **Deployment & Runtime** | **Cloudflare Workers + Vite + Bun** | Eksekusi cepat di edge dengan latensi rendah & biaya operasional minimal |
| **Quality & Testing** | **Bun Test, ESLint, Prettier, GitHub Actions** | Otomasi pengujian (37 tests), linting, formatting, dan CI/CD |

---

## 2. Alasan Pemilihan Teknologi & Jurnal Pendukung

*(Seluruh berkas PDF jurnal tersedia di `.docs/teori/bab2/`)*

1. **Digitalisasi Pembayaran SPP Berbasis Web Terpusat**
   - **Rujukan**: Fahlevi, M. R., Rahmawati, D. R., & Karomah, B. M. (2023). *Jurnal Ilmu Komputer dan Sistem Informasi (JIKOMSI)*, 6(3), 200–208.
   - **Relevansi**: Menunjukkan bahwa sistem pembayaran SPP berbasis web meningkatkan efisiensi pengelolaan data, akurasi pencatatan, dan transparansi dibanding pencatatan manual/spreadsheet.

2. **Integrasi Payment Gateway Midtrans**
   - **Rujukan**: Nurfadhilah, R. G., Rahayudi, B., & Purnomo, W. (2024). *Jurnal Pengembangan Teknologi Informasi dan Ilmu Komputer (JPTIIK)*, 8(3), 1303–1313.
   - **Relevansi**: Mendukung pemilihan **Midtrans** sebagai *payment gateway* yang menyediakan beragam kanal pembayaran (VA, QRIS, e-wallet) dengan pembaruan status transaksi otomatis melalui *callback/webhook*, sehingga mengurangi beban verifikasi manual kasir.

3. **Kemudahan Akses & Notifikasi Multi-Kanal (Virtual Account & WhatsApp)**
   - **Rujukan**: Haryani, P., & Ulum, M. M. (2021). *Prosiding SNESTIK*, 1(1), 161–166; serta Intan Tribuana & Zakaria (2023). *LOGIC*.
   - **Relevansi**: Menguatkan desain portal wali murid dan fitur berbagi e-kuitansi ke WhatsApp agar wali santri memperoleh informasi tagihan dan bukti bayar secara cepat.

4. **Arsitektur Modern (TypeScript, React, & Edge Database D1/SQLite)**
   - Dipilih untuk menggantikan arsitektur monolitik lama dengan *end-to-end type safety* (TanStack Start + Drizzle ORM), performa SSR cepat di Cloudflare Workers, serta basis data SQLite/D1 yang ringan namun mendukung transaksi atomik dan *audit trail*.

5. **Metode Pengembangan Agile Scrum**
   - **Rujukan**: Eka Putra dkk. (2023). *JIDT*.
   - **Relevansi**: Memungkinkan pengembangan bertahap (MVP verifikasi kasir & manajemen tagihan terlebih dahulu, dilanjutkan integrasi Midtrans dan penyempurnaan laporan) sesuai umpan balik pihak sekolah.

---

## 3. Timeline Rencana Pengerjaan (20 Minggu / 6 Fase)

Diselaraskan dengan Tabel 3.1 / Subbab 1.6 di `BAB-1-PENDAHULUAN.docx` dan status aktual *development*:

| Fase | Tahap Pekerjaan | Output Utama | Durasi | Status Saat Seminar |
|---|---|---|---|---|
| **1** | Studi Literatur & Analisis Kebutuhan | Dokumen analisis kebutuhan, PRD (`PRD-v2.md`) | 3 Minggu | **Selesai** |
| **2** | Desain Sistem, UML, ERD & UI/UX | Flowchart, Use Case, Sequence, ERD 16 tabel, `DESIGN.md` | 2 Minggu | **Selesai (Rancangan)** |
| **3** | Implementasi Backend & Database | Skema Drizzle D1/SQLite, Auth PBKDF2, Server Functions | 5 Minggu | **Berjalan (Dev)** |
| **4** | Implementasi Frontend & Portal | Halaman `/auth`, `/beranda`, `/tagihan`, `/pembayaran`, `/kuitansi` | 5 Minggu | **Berjalan (Dev)** |
| **5** | Integrasi Midtrans & Pengujian | Webhook Midtrans, UAT, 37+ Automated Tests | 3 Minggu | **Target Berikutnya** |
| **6** | Dokumentasi & Penyusunan Laporan | Finalisasi BAB 4–6 `LAPORAN TA.docx` & Deployment | 2 Minggu | **Menunggu Tahap 5** |

---

## 4. Kerapihan Penulisan Source Code (*Code Quality*)

1. **Struktur Direktori Modular (`app/src/`)**: Pemisahan tegas antara `routes/` (halaman & routing), `components/` (komponen UI reusable), `lib/` (logika bisnis, auth, crypto, db client), dan `test/` (suite pengujian).
2. **Standar Kode & Formatting**: Menggunakan **TypeScript strict**, **ESLint**, dan **Prettier** (`bun run lint`, `bun run format`) untuk menjaga konsistensi gaya penulisan.
3. **Keamanan & Integritas Data**:
   - Password hashing **PBKDF2 (100.000 iterasi)**, session token **SHA-256**, dan RBAC (`superadmin`, `admin`, `parent`).
   - Proteksi *race condition* dengan transaksi atomik serta pencatatan mutasi sensitif di tabel `audit_logs`.
   - E-kuitansi dilengkapi tanda tangan verifikasi **HMAC**.
4. **Automated Testing & CI/CD**:
   - **37 Automated Tests** (`unit-crypto-auth.test.ts`, `account-scenarios.test.ts`, `http-ssr.test.ts`, `performance-benchmark.test.ts`).
   - Otomasi **GitHub Actions** (`.github/workflows/ci.yml`) untuk validasi *type-check*, *lint*, *test*, dan *build* sebelum deployment.
