import type { LucideIcon } from "lucide-react";
import {
  CheckCircle2,
  FileCheck2,
  QrCode,
  Receipt,
  ShieldCheck,
  Smartphone,
  Users,
  Wallet,
} from "lucide-react";

export const APK_DOWNLOAD_URL = "/downloads/payptd-arrahman.apk";
export const APK_FILE_NAME = "PayPTD-ArRahman.apk";
export const APK_SIZE_LABEL = "6,0 MB";

export interface NavItem {
  label: string;
  href: string;
}

export const LANDING_NAV_ITEMS: NavItem[] = [
  { label: "Fitur", href: "#fitur" },
  { label: "Instalasi", href: "#instalasi" },
  { label: "Alur", href: "#cara-kerja" },
  { label: "FAQ", href: "#faq" },
];

export interface BenefitItem {
  title: string;
  description: string;
  icon: LucideIcon;
}

export const KEY_BENEFITS: BenefitItem[] = [
  {
    icon: Wallet,
    title: "Status tagihan langsung terbaca",
    description:
      "Wali santri dapat melihat tagihan Belum Bayar, Sebagian (Cicilan), Lunas, dan transaksi Menunggu tanpa menunggu rekap manual dari tata usaha.",
  },
  {
    icon: Users,
    title: "Satu akun untuk seluruh putra-putri",
    description:
      "Jika memiliki lebih dari satu santri di pesantren, seluruh tagihan dan riwayat pembayaran terhubung dalam satu akun wali.",
  },
  {
    icon: QrCode,
    title: "Bayar online otomatis lewat gateway",
    description:
      "Bayar satu atau beberapa bulan SPP sekaligus melalui Payment Gateway (Xendit) dengan pilihan QRIS, Virtual Account, atau E-Wallet tanpa kirim bukti manual.",
  },
  {
    icon: FileCheck2,
    title: "E-kuitansi resmi dengan QR verifikasi",
    description:
      "Setiap pembayaran yang terkonfirmasi menerbitkan nomor kuitansi resmi berformat standar Indonesia lengkap dengan QR code keaslian.",
  },
];

export interface FeatureItem {
  number: string;
  category: string;
  title: string;
  description: string;
  highlights: string[];
  accent: "emerald" | "gold";
}

export const PRODUCT_FEATURES: FeatureItem[] = [
  {
    number: "01",
    category: "Manajemen Tagihan",
    title: "SPP bulanan, Non-SPP & kegiatan santri dalam satu tempat",
    description:
      "Mendukung pembayaran SPP untuk satu atau rentang beberapa bulan sekaligus, serta tagihan kegiatan pesantren dengan opsi pelunasan bertahap (cicilan).",
    highlights: [
      "Pembayaran rentang bulan SPP dalam satu transaksi",
      "Progres cicilan tercatat otomatis per tagihan",
      "Pengelompokan status Belum Bayar, Sebagian, dan Lunas",
    ],
    accent: "emerald",
  },
  {
    number: "02",
    category: "Kanal Pembayaran & Infaq",
    title: "Payment Gateway online, serta pencatatan Tunai dan Transfer di kasir",
    description:
      "Wali santri membayar langsung melalui Payment Gateway (QRIS, Virtual Account, dan E-Wallet) dengan konfirmasi otomatis. Pembayaran Tunai atau Transfer Rekening di luar gateway tetap tercatat rapi oleh tata usaha, termasuk nominal Infaq sukarela.",
    highlights: [
      "Pembayaran online multi-bulan lewat satu checkout",
      "Opsi menyertakan Infaq bersamaan dengan tagihan",
      "Kuitansi gabungan otomatis untuk transaksi multi-item",
    ],
    accent: "gold",
  },
  {
    number: "03",
    category: "Kuitansi Resmi",
    title: "E-kuitansi standar ISO A5 siap cetak dan dibagikan",
    description:
      "Begitu pembayaran terkonfirmasi, sistem menghasilkan kuitansi bernomor (KWT-...) dengan nominal terbilang, pengesahan digital, dan tautan publik. Untuk banyak tagihan sekaligus, tersedia kuitansi gabungan maupun per item.",
    highlights: [
      "Tautan verifikasi publik melalui QR Code",
      "Format cetak ISO A5 Landscape (210 x 148 mm)",
      "Salin tautan atau bagikan langsung via WhatsApp",
    ],
    accent: "emerald",
  },
  {
    number: "04",
    category: "Transparansi Keuangan",
    title: "Arus kas terstruktur untuk tata usaha pesantren",
    description:
      "Di sisi pengelola, seluruh penerimaan SPP, Non-SPP, Event, Infaq, hingga pengeluaran operasional tercatat per semester maupun keseluruhan.",
    highlights: [
      "Rekap saldo terpisah per kanal pembayaran",
      "Riwayat konfirmasi, penolakan, dan pembatalan tercatat rapi",
      "Ekspor laporan Excel dan cetak PDF resmi",
    ],
    accent: "gold",
  },
];

export interface WorkflowStep {
  step: string;
  title: string;
  description: string;
  note: string;
}

export interface InstallGuideStep {
  step: string;
  title: string;
  description: string;
  tip: string;
  image: string;
  imageAlt: string;
}

export const ANDROID_INSTALL_STEPS: InstallGuideStep[] = [
  {
    step: "1",
    title: "Konfirmasi unduhan file APK",
    description:
      'Setelah mengetuk tombol Unduh Aplikasi Android, Chrome biasanya menampilkan pesan "File mungkin berbahaya". Ketuk "Tetap download" karena file berasal langsung dari situs resmi pesantren.',
    tip: "Ukuran file sekitar 6,0 MB. Pastikan kuota dan koneksi internet stabil.",
    image: "/images/install/step-1-download.jpg",
    imageAlt:
      "Tampilan Chrome Android menampilkan dialog konfirmasi Tetap download untuk PayPTD-ArRahman.apk",
  },
  {
    step: "2",
    title: "Buka file yang selesai diunduh",
    description:
      "Tarik panel notifikasi HP atau buka menu titik tiga di Chrome lalu pilih Download. Ketuk file PayPTD-ArRahman.apk yang sudah selesai diunduh.",
    tip: "Jika tidak ketemu, buka aplikasi File Manager lalu cek folder Download.",
    image: "/images/install/step-2-open.jpg",
    imageAlt: "Daftar Download di Chrome Android menampilkan file PayPTD-ArRahman.apk siap dibuka",
  },
  {
    step: "3",
    title: "Izinkan instalasi dari browser",
    description:
      'Jika muncul peringatan sumber tidak dikenal, ketuk Setelan. Aktifkan sakelar "Izinkan dari sumber ini" untuk Chrome (atau aplikasi browser yang Anda pakai), lalu tekan tombol Kembali.',
    tip: "Izin ini hanya diminta satu kali saat pertama kali memasang APK di luar Play Store.",
    image: "/images/install/step-3-permission.jpg",
    imageAlt:
      "Pengaturan Android menampilkan tombol sakelar Izinkan dari sumber ini dalam posisi aktif",
  },
  {
    step: "4",
    title: "Ketuk Instal lalu buka aplikasi",
    description:
      "Saat dialog pemasangan PayPTD muncul, ketuk Instal dan tunggu beberapa detik hingga selesai. Setelah terpasang, ketuk Buka atau cari ikon PayPTD di layar utama HP.",
    tip: 'Jika muncul peringatan Google Play Protect, ketuk "Detail lainnya" lalu "Tetap instal".',
    image: "/images/install/step-4-install.jpg",
    imageAlt: "Dialog konfirmasi pemasangan aplikasi PayPTD dengan tombol Instal",
  },
];

export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    step: "01",
    title: "Unduh & pasang di HP",
    description:
      "Ketuk tombol Unduh Aplikasi Android untuk mendapatkan file APK PayPTD, lalu ikuti panduan izin pemasangan di atas.",
    note: "Android 8.0+ (6,0 MB). Pengguna iPhone bisa tambahkan ke layar utama browser.",
  },
  {
    step: "02",
    title: "Masuk dengan akun pesantren",
    description:
      "Buka ikon PayPTD dari layar utama HP. Aplikasi langsung mengarahkan Anda ke halaman masuk menggunakan akun yang diberikan tata usaha.",
    note: "Tanpa halaman perantara dan bebas iklan.",
  },
  {
    step: "03",
    title: "Pantau, bayar & simpan kuitansi",
    description:
      "Pilih tagihan santri, bayar lewat Payment Gateway (QRIS, Virtual Account, atau E-Wallet), lalu simpan e-kuitansi resmi setelah pembayaran terkonfirmasi.",
    note: "Tersedia tautan kuitansi gabungan dan QR verifikasi.",
  },
];

export interface TrustPoint {
  icon: LucideIcon;
  title: string;
  description: string;
}

export const TRUST_POINTS: TrustPoint[] = [
  {
    icon: ShieldCheck,
    title: "Sistem Resmi Pesantren",
    description:
      "Dikembangkan khusus untuk administrasi keuangan Pesantren Tahfidz Qur'an dan Digital Ar-Rahman.",
  },
  {
    icon: Receipt,
    title: "QR Verifikasi Kuitansi",
    description:
      "Setiap nomor kuitansi dapat diperiksa keasliannya secara langsung melalui halaman verifikasi publik.",
  },
  {
    icon: Smartphone,
    title: "Ringan & Bebas Iklan",
    description:
      "Dirancang fokus untuk kebutuhan wali santri tanpa iklan, tanpa pelacak pihak ketiga, dan kompatibel dengan Android 8.0+.",
  },
  {
    icon: CheckCircle2,
    title: "Sesi Aman & Tercatat",
    description:
      "Menggunakan autentikasi sesi berbasis token ter-hash SHA-256 serta pencatatan waktu konfirmasi dan alasan penolakan atau pembatalan.",
  },
];

export interface FaqItem {
  question: string;
  answer: string;
}

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: "Apakah aplikasi langsung membuka halaman masuk setelah dipasang?",
    answer:
      "Ya. Setelah aplikasi Android (APK) dipasang dan dibuka dari layar utama HP, Anda tidak akan melihat halaman informasi ini lagi dan langsung diarahkan ke halaman masuk.",
  },
  {
    question: 'Mengapa muncul peringatan "File mungkin berbahaya" atau izin sumber tidak dikenal?',
    answer:
      'Karena file aplikasi PayPTD diunduh langsung dari situs resmi Pesantren Ar-Rahman (bukan Google Play Store), Chrome dan Android otomatis menampilkan peringatan keamanan standar. Pilih "Tetap download", buka file APK, lalu aktifkan izin "Izinkan dari sumber ini" satu kali pada pengaturan HP. Jika muncul dialog Google Play Protect, ketuk "Detail lainnya" lalu "Tetap instal".',
  },
  {
    question: "Bagaimana jika saya membayar lewat tunai atau transfer bank langsung ke tata usaha?",
    answer:
      "Wali santri membayar mandiri di aplikasi melalui Payment Gateway (QRIS, Virtual Account, atau E-Wallet) dengan konfirmasi otomatis. Jika pembayaran dilakukan secara tunai atau transfer rekening langsung ke pesantren, admin tata usaha akan mencatatnya dan e-kuitansi tetap tampil di riwayat Anda.",
  },
  {
    question: "Bagaimana jika saya menggunakan iPhone atau tidak ingin mengunduh APK?",
    answer:
      "Anda tetap dapat memasang PayPTD ke layar utama melalui browser (Safari atau Chrome) dengan memilih menu Bagikan / menu browser lalu pilih 'Tambahkan ke Layar Utama'. Saat dibuka dari ikon tersebut, aplikasi juga langsung menuju halaman masuk.",
  },
  {
    question: "Apakah satu akun wali santri bisa memantau lebih dari satu anak?",
    answer:
      "Ya. Satu akun wali santri dapat terhubung dengan beberapa data santri sekaligus sehingga tagihan dan riwayat pembayaran seluruh putra-putri dapat dipantau dari satu dasbor.",
  },
  {
    question: "Bagaimana cara memastikan keaslian e-kuitansi?",
    answer:
      "Setiap e-kuitansi memiliki nomor unik (misalnya KWT-...) dan QR Code yang mengarah ke halaman verifikasi resmi di sistem PayPTD. Halaman tersebut menampilkan rincian nominal, tanggal konfirmasi, dan status pelunasan.",
  },
  {
    question: "Apakah tagihan kegiatan bisa dibayar secara cicilan?",
    answer:
      "Tagihan Non-SPP dan kegiatan (event) yang diaktifkan fitur cicilannya oleh tata usaha dapat dibayar bertahap. Sisa tagihan dan progres pelunasan akan otomatis diperbarui setiap kali pembayaran dikonfirmasi.",
  },
];
