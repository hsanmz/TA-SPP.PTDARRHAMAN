import { useState } from "react";
import { CheckCircle2, FileText, QrCode, Receipt, ShieldCheck } from "lucide-react";
import { BRAND_ASSETS } from "@/lib/brand";
import { cn } from "@/lib/utils";

type ShowcaseTab = "portal" | "payment" | "receipt";

const SHOWCASE_TABS: { id: ShowcaseTab; label: string; mobileLabel: string }[] = [
  { id: "portal", label: "Dasbor Wali Santri", mobileLabel: "Tagihan" },
  { id: "payment", label: "Pembayaran & Infaq", mobileLabel: "Bayar" },
  { id: "receipt", label: "E-Kuitansi A5", mobileLabel: "Kuitansi" },
];

/**
 * Interactive Product Canvas:
 * - On mobile (< md): purpose-built compact mobile app view with touch-friendly segmented tabs.
 * - On tablet/desktop (md+): full multi-column PayPTD workspace preview.
 */
export function HeroProductCanvas() {
  const [activeTab, setActiveTab] = useState<ShowcaseTab>("portal");

  return (
    <div className="mx-auto max-w-5xl rounded-xl sm:rounded-2xl border border-[var(--border)] bg-white shadow-[0_16px_40px_-16px_rgba(26,107,71,0.12)] overflow-hidden">
      {/* Top Bar */}
      <div className="flex flex-col gap-2.5 border-b border-[var(--border)] bg-[var(--color-ivory)]/70 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-3">
        <div className="flex items-center justify-between sm:justify-start gap-2.5">
          <div className="flex items-center gap-2">
            <img src={BRAND_ASSETS.faviconUrl} alt="PayPTD" className="h-5 w-5 object-contain" />
            <span className="text-xs font-semibold text-[var(--color-obsidian)]">
              PayPTD · Portal Wali
            </span>
          </div>
          <span className="text-[11px] text-[var(--color-slate)] sm:before:content-['·_']">
            Ar-Rahman
          </span>
        </div>

        {/* Segmented Control (full-width 3-col on mobile, compact inline on desktop) */}
        <div
          className="grid grid-cols-3 gap-1 rounded-lg bg-black/[0.04] p-1 sm:flex sm:bg-transparent sm:p-0"
          role="tablist"
          aria-label="Tampilan antarmuka PayPTD"
        >
          {SHOWCASE_TABS.map((tab) => {
            const selected = tab.id === activeTab;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "min-h-[36px] sm:min-h-0 rounded-md sm:rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer text-center",
                  selected
                    ? "bg-[var(--color-emerald-primary)] text-white shadow-xs"
                    : "text-[var(--color-slate-dark)] hover:bg-black/5 hover:text-[var(--color-obsidian)]",
                )}
              >
                <span className="sm:hidden">{tab.mobileLabel}</span>
                <span className="hidden sm:inline">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Canvas Body */}
      <div className="p-3.5 sm:p-6 lg:p-8 bg-[var(--color-ivory)]/20">
        {activeTab === "portal" && <PortalView />}
        {activeTab === "payment" && <PaymentView />}
        {activeTab === "receipt" && <ReceiptView />}
      </div>
    </div>
  );
}

function PortalView() {
  return (
    <div className="grid gap-4 md:gap-6 md:grid-cols-12 items-start text-left">
      {/* Summary Column */}
      <div className="md:col-span-5 lg:col-span-4 space-y-3 sm:space-y-4">
        <div className="rounded-xl bg-[var(--color-emerald-primary)] p-4 sm:p-5 text-white">
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[10px] sm:text-[11px] uppercase tracking-wider text-white/75">
            <span>Total Tagihan Aktif</span>
            <span>Ganjil 2026/2027</span>
          </div>
          <p className="mt-1.5 text-2xl sm:text-3xl font-bold tracking-tight tabular-nums">
            Rp 800.000
          </p>
          <p className="mt-1.5 text-xs text-white/80">
            SPP bulanan &amp; sisa cicilan kegiatan untuk 2 santri.
          </p>
        </div>

        <div className="rounded-xl border border-[var(--border)] bg-white p-3.5 sm:p-4 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-slate)]">
            Multi-Santri
          </p>
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-md bg-[var(--color-emerald-light)] px-2 py-1 text-[11px] font-semibold text-[var(--color-emerald-dark)]">
              Semua
            </span>
            <span className="rounded-md border border-[var(--border)] px-2 py-1 text-[11px] font-medium text-[var(--color-slate-dark)]">
              Ahmad Fauzan · 8A
            </span>
            <span className="rounded-md border border-[var(--border)] px-2 py-1 text-[11px] font-medium text-[var(--color-slate-dark)]">
              Aisyah Zahra · 7B
            </span>
          </div>
        </div>
      </div>

      {/* Ledger List */}
      <div className="md:col-span-7 lg:col-span-8 rounded-xl border border-[var(--border)] bg-white overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--border)] bg-[var(--color-ivory)]/50 px-3.5 py-2.5 sm:px-4 sm:py-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[var(--color-emerald-primary)]" />
            <span className="text-xs font-bold text-[var(--color-obsidian)]">
              Daftar Tagihan Santri
            </span>
          </div>
          <span className="text-[11px] text-[var(--color-slate)]">Real-time</span>
        </div>

        <div className="divide-y divide-[var(--border)]">
          <div className="flex items-start sm:items-center justify-between gap-3 px-3.5 py-3 sm:px-4 sm:py-3.5">
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-[var(--color-obsidian)]">
                SPP Bulanan · Ahmad Fauzan
              </p>
              <p className="text-[11px] sm:text-xs text-[var(--color-slate)]">
                Menunggu pembayaran · Rp 650.000
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
              <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
              Menunggu
            </span>
          </div>

          <div className="flex items-start sm:items-center justify-between gap-3 px-3.5 py-3 sm:px-4 sm:py-3.5">
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-[var(--color-obsidian)]">
                Kegiatan Mukhoyyam · Aisyah Zahra
              </p>
              <p className="text-[11px] sm:text-xs text-[var(--color-slate)]">
                Cicilan 1/2 · Sisa Rp 150.000
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-200">
              <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />
              Sebagian
            </span>
          </div>

          <div className="flex items-start sm:items-center justify-between gap-3 px-3.5 py-3 sm:px-4 sm:py-3.5">
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-[var(--color-obsidian)]">
                SPP Bulan Lalu · Ahmad Fauzan
              </p>
              <p className="text-[11px] sm:text-xs text-[var(--color-slate)]">
                KWT-2026-0142 · Rp 650.000
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Lunas
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function PaymentView() {
  return (
    <div className="grid gap-4 md:gap-6 md:grid-cols-12 items-start text-left">
      <div className="md:col-span-7 rounded-xl border border-[var(--border)] bg-white p-4 sm:p-5 space-y-3.5">
        <div className="border-b border-[var(--border)] pb-2.5">
          <p className="text-xs sm:text-sm font-bold text-[var(--color-obsidian)]">
            Metode Pembayaran Online (Xendit)
          </p>
          <p className="text-[11px] sm:text-xs text-[var(--color-slate)]">
            Bayar satu bulan atau rentang beberapa bulan SPP sekaligus dalam satu checkout.
          </p>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2">
          <div className="rounded-xl border-2 border-[var(--color-emerald-primary)] bg-[var(--color-emerald-light)]/35 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--color-emerald-dark)]">
                QRIS &amp; E-Wallet
              </span>
              <CheckCircle2 className="h-4 w-4 text-[var(--color-emerald-primary)]" />
            </div>
            <p className="mt-1 text-[11px] text-[var(--color-slate-dark)]">
              Pindai QRIS atau bayar langsung dari aplikasi e-wallet di HP.
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border)] bg-white p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--color-obsidian)]">
                Virtual Account
              </span>
              <QrCode className="h-4 w-4 text-[var(--color-slate)]" />
            </div>
            <p className="mt-1 text-[11px] text-[var(--color-slate)]">
              Bayar lewat VA BCA, BRI, BNI dengan konfirmasi otomatis.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-dashed border-[var(--border)] bg-[var(--color-ivory)]/50 p-3.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white border border-[var(--border)] text-[var(--color-emerald-primary)]">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[var(--color-obsidian)]">
              Tanpa Kirim Bukti Manual
            </p>
            <p className="text-[11px] text-[var(--color-slate)]">
              Status lunas dan e-kuitansi terbit otomatis setelah pembayaran berhasil.
            </p>
          </div>
        </div>
      </div>

      <div className="md:col-span-5 rounded-xl border border-[var(--border)] bg-white p-4 sm:p-5 space-y-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-slate)]">
          Rincian Tagihan &amp; Infaq
        </p>
        <div className="space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-[var(--color-slate-dark)]">Pokok Tagihan SPP</span>
            <span className="font-semibold tabular-nums text-[var(--color-obsidian)]">
              Rp 650.000
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--color-slate-dark)]">Infaq Sukarela</span>
            <span className="font-semibold tabular-nums text-[var(--color-gold-dark)]">
              Rp 50.000
            </span>
          </div>
          <div className="flex justify-between border-t border-[var(--border)] pt-2 text-sm font-bold">
            <span className="text-[var(--color-obsidian)]">Total Dibayar</span>
            <span className="tabular-nums text-[var(--color-emerald-primary)]">Rp 700.000</span>
          </div>
        </div>
        <p className="rounded-lg bg-[var(--color-gold-bg)] border border-[var(--color-gold-accent)]/30 px-3 py-2 text-[11px] text-[var(--color-gold-dark)]">
          Nominal pokok dan infaq dipisahkan otomatis pada kuitansi dan laporan kas.
        </p>
      </div>
    </div>
  );
}

function ReceiptView() {
  return (
    <div className="mx-auto max-w-3xl rounded-xl border border-[var(--border)] bg-white p-4 sm:p-6 text-left">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-[var(--color-emerald-primary)] pb-3.5">
        <div className="flex items-center gap-2.5">
          <img
            src={BRAND_ASSETS.faviconUrl}
            alt="PayPTD Ar-Rahman"
            className="h-8 w-8 object-contain"
          />
          <div>
            <p className="font-serif text-sm sm:text-base font-bold text-[var(--color-obsidian)]">
              Pesantren Ar-Rahman
            </p>
            <p className="text-[11px] text-[var(--color-slate)]">
              Kuitansi Resmi · ISO A5 Landscape
            </p>
          </div>
        </div>
        <div className="flex items-center justify-between sm:block sm:text-right">
          <p className="font-mono text-xs font-bold text-[var(--color-emerald-primary)]">
            No. KWT-2026-0142
          </p>
          <span className="sm:mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-200">
            <ShieldCheck className="h-3 w-3" />
            LUNAS
          </span>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-12 items-end">
        <div className="sm:col-span-8 space-y-2 text-xs">
          <div className="flex flex-col sm:grid sm:grid-cols-3 sm:gap-2">
            <span className="text-[var(--color-slate)]">Sudah terima dari</span>
            <span className="sm:col-span-2 font-semibold text-[var(--color-obsidian)]">
              Wali dari Ahmad Fauzan (Kelas 8A)
            </span>
          </div>
          <div className="flex flex-col sm:grid sm:grid-cols-3 sm:gap-2">
            <span className="text-[var(--color-slate)]">Untuk pembayaran</span>
            <span className="sm:col-span-2 font-medium text-[var(--color-obsidian)]">
              Pembayaran SPP Bulanan + Infaq
            </span>
          </div>
          <div className="flex flex-col sm:grid sm:grid-cols-3 sm:gap-2">
            <span className="text-[var(--color-slate)]">Terbilang</span>
            <span className="sm:col-span-2 italic text-[var(--color-slate-dark)]">
              Tujuh ratus ribu rupiah
            </span>
          </div>
          <div className="mt-2 inline-flex items-center gap-3 rounded-lg border border-[var(--color-emerald-primary)]/30 bg-[var(--color-emerald-light)]/45 px-3 py-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-emerald-dark)]">
              Jumlah
            </span>
            <span className="font-mono text-sm sm:text-base font-bold tabular-nums text-[var(--color-obsidian)]">
              Rp 700.000
            </span>
          </div>
        </div>

        <div className="sm:col-span-4 flex flex-row sm:flex-col items-center sm:items-end justify-between gap-2 border-t sm:border-t-0 pt-3 sm:pt-0 border-[var(--border)]">
          <div className="flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--color-ivory)] text-[var(--color-obsidian)]">
            <QrCode className="h-8 w-8 sm:h-9 sm:w-9" />
          </div>
          <div className="text-right">
            <p className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--color-emerald-primary)]">
              <Receipt className="h-3 w-3" />
              QR Verifikasi Publik
            </p>
            <p className="text-[10px] text-[var(--color-slate)]">/kuitansi/KWT-2026-0142</p>
          </div>
        </div>
      </div>
    </div>
  );
}
