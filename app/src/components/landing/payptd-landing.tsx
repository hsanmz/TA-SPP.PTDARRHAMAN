import { useState } from "react";
import {
  ArrowDown,
  CheckCircle2,
  ChevronDown,
  Download,
  ShieldAlert,
  Smartphone,
  ZoomIn,
} from "lucide-react";
import { BRAND_ASSETS } from "@/lib/brand";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  ANDROID_INSTALL_STEPS,
  APK_DOWNLOAD_URL,
  APK_FILE_NAME,
  APK_SIZE_LABEL,
  FAQ_ITEMS,
  KEY_BENEFITS,
  LANDING_NAV_ITEMS,
  PRODUCT_FEATURES,
  TRUST_POINTS,
  WORKFLOW_STEPS,
  type InstallGuideStep,
} from "./landing-data";
import { HeroProductCanvas } from "./landing-preview";

export function PayptdLanding() {
  const [downloadModalOpen, setDownloadModalOpen] = useState(false);
  const [downloadStarted, setDownloadStarted] = useState(false);
  const [installTab, setInstallTab] = useState<"android" | "browser">("android");
  const [zoomStep, setZoomStep] = useState<InstallGuideStep | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handleDownloadApk = async () => {
    try {
      const res = await fetch(APK_DOWNLOAD_URL, { method: "HEAD" });
      if (res.ok) {
        const link = document.createElement("a");
        link.href = APK_DOWNLOAD_URL;
        link.download = APK_FILE_NAME;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setDownloadStarted(true);
        setInstallTab("android");
        document.getElementById("instalasi")?.scrollIntoView({ behavior: "smooth" });
        return;
      }
    } catch {
      // Fallback ke modal instruksi pemasangan bila berkas APK belum tersedia
    }
    setDownloadModalOpen(true);
  };

  return (
    <div className="min-h-dvh bg-[var(--color-ivory)] text-[var(--color-obsidian)] selection:bg-[var(--color-emerald-light)] selection:text-[var(--color-emerald-dark)]">
      {/* Minimal Header: bare favicon, clean horizontal links, NO hamburger, NO header CTA */}
      <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-[var(--color-ivory)]/95 backdrop-blur-sm pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-3.5">
          <a href="#top" className="flex items-center gap-2 shrink-0">
            <img
              src={BRAND_ASSETS.faviconUrl}
              alt="PayPTD"
              className="h-6 w-6 sm:h-7 sm:w-7 object-contain"
            />
            <span className="font-sans text-sm font-bold tracking-tight text-[var(--color-obsidian)]">
              PayPTD
            </span>
          </a>

          <nav
            aria-label="Navigasi utama"
            className="flex items-center gap-3.5 sm:gap-7 text-xs sm:text-sm font-medium text-[var(--color-slate-dark)]"
          >
            {LANDING_NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="py-1 shrink-0 transition-colors hover:text-[var(--color-emerald-primary)]"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main id="top">
        {/* Hero: Left-aligned mobile-first typography -> Centered editorial desktop + Product Canvas */}
        <section className="relative overflow-hidden border-b border-[var(--border)] pt-8 pb-12 sm:pt-16 sm:pb-24">
          <div className="pointer-events-none absolute inset-0 bg-pattern-dots opacity-[0.12]" />

          <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
            <div className="mx-auto max-w-3xl text-left sm:text-center space-y-4 sm:space-y-5">
              <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.14em] text-[var(--color-emerald-primary)]">
                PayPTD - Pesantren Tahfidz Qur&apos;an &amp; Digital Ar-Rahman
              </p>

              <h1 className="font-serif text-[1.85rem] leading-[1.15] font-bold tracking-tight text-[var(--color-obsidian)] sm:text-5xl lg:text-[3.25rem] lg:leading-[1.1]">
                Keuangan santri yang tertib, dari tagihan hingga{" "}
                <span className="whitespace-nowrap">e-kuitansi.</span>
              </h1>

              <p className="sm:mx-auto max-w-2xl text-[15px] sm:text-lg leading-relaxed text-[var(--color-slate-dark)]">
                Aplikasi Android resmi untuk memantau SPP bulanan, kegiatan pesantren, pembayaran
                online via Payment Gateway (QRIS, Virtual Account, E-Wallet), serta e-kuitansi
                ber-QR code.
              </p>

              {/* Purpose-built mobile CTA vs desktop dual CTA */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center sm:justify-center gap-3 pt-1 sm:pt-2">
                <button
                  type="button"
                  onClick={handleDownloadApk}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[var(--color-emerald-primary)] px-6 py-3 text-sm sm:text-base font-semibold text-white transition-colors hover:bg-[var(--color-emerald-dark)] cursor-pointer"
                >
                  <Download className="h-4 w-4" />
                  <span>Unduh Aplikasi Android</span>
                </button>

                <a
                  href="#instalasi"
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl sm:border sm:border-[var(--border)] sm:bg-white px-4 sm:px-5 py-2.5 sm:py-3 text-sm sm:text-base font-semibold text-[var(--color-emerald-primary)] sm:text-[var(--color-obsidian)] transition-colors hover:border-[var(--color-emerald-primary)]/40 hover:text-[var(--color-emerald-primary)]"
                >
                  <span>Cara Instalasi di HP</span>
                  <ArrowDown className="h-4 w-4 sm:hidden" />
                </a>
              </div>

              <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center sm:justify-center gap-x-4 gap-y-2 sm:gap-x-6 pt-1 text-xs font-medium text-[var(--color-slate)]">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-emerald-primary)]" />
                  Versi 1.0 ({APK_SIZE_LABEL})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-emerald-primary)]" />
                  Android 8.0+
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-emerald-primary)]" />
                  Langsung ke halaman masuk
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-emerald-primary)]" />
                  Bebas iklan
                </span>
              </div>
            </div>

            {/* Integrated Interactive Product Canvas */}
            <div id="pratinjau" className="mt-8 sm:mt-14">
              <HeroProductCanvas />
            </div>
          </div>
        </section>

        {/* Key Benefits: Compact list on mobile, 2x2 / 4-col architectural grid on tablet/desktop */}
        <section id="manfaat" className="bg-white py-12 sm:py-20">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8 sm:space-y-10">
            <div className="flex flex-col gap-2.5 md:flex-row md:items-end md:justify-between">
              <div className="max-w-xl space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-emerald-primary)]">
                  Manfaat Utama
                </p>
                <h2 className="font-serif text-2xl font-bold tracking-tight text-[var(--color-obsidian)] sm:text-3xl">
                  Menggantikan rekap manual dengan catatan yang terverifikasi
                </h2>
              </div>
              <p className="max-w-md text-sm text-[var(--color-slate-dark)]">
                Dirancang agar wali santri dan tata usaha memiliki rujukan status tagihan yang sama.
              </p>
            </div>

            <div className="grid grid-cols-1 border-y border-[var(--border)] divide-y divide-[var(--border)] md:grid-cols-2 md:divide-y-0 lg:grid-cols-4 lg:divide-x">
              {KEY_BENEFITS.map((benefit, idx) => {
                const Icon = benefit.icon;
                return (
                  <div
                    key={benefit.title}
                    className={cn(
                      "flex items-start gap-3.5 py-5 md:block md:space-y-3 md:p-6",
                      idx >= 2 && "md:border-t lg:border-t-0 border-[var(--border)]",
                      idx % 2 === 1 && "md:border-l lg:border-l-0 border-[var(--border)]",
                    )}
                  >
                    <Icon className="mt-0.5 md:mt-0 h-5 w-5 shrink-0 text-[var(--color-emerald-primary)]" />
                    <div className="space-y-1">
                      <h3 className="font-sans text-sm sm:text-base font-bold text-[var(--color-obsidian)]">
                        {benefit.title}
                      </h3>
                      <p className="text-xs sm:text-sm leading-relaxed text-[var(--color-slate-dark)]">
                        {benefit.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Features: Editorial Numbered Rows */}
        <section
          id="fitur"
          className="border-t border-[var(--border)] bg-[var(--color-ivory)] py-12 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8 sm:space-y-10">
            <div className="max-w-2xl space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-emerald-primary)]">
                Fitur Terimplementasi
              </p>
              <h2 className="font-serif text-2xl font-bold tracking-tight text-[var(--color-obsidian)] sm:text-3xl">
                Kemampuan inti di dalam PayPTD
              </h2>
            </div>

            <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
              {PRODUCT_FEATURES.map((feature) => {
                const isGold = feature.accent === "gold";
                return (
                  <article
                    key={feature.number}
                    className="grid gap-4 py-6 sm:gap-6 sm:py-10 lg:grid-cols-12 lg:gap-10"
                  >
                    <div className="lg:col-span-5 space-y-2">
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-xs font-bold text-[var(--color-slate-light)]">
                          {feature.number}
                        </span>
                        <span
                          className={cn(
                            "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                            isGold
                              ? "border border-[var(--color-gold-accent)]/30 bg-[var(--color-gold-bg)] text-[var(--color-gold-dark)]"
                              : "bg-[var(--color-emerald-light)] text-[var(--color-emerald-dark)]",
                          )}
                        >
                          {feature.category}
                        </span>
                      </div>
                      <h3 className="font-sans text-base sm:text-xl font-bold leading-snug text-[var(--color-obsidian)]">
                        {feature.title}
                      </h3>
                    </div>

                    <div className="lg:col-span-7 space-y-3 sm:space-y-4">
                      <p className="text-sm sm:text-base leading-relaxed text-[var(--color-slate-dark)]">
                        {feature.description}
                      </p>
                      <ul className="grid gap-1.5 sm:gap-2 sm:grid-cols-2">
                        {feature.highlights.map((point) => (
                          <li
                            key={point}
                            className="flex items-start gap-2 text-xs sm:text-sm text-[var(--color-slate-dark)]"
                          >
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-emerald-primary)]" />
                            <span>{point}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Mobile Installation Guide with Visual Screenshots */}
        <section
          id="instalasi"
          className="border-t border-[var(--border)] bg-white py-12 sm:py-20 scroll-mt-16"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-6 sm:space-y-8">
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div className="max-w-2xl space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-emerald-primary)]">
                  Panduan Instalasi Mobile
                </p>
                <h2 className="font-serif text-2xl font-bold tracking-tight text-[var(--color-obsidian)] sm:text-3xl">
                  Cara memasang PayPTD di HP Anda
                </h2>
                <p className="text-xs sm:text-sm leading-relaxed text-[var(--color-slate-dark)]">
                  Karena aplikasi diunduh langsung dari situs resmi pesantren (di luar Google Play
                  Store), Android akan meminta izin pemasangan satu kali. Ikuti panduan bergambar
                  berikut.
                </p>
              </div>

              <div
                className="inline-flex self-start rounded-xl border border-[var(--border)] bg-[var(--color-ivory)] p-1"
                role="tablist"
                aria-label="Pilih metode instalasi"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={installTab === "android"}
                  onClick={() => setInstallTab("android")}
                  className={cn(
                    "min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
                    installTab === "android"
                      ? "bg-[var(--color-emerald-primary)] text-white shadow-xs"
                      : "text-[var(--color-slate-dark)] hover:text-[var(--color-obsidian)]",
                  )}
                >
                  Android (APK)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={installTab === "browser"}
                  onClick={() => setInstallTab("browser")}
                  className={cn(
                    "min-h-[40px] rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
                    installTab === "browser"
                      ? "bg-[var(--color-emerald-primary)] text-white shadow-xs"
                      : "text-[var(--color-slate-dark)] hover:text-[var(--color-obsidian)]",
                  )}
                >
                  iPhone / Tanpa APK
                </button>
              </div>
            </div>

            {downloadStarted && installTab === "android" && (
              <div className="flex items-start gap-2.5 rounded-xl border border-[var(--color-emerald-primary)]/30 bg-[var(--color-emerald-light)]/60 p-3.5 text-xs sm:text-sm text-[var(--color-emerald-dark)]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-emerald-primary)]" />
                <p>
                  Unduhan <strong>{APK_FILE_NAME}</strong> dimulai. Jika muncul peringatan di
                  browser atau pengaturan HP, ikuti 4 langkah di bawah ini.
                </p>
              </div>
            )}

            {installTab === "android" ? (
              <>
                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                  {ANDROID_INSTALL_STEPS.map((item) => (
                    <article
                      key={item.step}
                      className="flex flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--color-ivory)]/50"
                    >
                      <button
                        type="button"
                        onClick={() => setZoomStep(item)}
                        aria-label={`Perbesar gambar langkah ${item.step}: ${item.title}`}
                        className="group relative aspect-[9/14] w-full overflow-hidden border-b border-[var(--border)] bg-[var(--color-ivory)] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--color-emerald-primary)] focus-visible:ring-inset"
                      >
                        <img
                          src={item.image}
                          alt={item.imageAlt}
                          loading="lazy"
                          className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.02]"
                        />
                        <span className="absolute top-3 left-3 inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-[var(--color-emerald-primary)] px-2 font-mono text-xs font-bold text-white shadow-sm">
                          {item.step}
                        </span>
                        <span className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-semibold text-[var(--color-obsidian)] shadow-sm">
                          <ZoomIn className="h-3 w-3 text-[var(--color-emerald-primary)]" />
                          Perbesar
                        </span>
                      </button>

                      <div className="flex flex-1 flex-col gap-2 p-4">
                        <h3 className="font-sans text-sm sm:text-base font-bold leading-snug text-[var(--color-obsidian)]">
                          {item.title}
                        </h3>
                        <p className="text-xs leading-relaxed text-[var(--color-slate-dark)]">
                          {item.description}
                        </p>
                        <p className="mt-auto pt-2 text-[11px] font-medium text-[var(--color-slate)] border-t border-[var(--border)]/70">
                          {item.tip}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>

                <div className="flex flex-col gap-3 rounded-xl border border-[var(--color-gold-accent)]/40 bg-[var(--color-gold-bg)] p-4 sm:flex-row sm:items-start sm:gap-3.5">
                  <ShieldAlert className="h-5 w-5 shrink-0 text-[var(--color-gold-dark)] mt-0.5" />
                  <div className="space-y-1 text-xs sm:text-sm text-[var(--color-slate-dark)] leading-relaxed">
                    <p className="font-bold text-[var(--color-obsidian)]">
                      Jika muncul peringatan Google Play Protect atau menu berbeda
                    </p>
                    <p>
                      Pada beberapa HP (Samsung, Xiaomi, Oppo, Vivo), nama menu bisa tertulis{" "}
                      <strong>Instal aplikasi yang tidak dikenal</strong> atau{" "}
                      <strong>Sumber tidak dikenal</strong>. Jika Google Play Protect menahan
                      pemasangan, ketuk <strong>Detail lainnya</strong> lalu pilih{" "}
                      <strong>Tetap instal</strong>. Pastikan file hanya diunduh dari alamat resmi
                      pesantren.
                    </p>
                  </div>
                </div>
              </>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--color-ivory)]/60 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-[var(--color-emerald-primary)]">
                    <Smartphone className="h-5 w-5 shrink-0" />
                    <h3 className="font-sans text-base font-bold text-[var(--color-obsidian)]">
                      iPhone / iPad (Safari)
                    </h3>
                  </div>
                  <ol className="list-decimal space-y-2 pl-4 text-xs sm:text-sm leading-relaxed text-[var(--color-slate-dark)]">
                    <li>Buka halaman PayPTD menggunakan browser Safari.</li>
                    <li>
                      Ketuk ikon <strong>Bagikan (Share)</strong> di bagian bawah layar.
                    </li>
                    <li>
                      Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama</strong> (Add to
                      Home Screen).
                    </li>
                    <li>
                      Ketuk <strong>Tambah</strong>. Ikon PayPTD akan muncul di layar utama dan
                      langsung membuka halaman masuk.
                    </li>
                  </ol>
                </div>

                <div className="rounded-2xl border border-[var(--border)] bg-[var(--color-ivory)]/60 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-[var(--color-emerald-primary)]">
                    <Smartphone className="h-5 w-5 shrink-0" />
                    <h3 className="font-sans text-base font-bold text-[var(--color-obsidian)]">
                      Android tanpa unduh APK (Chrome)
                    </h3>
                  </div>
                  <ol className="list-decimal space-y-2 pl-4 text-xs sm:text-sm leading-relaxed text-[var(--color-slate-dark)]">
                    <li>Buka halaman PayPTD melalui Google Chrome di HP Android.</li>
                    <li>
                      Ketuk ikon titik tiga (<strong>⋮</strong>) di pojok kanan atas browser.
                    </li>
                    <li>
                      Pilih <strong>Tambahkan ke layar utama</strong> atau{" "}
                      <strong>Instal aplikasi</strong>.
                    </li>
                    <li>
                      Konfirmasi <strong>Tambah / Instal</strong>. Setelah dibuka dari ikon, PayPTD
                      langsung menuju halaman masuk.
                    </li>
                  </ol>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* How It Works: Left-rail timeline on mobile, 3-col horizontal on desktop + Emerald CTA */}
        <section
          id="cara-kerja"
          className="border-t border-[var(--border)] bg-[var(--color-ivory)] py-12 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6 space-y-8 sm:space-y-12">
            <div className="max-w-2xl space-y-1.5">
              <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-emerald-primary)]">
                Alur Penggunaan
              </p>
              <h2 className="font-serif text-2xl font-bold tracking-tight text-[var(--color-obsidian)] sm:text-3xl">
                Mulai menggunakan PayPTD dalam tiga langkah
              </h2>
            </div>

            <div className="grid gap-6 md:grid-cols-3 md:gap-8">
              {WORKFLOW_STEPS.map((item) => (
                <div
                  key={item.step}
                  className="space-y-2 border-l-2 md:border-l-0 md:border-t-2 border-[var(--color-emerald-primary)]/30 pl-4 md:pl-0 md:pt-5"
                >
                  <span className="font-mono text-[11px] font-bold text-[var(--color-emerald-primary)]">
                    LANGKAH {item.step}
                  </span>
                  <h3 className="font-sans text-sm sm:text-base font-bold text-[var(--color-obsidian)]">
                    {item.title}
                  </h3>
                  <p className="text-xs sm:text-sm leading-relaxed text-[var(--color-slate-dark)]">
                    {item.description}
                  </p>
                  <p className="text-[11px] sm:text-xs font-medium text-[var(--color-slate)]">
                    {item.note}
                  </p>
                </div>
              ))}
            </div>

            {/* Bold Emerald Anchor Band */}
            <div className="flex flex-col gap-5 rounded-xl sm:rounded-2xl bg-[var(--color-emerald-primary)] p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:p-10">
              <div className="max-w-xl space-y-1.5">
                <h3 className="font-serif text-xl sm:text-2xl font-bold">
                  Pasang PayPTD di perangkat Android Anda
                </h3>
                <p className="text-xs sm:text-sm text-white/85 leading-relaxed">
                  Setelah terpasang di layar utama HP, aplikasi akan langsung membuka halaman masuk
                  tanpa menampilkan halaman informasi ini lagi.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadApk}
                className="inline-flex min-h-[48px] w-full sm:w-auto shrink-0 items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 text-sm font-semibold text-[var(--color-emerald-dark)] transition-colors hover:bg-[var(--color-ivory)] cursor-pointer"
              >
                <Download className="h-4 w-4" />
                <span>Unduh File APK</span>
              </button>
            </div>
          </div>
        </section>

        {/* Verifiable Institutional Trust Strip */}
        <section className="border-t border-[var(--border)] bg-white py-10 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid grid-cols-2 gap-5 sm:gap-8 lg:grid-cols-4">
              {TRUST_POINTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[var(--color-emerald-primary)]">
                      <Icon className="h-4 w-4 shrink-0" />
                      <h3 className="font-sans text-xs sm:text-sm font-bold text-[var(--color-obsidian)]">
                        {item.title}
                      </h3>
                    </div>
                    <p className="text-xs leading-relaxed text-[var(--color-slate-dark)]">
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* FAQ: Clean Two-Column Hairline Accordion */}
        <section
          id="faq"
          className="border-t border-[var(--border)] bg-[var(--color-ivory)] py-12 sm:py-20"
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-6">
            <div className="grid gap-8 lg:grid-cols-12">
              <div className="lg:col-span-4 space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-widest text-[var(--color-emerald-primary)]">
                  FAQ
                </p>
                <h2 className="font-serif text-2xl font-bold tracking-tight text-[var(--color-obsidian)] sm:text-3xl">
                  Pertanyaan yang sering diajukan
                </h2>
                <p className="text-xs sm:text-sm text-[var(--color-slate-dark)]">
                  Informasi mengenai pemasangan APK, pembayaran tagihan, dan verifikasi e-kuitansi.
                </p>
              </div>

              <div className="lg:col-span-8 divide-y divide-[var(--border)] border-y border-[var(--border)]">
                {FAQ_ITEMS.map((item, idx) => {
                  const isOpen = openFaq === idx;
                  const panelId = `faq-panel-${idx}`;
                  return (
                    <div key={item.question}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        aria-controls={panelId}
                        onClick={() => setOpenFaq(isOpen ? null : idx)}
                        className="flex min-h-[48px] w-full items-center justify-between gap-4 py-3.5 sm:py-4 text-left text-sm sm:text-base font-semibold text-[var(--color-obsidian)] transition-colors hover:text-[var(--color-emerald-primary)] cursor-pointer"
                      >
                        <span>{item.question}</span>
                        <ChevronDown
                          className={cn(
                            "h-4 w-4 shrink-0 text-[var(--color-slate)] transition-transform duration-200",
                            isOpen && "rotate-180",
                          )}
                        />
                      </button>
                      {isOpen && (
                        <div
                          id={panelId}
                          className="pb-4 text-xs sm:text-sm leading-relaxed text-[var(--color-slate-dark)]"
                        >
                          {item.answer}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Clean Minimal Footer with bare favicon */}
      <footer className="border-t border-[var(--border)] bg-white py-8 sm:py-10">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src={BRAND_ASSETS.faviconUrl}
              alt="PayPTD"
              className="h-6 w-6 sm:h-7 sm:w-7 object-contain"
            />
            <div className="text-xs text-[var(--color-slate-dark)]">
              <p className="font-semibold text-[var(--color-obsidian)]">PayPTD · PTDARRAHMAN</p>
              <p>&copy; {new Date().getFullYear()} Seluruh hak cipta dilindungi.</p>
            </div>
          </div>

          <nav
            aria-label="Navigasi footer"
            className="flex flex-wrap items-center gap-5 text-xs font-medium text-[var(--color-slate-dark)]"
          >
            {LANDING_NAV_ITEMS.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="transition-colors hover:text-[var(--color-emerald-primary)]"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>
      </footer>

      {/* Zoom Modal for Install Step Screenshots */}
      <Dialog open={zoomStep !== null} onOpenChange={(open) => !open && setZoomStep(null)}>
        <DialogContent className="sm:max-w-md bg-white p-4 sm:p-5">
          {zoomStep && (
            <>
              <DialogHeader className="text-left">
                <DialogTitle className="font-serif text-lg text-[var(--color-obsidian)]">
                  Langkah {zoomStep.step}: {zoomStep.title}
                </DialogTitle>
                <DialogDescription className="text-xs sm:text-sm text-[var(--color-slate-dark)]">
                  {zoomStep.description}
                </DialogDescription>
              </DialogHeader>
              <div className="mt-2 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--color-ivory)]">
                <img
                  src={zoomStep.image}
                  alt={zoomStep.imageAlt}
                  className="max-h-[65vh] w-full object-contain mx-auto"
                />
              </div>
              <p className="text-[11px] font-medium text-[var(--color-slate)]">{zoomStep.tip}</p>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Fallback Modal when APK binary isn't published at /downloads/payptd-arrahman.apk yet */}
      <Dialog open={downloadModalOpen} onOpenChange={setDownloadModalOpen}>
        <DialogContent className="sm:max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="font-serif text-xl text-[var(--color-obsidian)]">
              Aplikasi Android PayPTD
            </DialogTitle>
            <DialogDescription className="text-sm text-[var(--color-slate-dark)]">
              Berkas{" "}
              <code className="rounded bg-black/5 px-1.5 py-0.5 text-xs">payptd-arrahman.apk</code>{" "}
              belum diunggah ke server. Silakan hubungi tata usaha pesantren atau pasang langsung ke
              layar utama HP.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-xs sm:text-sm text-[var(--color-slate-dark)]">
            <div className="space-y-1.5 rounded-xl border border-[var(--border)] bg-[var(--color-ivory)] p-3.5">
              <p className="font-semibold text-[var(--color-obsidian)]">
                Opsi Cepat di HP (Tambahkan ke Layar Utama):
              </p>
              <p>
                Buka menu browser HP (<strong>⋮</strong> di Chrome / <strong>Share</strong> di
                Safari) lalu pilih <strong>Tambahkan ke Layar Utama / Install App</strong>. Saat
                dibuka dari ikon tersebut, aplikasi akan langsung menuju halaman masuk.
              </p>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setDownloadModalOpen(false)}
                className="rounded-xl bg-[var(--color-emerald-primary)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--color-emerald-dark)] cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
