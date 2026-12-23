# PayPTD — Application Developer Guide

Aplikasi web & mobile wrapper (**Capacitor 9**) untuk manajemen SPP, tagihan Non-SPP/Event, verifikasi pembayaran, pengeluaran operasional, dan laporan keuangan **Pesantren Tahfidz Qur'an dan Digital Ar-Rahman**.

Untuk gambaran arsitektur backend lengkap, diagram ERD, alur webhook/cron, referensi API/RPC, dan benchmark, lihat **[`../README.md`](../README.md)**.

---

## Tech Stack

- **Framework:** TanStack Start + React 19 + TanStack Router (SSR & Server Functions)
- **Styling:** Tailwind CSS v4 + Radix UI + Lucide Icons
- **Database & ORM:** Drizzle ORM (`drizzle-orm/d1` untuk produksi Cloudflare D1 `payptd`, `libsql` SQLite untuk lokal/testing)
- **Payment Gateway:** Xendit REST API v2 (dengan mode simulasi lokal bila `XENDIT_SECRET_KEY` kosong)
- **Media Storage:** Cloudinary (opsional via `CLOUDINARY_URL`) → fallback Cloudflare D1 (`DB_STORAGE.payment_proofs`)
- **Notifications:** Fonnte → WhatsApp Cloud API → Resend Email → tautan manual `wa.me`
- **Mobile Wrapper:** Capacitor 9 Android (`id.sch.ptdarrahman.payptd`, UA `PayPTD-Mobile`)

---

## Setup Lokal (Offline SQLite)

```bash
# 1. Pasang dependensi
bun install

# 2. Salin environment default
cp .env.example .env

# 3. Terapkan skema & seed akun awal
bun run db:apply
bun run seed

# 4. (Opsional) Seed akun wali murid dummy + 2 santri
bun --env-file=.env scripts/seed-dummy-parent.ts

# 5. Jalankan dev server
bun run dev
# Alternatif uji bundle produksi lokal:
bun run build && bun run preview
```

> Catatan WSL2 (`/mnt/c`): boot awal `vite dev` dapat memakan waktu ~1–2 menit sebelum port siap.

### Akun Awal (Seed)

Login menggunakan **username**:

| Username | Password | Role | Deskripsi |
| --- | --- | --- | --- |
| `superadmin` | `SuperAdmin123!.` | Superadmin | Akses penuh + manajemen staf admin (`/pengguna`) |
| `admin` | `Admin123!.` | Admin | Kelola santri, tagihan, verifikasi pembayaran, pengeluaran, laporan |
| `wali1` | `Wali123!.` | Parent (opsional) | Dibuat oleh `scripts/seed-dummy-parent.ts` untuk uji portal wali multi-anak |

---

## Konfigurasi & Variabel Lingkungan

Salin [`.env.example`](.env.example) ke `.env`. Pada produksi Cloudflare Workers, basis data dikonfigurasi otomatis via binding `DB` dan `DB_STORAGE` di [`wrangler.json`](wrangler.json).

```sh
# Local SQLite (Development & Testing)
DATABASE_URL="file:./data/ta-spp.db"
DATABASE_AUTH_TOKEN=""

# WhatsApp Gateway
WHATSAPP_PROVIDER="simulation" # simulation | fonnte | cloud
FONNTE_TOKEN=""
APP_URL="https://payptd.hugoedmoundo.workers.dev"

# Penyimpanan Bukti Bayar (opsional)
CLOUDINARY_URL=""

# Payment Gateway Xendit (kosongkan untuk mode simulasi lokal)
XENDIT_SECRET_KEY=""
XENDIT_WEBHOOK_TOKEN=""

# Proteksi CRON (opsional di lokal, wajib di produksi)
CRON_SECRET=""
```

---

## Deployment Produksi (Cloudflare Workers)

Jalankan dari direktori `app/`:

```bash
bunx wrangler secret put FONNTE_TOKEN
bunx wrangler secret put CLOUDINARY_URL
bunx wrangler secret put XENDIT_SECRET_KEY
bunx wrangler secret put XENDIT_WEBHOOK_TOKEN
bunx wrangler secret put CRON_SECRET
bun run deploy
```

---

## Build Android APK (Capacitor 9)

- Prasyarat lokal: **Node.js ≥ 24 LTS**, **Bun**, **JDK 21**, dan **Android SDK API 37**.
- Jalankan `bun run cap:sync` setelah mengubah [`capacitor.config.ts`](capacitor.config.ts).
- Penanganan *edge-to-edge* status bar/navigation bar Android dilakukan secara native di [`android/app/src/main/java/id/sch/ptdarrahman/payptd/MainActivity.java`](android/app/src/main/java/id/sch/ptdarrahman/payptd/MainActivity.java) (padding `systemBars | displayCutout | ime` pada `android.R.id.content`, ikon bar gelap/terbaca di tema terang, dan inset di-nol-kan ke WebView agar tidak *double padding* dengan `env(safe-area-inset-*)`), dipadukan dengan `plugins.SystemBars` (`insetsHandling: "disable"`, `style: "LIGHT"`) di [`capacitor.config.ts`](capacitor.config.ts).
- Build otomatis tersedia melalui workflow GitHub Actions [`../.github/workflows/android-apk.yml`](../.github/workflows/android-apk.yml).
- Letakkan hasil build di `public/downloads/payptd-arrahman.apk` bila ingin disajikan langsung melalui landing page mobile web (`/`).
- Ilustrasi panduan instalasi APK Android (termasuk dialog izin sumber tidak dikenal di Chrome/Android) disimpan di `public/images/install/step-1-download.jpg` hingga `step-4-install.jpg` dan ditampilkan di seksi `#instalasi` pada landing page mobile (`/`).

---

## Scripts & Testing

| Script | Perintah | Fungsi |
| --- | --- | --- |
| `dev` | `vite dev` | Menjalankan dev server TanStack Start |
| `build` | `vite build` | Build produksi ke `.output/` (target Cloudflare Module) |
| `preview` | `vite preview` | Pratinjau lokal bundle produksi |
| `test` | `bun run test` | Menjalankan 50 automated tests (unit crypto, scenario 1–14, Excel export & proof cleanup, HTTP SSR, benchmark) |
| `lint` | `eslint .` | Pemeriksaan statis ESLint |
| `db:apply` | `bun --env-file=.env scripts/db-apply.ts` | Terapkan skema ke DB lokal |
| `seed` | `bun --env-file=.env scripts/seed.ts` | Seed profil sekolah & akun `superadmin`/`admin` |
| `deploy` | `vite build && wrangler deploy` | Build & deploy ke Cloudflare Workers |
| `cap:sync` | `capacitor sync android` | Sinkronisasi konfigurasi Android |

Untuk menjalankan subset pengujian tertentu:

```bash
DATABASE_URL="file:./data/ta-spp.db" bun test --timeout 30000 src/test/unit-crypto-auth.test.ts
DATABASE_URL="file:./data/ta-spp.db" bun test --timeout 30000 src/test/account-scenarios.test.ts
DATABASE_URL="file:./data/ta-spp.db" CRON_SECRET="test-secret" bun test --timeout 30000 src/test/http-ssr.test.ts
```

---

## Fitur Backend Inti di `src/`

- **Dual-driver DB & D1 safety:** [`src/lib/db/client.ts`](src/lib/db/client.ts) (`withTransaction`, `chunkArray`).
- **Edge Worker Entry & REST API:** [`src/server.ts`](src/server.ts) (`/api/cron/generate-spp`, `/api/webhooks/xendit`, `/api/proofs/:id`).
- **Tagihan Terpadu & Kuitansi Gabungan:** Non-SPP/Event dikelompokkan via `group_id`/`event_id`, pembayaran multi-item menerbitkan `batch_receipt_number` bersama di samping `receipt_number` per tagihan.
- **Arsip Hard/Soft Delete:** Penghapusan tagihan, siswa, dan orang tua melakukan hard delete bila belum ada transaksi sah/voided, atau soft delete ke `/arsip` bila sudah memiliki riwayat pembayaran.
- **Aset Brand Statis:** `logo.png`, `brand-mark.png`, favicon, dan `site.webmanifest` disimpan statis di `public/` dan dipetakan di [`src/lib/brand.ts`](src/lib/brand.ts).
