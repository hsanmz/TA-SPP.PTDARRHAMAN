import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, Copy, HandCoins, MessageCircle, Printer } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { getReceipt, getSchoolProfile } from "@/lib/api/payments";
import { paymentChannelReceiptLabel } from "@/lib/payment-channel";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { EmptyState } from "@/components/ui/empty-state";
import { PageLoader } from "@/components/ui/page-loader";
import OfficialReceiptCard, {
  type ReceiptData,
  type ReceiptLineItem,
} from "@/components/shared/OfficialReceiptCard";

export const Route = createFileRoute("/kuitansi/$nomor")({
  head: ({ params }) => ({
    meta: [
      { title: `Kuitansi ${params.nomor} — PayPTD` },
      { name: "description", content: "Kuitansi pembayaran resmi yang bisa dibuka dan dibagikan." },
      { property: "og:title", content: `Kuitansi ${params.nomor} — PayPTD` },
      { property: "og:description", content: "Kuitansi pembayaran resmi sekolah." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Kuitansi,
  errorComponent: () => <ErrorState status={500} />,
  notFoundComponent: () => <ErrorState status={404} />,
});

type Receipt = {
  receipt_number: string;
  batch_receipt_number?: string | null;
  is_batch?: boolean;
  amount: number;
  infaq_amount: number;
  method: string;
  created_at: Date;
  confirmed_at?: Date | null;
  note: string | null;
  student_name?: string | null;
  student_nis?: string | null;
  student_class?: string | null;
  invoice_title?: string | null;
  invoice_type?: string | null;
  invoice_amount?: number | null;
  invoice_paid_amount?: number | null;
  invoice_status?: string | null;
  confirmed_by_name?: string | null;
  items?: ReceiptLineItem[] | null;
};

type SchoolIdentity = {
  name: string;
  short_name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  tagline: string | null;
};

function Kuitansi() {
  const { nomor } = Route.useParams();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["kuitansi", nomor],
    queryFn: async () => {
      const [receipt, profile] = await Promise.all([
        getReceipt({ data: { receiptNumber: nomor } }),
        getSchoolProfile(),
      ]);
      return {
        receipt: receipt as unknown as Receipt | null,
        profile: (profile ?? {}) as Partial<SchoolIdentity>,
      };
    },
  });

  if (isLoading) return <PageLoader />;

  const r = data?.receipt;
  const sekolah = data?.profile ?? {};

  if (!r) {
    return (
      <div className="grid min-h-dvh place-items-center bg-ivory p-4 sm:p-6">
        <div className="w-full max-w-md">
          <EmptyState
            icon={HandCoins}
            title="Kuitansi tidak ditemukan"
            description="Nomor kuitansi tidak dikenali atau sudah tidak berlaku. Periksa kembali tautan yang Anda terima."
            action={
              <Button asChild variant="outline" size="sm" className="rounded-full">
                <Link to="/">Kembali ke halaman utama</Link>
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const baseAmount = r.amount ?? 0;
  const infaqAmount = r.infaq_amount ?? 0;
  const total = baseAmount + infaqAmount;
  const remainingAfter =
    r.invoice_amount != null && r.invoice_paid_amount != null
      ? Math.max(0, r.invoice_amount - r.invoice_paid_amount)
      : null;
  const isLunas = r.invoice_status === "paid" || remainingAfter === 0 || r.invoice_status == null;
  const shareUrl = typeof window !== "undefined" ? window.location.href : "";

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      window.history.back();
      return;
    }
    void navigate({ to: "/pembayaran" });
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success("Link kuitansi berhasil disalin");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Gagal menyalin link kuitansi");
    }
  };

  const handleWhatsApp = () => {
    if (!shareUrl || !r) return;
    const itemLines =
      r.items && r.items.length > 1
        ? `\nRincian:\n${r.items.map((i) => `• ${i.title}: Rp ${i.amount.toLocaleString("id-ID")}`).join("\n")}\n`
        : "";
    const text = encodeURIComponent(
      `*KUITANSI RESMI AR-RAHMAN*\n\n` +
        `No. Kuitansi: *${r.receipt_number}*\n` +
        `Santri: ${r.student_name ?? "-"}\n` +
        `Keperluan: ${r.invoice_title ?? "-"}\n` +
        itemLines +
        `Nominal: Rp ${total.toLocaleString("id-ID")}\n` +
        `Metode: ${paymentChannelReceiptLabel(r.method)}\n` +
        `Status: *${isLunas ? "LUNAS" : "TERVERIFIKASI (CICILAN)"}*\n\n` +
        `Buka kuitansi digital resmi di tautan berikut:\n${shareUrl}`,
    );
    window.open(`https://api.whatsapp.com/send?text=${text}`, "_blank");
  };

  const effectiveDate = r.confirmed_at ?? r.created_at;
  const receiptData: ReceiptData = {
    receipt_no: r.receipt_number,
    applicant_name: r.student_name || "Santri",
    registration_number: r.student_nis ? `NIS ${r.student_nis}` : undefined,
    student_class: r.student_class ?? null,
    payment_type: r.invoice_type ?? undefined,
    payment_type_label: r.invoice_title || "Pembayaran Tagihan PayPTD",
    amount: total,
    base_amount: baseAmount,
    infaq_amount: infaqAmount,
    payment_method: r.method,
    payment_date: effectiveDate ? new Date(effectiveDate).toISOString() : null,
    status: isLunas ? "paid" : "partial",
    is_paid: isLunas,
    note: r.note,
    confirmed_by_name: r.confirmed_by_name ?? null,
    items: r.items ?? null,
    school: sekolah,
    financial_snapshot:
      remainingAfter != null
        ? {
            total_obligation: r.invoice_amount,
            total_paid_after: r.invoice_paid_amount,
            remaining_after: remainingAfter,
            is_lunas: isLunas,
          }
        : undefined,
  };

  return (
    <div className="relative min-h-dvh overflow-x-hidden bg-ivory px-3 py-4 sm:px-5 sm:py-6 md:px-6 md:py-8 print:min-h-0 print:overflow-visible print:bg-white print:p-0">
      {/* Paksa ukuran kertas cetak halaman kuitansi ini menjadi ISO A5 Landscape (210mm x 148mm) */}
      <style>{`@media print { @page { size: A5 landscape; margin: 0; } }`}</style>

      {/* Dekorasi latar halaman layar (disembunyikan saat cetak) */}
      <div className="pointer-events-none absolute inset-0 bg-pattern-dots opacity-[0.25] print:hidden" />
      <div className="pointer-events-none absolute top-10 right-10 h-72 w-72 rounded-full bg-emerald-primary/5 blur-3xl print:hidden" />
      <div className="pointer-events-none absolute bottom-10 left-10 h-96 w-96 rounded-full bg-gold-accent/5 blur-3xl print:hidden" />

      <div className="relative z-10 mx-auto max-w-[210mm] space-y-3 animate-fade-in sm:space-y-4 md:space-y-5 print:m-0 print:max-w-none print:space-y-0">
        {/* Action Bar */}
        <div className="flex flex-col justify-between gap-2 md:flex-row md:items-center md:gap-3 print:hidden">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleBack}
            className="h-11 w-fit cursor-pointer gap-2 rounded-full px-3 text-muted-foreground hover:text-foreground md:h-9"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Kembali</span>
          </Button>

          <div className="grid grid-cols-3 gap-1.5 sm:gap-2 md:flex md:flex-wrap md:items-center">
            <Button
              size="sm"
              variant="outline"
              onClick={() => window.print()}
              className="h-11 cursor-pointer justify-center gap-1 rounded-full px-1.5 text-[11px] shadow-xs whitespace-nowrap sm:px-3 sm:text-xs md:h-9 md:gap-1.5 md:px-3.5"
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              <span>Cetak A5</span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={handleWhatsApp}
              className="h-11 cursor-pointer justify-center gap-1 rounded-full border-emerald-300 px-1.5 text-[11px] text-emerald-700 shadow-xs whitespace-nowrap hover:bg-emerald-50 sm:px-3 sm:text-xs md:h-9 md:gap-1.5 md:px-3.5"
            >
              <MessageCircle className="h-3.5 w-3.5 shrink-0" />
              <span>WhatsApp</span>
            </Button>

            <Button
              size="sm"
              variant="outline"
              onClick={handleCopyLink}
              className="h-11 cursor-pointer justify-center gap-1 rounded-full px-1.5 text-[11px] shadow-xs whitespace-nowrap sm:px-3 sm:text-xs md:h-9 md:gap-1.5 md:px-3.5"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{copied ? "Tersalin" : "Salin Link"}</span>
            </Button>
          </div>
        </div>

        {/* Banner Kuitansi Gabungan jika ini kuitansi per-bulan dari transaksi batch */}
        {!r.is_batch && r.batch_receipt_number && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2 text-xs text-emerald-900 print:hidden">
            <span>
              Pembayaran ini bagian dari transaksi gabungan{" "}
              <strong className="font-mono">{r.batch_receipt_number}</strong>.
            </span>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="h-7 rounded-full border-emerald-300 bg-white px-3 text-[11px] text-emerald-800 hover:bg-emerald-100"
            >
              <Link to="/kuitansi/$nomor" params={{ nomor: r.batch_receipt_number }}>
                Buka Kuitansi Gabungan
              </Link>
            </Button>
          </div>
        )}

        {/* Dokumen Kuitansi Resmi A5 */}
        <OfficialReceiptCard receipt={receiptData} />
      </div>
    </div>
  );
}
