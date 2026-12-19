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

export interface NavItem {
  label: string;
  href: string;
}

export const LANDING_NAV_ITEMS: NavItem[] = [
  { label: "Manfaat", href: "#manfaat" },
  { label: "Fitur", href: "#fitur" },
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
      "Wali santri dapat melihat tagihan Lunas, Sebagian (Cicilan), dan Menunggu Verifikasi tanpa menunggu rekap manual dari tata usaha.",
  },
  {
    icon: Users,
    title: "Satu akun untuk seluruh putra-putri",
    description:
      "Jika memiliki lebih dari satu santri di pesantren, seluruh tagihan dan riwayat pembayaran terhubung dalam satu akun wali.",
  },
  {
    icon: QrCode,
    title: "Pembayaran fleksibel tanpa bukti tercecer",
    description:
      "Unggah bukti transfer rekening langsung dari kamera atau galeri HP, atau bayar melalui QRIS dalam satu alur yang tercatat rapi.",
  },
  {
    icon: FileCheck2,
    title: "E-kuitansi resmi dengan QR verifikasi",
    description:
      "Setiap pembayaran yang disetujui menerbitkan nomor kuitansi resmi berformat standar Indonesia lengkap dengan QR code keaslian.",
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
    title: "Transfer Bank, QRIS, dan pencatatan kasir yang terpisah jelas",
    description:
      "Setiap transaksi mencatat kanal dana secara eksplisit—baik Transfer Rekening dengan bukti transfer, QRIS / Payment Gateway, maupun Tunai di kasir—termasuk nominal Infaq sukarela.",
    highlights: [
      "Unggah bukti transfer langsung dari HP",
      "Opsi menyertakan Infaq bersamaan dengan tagihan",
      "Verifikasi persetujuan atau penolakan disertai alasan jelas",
    ],
    accent: "gold",
  },
  {
    number: "03",
    category: "Kuitansi Resmi",
    title: "E-kuitansi standar ISO A5 siap cetak dan dibagikan",
    description:
      "Begitu pembayaran dikonfirmasi bagian keuangan, sistem menghasilkan kuitansi bernomor (KWT-...) dengan nominal terbilang, pengesahan digital, dan tautan publik.",
    highlights: [
      "Tautan verifikasi publik melalui QR Code",
      "Format cetak ISO A5 Landscape (210 × 148 mm)",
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
      "Audit log otomatis untuk setiap mutasi transaksi",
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

export const WORKFLOW_STEPS: WorkflowStep[] = [
  {
    step: "01",
    title: "Unduh & pasang di HP",
    description:
      "Ketuk tombol Unduh APK untuk mendapatkan aplikasi Android PayPTD, lalu izinkan pemasangan dari sumber resmi pesantren.",
    note: "Android 8.0+ · Atau tambahkan ke layar utama browser",
  },
  {
    step: "02",
    title: "Masuk dengan akun pesantren",
    description:
      "Buka ikon PayPTD dari layar utama HP. Aplikasi langsung mengarahkan Anda ke halaman masuk menggunakan akun yang diberikan tata usaha.",
    note: "Tanpa halaman perantara & bebas iklan",
  },
  {
    step: "03",
    title: "Pantau, bayar & simpan kuitansi",
    description:
      "Pilih tagihan santri, lakukan pembayaran via Transfer Bank atau QRIS, dan unduh e-kuitansi resmi setelah diverifikasi.",
    note: "Tersedia tautan kuitansi & QR verifikasi",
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
      "Menggunakan autentikasi sesi terenkripsi dan pencatatan audit untuk setiap perubahan status pembayaran.",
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
    question: "Mengapa muncul peringatan saat memasang file APK?",
    answer:
      "Karena berkas aplikasi diunduh langsung dari situs resmi Pesantren Ar-Rahman (di luar Google Play Store), Android meminta izin 'Izinkan dari sumber ini' satu kali di pengaturan perangkat sebelum pemasangan selesai.",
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
