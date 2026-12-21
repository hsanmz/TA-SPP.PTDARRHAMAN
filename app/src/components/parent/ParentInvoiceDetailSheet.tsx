import { Link, useNavigate } from "@tanstack/react-router";
import { Calendar, CheckCircle2, CreditCard, GraduationCap, Info } from "lucide-react";
import type { ParentInvoice, ParentStudent } from "@/contexts/ParentPortalContext";
import { BULAN, rupiah, tanggal } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import { Progress } from "@/components/ui/progress";
import PaymentStatusBadge from "@/components/shared/PaymentStatusBadge";
import { cn } from "@/lib/utils";

const TYPE_META: Record<ParentInvoice["type"], { label: string; badgeCls: string }> = {
  spp: { label: "SPP", badgeCls: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  non_spp: { label: "Non-SPP", badgeCls: "border-blue-200 bg-blue-50 text-blue-800" },
  event: { label: "Event", badgeCls: "border-purple-200 bg-purple-50 text-purple-800" },
};

interface ParentInvoiceDetailSheetProps {
  invoice: ParentInvoice | null;
  student?: ParentStudent | null;
  isOpen: boolean;
  onClose: () => void;
  isMobile?: boolean;
}

export function ParentInvoiceDetailSheet({
  invoice,
  student,
  isOpen,
  onClose,
  isMobile = true,
}: ParentInvoiceDetailSheetProps) {
  const navigate = useNavigate();

  if (!invoice) return null;

  const meta = TYPE_META[invoice.type] ?? TYPE_META.non_spp;
  const remaining = Math.max(0, invoice.amount - invoice.paid_amount);
  const isPaid = invoice.status === "paid";
  const isCancelled = invoice.status === "cancelled";
  const isPartial = invoice.status === "partial";
  const pct =
    invoice.amount > 0
      ? Math.min(100, Math.round((invoice.paid_amount / invoice.amount) * 100))
      : 0;

  const periodLabel =
    invoice.type === "spp" && invoice.period_month
      ? `${BULAN[invoice.period_month - 1]} ${invoice.period_year ?? ""}`
      : null;

  const goPay = () => {
    onClose();
    const search: { studentId: string; sppKey?: string; invoiceId?: string } = {
      studentId: invoice.student_id,
    };
    if (invoice.type === "spp" && invoice.period_year && invoice.period_month) {
      search.sppKey = `${invoice.period_year}-${invoice.period_month}`;
    } else {
      search.invoiceId = invoice.id;
    }
    void navigate({ to: "/bayar", search });
  };

  return (
    <MobileSheet
      isOpen={isOpen}
      onClose={onClose}
      isMobile={isMobile}
      title="Rincian Tagihan"
      footer={
        <div className="flex w-full items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            className="h-11 flex-1 rounded-xl font-semibold"
          >
            Tutup
          </Button>
          {!isPaid && !isCancelled ? (
            <Button
              type="button"
              onClick={goPay}
              className="h-11 flex-[1.5] rounded-xl bg-emerald-primary hover:bg-emerald-dark font-semibold text-white gap-1.5"
            >
              <CreditCard className="h-4 w-4" />
              <span>Bayar {rupiah(remaining)}</span>
            </Button>
          ) : isPaid ? (
            <Button
              asChild
              type="button"
              variant="outline"
              onClick={onClose}
              className="h-11 flex-[1.5] rounded-xl border-emerald-200 bg-emerald-50 font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <Link to="/pembayaran">Lihat History &amp; Kuitansi</Link>
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-4">
        {/* Header Ringkas */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Badge
              variant="outline"
              className={cn("rounded-md px-2 py-0.5 text-[11px] font-semibold", meta.badgeCls)}
            >
              {meta.label}
            </Badge>
            <PaymentStatusBadge
              status={invoice.status}
              label={
                isPaid
                  ? "Lunas"
                  : isPartial
                    ? "Cicilan"
                    : isCancelled
                      ? "Dibatalkan"
                      : "Belum Bayar"
              }
            />
          </div>
          <h3 className="font-heading text-lg font-bold leading-snug text-slate-900">
            {invoice.title}
          </h3>
          {invoice.description && (
            <p className="text-xs leading-relaxed text-slate-600">{invoice.description}</p>
          )}
        </div>

        {/* Nominal Utama */}
        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              {isPaid ? "Total Tagihan" : "Sisa Harus Dibayar"}
            </span>
            <span
              className={cn(
                "font-sans text-xl font-bold num",
                isPaid ? "text-emerald-primary" : "text-slate-900",
              )}
            >
              {rupiah(isPaid ? invoice.amount : remaining)}
            </span>
          </div>

          {isPartial && (
            <div className="space-y-1.5 border-t border-slate-200/70 pt-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500">
                  Terbayar{" "}
                  <strong className="font-semibold text-slate-800 num">
                    {rupiah(invoice.paid_amount)}
                  </strong>{" "}
                  dari <span className="num">{rupiah(invoice.amount)}</span>
                </span>
                <span className="font-semibold text-gold-dark num">{pct}%</span>
              </div>
              <Progress value={pct} className="h-2" />
            </div>
          )}

          {isPaid && (
            <div className="flex items-center gap-1.5 border-t border-slate-200/70 pt-2 text-xs font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Tagihan ini telah dilunasi sepenuhnya.</span>
            </div>
          )}
        </div>

        {/* Metadata Detail */}
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white px-4">
          {student && (
            <div className="flex items-center justify-between gap-3 py-3 text-xs">
              <span className="flex items-center gap-1.5 text-slate-500">
                <GraduationCap className="h-3.5 w-3.5 shrink-0" />
                Santri
              </span>
              <span className="text-right font-semibold text-slate-900">
                {student.full_name}
                {student.class_name ? ` · ${student.class_name}` : ""}
              </span>
            </div>
          )}

          {periodLabel && (
            <div className="flex items-center justify-between gap-3 py-3 text-xs">
              <span className="flex items-center gap-1.5 text-slate-500">
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                Periode
              </span>
              <span className="font-semibold text-slate-900">{periodLabel}</span>
            </div>
          )}

          {invoice.due_date && (
            <div className="flex items-center justify-between gap-3 py-3 text-xs">
              <span className="flex items-center gap-1.5 text-slate-500">
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                Jatuh Tempo
              </span>
              <span className="font-semibold text-slate-900">{tanggal(invoice.due_date)}</span>
            </div>
          )}

          {!isPaid && !isCancelled && (
            <div className="flex items-center justify-between gap-3 py-3 text-xs">
              <span className="flex items-center gap-1.5 text-slate-500">
                <Info className="h-3.5 w-3.5 shrink-0" />
                Ketentuan Bayar
              </span>
              <span className="text-right font-semibold text-slate-800">
                {invoice.allow_installment
                  ? invoice.min_installment
                    ? `Boleh dicicil (min. ${rupiah(invoice.min_installment)})`
                    : "Boleh dicicil"
                  : "Bayar lunas sekaligus"}
              </span>
            </div>
          )}
        </div>
      </div>
    </MobileSheet>
  );
}
