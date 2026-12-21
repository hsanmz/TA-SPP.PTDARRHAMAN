# School Fee Manager

Jadi kita akan buat spp app nih bree.. sistemnya nnti akan ada payment gateway mungkin gampangnya nnti kita pake qris aja dari pak kasir, biar ga terlalu rebet, trus untuk notifikasi kita akan menggunakan whatsapp js, tapi untuk konfigurasi 2 ini nnti dulu kita urus belakangan, sekarang kita akan module dan fitur nya dulu, pertama parents, students jadi parents itu bisa link kali ya disebutnya ke 2 atau lebih students, nnti diatur aja, nah parents itu akan dibuat / crud manual oleh admin, students itu ada import export nya dan download xample import biar format nya ga salah (by excel yaa), nah trus tagihan, jadi tagihan itu ada 2 tagihan spp dan tagihan non spp, tagihan spp itu ditagih otomatis oleh sistem dan dikasih notifikasi oleh sistem ke whatsapp untuk suruh bayar nnti kasih link pembayaran aja langsung biar ga rebet parents nya kadanga kan bnyak yang katro yaa. kalo non spp itu dibuat manual oleh admin, siapa aja students nya, tagihan apa dll lengkap lah pokoknya serta nominalnya pasti, trus ada pengaturan nominal spp kan digenerate otomatis ya oleh sistem, nah ini ada configurasinya agar nominalnya sesuai (non spp bisa dicicil nnti yaa, jadi mau bayar berapa dulu gituu), nnti dibuat aja configurasinya pak, trus juga ada event (misal event kelulusan, ini bisa dicicil pak, dan bisa dicicil berkali kali, dan ada progres nya pasti dan ada deadline batas waktu pembayaran walau sebenernya ga berlaku jadi akan tetep bisa bayar sampai 3 bulan setelah waktu deadline pembayaran habis pak gituu. dan kita bisa tentuin ini untuk students mana aja atau semuanya gituu), trus ada opsional infaq (opsional infaq ini ada disemua transaksi), ohh ya jadi motode pembayaran itu ada 2 (by app yaitu qris, dan offline nnti admin yang konfirmasi sudah bayar, dan pastinya ada bukti pembayaran nya yaa.) ohh yaa jngan lupa ada history transaksi dan setiap historynya ada kuitansi nya ya pak.. kuitansinya ini bisa dishare yaa. ohh yaa jngan lupa laporan keuangan nya yaa pak dipisah tuhh mana uang offline mana uang aplikasi (yang bayar by app qris) trus uang non spp, uang spp, uang event (by event yaa), dan uang infaq. serta pengeluarannnya ya pak. ini aplikasi akan berjalan di website dan akan di wrapper ke mobile, artinya ui/ux nya harus menyesuaikan dekstop dan mobile nya ya pak, design :
📐 Tata Letak & Struktur (Layout)

Bento Grid Layout: Tren tata letak kotak-kotak rapi seperti menu kompartemen (populer digunakan oleh Apple, Linear, dan Stripe).

Generous Whitespace: Berikan ruang kosong yang cukup antar elemen. Jangan menumpuk informasi agar aplikasi terlihat "bernapas" dan mewah.

Pixel-Perfect Consistency: Jarak (padding dan margin) harus konsisten (biasanya menggunakan kelipatan 4px atau 8px).

🎨 Warna & Estetika

Refined Color Palette: Batasi warna. Gunakan warna dasar netral yang solid (seperti abu-abu sangat gelap obsidian, bukan hitam pekat #000) dan satu warna aksen yang mencolok (vibrant electric/neon accent) untuk tombol utama.

Subtle Gradients & Glassmorphism: Gunakan efek gradasi yang sangat tipis dan efek kaca transparan (frosted glass) untuk memberikan kesan kedalaman (depth).

🔤 Tipografi & Konten

Typography Hierarchy: Perbedaan ukuran yang tegas antara judul (headers) dan teks isi (body). Startup premium sangat mementingkan keterbacaan (readability).

Modern Sans-Serif Fonts: Gunakan font berstandar internasional seperti Inter, SF Pro (Apple), Geist, atau Satoshi.

🕹️ Pengalaman & Detail (UX/UI)

Micro-interactions: Animasi kecil yang halus saat tombol ditekan atau menu digeser.

Sleek Icons: Gunakan ikon dengan garis tipis (line icons) yang konsisten dari satu library yang sama (misalnya Lucide Icons atau Phosphor Icons).

This project was built with plain React + TanStack Start + Tailwind CSS + Drizzle ORM.

## Build with TanStack Start

Continue developing this project using the TanStack Start app.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

Menggunakan **Bun**:

```sh
bun install
bun run dev
```

## Development & Konfigurasi Basis Data

Sistem menggunakan **Drizzle ORM** dengan arsitektur **Cloudflare D1 Native Database**:

1. **Database Produksi Utama (Cloudflare D1 `DB` & `DB_STORAGE`)**: ID `bcf1d253-7f8a-4669-b399-05d06127240f` (nama: `payptd`) di edge Cloudflare Workers. Menghandle seluruh tabel transaksional dan penyimpanan bukti bayar (`/api/proofs/{id}`).
2. **Local SQLite Fallback**: `data/ta-spp.db` untuk pengembangan offline tanpa jaringan dan testing otomatis (`bun test`).
3. **Turso**: Telah sepenuhnya dihapus. Sistem 100% menggunakan Cloudflare D1.

- **Tagihan Terpadu (Non-SPP Multi-Siswa/Per-Kelas & Event)**: Pembuatan tagihan Non-SPP (pilih 1 siswa, per kelas, atau banyak siswa sekaligus) dan Event (seluruh santri aktif atau pilih per kelas) dipusatkan di menu `/tagihan`, terhubung dengan **Kategori Tagihan** aktif dari Pengaturan (auto-fill judul & nominal default), lengkap dengan opsi cicilan dan minimal cicilan. Pada daftar `/tagihan`, tagihan Non-SPP dan Event dikelompokkan 1 baris per grup/event (klik baris untuk membuka halaman monitoring).
- **Monitoring Tagihan (`/tagihan/$tagihanId`)**: Halaman khusus untuk memantau progres pelunasan tagihan Non-SPP & Event per santri beserta CTA tab **Riwayat Pembayaran**. Klik baris nama santri di halaman monitoring untuk melihat modal riwayat pembayaran santri tersebut pada tagihan terkait.
- **Kuitansi Gabungan (1 Transaksi = 1 Kuitansi)**: Saat mencatat pembayaran multi-bulan SPP atau multi-tagihan via `recordBatchPayment`, sistem menerbitkan `batch_receipt_number` bersama untuk seluruh item dalam transaksi tersebut (di samping `receipt_number` per tagihan) sehingga seluruh rincian item dapat dibuka, dicetak, dan dikirim ke WhatsApp dalam satu kuitansi gabungan (`/kuitansi/$nomor`).

### Variabel Lingkungan (`.env`)

```sh
# Local Development & Testing (Offline SQLite)
DATABASE_URL="file:./data/ta-spp.db"
DATABASE_AUTH_TOKEN=""

# WhatsApp Gateway (Fonnte / Simulasi) — Opsional untuk lokal, di produksi default "simulation" di wrangler.json
WHATSAPP_PROVIDER="simulation"
FONNTE_TOKEN=""
APP_URL="https://payptd.hugoedmoundo.workers.dev"

# Penyimpanan Bukti Bayar (Cloudinary) — Opsional, agar D1 tidak terbebani gambar base64
CLOUDINARY_URL=""

# Payment Gateway Xendit (Portal Wali Santri) — Kosongkan untuk mode simulasi lokal
XENDIT_SECRET_KEY=""
XENDIT_WEBHOOK_TOKEN=""
```

### Deployment Produksi (Cloudflare Workers)

Seluruh perintah `wrangler` harus dijalankan dari direktori `app/` (tempat `wrangler.json` berada):

```sh
cd app
bunx wrangler secret put FONNTE_TOKEN           # Masukkan token device Fonnte
bunx wrangler secret put CLOUDINARY_URL         # Masukkan cloudinary://<api_key>:<api_secret>@<cloud_name>
bunx wrangler secret put XENDIT_SECRET_KEY      # Masukkan secret key Xendit
bunx wrangler secret put XENDIT_WEBHOOK_TOKEN   # Masukkan callback verification token Xendit
bun run deploy                                  # Vite build + wrangler deploy
```

### Aplikasi Mobile Android (Capacitor APK) & Landing Page

- **Landing Page Khusus Mobile Web (`/`)**: Saat diakses dari **browser web mobile**, `/` menampilkan landing page unduhan APK beserta tombol alternatif **Masuk Portal Web** menuju `/auth`. (Untuk pratinjau dari desktop, gunakan `/?landing=1`).
- **Auto-Skip di Desktop & Aplikasi Mobile**: Saat diakses dari **browser desktop** (`!isMobileBrowser()`) maupun dari dalam **aplikasi mobile Android** (`isMobileAppContext()` via Capacitor native bridge, User-Agent `PayPTD-Mobile`, `display-mode: standalone`, atau `?app=1`), `/` otomatis melewati landing page dan langsung mengarahkan pengguna ke `/auth` (atau `/beranda` jika sudah login).
- **Sinkronisasi & Build APK**:
  - Prasyarat toolchain Capacitor 9 (`@capacitor/cli` `9.2.0`): **Node.js >= 24 LTS**, **Bun**, **JDK 21**, dan **Android SDK API 37** (`compileSdkVersion = 37`, `minSdkVersion = 26`, Gradle `9.8.2`, AGP `9.4.1`).
  - Jalankan `bun run cap:sync` dari `app/` setelah mengubah `capacitor.config.ts`.
  - Build APK dapat dilakukan melalui Android Studio (`bun run cap:open`), `./gradlew assembleDebug` di `app/android/`, atau GitHub Actions workflow `.github/workflows/android-apk.yml`.
  - Untuk menyajikan file APK langsung dari landing page, letakkan hasil build di `app/public/downloads/payptd-arrahman.apk`.

### Menjalankan Aplikasi

Menggunakan **Bun**:

```sh
# 1. Pasang dependensi
bun install

# 2. Terapkan skema & migrasi ke database lokal (SQLite)
bun run db:apply

# 3. Seed akun awal & profil sekolah
bun run seed

# 4. Jalankan server pengembangan (buka http://localhost:5173 sesuai output Local di terminal)
#    Catatan WSL2 (/mnt/c): boot awal vite dev bisa memakan waktu ~1-2 menit sebelum port siap.
bun run dev

# Alternatif cepat untuk menguji bundle produksi secara lokal (setelah `bun run build`):
bun run preview

# 5. Jalankan automated test suite (Unit, Scenario, HTTP SSR, Performance Benchmark)
bun run test
```

### Akun Awal (Seed)

Log-in menggunakan **username**:

| Username     | Password          | Role       | Deskripsi                                               |
| ------------ | ----------------- | ---------- | ------------------------------------------------------- |
| `superadmin` | `SuperAdmin123!.` | Superadmin | Akses penuh + kelola staf admin di menu Pengguna        |
| `admin`      | `Admin123!.`      | Admin      | Kelola santri, tagihan, verifikasi bukti bayar, laporan |

- Jika akun belum tersedia di basis data baru, jalankan `bun run seed`.
- Orang tua santri dapat mendaftar (signup) langsung dengan username dan nomor telepon.

---

## 🎨 Design System & Paritas 100% Project PPDB

Sistem mengadopsi 100% design system dan komponen antarmuka dari **Project PPDB** (`apps/ppdb` dan `packages/ui`):

1. **Halaman Login (`/auth`)**:
   - Layout kartu tunggal terpusat penuh (_single centered card_) yang identik 100% dengan `apps/companyprofile` dan `apps/superadmin`.
   - Kanvas latar belakang warna gading (_Ivory_ `--bg` / `#F7F5F0`), lapisan gradasi diagonal halus, pola titik geometris islami (`.bg-pattern-dots`), serta dua bola cahaya ambient blur (`w-72` emerald di kanan atas dan `w-96` emas di kiri bawah).
   - `AuthCard` proporsional ramping (`max-w-[22rem]`) identik dengan `packages/ui/src/components/ui/auth-card.tsx` di `project-ppdb`, garis aksen gradasi atas 1px (`linear-gradient(90deg, #1A6B47, #D4A853)`), logo statis di dalam panel login, subtitle `Masukkan akun untuk melanjutkan.`, judul `PAYPTDARRAHMAN`, input berikon (`User`, `Lock`, toggle `Eye`/`EyeOff`), dan tautan **Lupa username/password?** di bawah tombol **Masuk** yang menggeser (*slide*) kartu ke panel **Pulihkan akun** dengan mekanisme `grid-template-rows: 0fr / 1fr` agar tinggi kartu selalu pas mengikuti panel aktif.
   - **Kelola Pengguna (`/pengguna`)**: Klik baris/kartu staf membuka modal **Detail Akun Pengguna** (kontak WhatsApp/email, login terakhir, tanggal dibuat, status aktif, ID). Fitur **Reset Sandi** menggunakan **slide modal** dalam satu modal (Konfirmasi → Hasil kata sandi sementara + status pengiriman + alasan kegagalan bila tidak terkirim otomatis + tombol **Salin** + tombol **Tutup**).

2. **Halaman Profile Baru (`/profil`)**:
   - Layout grid dua kolom (`lg:grid-cols-[320px_1fr]`).
   - Panel identitas: `AvatarEditor` (unggah lokal terkompresi WebP atau tautan URL eksternal, inisial fallback), nama lengkap, username, badge peran dinamis (`SUPERADMIN`, `ADMIN`, `ORANG TUA`), dan baris metadata (Username, Email, No. WhatsApp, Status).
   - Panel formulir: `SectionCard` untuk Informasi Profile dan `SectionCard` untuk Ganti Password.

3. **Integrasi Ganti Kata Sandi**:
   - Fitur ganti kata sandi disatukan langsung ke dalam halaman Profile (`/profil`) pada seksi _Ganti Password_.
   - Dialog terpisah (`PasswordDialog`) dan tombol gembok di header telah dihapus untuk alur navigasi terpadu.
   - Penggantian kata sandi mewajibkan kata sandi lama dan otomatis mencabut sesi lain milik pengguna; sesi yang sedang dipakai tetap aktif.

4. **Pembersihan Jejak & Branding Lovable**:
   - Seluruh artefak identitas Lovable (komentar template, file plan `.lovable/`, modul `lovable-error-reporting.ts`) telah dibersihkan secara total.
   - Satu-satunya paket yang dipertahankan adalah dependensi build `@lovable.dev/vite-tanstack-config` di `devDependencies` yang diperlukan untuk orkestrasi build TanStack Start dan Nitro Cloudflare target.

5. **Paritas Komponen Dashboard (`@repo/ui` & `apps/ppdb` project-ppdb)**:
   - **Fondasi Warna & Token Tailwind v4**: Seluruh token semantik CSS (`--color-background`, `--color-card`, `--color-primary`, `--color-border`, dsb.) dibungkus menggunakan `hsl(var(...))` di `@theme inline`, memastikan Tailwind CSS v4 menghasilkan kode warna valid (bukan transparan) dan modifier opacity seperti `bg-primary/10` menghasilkan `color-mix()` yang akurat.
   - **Kanvas & Kartu Kontras Tinggi**: Kanvas utama berlatar Gading Hangat (`#F7F5F0`, `bg-background`) dipadukan dengan permukaan kartu solid putih bersih (`#FFFFFF`, `bg-card` / `bg-white`), sudut melengkung `rounded-2xl`, dan garis batas halus (`border-slate-100` / `border-slate-200/80`), menghilangkan transparansi berlebih (_glassmorphism over_) agar data keuangan tajam dan mudah dibaca.
   - **Sidebar Bersih & Solid**: Mengadopsi `DashboardSidebar` dari `packages/ui` project-ppdb dengan latar solid `bg-white`, border pemisah `border-r border-slate-200/80`, bayangan halus `shadow-xs`, indikator bar aktif vertikal emerald, icon `LayoutDashboard` berlabel `"Dashboard"`, dan toggle collapse melayang beranimasi 180°.
   - **Header Utama & BrandMark**: Mengadopsi `DashboardHeader` solid `bg-white/95 backdrop-blur-md border-b border-slate-200/80`, `BrandMark` dinamis dengan monogram kaligrafi Arab `"ار"`, nama `"PTDARRAHMAN"`, serta titik indikator status emerald bercahaya (`bg-emerald-primary shadow-[0_0_4px_rgba(26,107,71,0.5)]`). Dilengkapi semantic search modal `Ctrl+K` dengan panel solid putih dan tombol menu mobile.
   - **Dropdown Profile**: Mengadopsi `DashboardProfileMenu` dengan tombol picu solid berborder halus, kartu profil gradasi emerald halus, avatar fallback emerald ke gelap, badge peran pill berikon dot hijau, opsi _"Lihat Profil"_, dan tombol _"Keluar"_ warna `text-rose-danger`.
   - **Dashboard Utama (`/beranda`)**: Identik dengan `AdminDashboardPage.tsx` di `apps/ppdb`, menggunakan `PageHeaderCard` berblok metrik dinamis (Semester Aktif, Status Kas dengan pulse dot, Santri Terdaftar), 4 kolom `StatCard`, Bento Grid grafik 6 bulan `GrowthChartCard` & alert `AttentionCard`, serta baris distribusi 3 kolom.
6. **Paritas Desain UI Seluruh Halaman Operasional (Project PPDB Standards)**:
   - **Kuitansi Resmi (`/kuitansi/$nomor`)**: Menggunakan `OfficialReceiptCard` berformat **ISO A5 Landscape (`210mm × 148mm`)** layaknya kuitansi resmi Indonesia lengkap dengan kop lembaga, watermark logo wordmark pesantren (`/logo.png`), baris *Sudah terima dari*, *Uang sejumlah (terbilang)*, *Untuk pembayaran*, kotak *Jumlah*, pengesahan bagian keuangan, QR code verifikasi langsung, serta toolbar aksi di bagian atas (Kembali, Cetak A5, WhatsApp, Salin Link).
   - **Navigasi SPA Persisten & Hemat Kuota**: `AppShell` dirender persisten di layout `/_authenticated` (`route.tsx`), pengecekan sesi `me()` dan query tabel di-cache oleh React Query (`staleTime: 2–5 menit`) tanpa polling latar belakang 15 detik maupun double-navigation. Seluruh rute utama dilengkapi parallel `loader` prefetching (saat intent hover dan pasca-login), lazy loading library chart (`recharts`) & data dropdown modal, agregasi SQL langsung (`GROUP BY` / `SUM` / `COUNT`) pada `adminDashboardData`, `listPayments`, `listGroupedInvoices`, dan `getReportSummary`, operasi batch untuk `generateSppForPeriod` / `updateInvoiceGroup` / `importStudents`, serta indeks komposit D1/SQLite (`invoices_group_idx`, `invoices_event_idx`, `expenses_spent_at_idx`, `students_deleted_name_idx`, `parents_deleted_name_idx`, `parent_students_student_idx`) sehingga perpindahan halaman dan respons API tetap cepat.
   - **Manajemen Tagihan (`/tagihan`, `/tagihan/$tagihanId`)**: Daftar Non-SPP & Event dikelompokkan 1 baris per grup/event (tanpa kolom aksi, tanpa scroll horizontal, dan tampilan kartu mobile). Klik baris membuka monitoring per santri & riwayat pembayaran beserta tombol Edit & Hapus; penghapusan melakukan hard delete jika belum ada pembayaran atau soft delete ke menu **Arsip** jika sudah ada pembayaran.
   - **Halaman Arsip & Pemulihan (`/arsip`)**: Menu khusus admin dengan 4 tab: **Tagihan** (`spp`, `non_spp`, `event`), **Siswa**, **Orang Tua**, dan **Pembayaran Dibatalkan** (`voided`). Penghapusan tagihan melakukan **hard delete** jika belum ada pembayaran `confirmed` maupun `voided`, dan **soft delete** jika sudah ada. Penghapusan siswa dan orang tua (berdasarkan santri terkait) melakukan **hard delete** jika belum memiliki kuitansi sah (`confirmed` + `receipt_number`) maupun pembayaran `voided`, serta **soft delete** ke arsip jika sudah ada. Pembayaran `voided` juga dapat dipulihkan kembali ke status `confirmed` melalui `restoreVoidedPayment` (dengan validasi sisa tagihan & `recalcInvoice`). Mengklik baris/item membuka modal detail arsip *read-only* langsung di halaman Arsip (daftar santri, riwayat pembayaran, kuitansi) tanpa berpindah ke halaman aktif, serta mendukung aksi **Pulihkan** (*restore*) dengan konfirmasi.
   - **Monitoring Pembayaran (`/pembayaran`)**: Tabel desktop rapi & kartu mobile bersih dengan tombol aksi langsung (`Bukti`, `Konfirmasi`, `Tolak`, `Kuitansi`, `Void`), filter status dan kanal dana (`Tunai`, `Transfer (Rekening)`, `Payment Gateway`), serta pemilih kanal **Tunai** atau **Transfer (Rekening)** saat admin mencatat pembayaran manual (Payment Gateway khusus transaksi otomatis/online).
   - **Laporan Keuangan (`/laporan`)**: Dilengkapi filter periode **Keseluruhan (Semua Periode)** dan **Per Semester**, pemisahan total & jumlah transaksi per kanal (**Tunai**, **Transfer Rekening**, **Payment Gateway**), rincian **Infaq** per kanal, komposisi sumber pemasukan, penerimaan per event, dan daftar pengeluaran operasional (ekspor Excel & cetak PDF).
   - **Pengeluaran (`/pengeluaran`)**: Tabel desktop & tampilan kartu mobile terpisah tanpa scroll horizontal paksa di layar kecil.
   - **Data Siswa (`/siswa`, `/siswa/$studentId`) & Wali Murid (`/orang-tua`)**: Tabel bersih tanpa kolom aksi dan tanpa scroll horizontal (kartu responsif di mobile); klik baris di `/siswa` membuka profil detail `/siswa/$studentId` (lengkap dengan CTA Edit dan Hapus/Arsip hard/soft delete), dan klik baris di `/orang-tua` membuka modal edit/kelola wali murid. Pembuatan akun **Orang Tua** (`/orang-tua`) dan **Admin** (`/pengguna`) menggunakan **username & kata sandi sementara otomatis dari sistem** (tanpa input manual username) dengan **slide modal hasil 2-tahap** yang menampilkan status pengiriman otomatis (terkirim/tidak), ringkasan data yang masuk ke sistem, kredensial hasil generate, dan tautan kirim manual WhatsApp bila pengiriman otomatis gagal.

7. **Aset Brand Statis (Logo, Favicon, Manifest)**:
   - `app/public/` menyimpan `logo.png` (wordmark 1280×490) untuk kartu login, `brand-mark.png` (mark persegi 512×512) untuk tile sidebar, set favicon (`favicon.ico`, `favicon-16x16.png`, `favicon-32x32.png`, `favicon-48x48.png`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`), dan `site.webmanifest`.
   - Semua aset dipetakan di `app/src/lib/brand.ts` (`BRAND_ASSETS`) dan dirujuk dari `head()` di `app/src/routes/__root.tsx`.
   - Aplikasi ini tidak memiliki endpoint branding dinamis `/companyprofile/*`, upload logo/favicon, atau UI pengelolaannya. Logo dan ikon sepenuhnya static asset. Rincian berkas ada di `DESIGN.md` bagian 2.4.

---

## 🧪 Pengujian Otomatis & Verifikasi Sistem (Automated Tests)

Seluruh fitur sistem diuji secara otomatis dan lolos 100% menggunakan test runner bawaan Bun:

```sh
# Menjalankan seluruh test suite (Unit Crypto, Account Scenarios 1-12, HTTP SSR, Performance)
DATABASE_URL="file:./data/ta-spp.db" CRON_SECRET="test-secret" bun test --timeout 30000

# Menjalankan pengujian spesifik skenario manajemen akun & relasi wali-santri (12 skenario)
DATABASE_URL="file:./data/ta-spp.db" bun test --timeout 30000 src/test/account-scenarios.test.ts

# Menjalankan pengujian cryptographic auth & session lifecycle
DATABASE_URL="file:./data/ta-spp.db" bun test --timeout 30000 src/test/unit-crypto-auth.test.ts

# Menjalankan pengujian SSR Cloudflare worker & cron endpoints
DATABASE_URL="file:./data/ta-spp.db" CRON_SECRET="test-secret" bun test --timeout 30000 src/test/http-ssr.test.ts
```

### Fitur Keamanan & Manajemen Akun Terverifikasi

1. **Relasi Wali Murid 1-ke-Banyak (1-to-Many)**: Satu akun wali dapat mengelola banyak santri sekaligus dengan switcher dinamis di dashboard beranda (`/beranda`).
2. **Isolasi Tagihan & IDOR Defense**: Verifikasi ketat otorisasi hubungan orang tua-santri pada `submitPayment` mencegah manipulasi tagihan santri lain (_Insecure Direct Object Reference_).
3. **Isolasi Riwayat Pembayaran Wali Murid**: Query `listPayments` bagi wali secara dinamis memfilter riwayat berdasarkan seluruh `student_id` yang terhubung via `parent_students`. Wali dapat melihat seluruh transaksi anak-anaknya—termasuk pembayaran tunai yang dicatat admin/kasir di kantor sekolah—tanpa bocornya transaksi santri lain.
4. **Proteksi Concurrency & Atomic Transaction**: Mutasi pembayaran (`recordPayment`, `confirmPayment`, `voidPayment`) dilindungi dalam `db.transaction` atomik dengan status guard `where(eq(status, ...))`. Konfirmasi ganda atau pembatalan simultan menghasilkan 0 baris terdampak dan otomatis digagalkan.
5. **Manajemen Status Akun & Revokasi Sesi**: Tombol aktif/nonaktif akun wali di `/orang-tua` dan akun staf di `/pengguna` yang secara instan menghapus sesi aktif dan menolak akses masuk saat dinonaktifkan.
6. **CRON Otomasi Tagihan SPP Terproteksi**: Endpoint `/api/cron/generate-spp` mewajibkan HTTP POST dan token `Bearer` rahasia `CRON_SECRET` dengan validasi parameter tahun (2000-2100) dan bulan (1-12).
7. **Idempotensi Penagihan SPP**: Pemicuan ganda penagihan SPP untuk periode bulan dan tahun yang sama dijamin 100% tidak menghasilkan duplikasi tagihan berkat indeks parsial unik `invoices_spp_unique`.
