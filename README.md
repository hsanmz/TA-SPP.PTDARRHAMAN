# Sistem Pembayaran SPP & Manajemen Keuangan Sekolah — Ar-Rahman

> **Pesantren Tahfidz Qur'an dan Digital Ar-Rahman**  
> Platform manajemen SPP (Sumbangan Pembinaan Pendidikan), tagihan non-SPP, verifikasi bukti pembayaran, dan laporan keuangan sekolah.

---

## 📌 Dokumen Acuan Resmi

| Dokumen | Deskripsi & Tautan |
|---|---|
| **Pedoman AI & Pengembang** | [AGENTS.md](AGENTS.md) — Aturan wajib pembaruan dokumentasi, standar penulisan naskah TA (.docs), dan panduan arsitektur hybrid database. |
| **Design System & Visual Identity** | [DESIGN.md](DESIGN.md) — Panduan desain visual, palet warna (*Warm Ivory*, *Islamic Emerald*, *Regal Gold*, *Obsidian*), tipografi, token elevasi, komponen, UX pattern verifikasi kasir, dan standar e-receipt/kuitansi digital. |
| **Product Requirements Document (PRD)** | [PRD-v.1.md](PRD-v.1.md) — Spesifikasi kebutuhan bisnis fungsional resmi (Role Admin & Murid, alur rentang bulan SPP, cicilan, upload bukti transfer, verifikasi approve/reject, pencatatan pengeluaran operasional, kuitansi, dan laporan ekspor). |

---

## 🏛️ Arsitektur Proyek

- **Aplikasi Utama:** [`app/`](app/) — Berbasis **React 19 + TanStack Start (SSR & Server Functions) + Tailwind CSS v4**.
- **Aplikasi Mobile Android (Capacitor):** [`app/android/`](app/android/) & [`app/capacitor.config.ts`](app/capacitor.config.ts) — Wrapper Android (`id.sch.ptdarrahman.payptd`) dengan User-Agent `PayPTD-Mobile` dan workflow build APK otomatis di [`.github/workflows/android-apk.yml`](.github/workflows/android-apk.yml).
- **Landing Page & Auto-Redirect (`/`):** Landing page unduhan APK (`app/src/components/landing/payptd-landing.tsx`, `landing-preview.tsx`, `landing-data.ts`) hanya tampil ketika dibuka di **browser web mobile** (atau dengan `?landing=1` untuk pratinjau). Mengusung desain *mobile-first* editorial dengan palet resmi Ar-Rahman, identitas ikon statis `brand-mark.png` di header/footer landing, pratinjau interaktif (*Dasbor Wali Santri*, *Pembayaran & Infaq*, *E-Kuitansi A5*), manfaat, fitur terimplementasi, alur instalasi APK, serta FAQ. Jika dibuka di **browser desktop** maupun di dalam **aplikasi mobile** (`isMobileAppContext()` pada `app/src/lib/mobile-app.ts`), `/` otomatis melewati landing page dan langsung mengarahkan ke `/auth` (atau `/beranda` jika sesi aktif).
- **Basis Data Utama (Produksi):** **Cloudflare D1** (`payptd`, database_id: `bcf1d253-7f8a-4669-b399-05d06127240f`) dengan Drizzle ORM native D1 driver (`drizzle-orm/d1`).
- **Penyimpanan Media Bukti Transfer:** **Cloudflare D1** (`DB_STORAGE`, ID `bcf1d253-7f8a-4669-b399-05d06127240f`) via `wrangler.json`.
- **Pengembangan Offline:** Local SQLite fallback (`app/data/ta-spp.db`).
- **Naskah Tugas Akhir:** [`.docs/`](.docs/) — Naskah laporan akademik skripsi (`LAPORAN TA.docx`).

---

## 🚀 Fitur Utama Berdasarkan PRD-V1

1. **Role Pengguna:**
   - **Admin Keuangan:** Manajemen murid, penetapan tarif SPP bulanan, verifikasi bukti pembayaran (approve/reject dengan alasan), pencatatan transaksi manual (**Tunai** atau **Transfer Rekening**), manajemen pengeluaran operasional, pemulihan data arsip, dan cetak laporan/kuitansi.
   - **Murid / Wali Santri (Adaptif Desktop & Mobile App):**
     - **Tampilan Desktop (`>= 768px` non-mobile-app):** Tetap memakai layout dashboard ber-sidebar (`DashboardShell`) dengan menu `Dashboard`, `Tagihan`, `Bayar`, `History`, serta dropdown profil & pemilih anak di header kanan layaknya dashboard admin.
     - **Tampilan Mobile App (Capacitor APK / Standalone / `< 768px`):** Otomatis beralih ke `ParentMobileShell` dengan **Mobile Navigation Bar 5 Tab** (`Beranda`, `Tagihan`, tombol tengah kontras **Bayar**, `History`, `Profile`).
     - **Header Pintar Multi-Anak:** Logo + nama aplikasi `PayPTD` + nama santri (tampil statis jika 1 anak; dropdown lengkap dengan opsi **Semua Anak** jika terhubung >1 anak).
     - **Beranda Gaya GoPay:** Kartu total tagihan aktif beraksen emerald-gold, rincian SPP vs Non-SPP/Event, shortcut cepat (`Bayar`, `Tagihan`, `History`), peta status SPP 12 bulan, dan aktivitas terakhir.
     - **Tagihan (`/tagihan`):** 4 filter mobile-standard di atas (`Semua`, `SPP`, `Non-SPP`, `Event`) + filter status (`Semua Status`, `Belum Lunas`, `Lunas`).
     - **Bayar 1 Pintu Payment Gateway Xendit (`/bayar`):** Halaman pembayaran penuh (non-modal) memilih 1 anak, centang SPP multi-bulan & tagihan Non-SPP/Event (mendukung cicilan), infaq sukarela, catatan opsional, langsung checkout via **Xendit** (`POST /v2/invoices` + webhook `/api/webhooks/xendit`, atau mode simulasi lokal bila `XENDIT_SECRET_KEY` belum diset).
     - **History (`/pembayaran`) & E-Kuitansi (`/kuitansi/$nomor`):** Menampilkan seluruh riwayat pembayaran baik lewat Payment Gateway maupun yang dicatat manual oleh admin (Tunai/Transfer), lengkap dengan akses e-kuitansi A5 per item maupun gabungan.
2. **Kuitansi Resmi A5 & Digital (Per Item & Gabungan 1 Transaksi):**
   - Format **ISO A5 Landscape (`210mm × 148mm`)** ala kuitansi resmi Indonesia (*Sudah terima dari*, *Terbilang*, *Untuk pembayaran*, kotak *Jumlah*, pengesahan bagian keuangan) dengan **watermark logo pesantren**, QR Code verifikasi publik, dan siap dibagikan ke WhatsApp wali murid.
   - Mendukung **Kuitansi Gabungan (1 Transaksi = 1 Kuitansi)** melalui `batch_receipt_number` ketika pembayaran mencakup beberapa bulan SPP atau beberapa tagihan sekaligus, sehingga rincian seluruh item tampil dalam satu kuitansi tanpa menghilangkan akses kuitansi per item/bulan.
3. **Laporan & Rekapitulasi Keuangan:**
   - Filter periode fleksibel: **Keseluruhan (Semua Periode)** maupun **Per Semester**.
   - Pemisahan saldo & jumlah transaksi secara eksplisit per kanal dana: **Tunai (Kasir)**, **Transfer (Rekening)**, dan **Payment Gateway**, lengkap dengan rincian pokok tagihan dan **dana Infaq pada masing-masing kanal**.
   - Rekap sumber penerimaan (SPP, Non-SPP, Event per kegiatan, Infaq) serta laporan arus kas (Penerimaan vs Pengeluaran Operasional) dan ekspor Excel/cetak PDF.

---

## 🎨 Paritas Desain 100% Project PPDB & Profil Terpadu

Aplikasi telah mengadopsi 100% visual identity dan design tokens resmi dari **Project PPDB** (`apps/ppdb` dan `packages/ui`):

- **Login Page (`/auth`)**: Layout kartu tunggal terpusat (*single centered card*) dengan latar kanvas warna gading (*Ivory* `#F7F5F0`), lapisan gradasi diagonal halus, pola titik geometris islami (`.bg-pattern-dots`), dua bola ambient blur (emerald di kanan atas, emas di kiri bawah), serta `AuthCard` ramping (`max-w-[22rem]`) yang identik dengan `project-ppdb` (logo statis di dalam panel login, input berikon `User`/`Lock` + toggle `Eye`/`EyeOff`, submit spinner, dan tautan **Lupa username/password?** di bawah tombol **Masuk** yang menggeser kartu ke panel **Pulihkan akun** dengan `grid-template-rows: 0fr / 1fr`).
- **Kelola Pengguna (`/pengguna`)**: Klik baris/kartu staf membuka modal **Detail Akun Pengguna** lengkap (kontak WhatsApp/email, login terakhir, tanggal dibuat, status aktif, ID), serta aksi **Reset Sandi** berbasis **slide modal** (Konfirmasi → Hasil kata sandi baru, status pengiriman, alasan jika tidak terkirim otomatis, tombol **Salin**, tautan WhatsApp manual bila tersedia, dan tombol **Tutup**).
- **Halaman Profil Terpadu (`/profil`)**: Struktur dua kolom (`lg:grid-cols-[320px_1fr]`) dengan bar navigasi atas berikon kembali, panel kiri `AvatarEditor` (unggah lokal WebP/URL eksternal, inisial fallback, status badge aktif, metadata akun), serta panel kanan `SectionCard` untuk Informasi Profile dan Ganti Password.
- **Integrasi Ganti Password**: Pengelolaan kata sandi kini terpusat di dalam halaman Profil (`/profil`). Modal dialog terpisah dan tombol gembok di header telah dihapus untuk alur navigasi yang bersih dan satu pintu.
- **Pembersihan Total Jejak Lovable**: Seluruh artefak identitas, komentar template, berkas rencana `.lovable/`, dan modul error reporting lovable telah dibersihkan secara tuntas. Dependensi runtime/build tetap utuh untuk menjaga stabilitas produksi.
- **Komponen Dashboard & Chrome Layout (`@repo/ui` & `apps/ppdb`)**: Chrome dashboard (Sidebar kaca dengan icon `LayoutDashboard` berlabel *"Dashboard"*, Header Sidebar dengan BrandMark & logo resmi/monogram Arab `"ار"` dan glowing dot, Top Header minimalis tanpa duplikasi judul breadcrumb di desktop sesuai `apps/ppdb` dilengkapi semantic search `Ctrl+K`, dan Profile Dropdown menu bergradien emerald) diselaraskan 100% identik dengan standar Project PPDB.
- **Halaman Dashboard Utama (`/beranda`)**: Mengadopsi arsitektur `AdminDashboardPage.tsx` di `apps/ppdb`, menggunakan `PageHeaderCard` berblok metrik dinamis (Semester Aktif, Status Kas Operasional dengan animated pulse, dan Santri Terdaftar), deretan 4 kartu metrik `StatCard`, Bento Grid 2:1 (`GrowthChartCard` & `AttentionCard`), serta baris distribusi 3 kolom (`DonutCard`, `BreakdownCard`, `ActivityLogsCard`).
- **Aset Brand Statis**: Logo (`logo.png`, wordmark 1280×490) untuk kartu login, mark sidebar (`brand-mark.png`, 512×512), set favicon (`favicon.ico` 16/32/48, `favicon-16x16.png`, `favicon-32x32.png`, `favicon-48x48.png`, `apple-touch-icon.png`), `icon-192.png`/`icon-512.png`, dan `site.webmanifest` disajikan dari `app/public/` serta dirujuk dari `head()` di `app/src/routes/__root.tsx`. Pemetaan aset ada di `app/src/lib/brand.ts` (`BRAND_ASSETS`); project ini tidak memakai endpoint branding dinamis `/companyprofile/*`, upload logo/favicon, atau pengaturan aset brand di database.
- **Halaman Operasional Bergaya PPDB**:
  - **Kuitansi Resmi (`/kuitansi/$nomor`)**: Memakai `OfficialReceiptCard` berformat kertas **ISO A5 Landscape (`210mm × 148mm`)** layaknya kuitansi resmi Indonesia lengkap dengan kop lembaga, watermark logo wordmark pesantren (`/logo.png`), baris *terbilang*, kotak nominal, pengesahan bagian keuangan, QR code verifikasi langsung, serta toolbar aksi (Kembali, Cetak A5, WhatsApp, Salin Link).
  - **Manajemen Tagihan (`/tagihan`)**: Tata letak tabel terpadu ala `DataPendaftarPage`, metrik `PageHeaderCard`, filter jenis & status, `ToolbarCard`, dan progres bar cicilan.
  - **Monitoring Pembayaran (`/pembayaran`)**: Tata letak transaksi ala `PembayaranFormulirPage`, `PageHeaderCard` verifikasi kas akurat lintas halaman, filter status & kanal dana (`Tunai`, `Transfer (Rekening)`, `Payment Gateway`), input pembayaran manual dengan pemilih kanal dana eksplisit, serta tombol aksi langsung di tabel desktop & kartu mobile.
  - **Laporan Keuangan (`/laporan`)**: Filter `Keseluruhan` dan `Per Semester`, 3 kartu posisi kas per kanal (`Tunai`, `Transfer Rekening`, `Payment Gateway`), tabel rekapitulasi kanal lengkap (transaksi, pokok, infaq, total, porsi), kartu rincian **Infaq per kanal**, komposisi sumber dana, event, pengeluaran operasional, serta ekspor Excel & cetak PDF.
  - **Arsip Data Read-Only (`/arsip`)**: Peninjauan arsip tagihan & siswa melalui modal detail *read-only* langsung di halaman Arsip (tanpa melompat keluar ke halaman aktif) dilengkapi tombol **Pulihkan** (*restore*) ke daftar aktif.
  - **Data Wali Murid (`/orang-tua`) & Pengeluaran (`/pengeluaran`)**: Tabel modern dengan header `bg-emerald-primary/5`, pill badge status berindikator dot, dan modal tambah/kelola cepat.
  - **Event & Kegiatan Santri (`/event`)**: Grid kartu berdesain gelombang PPDB dengan progress bar pelunasan, target dana, dan peserta terdaftar.

---

## 🧪 Verifikasi Sistem & Keamanan Teruji (Production Ready)

- **Automated Testing Suite (37 Tests, 100% Pass Rate)**:
  - `unit-crypto-auth.test.ts`: Verifikasi enkripsi PBKDF2 (100.000 iterasi), SHA-256 tokens, penanganan kadaluarsa sesi, pemetaan hak akses berbasis peran (RBAC).
  - `account-scenarios.test.ts`: 12 skenario riil mencakup relasi 1 wali banyak murid (1-to-many), isolasi tagihan antar murid, mitigasi IDOR, pemutusan hubungan tanpa orphan deletion, penonaktifan akun & revokasi instan sesi, transisi kelas/data santri, batasan unik integritas basis data, idempotensi penagihan SPP, isolasi riwayat transaksi multi-anak wali (termasuk pembayaran tunai dicatat kasir), serta proteksi transaksi atomik terhadap race condition konfirmasi/pembatalan ganda.
  - `http-ssr.test.ts`: Pengujian SSR Cloudflare worker, halaman login publik (`/auth`), slip kuitansi digital (`/kuitansi/:receiptNumber`), dan proteksi CRON endpoint (`/api/cron/generate-spp` dengan `CRON_SECRET`).
  - `performance-benchmark.test.ts`: Pengujian kinerja hashing PBKDF2, konkurensi query database (50 parallel reads: Avg/P50/P95/P99 latency), serta skalabilitas pembuatan dan resolusi token sesi.
  - CI/CD Quality Gate: Otomasi continuous integration via GitHub Actions (`.github/workflows/ci.yml`) yang memvalidasi type check, linting, test suite, dan production build otomatis.
- **Audit Trail & Keamanan Endpoint**: Seluruh mutasi data sensitif (santri, tagihan, pembayaran, pengeluaran, status akun) tercatat pada tabel `audit_logs` dan seluruh endpoint otomatisasi terlindungi autentikasi ketat.
- **Optimasi Latensi & Skalabilitas (D1 & SPA)**: Agregasi statistik dashboard, ringkasan pembayaran, pengelompokan tagihan (`listGroupedInvoices`), dan laporan (`getReportSummary`) diproses langsung di SQL (`GROUP BY` / `SUM` / `COUNT`), operasi massal SPP/tagihan/impor dibatch dalam transaksi, indeks komposit ditambahkan pada `invoices`, `expenses`, `students`, `parents`, dan `parent_students`, serta rute dashboard memakai parallel `loader` prefetching dan lazy loading komponen chart/modal.
