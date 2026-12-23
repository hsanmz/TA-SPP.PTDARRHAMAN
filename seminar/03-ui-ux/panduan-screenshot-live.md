# Panduan Pengambilan Screenshot Live (Opsional)

Selain mockup vektor presisi (`.svg`) yang sudah disiapkan di folder ini, jika Anda ingin mengambil **screenshot langsung (`.png`)** dari aplikasi `app/` yang sedang berjalan saat presentasi atau untuk lampiran laporan:

1. Jalankan server pengembangan lokal di terminal:
   ```bash
   cd app
   bun run dev
   ```
2. Buka browser (`http://localhost:3000`) dan login menggunakan akun demo/lokal.
3. Ambil screenshot halaman berikut (resolusi 1440×900 direkomendasikan) dan simpan ke folder `seminar/03-ui-ux/`:
   - `live-01-auth.png` → `/auth`
   - `live-02-beranda.png` → `/beranda`
   - `live-03-tagihan.png` → `/tagihan`
   - `live-04-pembayaran.png` → `/pembayaran`
   - `live-05-kuitansi.png` → `/kuitansi/<nomor-kuitansi>`
