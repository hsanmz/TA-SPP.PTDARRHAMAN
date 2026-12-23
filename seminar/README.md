# Paket Data & Softfile Seminar Rancangan Proyek Tugas Akhir

Folder ini berisi seluruh bahan dan *softfile* pendukung untuk **Seminar Rancangan Proyek Tugas Akhir** (*PayPTD: Perancangan Ulang Sistem Sumbangan Pembinaan Pendidikan (SPP) PTDARRAHMAN*) sesuai **Lembar Panduan Seminar** (maks. 15 slide, 10 menit presentasi + 5 menit komentar penguji/pembimbing).

> **Catatan Status Sistem**: Proyek saat ini berada pada **tahap development (MVP internal)** dengan alur *upload bukti transfer + verifikasi kasir + tunai manual* di atas **Cloudflare D1 / SQLite**. Integrasi *payment gateway* **Midtrans** merupakan target fase berikutnya sebelum *launching*.

---

## Struktur Folder

### 1. `01-materi-presentasi/` — Konten & Naskah Slide
- `ringkasan-materi-seminar.md` — Pemetaan lengkap **Poin 1–8 Panduan Seminar** ke rencana **15 slide**, termasuk tambahan manfaat bagi kompetensi santri.
- `teknologi-jurnal-timeline.md` — Justifikasi stack teknologi, 5 jurnal rujukan utama (`.docs/teori/bab2/`), timeline 20 minggu (6 fase), dan standar kerapihan *source code*.
- `naskah-narasi-10menit.md` — Skrip penyampaian lisan per slide agar durasi pas **≤ 10 menit**.

### 2. `02-diagram-sistem/` — Softfile Diagram UML & Alur Sistem
Tersedia dalam format vektor **`.svg`** (siap tempel ke PowerPoint / Word Bab 4) dan sumber **Mermaid (`.mmd`)** di `source/`:
- `01-flowchart-bisnis.svg` (`source/01-flowchart-bisnis.mmd`) — Flowchart proses bisnis utama (jalur Midtrans target & jalur verifikasi kasir).
- `02-use-case.svg` (`source/02-use-case.mmd`) — Use Case Diagram (Superadmin, Admin/Kasir, Wali Murid, Midtrans Gateway).
- `03-sequence-pembayaran.svg` (`source/03-sequence-pembayaran.mmd`) — Sequence Diagram alur pembayaran & penerbitan e-kuitansi.

### 3. `03-ui-ux/` — Softfile Mockup UI/UX Sesuai `DESIGN.md` & `app/`
- `01-login-auth.svg` — Desain halaman Login (`/auth`).
- `02-dashboard-beranda.svg` — Desain Dashboard Utama (`/beranda`).
- `03-tagihan-pembayaran.svg` — Desain Manajemen Tagihan & Verifikasi Kasir (`/tagihan` & `/pembayaran`).
- `04-kuitansi-digital.svg` — Desain E-Kuitansi Resmi ber-QR HMAC (`/kuitansi/$nomor`).
- `panduan-screenshot-live.md` — Langkah opsional mengambil screenshot `.png` langsung dari `bun run dev`.

### 4. `04-slide-deck/`
- [PayPTD-Seminar-Rancangan-TA.pptx](PayPTD-Seminar-Rancangan-TA.pptx) — Presentasi resmi **15 slide** (16:9) mencakup seluruh Poin 1–8 Lembar Panduan Seminar dengan diagram & mockup UI/UX tersemat.
