import { CheckCircle, QrCode, ShieldCheck } from "lucide-react";
import { BRAND_ASSETS } from "@/lib/brand";
import { terbilang } from "@/lib/format";
import { paymentChannelReceiptLabel } from "@/lib/payment-channel";
import ReceiptQrCode from "./ReceiptQrCode";

const formatRp = (n: number) => "Rp " + (n || 0).toLocaleString("id-ID");
const formatNum = (n: number) => (n || 0).toLocaleString("id-ID");

export interface ReceiptSchoolInfo {
  name?: string | null;
  short_name?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  tagline?: string | null;
}

export interface ReceiptData {
  id?: string;
  receipt_no: string;
  order_id?: string;
  txn_id?: string;
  payment_type?: string;
  payment_type_label?: string;
  installment_number?: number | null;
  applicant_name: string;
  registration_number?: string;
  registration_path?: string;
  student_class?: string | null;
  wave_name?: string;
  amount: number;
  base_amount?: number;
  infaq_amount?: number;
  payment_method: string;
  payment_date?: string | null;
  status: string;
  is_paid: boolean;
  note?: string | null;
  confirmed_by_name?: string | null;
  school?: ReceiptSchoolInfo;
  financial_snapshot?: {
    total_obligation?: number | null;
    total_paid_before?: number | null;
    remaining_before?: number | null;
    amount_paid?: number | null;
    total_paid_after?: number | null;
    remaining_after?: number | null;
    is_lunas?: boolean;
  };
}

interface OfficialReceiptCardProps {
  receipt: ReceiptData;
  showWatermark?: boolean;
}

/**
 * Kartu kuitansi resmi berformat standar Indonesia (ISO A5 Landscape: 210mm x 148mm)
 * dengan watermark logo sekolah, terbilang, rincian pembayaran, QR verifikasi, dan pengesahan digital.
 */
export default function OfficialReceiptCard({
  receipt,
  showWatermark = true,
}: OfficialReceiptCardProps) {
  const verifyUrl = receipt.receipt_no
    ? typeof window !== "undefined"
      ? `${window.location.origin}/kuitansi/${receipt.receipt_no}`
      : `/kuitansi/${receipt.receipt_no}`
    : null;

  const parsedDate = receipt.payment_date ? new Date(receipt.payment_date) : null;
  const payDateStr = parsedDate
    ? parsedDate.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }) + " WIB"
    : "-";

  const shortDateStr = parsedDate
    ? parsedDate.toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "-";

  const docTitle =
    receipt.payment_type_label ||
    (receipt.payment_type === "spp"
      ? "Pembayaran SPP Bulanan"
      : receipt.payment_type === "event"
        ? "Pembayaran Kegiatan / Event"
        : "Pembayaran Tagihan Sekolah");

  const remainingAfter = receipt.financial_snapshot?.remaining_after;
  const isLunas =
    receipt.financial_snapshot?.is_lunas ??
    (remainingAfter === 0 || (receipt.is_paid && receipt.status === "paid"));
  const isPartial = !isLunas && (receipt.status === "partial" || (remainingAfter ?? 0) > 0);

  const infaqAmount = receipt.infaq_amount ?? 0;
  const baseAmount =
    receipt.base_amount ??
    (infaqAmount > 0 ? Math.max(0, receipt.amount - infaqAmount) : receipt.amount);
  const terbilangText = terbilang(receipt.amount);

  const schoolName =
    receipt.school?.name?.trim() || "Pesantren Tahfidz Qur'an dan Digital Ar-Rahman";
  const contactParts = [
    receipt.school?.address?.trim(),
    receipt.school?.phone?.trim() ? `Telp. ${receipt.school.phone.trim()}` : null,
    receipt.school?.email?.trim(),
  ].filter(Boolean);
  const schoolSubline =
    contactParts.length > 0
      ? contactParts.join(" · ")
      : receipt.school?.tagline?.trim() || "Administrasi Keuangan & Pembayaran Resmi Santri";

  const statusLabel = isLunas ? "LUNAS" : isPartial ? "CICILAN · SAH" : "TERVERIFIKASI";
  const statusClasses = isLunas
    ? "border-emerald-700/30 bg-emerald-50 text-[#1A6B47]"
    : "border-[#D4A853]/60 bg-[#FEFAEE] text-[#9A7222]";

  return (
    <article
      aria-label={`Kuitansi Resmi ${receipt.receipt_no}`}
      className="a5-receipt-page relative mx-auto flex flex-col justify-between overflow-hidden rounded-2xl border border-emerald-950/15 bg-white text-slate-900 shadow-[0_18px_48px_-14px_rgba(26,107,71,0.16)]"
    >
      {/* Garis aksen identitas Ar-Rahman (Emerald - Gold - Emerald) */}
      <div className="h-1 w-full shrink-0 bg-gradient-to-r from-[#1A6B47] via-[#D4A853] to-[#1A6B47]" />

      {/* Watermark Logo Lembaga */}
      {showWatermark && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 flex select-none items-center justify-center"
        >
          <img
            src={BRAND_ASSETS.faviconUrl}
            alt=""
            className="h-52 w-52 object-contain opacity-[0.055] grayscale-[15%] sm:h-64 sm:w-64 print:h-64 print:w-64 print:opacity-[0.06]"
          />
        </div>
      )}

      <div className="relative z-10 flex flex-1 flex-col justify-between p-5 sm:p-6 print:px-[9mm] print:py-[6.5mm]">
        {/* Kop Lembaga & Nomor Kuitansi */}
        <header>
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start print:flex-row print:items-start">
            <div className="flex min-w-0 items-center gap-3">
              <img
                src={BRAND_ASSETS.faviconUrl}
                alt={schoolName}
                className="h-11 w-11 shrink-0 object-contain sm:h-12 sm:w-12"
              />
              <div className="min-w-0">
                <p dir="rtl" className="font-arabic text-[11px] leading-none text-[#1A6B47]/80">
                  بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                </p>
                <h1 className="mt-1 font-brand text-[15px] font-bold leading-snug tracking-tight text-emerald-950 sm:text-[17px]">
                  {schoolName}
                </h1>
                <p className="mt-0.5 line-clamp-2 text-[10.5px] leading-snug text-slate-500 sm:text-[11px]">
                  {schoolSubline}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 flex-row items-center justify-between gap-2 border-t border-slate-100 pt-2 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0 print:flex-col print:items-end print:border-t-0 print:pt-0">
              <div className="sm:text-right print:text-right">
                <p className="font-brand text-lg font-bold uppercase tracking-[0.2em] text-[#1A6B47] leading-none sm:text-xl">
                  Kuitansi
                </p>
                <p className="mt-1 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  Bukti Pembayaran Resmi
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-1.5">
                <span className="rounded border border-[#D4A853]/45 bg-[#F7F5F0] px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                  No. {receipt.receipt_no}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tracking-wide ${statusClasses}`}
                >
                  <CheckCircle className="h-2.5 w-2.5" />
                  {statusLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Garis Ganda Kop Resmi */}
          <div className="mt-3 border-t-[1.5px] border-[#1A6B47] pt-[2px]">
            <div className="border-t border-[#D4A853]/75" />
          </div>
        </header>

        {/* Isi Kuitansi Klasik Indonesia */}
        <section
          aria-label="Rincian Kuitansi"
          className="my-3.5 space-y-2.5 text-[13px] sm:my-4 sm:space-y-2.5 print:my-3 print:space-y-2 print:text-[12.5px]"
        >
          {/* Sudah Terima Dari */}
          <div className="grid grid-cols-1 gap-x-2 gap-y-0.5 border-b border-dotted border-slate-200 pb-2 sm:grid-cols-[148px_10px_1fr] sm:items-baseline print:grid-cols-[144px_10px_1fr]">
            <span className="text-xs font-medium text-slate-500 sm:text-[12.5px]">
              Sudah terima dari
            </span>
            <span className="hidden text-slate-400 sm:inline print:inline">:</span>
            <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span className="font-semibold text-slate-900">{receipt.applicant_name}</span>
              {(receipt.registration_number || receipt.student_class) && (
                <span className="text-xs text-slate-500">
                  (
                  {[
                    receipt.registration_number,
                    receipt.student_class ? `Kelas ${receipt.student_class}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  )
                </span>
              )}
            </div>
          </div>

          {/* Uang Sejumlah (Terbilang) */}
          <div className="grid grid-cols-1 gap-x-2 gap-y-1 sm:grid-cols-[148px_10px_1fr] sm:items-center print:grid-cols-[144px_10px_1fr]">
            <span className="text-xs font-medium text-slate-500 sm:text-[12.5px]">
              Uang sejumlah
            </span>
            <span className="hidden text-slate-400 sm:inline print:inline">:</span>
            <div className="rounded-md border-l-[3px] border-[#D4A853] bg-[#F7F5F0]/90 px-3 py-1.5 font-brand text-[13px] font-semibold italic leading-snug text-slate-800 print:py-1">
              # {terbilangText} #
            </div>
          </div>

          {/* Untuk Pembayaran */}
          <div className="grid grid-cols-1 gap-x-2 gap-y-0.5 border-b border-dotted border-slate-200 pb-2 sm:grid-cols-[148px_10px_1fr] sm:items-baseline print:grid-cols-[144px_10px_1fr]">
            <span className="text-xs font-medium text-slate-500 sm:text-[12.5px]">
              Untuk pembayaran
            </span>
            <span className="hidden text-slate-400 sm:inline print:inline">:</span>
            <div className="min-w-0">
              <p className="font-semibold text-slate-900">{docTitle}</p>
              {(infaqAmount > 0 ||
                (remainingAfter != null && remainingAfter > 0) ||
                receipt.note) && (
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-slate-600">
                  {infaqAmount > 0 && baseAmount > 0 && (
                    <span>
                      Tagihan:{" "}
                      <strong className="font-medium text-slate-800 num">
                        {formatRp(baseAmount)}
                      </strong>
                      {" · "}
                      Infaq:{" "}
                      <strong className="font-medium text-[#1A6B47] num">
                        {formatRp(infaqAmount)}
                      </strong>
                    </span>
                  )}
                  {infaqAmount > 0 && baseAmount === 0 && <span>Infaq / Sedekah Sukarela</span>}
                  {remainingAfter != null && remainingAfter > 0 && (
                    <span className="text-[#9A7222]">
                      Sisa tagihan:{" "}
                      <strong className="font-semibold num">{formatRp(remainingAfter)}</strong>
                    </span>
                  )}
                  {receipt.note && (
                    <span className="italic text-slate-500">Catatan: {receipt.note}</span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Metode & Waktu Pembayaran */}
          <div className="grid grid-cols-1 gap-x-2 gap-y-0.5 border-b border-dotted border-slate-200 pb-2 sm:grid-cols-[148px_10px_1fr] sm:items-baseline print:grid-cols-[144px_10px_1fr]">
            <span className="text-xs font-medium text-slate-500 sm:text-[12.5px]">
              Metode &amp; tanggal
            </span>
            <span className="hidden text-slate-400 sm:inline print:inline">:</span>
            <p className="text-slate-700">
              <span className="font-medium text-slate-900">
                {paymentChannelReceiptLabel(receipt.payment_method)}
              </span>
              <span className="mx-1.5 text-slate-300">·</span>
              <span>{payDateStr}</span>
            </p>
          </div>
        </section>

        {/* Bawah: Kotak Nominal, QR Verifikasi, dan Pengesahan Bendahara */}
        <footer className="border-t border-slate-200/80 pt-3">
          <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-[1.15fr_auto_1fr] sm:gap-5 print:grid-cols-[1.15fr_auto_1fr] print:gap-5">
            {/* Kotak Jumlah Nominal */}
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1A6B47]">
                Jumlah Diterima
              </p>
              <div className="mt-1 inline-flex w-full min-w-[180px] items-baseline justify-between gap-2 rounded-lg border border-emerald-900/20 bg-gradient-to-br from-[#F7F5F0] to-emerald-50/40 px-3.5 py-2 sm:w-auto">
                <span className="text-xs font-semibold text-emerald-800">Rp</span>
                <span className="font-mono text-xl font-extrabold tracking-tight text-emerald-950 num sm:text-2xl">
                  {formatNum(receipt.amount)}
                  <span className="text-sm font-semibold text-emerald-800/70">,-</span>
                </span>
              </div>
              <p className="mt-1.5 text-[10px] text-slate-400">
                Tercatat sah pada pembukuan resmi PayPTD.
              </p>
            </div>

            {/* QR Code Verifikasi Digital */}
            <div className="flex items-center gap-2.5 sm:flex-col sm:items-center sm:gap-1 sm:text-center print:flex-col print:items-center print:gap-1 print:text-center">
              {verifyUrl ? (
                <a
                  href={verifyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 rounded-lg transition-transform hover:scale-[1.03] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1A6B47] focus-visible:ring-offset-2"
                  title="Pindai atau klik untuk verifikasi keaslian kuitansi"
                >
                  <ReceiptQrCode
                    value={verifyUrl}
                    size={68}
                    className="rounded-lg p-1.5 ring-slate-200/90"
                  />
                </a>
              ) : (
                <div className="shrink-0 rounded-lg bg-slate-900 p-2 text-white">
                  <QrCode className="h-10 w-10" />
                </div>
              )}
              <div className="sm:text-center print:text-center">
                <p className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-500">
                  Verifikasi QR
                </p>
                <p className="text-[9px] text-slate-400 sm:hidden print:hidden">
                  Pindai untuk cek keaslian kuitansi
                </p>
              </div>
            </div>

            {/* Pengesahan / Bagian Keuangan */}
            <div className="flex flex-col sm:items-end sm:text-right print:items-end print:text-right">
              <p className="text-[11px] text-slate-600">{shortDateStr}</p>
              <p className="text-[11px] font-medium text-slate-700">Bagian Keuangan,</p>

              <div className="my-2 inline-flex w-fit items-center gap-1 rounded-full border border-emerald-700/30 bg-emerald-50/80 px-2.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[#1A6B47]">
                <ShieldCheck className="h-3 w-3 shrink-0" />
                <span>Terverifikasi Digital</span>
              </div>

              <p className="min-w-[150px] border-b border-slate-300 pb-0.5 text-xs font-bold text-slate-900">
                {receipt.confirmed_by_name || "Bendahara Ar-Rahman"}
              </p>
              <p className="mt-0.5 text-[9.5px] text-slate-400">
                Dokumen sah tanpa tanda tangan basah
              </p>
            </div>
          </div>
        </footer>
      </div>
    </article>
  );
}
