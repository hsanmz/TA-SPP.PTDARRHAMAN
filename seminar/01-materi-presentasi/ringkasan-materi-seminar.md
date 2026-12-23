# Ringkasan Materi Seminar Rancangan Proyek Tugas Akhir

Dokumen ini merangkum seluruh poin wajib **Lembar Panduan Seminar Rancangan Proyek Tugas Akhir** (maksimal **15 slide**, durasi **10 menit presentasi + 5 menit komentar penguji & pembimbing**), diselaraskan dengan:
- Naskah Tugas Akhir (`.docs/BAB-1-PENDAHULUAN.docx`, `BAB-2`, `BAB-3`, `BAB-4`)
- Desain & Spesifikasi Sistem (`DESIGN.md`, `PRD-v2.md`, `README.md`)
- Implementasi Tahap Development (`app/`) + Rencana Integrasi Payment Gateway **Midtrans**

---

## Pemetaan Poin Panduan ke Rencana 15 Slide

| Slide | Judul Slide | Poin Panduan | Estimasi Waktu |
|---|---|---|---|
| **1** | **Judul Tugas Akhir & Identitas** | Poin 1: Judul, Jenis Aplikasi (Web), Objek (PTDARRAHMAN) | 0:30 |
| **2** | **Latar Belakang** | Poin 2: Kondisi awal, masalah nyata di PTDARRAHMAN, urgensi | 0:50 |
| **3** | **Rumusan Masalah & Ruang Lingkup** | Poin 3: Masalah utama, kendala sistem berjalan, batasan | 0:50 |
| **4** | **Tujuan & Manfaat (termasuk Kompetensi Santri)** | Poin 4: Tujuan sistem, manfaat instansi/wali/admin/santri | 0:50 |
| **5** | **Alur Bisnis Utama (Flowchart)** | Poin 5a: Flowchart proses bisnis SPP, non-SPP, & pembayaran | 1:00 |
| **6** | **Use Case Diagram** | Poin 5b: Aktor (Superadmin, Admin/Kasir, Wali Murid, Midtrans) | 0:50 |
| **7** | **Sequence Diagram Pembayaran** | Poin 5c: Alur pembayaran Midtrans (target) & verifikasi kasir (dev) | 1:00 |
| **8** | **UI/UX: Halaman Login (`/auth`)** | Poin 7a: Desain autentikasi & kontrol akses berbasis peran | 0:40 |
| **9** | **UI/UX: Dashboard Utama (`/beranda`)** | Poin 7b: Ringkasan kas, grafik pertumbuhan, & status tagihan | 0:45 |
| **10** | **UI/UX: Fitur Utama (`/tagihan`, `/pembayaran`, `/event`)** | Poin 7c: Manajemen tagihan, verifikasi kasir, & target Midtrans | 0:50 |
| **11** | **UI/UX: E-Kuitansi Digital (`/kuitansi/$nomor`)** | Poin 7c: Kuitansi shareable WhatsApp + QR Verifikasi HMAC | 0:40 |
| **12** | **Arsitektur & Pemilihan Teknologi** | Poin 8a–8b: TanStack Start, React 19, Cloudflare D1, Midtrans + Jurnal | 0:50 |
| **13** | **Kerapihan Kode & Pengujian** | Poin 8d: Modularitas, TypeScript, ESLint/Prettier, 37 Unit/SSR Tests | 0:40 |
| **14** | **Rencana Pengerjaan (Timeline 20 Minggu)** | Poin 8c: 6 fase pengerjaan + status dev saat ini vs target Midtrans | 0:35 |
| **15** | **Penutup & Terima Kasih** | Penutup & sesi tanya jawab / masukan penguji | 0:20 |
| **Total** | **15 Slide** | **Semua Poin 1–8 Terpenuhi** | **~10:00** |

---

## Detail Konten per Poin Panduan

### 1. Judul Tugas Akhir
- **Nama Aplikasi**: **PayPTD** (`payptd`)
- **Judul**: *PayPTD: Perancangan Ulang Sistem Sumbangan Pembinaan Pendidikan (SPP) PTDARRAHMAN*
- **Jenis Aplikasi**: Aplikasi Web (*Full-Stack Web Application* berbasis SSR & Serverless Edge)
- **Objek & Instansi**: **PTDARRAHMAN** (`ptd.arrahmanic.org` — Pesantren Tahfidz Qur'an dan Digital Arrahman)
  - **Superadmin**: Pengelolaan akun pengguna, konfigurasi tahun ajaran, tarif SPP, dan rekening/integrasi pembayaran.
  - **Admin Keuangan / Kasir**: Manajemen santri, tagihan SPP & non-SPP, verifikasi pembayaran, pencatatan tunai, pengeluaran operasional, infaq, dan laporan keuangan.
  - **Wali Murid / Santri**: Portal monitoring tagihan real-time, pembayaran mandiri, riwayat transaksi, dan unduh e-kuitansi.

### 2. Latar Belakang
- **Kondisi Awal**: Sistem pembayaran SPP sebelumnya dibangun secara monolitik (Laravel) dengan keterbatasan fleksibilitas alur pembayaran dan pelaporan.
- **Permasalahan Nyata di Lapangan**:
  1. Pencatatan pembayaran di luar aplikasi masih dilakukan secara manual satu per satu oleh admin.
  2. Pemanfaatan **Microsoft Excel** sebagai alat bantu pencatatan menyulitkan integrasi dan pelacakan riwayat transaksi secara terpusat.
  3. Kurangnya integrasi antara pembayaran otomatis dan manual membuat verifikasi memakan waktu dan rawan kesalahan input (*human error*).
- **Urgensi Penyelesaian**: Transparansi dan akurasi tata kelola keuangan pesantren (SPP bulanan, tagihan non-SPP, patungan/event, dan infaq) membutuhkan satu platform terintegrasi yang real-time, minim kesalahan catat, dan mudah diakses wali murid.

### 3. Rumusan Masalah & Ruang Lingkup
- **Masalah Utama**:
  1. Bagaimana merancang ulang sistem pembayaran SPP yang mengintegrasikan pencatatan transaksi terpusat tanpa ketergantungan Excel?
  2. Bagaimana menyediakan mekanisme pembayaran yang mendukung **pembayaran online terotomatisasi (target: Midtrans)** sekaligus **pembayaran manual/verifikasi kasir** dalam satu alur kas yang konsisten?
  3. Bagaimana menyajikan laporan keuangan dan bukti bayar digital (e-kuitansi) yang transparan dan dapat diaudit?
- **Kendala Sistem Berjalan**: Data terpecah antara aplikasi lama dan Excel, tidak ada *audit trail* terstruktur, dan proses verifikasi bukti transfer masih lambat.
- **Ruang Lingkup (Batasan Masalah)**:
  - Fokus pada manajemen keuangan santri PTDARRAHMAN: SPP bulanan, tagihan non-SPP, event/patungan, infaq, pengeluaran operasional, dan laporan kas.
  - Tidak mencakup modul akademik (nilai/absensi) maupun sistem kepegawaian.
  - Status proyek saat ini berada pada **tahap development (MVP internal)**: alur upload bukti transfer, verifikasi kasir, dan pembayaran tunai telah berjalan; integrasi **Midtrans Payment Gateway** dirancang pada arsitektur untuk fase integrasi berikutnya sebelum *launching*.

### 4. Tujuan & Manfaat
- **Tujuan**:
  1. Menghasilkan aplikasi web manajemen SPP modern menggunakan **React 19 + TanStack Start + Cloudflare D1**.
  2. Mengimplementasikan perhitungan tagihan SPP fleksibel (rentang bulan) serta pengelolaan cicilan non-SPP dan event.
  3. Merancang integrasi **Midtrans Payment Gateway** (VA, QRIS, e-wallet) berdampingan dengan verifikasi kasir & pembayaran tunai.
  4. Menyediakan portal wali murid dengan e-kuitansi digital ber-QR verifikasi HMAC dan laporan arus kas ekspor Excel/PDF.
- **Manfaat**:
  - **Bagi Instansi (PTDARRAHMAN)**: Digitalisasi keuangan terpusat, mempercepat verifikasi, mengurangi kesalahan pencatatan, dan meningkatkan akuntabilitas melalui *audit trail*.
  - **Bagi Wali Murid**: Memantau tagihan kapan saja secara real-time, membayar lebih praktis (target Midtrans), dan mengakses kuitansi digital langsung via tautan/WhatsApp.
  - **Bagi Pengembangan Kompetensi Santri**:
    1. Menjadi proyek nyata (*real-world case study*) bagi santri jurusan RPL/IT PTDARRAHMAN dalam menerapkan arsitektur web modern, basis data edge (Cloudflare D1), dan keamanan aplikasi.
    2. Melatih literasi keuangan digital dan disiplin administrasi berbasis sistem informasi di lingkungan pesantren.
    3. Menghasilkan dokumentasi teknis, desain UI/UX, dan *clean codebase* yang dapat dipelajari serta dikembangkan berkelanjutan oleh generasi santri berikutnya.
