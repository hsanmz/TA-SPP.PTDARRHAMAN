<div align="center">

<img src="app/public/logo.png" alt="Pesantren Tahfidz Qur'an dan Digital Ar-Rahman" width="420" />

<h1>PayPTD — School Fee &amp; Financial Ledger Engine</h1>

<p>
  <strong>Edge-native billing, multi-channel payment ledger, and automated receipt platform</strong><br />
  Pesantren Tahfidz Qur'an dan Digital Ar-Rahman
</p>

<p>
  <a href="https://github.com/hsanmz/TA-SPP.PTDARRHAMAN/actions/workflows/ci.yml">
    <img src="https://github.com/hsanmz/TA-SPP.PTDARRHAMAN/actions/workflows/ci.yml/badge.svg" alt="CI Status" />
  </a>
  <img src="https://img.shields.io/badge/Runtime-Cloudflare%20Workers-F38020?style=flat-square&logo=cloudflareworkers&logoColor=white" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/Database-Cloudflare%20D1%20%7C%20SQLite-003B57?style=flat-square&logo=sqlite&logoColor=white" alt="Cloudflare D1 / SQLite" />
  <img src="https://img.shields.io/badge/ORM-Drizzle%20ORM-C5F74F?style=flat-square&logo=drizzle&logoColor=black" alt="Drizzle ORM" />
  <img src="https://img.shields.io/badge/Framework-TanStack%20Start-FF4154?style=flat-square&logo=react&logoColor=white" alt="TanStack Start" />
  <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Payments-Xendit%20API%20v2-1570EF?style=flat-square" alt="Xendit API v2" />
  <img src="https://img.shields.io/badge/Tests-50%20Passed-1A6B47?style=flat-square" alt="50 Tests Passed" />
</p>

<p>
  <a href="https://payptd.hugoedmoundo.workers.dev"><strong>Live Production</strong></a> ·
  <a href="#arsitektur-sistem">Arsitektur</a> ·
  <a href="#skema-database--erd">ERD</a> ·
  <a href="#alur-backend-kritis">Alur Kritis</a> ·
  <a href="#referensi-api--rpc">API &amp; RPC</a> ·
  <a href="#pengujian--benchmark">Test &amp; Benchmark</a> ·
  <a href="#menjalankan-secara-lokal">Local Setup</a>
</p>

</div>

---

## Ringkasan Backend

**PayPTD** adalah sistem manajemen pembayaran SPP, tagihan Non-SPP/Event (mendukung cicilan), infaq sukarela, verifikasi bukti transfer, pengeluaran operasional, dan pelaporan arus kas multi-kanal yang berjalan di **Cloudflare Workers Edge** dengan **Cloudflare D1** sebagai basis data produksi utama dan **SQLite lokal** untuk pengembangan serta pengujian offline tanpa dependensi jaringan eksternal.

> README ini difokuskan pada **arsitektur backend, integritas data, konkurensi, keamanan, dan kontrak API**. Dokumentasi visual/UI tersedia di [DESIGN.md](DESIGN.md) dan spesifikasi bisnis di [PRD-v2.md](PRD-v2.md).

### Sorotan Rekayasa (Engineering Highlights)

| Area | Solusi yang Diimplementasikan | Berkas Utama |
| --- | --- | --- |
| **Dual-Driver DB Abstraction** | `Proxy` Drizzle ORM otomatis memilih native `drizzle-orm/d1` di Cloudflare Workers atau `libsql` SQLite lokal (`file:./data/ta-spp.db`) tanpa mengubah kode query. | [`app/src/lib/db/client.ts`](app/src/lib/db/client.ts) |
| **D1 Parameter-Limit Safety** | Utility `chunkArray()` memecah batch `INSERT` massal agar tidak menabrak batas *bound parameters* pada Cloudflare D1. | [`app/src/lib/db/client.ts`](app/src/lib/db/client.ts), [`app/src/lib/backend/spp.ts`](app/src/lib/backend/spp.ts) |
| **Idempotent Billing Engine** | Indeks parsial unik (`invoices_spp_unique`, `invoices_event_unique`) + `onConflictDoNothing()` menjamin pemicuan ulang cron SPP 100% bebas duplikasi. | [`app/drizzle/schema.ts`](app/drizzle/schema.ts), [`app/src/lib/backend/spp.ts`](app/src/lib/backend/spp.ts) |
| **Atomic Status Guards** | Mutasi `confirmPayment`, `rejectPayment`, `voidPayment`, dan `confirmGatewayBatch` memakai klausa `WHERE status = ...` + `.returning()` untuk mencegah *double confirmation* / *race condition*. | [`app/src/lib/backend/gateway.ts`](app/src/lib/backend/gateway.ts), [`app/src/lib/api/payments.ts`](app/src/lib/api/payments.ts) |
| **Edge-Native Web Crypto** | Hashing password **PBKDF2-SHA256** (100.000 iterasi, salt 16 byte), verifikasi *constant-time*, dan session token disimpan dalam bentuk digest SHA-256 hex. | [`app/src/lib/backend/crypto.ts`](app/src/lib/backend/crypto.ts), [`app/src/lib/backend/auth.ts`](app/src/lib/backend/auth.ts) |
| **Multi-Channel Financial Ledger** | Pemisahan eksplisit saldo, jumlah transaksi, pokok tagihan, dan **infaq** per kanal (`cash`, `transfer`, `payment_gateway`) diagregasi langsung di SQL (`GROUP BY` / `SUM` / `COUNT`). | [`app/src/lib/api/reports.ts`](app/src/lib/api/reports.ts), [`app/src/lib/api/dashboard.ts`](app/src/lib/api/dashboard.ts) |
| **Combined Batch Receipts** | Satu transaksi multi-bulan/multi-tagihan menerbitkan `batch_receipt_number` bersama di samping `receipt_number` per item, sehingga kuitansi gabungan & per item sama-sama valid. | [`app/src/lib/api/payments.ts`](app/src/lib/api/payments.ts), [`app/src/lib/backend/gateway.ts`](app/src/lib/backend/gateway.ts) |
| **Hybrid Media Storage Pipeline** | Upload bukti bayar berjenjang: **Cloudinary** (SHA-1 signed upload) → **Cloudflare D1** (`DB_STORAGE.payment_proofs`, dilayani via `/api/proofs/:id` dengan `immutable` cache) → fallback data URL lokal. | [`app/src/lib/storage.ts`](app/src/lib/storage.ts), [`app/src/server.ts`](app/src/server.ts) |

---

## Arsitektur Sistem

Seluruh traffic web, API webhook, cron otomasi, dan permintaan RPC dari aplikasi Android (Capacitor) masuk melalui satu entrypoint edge worker ([`app/src/server.ts`](app/src/server.ts)).

```mermaid
flowchart TB
    subgraph Clients["Clients"]
        WEB["Web Browser (Desktop & Mobile)\nReact 19 + TanStack Router"]
        APK["Android App (Capacitor 9)\nUA: PayPTD-Mobile"]
        CRON["External Scheduler\n(POST + CRON_SECRET)"]
        XND_CB["Xendit Webhook\n(x-callback-token)"]
    end

    subgraph Edge["Cloudflare Workers Edge — app/src/server.ts"]
        direction TB
        ENV["setServerEnv(env)\nBind DB, DB_STORAGE & Secrets"]
        REST_PROOF["GET /api/proofs/:id\nImmutable Cache Stream"]
        REST_WEBHOOK["POST /api/webhooks/xendit\nCallback Verification"]
        REST_CRON["POST /api/cron/generate-spp\nBearer / x-cron-secret"]
        SSR["TanStack Start SSR & Server Functions\n(createServerFn + Zod Validator)"]
    end

    subgraph Core["Backend Service Layer — app/src/lib/"]
        direction LR
        AUTH["auth.ts & crypto.ts\nPBKDF2 · Sessions · RBAC"]
        SPP["spp.ts\nTariff Resolver & Batch Insert"]
        GW["gateway.ts & xendit.ts\nBatch Settlement & REST v2"]
        API["api/*.ts\nInvoices · Payments · Reports · Archive"]
        DELIVERY["delivery.ts\nCredential Provisioning"]
        STORAGE["storage.ts\nSigned Upload Pipeline"]
    end

    subgraph Data["Data & Storage"]
        D1[("Cloudflare D1 (payptd)\nBinding: DB · 13 Drizzle Tables")]
        D1S[("Cloudflare D1 (payptd)\nBinding: DB_STORAGE · payment_proofs")]
        SQLITE[("Local SQLite\napp/data/ta-spp.db (Dev/Test)")]
        CLD["Cloudinary\nSigned Image Upload"]
    end

    subgraph Ext["External Providers"]
        XENDIT["Xendit REST API v2\nPOST/GET /v2/invoices"]
        WA["Fonnte / WhatsApp Cloud API\n(fallback: Resend / wa.me)"]
    end

    WEB --> ENV
    APK --> ENV
    CRON --> ENV
    XND_CB --> ENV

    ENV --> REST_PROOF
    ENV --> REST_WEBHOOK
    ENV --> REST_CRON
    ENV --> SSR

    REST_PROOF --> D1S
    REST_WEBHOOK --> GW
    REST_CRON --> SPP
    SSR --> AUTH --> API
    API --> SPP
    API --> GW
    API --> STORAGE
    API --> DELIVERY

    Core --> D1
    Core -. "offline fallback" .-> SQLITE
    STORAGE --> CLD
    STORAGE -. "fallback" .-> D1S
    GW --> XENDIT
    DELIVERY --> WA
```

---

## Skema Database & ERD

Skema relasional didefinisikan di [`app/drizzle/schema.ts`](app/drizzle/schema.ts) dengan **13 tabel aktif** di Drizzle ORM, ditambah tabel `payment_proofs` pada [`app/drizzle/d1-schema.sql`](app/drizzle/d1-schema.sql) untuk penyimpanan bukti transfer di binding `DB_STORAGE`.

```mermaid
erDiagram
    users ||--o{ sessions : "has"
    users ||--o{ user_roles : "assigned"
    users ||--o| parents : "linked_account"

    parents ||--o{ parent_students : "links"
    students ||--o{ parent_students : "linked_to"

    students ||--o{ invoices : "billed"
    events ||--o{ invoices : "generates"
    invoices ||--o{ payments : "settled_by"
    students ||--o{ payments : "owns"
    users ||--o{ payments : "paid_by / confirmed_by"

    users {
        text id PK
        text username UK
        text full_name
        text phone
        text email
        text password_hash
        int is_active
        int last_login_at
    }
    sessions {
        text id PK
        text user_id FK
        text token_hash UK
        int expires_at
    }
    user_roles {
        text id PK
        text user_id FK
        text role "superadmin | admin | parent"
    }
    students {
        text id PK
        text nis UK
        text full_name
        text class_name
        int grade_level
        text status "active | graduated | inactive"
        int deleted_at "soft delete"
    }
    parents {
        text id PK
        text user_id FK
        text username
        text full_name
        text phone
        int deleted_at "soft delete"
    }
    parent_students {
        text id PK
        text parent_id FK
        text student_id FK
        text relation
    }
    spp_settings {
        text id PK
        text academic_year
        int grade_level
        text class_name
        int amount
        int active
    }
    events {
        text id PK
        text name
        int total_amount
        text deadline
        int grace_months "default 3"
        int allow_installment
        int min_installment
        int deleted_at
    }
    invoices {
        text id PK
        text student_id FK
        text event_id FK
        text group_id
        text type "spp | non_spp | event"
        int period_month
        int period_year
        int amount
        int paid_amount
        text status "unpaid | partial | paid | cancelled"
        int allow_installment
        int min_installment
        int deleted_at
    }
    payments {
        text id PK
        text invoice_id FK
        text student_id FK
        int amount
        int infaq_amount
        text method "cash | transfer | payment_gateway | qris | offline"
        text status "pending | confirmed | rejected | voided"
        text receipt_number UK
        text batch_receipt_number
        text proof_url
        int deleted_at
    }
    expenses {
        text id PK
        text title
        text category
        int amount
        text spent_at
    }
    school_settings {
        int id PK
        text name
        text short_name
        text address
        text phone
        text email
    }
    bill_categories {
        text id PK
        text code UK
        text name
        int default_amount
        int is_active
    }
```

### Indeks & Constraint Kritis

| Tabel | Nama Indeks / Constraint | Tipe | Tujuan Rekayasa |
| --- | --- | --- | --- |
| `invoices` | `invoices_spp_unique (student_id, period_year, period_month) WHERE type = 'spp'` | Partial Unique | Idempotensi penagihan SPP per santri per periode. |
| `invoices` | `invoices_event_unique (student_id, event_id) WHERE type = 'event'` | Partial Unique | Mencegah satu santri ditagih dua kali untuk event yang sama. |
| `invoices` | `invoices_group_idx`, `invoices_event_idx`, `invoices_type_period_idx`, `invoices_status_idx` | Composite | Akselerasi pengelompokan tagihan & agregasi dashboard/laporan. |
| `payments` | `receipt_number UNIQUE` | Unique | Nomor kuitansi publik (`KWT-YYYYMMDD-XXXXXX`) bebas tabrakan. |
| `payments` | `payments_batch_receipt_idx`, `payments_status_deleted_idx`, `payments_student_idx` | Composite | Resolusi cepat kuitansi gabungan, verifikasi pending, dan riwayat wali. |
| `parent_students` | `parent_students_parent_student_uq`, `parent_students_student_idx` | Unique + Index | Relasi *many-to-many* tanpa duplikasi dan lookup balik dari siswa. |
| `sessions` | `sessions_token_idx`, `sessions_user_expires_idx` | Unique + Composite | Resolusi token O(log n) & pembersihan sesi kedaluwarsa. |
| `payment_proofs` | `id PRIMARY KEY` (tabel D1 `DB_STORAGE`) | Raw D1 Table | Penyimpanan fallback gambar bukti transfer terpisah dari skema Drizzle utama. |

---

## Alur Backend Kritis

### 1. Checkout Multi-Item Xendit → Webhook → Batch Settlement

Saat wali santri membayar beberapa bulan SPP dan tagihan Non-SPP/Event sekaligus, sistem membuat satu `externalId` (`XND-...`) yang disimpan pada `batch_receipt_number` setiap baris `pending`. Saat Xendit mengirim webhook `PAID` / `SETTLED` (atau sinkronisasi balik lewat `syncParentGatewayPayment`), `confirmGatewayBatch()` mengonfirmasi seluruh item secara atomik dan menerbitkan nomor kuitansi gabungan.

```mermaid
sequenceDiagram
    autonumber
    participant Wali as Portal Wali Santri
    participant RPC as createParentGatewayPayment
    participant DB as D1 / SQLite
    participant XND as Xendit API v2
    participant WH as POST /api/webhooks/xendit
    participant GW as confirmGatewayBatch

    Wali->>RPC: Pilih SPP multi-bulan + Non-SPP/Event + Infaq
    RPC->>DB: Verifikasi relasi parent_students (IDOR Defense)
    RPC->>DB: Hitung sisa tagihan & validasi aturan cicilan
    RPC->>DB: INSERT N baris payments (status='pending', batch_receipt_number='XND-...')
    RPC->>XND: POST /v2/invoices (Basic Auth, external_id='XND-...')
    XND-->>RPC: invoice_url
    RPC-->>Wali: Redirect ke halaman checkout Xendit

    XND->>WH: POST /api/webhooks/xendit (x-callback-token, status=PAID)
    WH->>WH: Verifikasi x-callback-token == XENDIT_WEBHOOK_TOKEN
    WH->>GW: confirmGatewayBatch(external_id, null)
    GW->>DB: Cek sisa tagihan live untuk setiap item pending
    GW->>DB: UPDATE status='confirmed', receipt_number, batch_receipt_number WHERE status='pending'
    GW->>DB: recalcInvoice() → paid_amount & status (unpaid|partial|paid)
    GW-->>WH: { ok: true, receiptNumber }
    WH-->>XND: HTTP 200 OK
```

> **Idempotensi Webhook:** Jika Xendit mengirim ulang webhook untuk `external_id` yang sudah terkonfirmasi, `confirmGatewayBatch()` mendeteksi tidak ada baris `pending` yang tersisa dan mengembalikan `{ ok: true, alreadyConfirmed: true, receiptNumber }` tanpa menggandakan nominal pembayaran.

### 2. Idempotent Monthly SPP Billing Engine

`generateSppForPeriod(year, month)` dipicu baik dari tombol admin maupun endpoint cron `POST /api/cron/generate-spp`. Resolusi tarif mengikuti hierarki prioritas:

1. Kecocokan spesifik **kelas** (`spp_settings.class_name === student.class_name`)
2. Kecocokan **tingkat** (`class_name IS NULL AND grade_level === student.grade_level`)
3. Tarif **umum** (`class_name IS NULL AND grade_level IS NULL`)

Baris yang belum ada dimasukkan per batch (`chunkArray(toInsert, 10)`) dengan `.onConflictDoNothing()`, dilindungi oleh partial unique index `invoices_spp_unique`.

### 3. Provisioning Kredensial Otomatis & Multi-Channel Delivery

Pembuatan akun staf (`/pengguna`) dan wali murid (`/orang-tua`) menghasilkan kata sandi sementara acak kriptografis (`generateTempPassword()` dengan `crypto.getRandomValues` + Fisher–Yates shuffle) dan mengirimkannya melalui rantai fallback di [`app/src/lib/backend/delivery.ts`](app/src/lib/backend/delivery.ts):

```text
Fonnte WhatsApp API  ──(gagal/unset)──▶  WhatsApp Cloud API (Meta v21.0)
                     ──(gagal/unset)──▶  Resend Email API
                     ──(gagal/unset)──▶  Return manual wa.me pre-filled link
```

---

## Catatan Desain Teknis (Deep Dive)

### Dual-Driver Database Proxy & D1 Chunking

Cloudflare D1 tidak mendukung `BEGIN`/`COMMIT` SQL eksplisit dan membatasi jumlah *bound parameters* per statement. [`app/src/lib/db/client.ts`](app/src/lib/db/client.ts) membungkus perbedaan ini agar kode domain tetap portabel:

```ts
export async function withTransaction<T>(fn: (tx: Db) => Promise<T>): Promise<T> {
  if (getD1Binding()) {
    return fn(db); // D1 tidak mendukung BEGIN/COMMIT; proteksi atomik lewat status guard SQL
  }
  return getDb().transaction((tx) => fn(tx as unknown as Db));
}

export function chunkArray<T>(items: T[], size: number): T[][] {
  if (size <= 0 || items.length <= size) return items.length ? [items] : [];
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}
```

### Optimistic Status Guard terhadap Race Condition

Untuk mencegah *double-confirmation* atau *double-void* saat dua request masuk bersamaan, setiap mutasi status pembayaran menyertakan kondisi status lama di klausa `WHERE` dan memvalidasi baris `.returning()` ([`app/src/lib/api/payments.ts`](app/src/lib/api/payments.ts)):

```ts
const updated = await tx
  .update(payments)
  .set({
    status: "confirmed",
    confirmed_at: new Date(),
    confirmed_by: user.id,
    receipt_number: buildReceiptNumber(),
  })
  .where(and(eq(payments.id, payment.id), eq(payments.status, "pending")))
  .returning();

if (updated.length === 0) {
  throw new Error("Hanya pembayaran menunggu yang bisa dikonfirmasi.");
}
await recalcInvoice(invoice.id, tx);
```

### Edge-Native Crypto (Zero Native Addons)

Berjalan di V8 Isolate Cloudflare Workers berarti tidak boleh bergantung pada `bcrypt` atau `argon2` C++ addons. [`app/src/lib/backend/crypto.ts`](app/src/lib/backend/crypto.ts) menggunakan Web Crypto API standar (`crypto.subtle`) dengan **PBKDF2-SHA256**, 100.000 iterasi, salt acak 16 byte, dan perbandingan *constant-time* (`diff |= candidate[i] ^ expected[i]`):

```ts
// Format tersimpan: pbkdf2$<iterations>$<salt_b64>$<hash_b64>
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await pbkdf2(password, salt, ITERATIONS);
  return `pbkdf2$${ITERATIONS}$${toBase64(salt)}$${toBase64(hash)}`;
}
```

### Kanal Dana & Konsistensi Laporan

Seluruh nilai historis `method` dinormalisasi ke 3 kanal baku melalui [`app/src/lib/payment-channel.ts`](app/src/lib/payment-channel.ts):

| Nilai DB (`payments.method`) | Kanal Baku (`PaymentChannel`) | Deskripsi |
| --- | --- | --- |
| `cash`, `offline` | `cash` (**Tunai**) | Pembayaran langsung di kasir sekolah. |
| `transfer` | `transfer` (**Transfer**) | Transfer bank manual + unggah bukti transfer & verifikasi admin. |
| `payment_gateway`, `qris` | `payment_gateway` (**Payment Gateway**) | Checkout online via Xendit REST API v2. |

`getReportSummary()` memisahkan **pokok tagihan**, **infaq**, dan **jumlah transaksi** untuk setiap kanal langsung di SQL (`GROUP BY payments.method`), mendukung filter **Keseluruhan** maupun **Per Semester** (`Ganjil` Jul–Des / `Genap` Jan–Jun via [`app/src/lib/semester.ts`](app/src/lib/semester.ts)).

---

## Referensi API & RPC

### REST Edge Endpoints (`app/src/server.ts`)

| Method & Path | Autentikasi | Validasi & Perilaku |
| --- | --- | --- |
| `POST /api/cron/generate-spp` | `Authorization: Bearer <CRON_SECRET>` atau header `x-cron-secret` | Body JSON opsional `{ year: 2000–2100, month: 1–12 }`. Mengembalikan `{ ok, year, month, generated }`. Menolak non-POST (`405`), token salah (`401`), dan periode tidak valid (`400`). |
| `POST /api/webhooks/xendit` | Header `x-callback-token` == `XENDIT_WEBHOOK_TOKEN` | Menangani status `PAID`/`SETTLED` (panggil `confirmGatewayBatch`) dan `EXPIRED` (ubah baris `pending` → `rejected`). Mengembalikan `503` jika token server belum diset. |
| `GET /api/proofs/:id` | Publik (UUID acak tidak tertebak) | Streaming binary gambar dari `DB_STORAGE.payment_proofs` dengan header `Cache-Control: public, max-age=31536000, immutable`. |

### Server Functions Catalog (`createServerFn` + Zod)

Seluruh RPC aplikasi berjalan lewat TanStack Start Server Functions dengan middleware `attachAuthHeader` ([`app/src/lib/auth-middleware.ts`](app/src/lib/auth-middleware.ts)) yang menyertakan `Authorization: Bearer <token>` (didukung fallback cookie `spp_session`):

| Domain | Modul | Fungsi Utama | Otorisasi |
| --- | --- | --- | --- |
| **Auth & Profil** | `auth-functions.ts` | `login`, `me`, `logout`, `updateProfile`, `requestPasswordReset`, `createAdminUser`, `removeAdminUser`, `resetAdminPassword`, `toggleStaffActive` | Publik / Auth / Superadmin |
| **Dashboard** | `api/dashboard.ts` | `adminDashboardData`, `dashboardSummary`, `monthlyTrend`, `generateSppInvoices`, `parentDashboard` | Admin / Auth |
| **Santri** | `api/students.ts` | `listStudents`, `listStudentsMin`, `getStudent`, `saveStudent`, `importStudents`, `archiveStudent`, `listArchivedStudents`, `getArchivedStudentDetail`, `restoreStudent` | Admin |
| **Wali Murid** | `api/parents.ts` | `listParents`, `listParentStudents`, `listParentsPortalData`, `createParent`, `updateParent`, `resetParentPassword`, `addParentStudentLink`, `removeParentStudentLink`, `listArchivedParents`, `restoreParent` | Admin |
| **Tagihan & Grup** | `api/invoices.ts` | `listInvoices`, `listGroupedInvoices`, `getInvoiceGroupDetail`, `createNonSppInvoice`, `updateInvoiceGroup`, `archiveInvoice`, `archiveInvoiceGroup`, `restoreInvoiceGroup`, `getArchiveCounts`, `detailStudentInvoices` | Admin / Auth |
| **Pembayaran** | `api/payments.ts` | `listPayments`, `submitPayment`, `recordPayment`, `recordBatchPayment`, `createParentGatewayPayment`, `syncParentGatewayPayment`, `simulateParentGatewaySuccess`, `confirmPayment`, `rejectPayment`, `voidPayment`, `restoreVoidedPayment`, `deleteVoidedPayment`, `getReceipt`, `getSchoolProfile` | Publik (`getReceipt`) / Auth / Admin |
| **Event & Kategori** | `api/events.ts`, `api/entities.ts` | `listEvents`, `createEvent`, `listBillCategories`, `saveBillCategory`, `deleteBillCategory` | Admin / Auth |
| **Pengeluaran** | `api/expenses.ts` | `listExpenses`, `createExpense`, `deleteExpense` | Admin |
| **Laporan & Profil Lembaga** | `api/reports.ts` | `getReportData`, `getReportSummary`, `getSemesterSppRecap`, `updateSchoolProfile` | Admin |
| **Pengaturan SPP & Staf** | `api/settings.ts`, `api/staff.ts` | `listSppSettings`, `createSppSetting`, `toggleSppSetting`, `deleteSppSetting`, `listStaff` | Admin / Superadmin |

---

## Model Keamanan & Integritas Data

- **Hierarki RBAC:** `superadmin > admin > parent`, diselesaikan dari tabel `user_roles` pada setiap request lewat `requireAuth()`, `requireAdmin()`, `requireSuperadmin()`, dan `requireRoles()`.
- **Session Lifecycle:** Token 32 byte acak disimpan hanya sebagai hash **SHA-256** (`sessions.token_hash`), TTL 30 hari, otomatis dibersihkan saat kedaluwarsa, **mencabut sesi perangkat lain saat ganti password** (`destroyOtherSessions`), dan **menolak/mencabut akses instan** saat `users.is_active = false`.
- **IDOR Defense (Wali Murid):** `listPayments` (mode non-admin) dan `createParentGatewayPayment` / `submitPayment` memverifikasi kepemilikan santri melalui join `parents` ↔ `parent_students` sehingga wali hanya dapat melihat dan membayar santri yang terhubung.
- **Aturan Cicilan Ketat:** `assertPaymentAmountAllowed()` memvalidasi nominal > 0, nominal ≤ sisa tagihan, menolak pembayaran parsial jika `allow_installment = false`, dan menegakkan `min_installment` (sisa ≤ minimal wajib dilunasi sekaligus).
- **Hard Delete vs Soft Delete (Arsip):** Penghapusan tagihan, siswa, dan wali murid otomatis memilih **hard delete** jika belum ada riwayat pembayaran `confirmed`/`voided`, atau **soft delete** (`deleted_at`) ke menu **Arsip** (`/arsip`) jika sudah memiliki riwayat transaksi sah. Pembayaran `voided` dapat dipulihkan lewat `restoreVoidedPayment()` (dengan validasi ulang sisa tagihan dan `recalcInvoice()`) atau **dihapus permanen** lewat `deleteVoidedPayment()` (hanya status `voided`/`rejected`, sekaligus menghapus lampiran `/api/proofs/:id` di `DB_STORAGE.payment_proofs`).
- **Batas Upload & Validasi Input:** Semua input server function divalidasi dengan **Zod** (`MAX_AMOUNT`, format tahun/bulan, enum kanal dana).

---

## Tampilan & Peta Rute Aplikasi

<p align="center">
  <img src="app/public/brand-mark.png" alt="PayPTD Brand Mark" width="96" />
</p>

Aplikasi live dapat diakses di **[payptd.hugoedmoundo.workers.dev](https://payptd.hugoedmoundo.workers.dev)** (browser desktop otomatis menuju `/auth`, browser mobile menampilkan landing page unduhan APK, dan pratinjau desktop tersedia via `/?landing=1`).

| Rute | Peran | Fungsi |
| --- | --- | --- |
| `/` | Publik | Landing page mobile web + panduan instalasi APK bergambar (`#instalasi`) + auto-redirect ke `/auth` atau `/beranda` di desktop & APK. |
| `/auth` | Publik | Login terpusat + panel pemulihan akun. |
| `/beranda` | Admin / Wali | Bento dashboard statistik, rincian status menunggu (`gateway` vs `manual`), arus kas, & grafik kronologis 6 bulan (admin) atau ringkasan multi-anak & status SPP 12 bulan (wali mobile/desktop). |
| `/tagihan` & `/tagihan/$tagihanId` | Admin / Wali | Pengelompokan tagihan Non-SPP/Event, monitoring progres cicilan per santri, dan filter status. |
| `/bayar` | Wali | Checkout 1 pintu multi-bulan SPP + Non-SPP/Event + infaq via Xendit REST API v2. |
| `/pembayaran` | Admin / Wali | Daftar & filter status (`?status=pending`) untuk transaksi Payment Gateway menunggu / bukti manual lama, input manual **Tunai/Transfer**, dan aksi void. |
| `/kuitansi/$nomor` | Publik | E-kuitansi resmi **ISO A5 Landscape** (per item & gabungan via `batch_receipt_number`) lengkap dengan QR Code verifikasi. |
| `/laporan` | Admin | Arus kas per kanal (`Tunai`, `Transfer`, `Payment Gateway`), rincian infaq, sumber dana, event, serta tab **Rekap SPP 1 Semester** (`?tab=spp`) dengan matriks 6 bulan per santri, ekspor Excel `.xlsx` terformat siap print (A4 Landscape), dan cetak PDF resmi. |
| `/arsip` | Admin | Tinjauan *read-only*, pemulihan (`restore`) tagihan, siswa, wali murid, serta pembayaran `voided`, dan hapus permanen transaksi `voided`/`rejected` beserta bukti bayar D1. |
| `/siswa`, `/orang-tua`, `/pengeluaran`, `/pengguna`, `/pengaturan`, `/profil` | Admin / Superadmin / Auth | Master data santri (impor/ekspor Excel), relasi wali 1-ke-banyak, operasional, staf, tarif SPP, dan profil. |

> **Menambahkan Screenshot Lokal (Opsional):** Jika ingin melampirkan tangkapan layar PNG asli di README, jalankan `cd app && bun run dev`, buka rute di atas pada viewport `1440×900` (dan `390×844` untuk portal mobile wali), lalu simpan hasilnya di `docs/screenshots/`. *(Screenshot PNG tidak disertakan otomatis pada commit ini karena binary Chromium headless di environment WSL saat ini tidak memiliki library grafis sistem seperti `libatk-1.0.so.0`.)*

---

## Struktur Proyek

```text
TA/
├── .github/workflows/
│   ├── ci.yml                 # Type-check, ESLint, production build, SQLite init & test suite
│   └── android-apk.yml        # Build APK Capacitor 9 (Node 24 + JDK 21 + Android SDK 37)
├── app/
│   ├── android/               # Wrapper native Android (id.sch.ptdarrahman.payptd)
│   ├── drizzle/
│   │   ├── schema.ts          # 13 tabel aktif Drizzle ORM + indeks parsial/komposit
│   │   ├── d1-schema.sql      # Skema SQL D1 lengkap termasuk tabel payment_proofs
│   │   └── migrations/        # Histori migrasi SQL Drizzle
│   ├── public/                # Aset brand statis (logo.png, brand-mark.png, favicons, manifest)
│   ├── scripts/               # seed.ts, db-apply.ts, seed-dummy-parent.ts, backfill-batch-receipts.ts
│   ├── src/
│   │   ├── server.ts          # Edge worker entry: REST /api/* + TanStack Start SSR handler
│   │   ├── lib/
│   │   │   ├── db/client.ts   # Dual-driver proxy (D1 / local SQLite), withTransaction, chunkArray
│   │   │   ├── backend/       # auth, crypto, spp, gateway, xendit, delivery, validation-schema
│   │   │   ├── api/           # Server functions per domain (dashboard, invoices, payments, reports, ...)
│   │   │   ├── storage.ts     # Cloudinary SHA-1 signed upload + D1 DB_STORAGE fallback
│   │   │   └── payment-channel.ts
│   │   ├── routes/            # TanStack file-based routes (_authenticated/*, auth, index, kuitansi)
│   │   ├── components/        # UI components (admin, dashboard, parent, landing, shared, ui)
│   │   └── test/              # Unit crypto, account scenarios (1–13), HTTP SSR, benchmark
│   ├── capacitor.config.ts
│   ├── wrangler.json          # Cloudflare Workers & D1 bindings (DB & DB_STORAGE)
│   └── .env.example
├── .docs/                     # Naskah Tugas Akhir (LAPORAN TA.docx & BAB-1..6)
├── DESIGN.md                  # Design system & identitas visual resmi
├── PRD-v2.md / PRD-v.1.md     # Spesifikasi kebutuhan fungsional
└── AGENTS.md / GEMINI.md      # Pedoman kerja & aturan sinkronisasi dokumentasi
```

---

## Menjalankan Secara Lokal

Prasyarat: **Bun** (disarankan) atau **Node.js ≥ 24 LTS**.

```bash
git clone https://github.com/hsanmz/TA-SPP.PTDARRHAMAN.git
cd TA-SPP.PTDARRHAMAN/app

# 1. Salin environment lokal (default SQLite offline)
cp .env.example .env

# 2. Pasang dependensi
bun install

# 3. Terapkan skema ke SQLite lokal (app/data/ta-spp.db)
bun run db:apply

# 4. Seed profil sekolah & akun awal (superadmin / admin)
bun run seed

# 5. Jalankan dev server
bun run dev
```

### Variabel Lingkungan

| Variabel | Scope | Keterangan |
| --- | --- | --- |
| `DATABASE_URL` | Lokal / Test | Path SQLite lokal, default `file:./data/ta-spp.db` (di produksi D1 diinjeksi otomatis via binding `DB`). |
| `WHATSAPP_PROVIDER` | Runtime | `simulation` (default dev/produksi awal), `fonnte`, atau `cloud`. |
| `FONNTE_TOKEN` | Secret | Token device Fonnte untuk kirim kredensial otomatis. |
| `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | Secret | Alternatif Meta WhatsApp Cloud API v21.0. |
| `RESEND_API_KEY`, `MAIL_FROM` | Secret | Fallback pengiriman kredensial via email (Resend). |
| `CLOUDINARY_URL` | Secret | Format `cloudinary://<api_key>:<api_secret>@<cloud_name>`; jika kosong, bukti bayar disimpan ke D1 `DB_STORAGE`. |
| `XENDIT_SECRET_KEY` | Secret | Secret key Xendit API v2; kosongkan di lokal untuk mode simulasi checkout. |
| `XENDIT_WEBHOOK_TOKEN` | Secret | Token verifikasi header `x-callback-token` pada `/api/webhooks/xendit`. |
| `CRON_SECRET` | Secret | Bearer / `x-cron-secret` pelindung endpoint `POST /api/cron/generate-spp`. |
| `APP_URL` | Runtime | Base URL publik untuk tautan redirect checkout & kredensial. |

### Deployment Produksi (Cloudflare Workers)

Seluruh perintah `wrangler` dijalankan dari direktori `app/` (lokasi [`app/wrangler.json`](app/wrangler.json)):

```bash
cd app
bunx wrangler secret put FONNTE_TOKEN
bunx wrangler secret put CLOUDINARY_URL
bunx wrangler secret put XENDIT_SECRET_KEY
bunx wrangler secret put XENDIT_WEBHOOK_TOKEN
bunx wrangler secret put CRON_SECRET
bun run deploy   # vite build && wrangler deploy
```

> **Catatan Android APK:** Wrapper Capacitor 9 (`id.sch.ptdarrahman.payptd`) dapat disinkronkan lewat `bun run cap:sync` dan dibangun otomatis oleh GitHub Actions workflow [`.github/workflows/android-apk.yml`](.github/workflows/android-apk.yml) menggunakan Node.js 24 LTS, JDK 21, dan Android SDK API 37.

---

## Pengujian & Benchmark

Suite pengujian menggunakan runner bawaan **Bun** (`bun test`) terhadap SQLite lokal terisolasi (termasuk bundle worker Nitro hasil build `.output/server/index.mjs`):

```bash
cd app
bun run build
bun run test
```

### Hasil Terverifikasi Terakhir

| Suite | Cakupan | Status |
| --- | --- | --- |
| `unit-crypto-auth.test.ts` | PBKDF2-SHA256 (100k iterasi, salt unik, malformed hash), SHA-256 hex digest, TTL & pembersihan sesi, hierarki RBAC. | Pass (12/12) |
| `account-scenarios.test.ts` | Relasi 1-ke-banyak wali–santri, isolasi tagihan, IDOR defense, unlink tanpa orphan deletion, revokasi sesi, constraint unik, idempotensi SPP, riwayat lintas kanal, proteksi race condition `confirm`/`void`, `batch_receipt_number`. | Pass (23/23) |
| `http-ssr.test.ts` | SSR `/auth` & `/kuitansi/:nomor`, aset brand statis, proteksi `POST /api/cron/generate-spp` (`405`/`401`/`400`/`200`), proteksi `POST /api/webhooks/xendit` (`405`/`401`). | Pass (9/9) |
| `performance-benchmark.test.ts` | Latensi hashing PBKDF2, 50 concurrent DB reads, 25 concurrent session create/resolve. | Pass (3/3) |
| **Total** | **286 `expect()` assertions** | **47 pass · 0 fail** |

### Benchmark Lokal (SQLite di WSL2)

| Workload | Hasil Terukur |
| --- | --- |
| PBKDF2-SHA256 (100.000 iterasi) | Hash: **51.82 ms** · Verify: **71.02 ms** |
| 50 concurrent DB reads (`users`) | Avg: **102.00 ms** · P50: **98.79 ms** · P95: **131.37 ms** · P99: **131.81 ms** |
| 25 concurrent session ops | Create: **18.58 ms/op** (464.51 ms total) · Resolve: **2.46 ms/op** (61.42 ms total) |

CI Quality Gate ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) menjalankan `tsc --noEmit`, `bun run lint`, `bun run build`, push skema + seed database uji, dan `bun run test` pada setiap push/PR ke `main`.

---

## Dokumentasi Terkait

| Berkas | Deskripsi |
| --- | --- |
| [`app/README.md`](app/README.md) | Panduan ringkas pengembangan aplikasi, akun awal hasil seed, dan setup Android/Capacitor. |
| [`DESIGN.md`](DESIGN.md) | Design system resmi Ar-Rahman (palet warna, tipografi, komponen, kuitansi A5, aset statis). |
| [`PRD-v2.md`](PRD-v2.md) / [`PRD-v.1.md`](PRD-v.1.md) | Spesifikasi kebutuhan bisnis & modul fungsional. |
| [`AGENTS.md`](AGENTS.md) | Aturan wajib sinkronisasi dokumentasi & pedoman kontribusi repositori. |
| [`.docs/`](.docs/) | Naskah akademik Laporan Tugas Akhir (`LAPORAN TA.docx` & potongan `BAB-1`–`BAB-6`). |
