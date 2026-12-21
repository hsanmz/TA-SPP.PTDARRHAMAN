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

export interface ReceiptLineItem {
  title: string;
  amount: number;
  infaq_amount?: number;
  remaining_after?: number | null;
  is_lunas?: boolean;
  receipt_number?: string | null;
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
  items?: ReceiptLineItem[] | null;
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
            src={BRAND_ASSETS.logoUrl}
            alt=""
            className="h-auto w-[82%] max-w-[288px] object-contain opacity-[0.055] grayscale-[10%] md:w-96 md:max-w-none md:opacity-[0.06] print:w-96 print:max-w-none print:opacity-[0.065]"
          />
        </div>
      )}

      <div className="relative z-10 flex flex-1 flex-col justify-between p-3.5 sm:p-5 md:p-6 print:px-[9mm] print:py-[6.5mm]">
        {/* Kop Lembaga & Nomor Kuitansi */}
        <header>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-2 md:flex md:flex-row md:items-center md:justify-between md:gap-3 print:flex print:flex-row print:items-center print:justify-between print:gap-3">
            {/* Identitas Lembaga: di mobile logo di baris 1 kiri & subline penuh di baris 2; di desktop/print kembali 1 blok kiri */}
            <div className="contents md:block md:min-w-0 md:text-left print:block print:min-w-0 print:text-left">
              <img
                src={BRAND_ASSETS.logoUrl}
                alt={schoolName}
                className="col-start-1 row-start-1 h-10 w-auto max-w-full justify-self-start object-contain object-left sm:h-12 md:h-16 print:h-16"
              />
              <h1 className="sr-only">{schoolName}</h1>
              <p className="col-span-2 row-start-2 line-clamp-2 text-left text-[10px] leading-snug text-slate-500 sm:text-[10.5px] md:mt-1 md:text-[11px] print:mt-1 print:text-[11px]">
                {schoolSubline}
              </p>
            </div>

            {/* Judul Kuitansi & Metadata: di mobile judul di baris 1 kanan & no/status di baris 3; di desktop/print kembali 1 blok kanan */}
            <div className="contents md:flex md:shrink-0 md:flex-col md:items-end print:flex print:shrink-0 print:flex-col print:items-end">
              <div className="col-start-2 row-start-1 justify-self-end text-right">
                <p
                  dir="rtl"
                  className="font-arabic text-[10px] leading-none text-[#1A6B47]/80 sm:text-[10.5px] md:text-[11px] print:text-[11px]"
                >
                  بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ
                </p>
                <p className="mt-0.5 font-brand text-[15px] font-bold uppercase leading-none tracking-[0.14em] text-[#1A6B47] sm:text-base sm:tracking-[0.16em] md:mt-1 md:text-xl md:tracking-[0.2em] print:mt-1 print:text-xl print:tracking-[0.2em]">
                  Kuitansi
                </p>
                <p className="mt-0.5 text-[8.5px] font-semibold uppercase tracking-[0.1em] text-slate-400 sm:text-[9px] md:text-[9.5px] md:tracking-[0.14em] print:text-[9.5px] print:tracking-[0.14em]">
                  Bukti Pembayaran Resmi
                </p>
              </div>

              <div className="col-span-2 row-start-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-slate-100 pt-2 md:mt-1 md:justify-end md:border-t-0 md:pt-0 print:mt-1 print:justify-end print:border-t-0 print:pt-0">
                <span className="max-w-full rounded border border-[#D4A853]/45 bg-[#F7F5F0] px-2 py-0.5 font-mono text-[10px] font-semibold tracking-tight text-slate-800 whitespace-nowrap sm:text-[10.5px] md:text-[11px] md:tracking-normal print:text-[11px] print:tracking-normal">
                  No. {receipt.receipt_no}
                </span>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[9.5px] font-bold tracking-wide whitespace-nowrap md:text-[10px] print:text-[10px] ${statusClasses}`}
                >
                  <CheckCircle className="h-2.5 w-2.5 shrink-0" />
                  {statusLabel}
                </span>
              </div>
            </div>
          </div>

          {/* Garis Ganda Kop Resmi */}
          <div className="mt-2.5 border-t-[1.5px] border-[#1A6B47] pt-[2px] md:mt-3 print:mt-3">
            <div className="border-t border-[#D4A853]/75" />
          </div>
        </header>

        {/* Isi Kuitansi Klasik Indonesia */}
        <section
          aria-label="Rincian Kuitansi"
          className="my-3 space-y-2.5 text-[12.5px] sm:my-3.5 md:my-4 md:text-[13px] print:my-3 print:space-y-2 print:text-[12.5px]"
        >
          {/* Sudah Terima Dari */}
          <div className="grid grid-cols-1 gap-x-2 gap-y-0.5 border-b border-dotted border-slate-200 pb-2 sm:grid-cols-[132px_10px_1fr] sm:items-baseline md:grid-cols-[148px_10px_1fr] print:grid-cols-[144px_10px_1fr]">
            <span className="text-[11px] font-medium text-slate-500 sm:text-[12px] md:text-[12.5px] print:text-[12.5px]">
              Sudah terima dari
            </span>
            <span className="hidden text-slate-400 sm:inline print:inline">:</span>
            <div className="min-w-0 break-words md:flex md:flex-wrap md:items-baseline md:gap-x-2 md:gap-y-0.5 print:flex print:flex-wrap print:items-baseline print:gap-x-2 print:gap-y-0.5">
              <span className="font-semibold leading-snug text-slate-900">
                {receipt.applicant_name}
              </span>
              {(receipt.registration_number || receipt.student_class) && (
                <span className="block text-[11px] text-slate-500 sm:mt-0.5 md:mt-0 md:inline md:text-xs print:mt-0 print:inline print:text-xs">
                  <span className="hidden md:inline print:inline">(</span>
                  {[
                    receipt.registration_number,
                    receipt.student_class ? `Kelas ${receipt.student_class}` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  <span className="hidden md:inline print:inline">)</span>
                </span>
              )}
            </div>
          </div>

          {/* Uang Sejumlah (Terbilang) */}
          <div className="grid grid-cols-1 gap-x-2 gap-y-1 border-b border-dotted border-slate-200 pb-2.5 sm:grid-cols-[132px_10px_1fr] sm:items-center md:grid-cols-[148px_10px_1fr] md:border-b-0 md:pb-0 print:grid-cols-[144px_10px_1fr] print:border-b-0 print:pb-0">
            <span className="text-[11px] font-medium text-slate-500 sm:text-[12px] md:text-[12.5px] print:text-[12.5px]">
              Uang sejumlah
            </span>
            <span className="hidden text-slate-400 sm:inline print:inline">:</span>
            <div className="min-w-0 break-words rounded-md border-l-[3px] border-[#D4A853] bg-[#F7F5F0]/90 px-2.5 py-1.5 font-brand text-[12.5px] font-semibold italic leading-snug text-slate-800 md:px-3 md:text-[13px] print:px-3 print:py-1 print:text-[13px]">
              # {terbilangText} #
            </div>
          </div>

          {/* Untuk Pembayaran */}
          <div className="grid grid-cols-1 gap-x-2 gap-y-0.5 border-b border-dotted border-slate-200 pb-2 sm:grid-cols-[132px_10px_1fr] sm:items-baseline md:grid-cols-[148px_10px_1fr] print:grid-cols-[144px_10px_1fr]">
            <span className="text-[11px] font-medium text-slate-500 sm:text-[12px] md:text-[12.5px] print:text-[12.5px]">
              Untuk pembayaran
            </span>
            <span className="hidden text-slate-400 sm:inline print:inline">:</span>
            <div className="min-w-0 break-words">
              <p className="font-semibold leading-snug text-slate-900">{docTitle}</p>
              {receipt.items && receipt.items.length > 1 && (
                <ul className="mt-1.5 grid grid-cols-1 gap-x-4 gap-y-0.5 rounded-md border border-slate-200/80 bg-[#F7F5F0]/60 px-2.5 py-1.5 text-[11px] sm:grid-cols-2 print:grid-cols-2 print:py-1 print:text-[10.5px]">
                  {receipt.items.map((item, idx) => (
                    <li
                      key={`${item.title}-${idx}`}
                      className="flex items-baseline justify-between gap-2 border-b border-dotted border-slate-200/80 py-0.5 last:border-b-0 sm:[&:nth-last-child(2):nth-child(odd)]:border-b-0 print:[&:nth-last-child(2):nth-child(odd)]:border-b-0"
                    >
                      <span className="truncate text-slate-700">
                        {item.title}
                        {item.remaining_after != null && item.remaining_after > 0 && (
                          <span className="ml-1 text-[9.5px] text-[#9A7222]">
                            (Sisa {formatRp(item.remaining_after)})
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 font-mono font-medium text-slate-900 num">
                        {formatRp(item.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {(infaqAmount > 0 ||
                (remainingAfter != null &&
                  remainingAfter > 0 &&
                  !(receipt.items && receipt.items.length > 1)) ||
                receipt.note) && (
                <div className="mt-1 flex flex-col gap-0.5 text-[11px] text-slate-600 sm:mt-0.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-3 md:text-[11.5px] print:mt-0.5 print:flex-row print:flex-wrap print:items-center print:gap-x-3 print:text-[11.5px]">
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
                  {remainingAfter != null &&
                    remainingAfter > 0 &&
                    !(receipt.items && receipt.items.length > 1) && (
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
          <div className="grid grid-cols-1 gap-x-2 gap-y-0.5 border-b border-dotted border-slate-200 pb-2 sm:grid-cols-[132px_10px_1fr] sm:items-baseline md:grid-cols-[148px_10px_1fr] print:grid-cols-[144px_10px_1fr]">
            <span className="text-[11px] font-medium text-slate-500 sm:text-[12px] md:text-[12.5px] print:text-[12.5px]">
              Metode &amp; tanggal
            </span>
            <span className="hidden text-slate-400 sm:inline print:inline">:</span>
            <p className="flex flex-col gap-0.5 text-slate-700 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-1.5 print:flex-row print:flex-wrap print:items-center print:gap-x-1.5">
              <span className="font-medium text-slate-900">
                {paymentChannelReceiptLabel(receipt.payment_method)}
              </span>
              <span className="hidden text-slate-300 sm:inline print:inline">·</span>
              <span className="text-[11.5px] text-slate-600 sm:text-inherit md:text-[13px] print:text-[12.5px]">
                {payDateStr}
              </span>
            </p>
          </div>
        </section>

        {/* Bawah: Kotak Nominal, QR Verifikasi, dan Pengesahan Bendahara */}
        <footer className="border-t border-slate-200/80 pt-3">
          <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1.15fr_auto_1fr] md:gap-5 print:grid-cols-[1.15fr_auto_1fr] print:gap-5">
            {/* Kotak Jumlah Nominal */}
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1A6B47]">
                Jumlah Diterima
              </p>
              <div className="mt-1 flex w-full min-w-0 items-baseline justify-between gap-2 rounded-lg border border-emerald-900/20 bg-gradient-to-br from-[#F7F5F0] to-emerald-50/40 px-3.5 py-2.5 md:inline-flex md:w-auto md:min-w-[180px] md:py-2 print:inline-flex print:w-auto print:min-w-[180px] print:py-2">
                <span className="shrink-0 text-xs font-semibold text-emerald-800">Rp</span>
                <span className="whitespace-nowrap font-mono text-[22px] font-extrabold leading-none tracking-tight text-emerald-950 num md:text-2xl md:leading-8 print:text-2xl print:leading-8">
                  {formatNum(receipt.amount)}
                  <span className="text-sm font-semibold text-emerald-800/70">,-</span>
                </span>
              </div>
              <p className="mt-1.5 text-[10px] text-slate-400">
                Tercatat sah pada pembukuan resmi PayPTD.
              </p>
            </div>

            {/* Mobile: QR & Pengesahan berdampingan rapi dalam 1 panel; Desktop/Print: 2 kolom terpisah identik */}
            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-2.5 rounded-xl border border-slate-200/80 bg-[#F7F5F0]/50 p-2.5 sm:gap-4 sm:p-3.5 md:contents print:contents">
              {/* QR Code Verifikasi Digital */}
              <div className="flex shrink-0 flex-col items-center gap-1 text-center">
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
                      size={66}
                      className="rounded-lg p-1 ring-slate-200/90 md:p-1.5 print:p-1.5"
                    />
                  </a>
                ) : (
                  <div className="shrink-0 rounded-lg bg-slate-900 p-2 text-white">
                    <QrCode className="h-10 w-10" />
                  </div>
                )}
                <p className="text-[9px] font-semibold uppercase tracking-wider text-slate-500 md:text-[9.5px] print:text-[9.5px]">
                  Verifikasi QR
                </p>
              </div>

              {/* Pengesahan / Bagian Keuangan */}
              <div className="flex min-w-0 flex-col items-end text-right">
                <p className="text-[10.5px] leading-snug text-slate-600 md:text-[11px] print:text-[11px]">
                  {shortDateStr}
                </p>
                <p className="text-[10.5px] font-medium leading-snug text-slate-700 md:text-[11px] print:text-[11px]">
                  Bagian Keuangan,
                </p>

                <div className="my-1.5 inline-flex max-w-full items-center gap-1 rounded-full border border-emerald-700/30 bg-emerald-50/80 px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-[0.06em] whitespace-nowrap text-[#1A6B47] sm:text-[9px] md:my-2 md:px-2.5 md:text-[9.5px] md:tracking-wider print:my-2 print:px-2.5 print:text-[9.5px] print:tracking-wider">
                  <ShieldCheck className="h-2.5 w-2.5 shrink-0 md:h-3 md:w-3 print:h-3 print:w-3" />
                  <span>Terverifikasi Digital</span>
                </div>

                <p className="w-full max-w-full break-words border-b border-slate-300 pb-0.5 text-[11px] font-bold leading-snug text-slate-900 sm:w-auto sm:min-w-[140px] sm:text-[11.5px] md:min-w-[150px] md:text-xs print:w-auto print:min-w-[150px] print:text-xs">
                  {receipt.confirmed_by_name || "Bendahara Ar-Rahman"}
                </p>
                <p className="mt-0.5 text-[9px] leading-tight text-slate-400 md:text-[9.5px] print:text-[9.5px]">
                  Dokumen sah tanpa tanda tangan basah
                </p>
              </div>
            </div>
          </div>
        </footer>
      </div>
    </article>
  );
}
