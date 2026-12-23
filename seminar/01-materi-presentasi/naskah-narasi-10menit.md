# Naskah Narasi Presentasi Seminar (Target ≤ 10 Menit)

Panduan penyampaian lisan agar presentasi 15 slide selesai tepat waktu (**~9,5–10 menit**) dan menyisakan **5 menit** untuk tanya jawab & masukan penguji.

- **Slide 1 — Pembukaan & Judul (30 detik)**:
  "Assalamu'alaikum warahmatullahi wabarakatuh. Perkenalkan saya Hugo Edmoundo. Pada seminar rancangan proyek tugas akhir ini, saya mempresentasikan *PayPTD: Perancangan Ulang Sistem Sumbangan Pembinaan Pendidikan (SPP) PTDARRAHMAN*, sebuah aplikasi web full-stack untuk digitalisasi administrasi keuangan pesantren."

- **Slide 2 — Latar Belakang (50 detik)**:
  "Saat ini sistem pembayaran SPP di PTDARRAHMAN masih menghadapi kendala: transaksi di luar aplikasi dicatat manual satu per satu, masih bergantung pada Microsoft Excel sehingga riwayat sulit terlacak terpusat, dan verifikasi antara pembayaran otomatis serta manual memakan waktu serta rawan salah input."

- **Slide 3 — Rumusan Masalah & Ruang Lingkup (50 detik)**:
  "Rumusan masalahnya adalah bagaimana mengintegrasikan pencatatan transaksi terpusat tanpa Excel, menggabungkan pembayaran online melalui Midtrans dengan pembayaran manual kasir, serta menyediakan laporan dan e-kuitansi yang dapat diaudit. Ruang lingkup dibatasi pada keuangan santri (SPP, non-SPP, event, infaq, dan pengeluaran operasional), tidak mencakup akademik."

- **Slide 4 — Tujuan & Manfaat (50 detik)**:
  "Tujuannya membangun sistem web modern berbasis React 19, TanStack Start, dan Cloudflare D1 dengan integrasi Midtrans. Manfaatnya: sekolah mendapat transparansi dan *audit trail*; wali murid mudah memantau tagihan dan mengunduh e-kuitansi; serta bagi kompetensi santri RPL PTDARRAHMAN, proyek ini menjadi studi kasus nyata pengembangan sistem keuangan modern yang aman."

- **Slide 5 — Flowchart Alur Bisnis (60 detik)**:
  "Pada alur bisnis utama, admin menyiapkan tarif SPP dan tagihan. Wali murid dapat memilih dua jalur: pembayaran online melalui Midtrans yang terkonfirmasi otomatis via webhook, atau pembayaran manual/upload bukti transfer yang diverifikasi kasir. Keduanya bermuara pada penerbitan e-kuitansi digital dan pembaruan laporan kas."

- **Slide 6 — Use Case Diagram (50 detik)**:
  "Terdapat tiga aktor pengguna—Superadmin, Admin/Kasir, dan Wali Murid—serta sistem eksternal Midtrans. Wali murid berfokus pada cek tagihan, pembayaran, dan kuitansi; Admin mengelola tagihan, verifikasi kas, dan laporan; Superadmin mengatur konfigurasi dan hak akses."

- **Slide 7 — Sequence Diagram Pembayaran (60 detik)**:
  "Diagram sekuens memperlihatkan interaksi saat wali murid melakukan pembayaran: sistem membuat transaksi Snap ke Midtrans, wali murid membayar via QRIS/VA, lalu Midtrans mengirim notifikasi webhook ke server untuk memvalidasi *signature* dan mengubah status tagihan menjadi lunas secara atomik. Untuk jalur tunai/transfer manual, kasir melakukan konfirmasi langsung."

- **Slide 8–11 — Perancangan UI/UX (2 menit 55 detik total)**:
  - **Slide 8 (Login)**: "Halaman login menerapkan desain kartu tunggal yang bersih dengan sistem peran (RBAC) dan hashing PBKDF2."
  - **Slide 9 (Dashboard)**: "Dashboard utama menyajikan ringkasan kas real-time, grafik pertumbuhan penerimaan, serta daftar transaksi yang butuh perhatian kasir."
  - **Slide 10 (Tagihan & Pembayaran)**: "Halaman tagihan mendukung pembayaran rentang bulan SPP dan cicilan event; halaman pembayaran memudahkan kasir memverifikasi bukti bayar dan memantau status transaksi."
  - **Slide 11 (E-Kuitansi)**: "Setelah lunas, sistem menerbitkan e-kuitansi resmi ber-QR verifikasi HMAC yang siap dicetak atau dibagikan ke WhatsApp wali murid."

- **Slide 12 — Teknologi & Jurnal Pendukung (50 detik)**:
  "Stack yang dipilih adalah TypeScript, React 19 + TanStack Start, Tailwind CSS v4, Drizzle ORM dengan Cloudflare D1, serta target payment gateway Midtrans. Pemilihan ini didukung jurnal rujukan seperti Fahlevi dkk. (2023) tentang efisiensi web SPP, Nurfadhilah dkk. (2024) tentang integrasi Midtrans, serta Eka Putra dkk. (2023) untuk metode Agile Scrum."

- **Slide 13 — Kerapihan Kode & Pengujian (40 detik)**:
  "Dari sisi kualitas kode, proyek ini memakai struktur modular, ESLint, Prettier, *audit trail*, serta sudah dilengkapi 37 *automated tests* yang mencakup keamanan auth, skenario multi-anak, SSR, hingga benchmark performa."

- **Slide 14 — Timeline Pengerjaan (35 detik)**:
  "Rencana pengerjaan berlangsung 20 minggu dalam 6 fase. Saat ini proyek berada pada tahap development MVP (backend & frontend inti berjalan), dan fase selanjutnya adalah integrasi penuh Midtrans, UAT, serta finalisasi laporan."

- **Slide 15 — Penutup (20 detik)**:
  "Demikian rancangan proyek tugas akhir yang dapat saya sampaikan. Mohon arahan dan masukan dari Bapak/Ibu penguji dan pembimbing. Wassalamu'alaikum warahmatullahi wabarakatuh."
