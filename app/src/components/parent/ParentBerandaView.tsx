import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  CheckCircle2,
  ChevronRight,
  Clock,
  CreditCard,
  FileText,
  GraduationCap,
  History,
  QrCode,
  Receipt,
  RefreshCw,
} from "lucide-react";
import { useParentPortal, type ParentInvoice } from "@/contexts/ParentPortalContext";
import { BULAN, rupiah, tanggal } from "@/lib/format";
import { paymentChannelShortLabel } from "@/lib/payment-channel";
import { currentSemester } from "@/lib/semester";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ParentInvoiceDetailSheet } from "@/components/parent/ParentInvoiceDetailSheet";
import PaymentStatusBadge from "@/components/shared/PaymentStatusBadge";
import { cn } from "@/lib/utils";

const GANJIL = [7, 8, 9, 10, 11, 12];
const GENAP = [1, 2, 3, 4, 5, 6];

const typeLabel: Record<ParentInvoice["type"], string> = {
  spp: "SPP",
  non_spp: "Non-SPP",
  event: "Event",
};

function sortPriorityInvoices(a: ParentInvoice, b: ParentInvoice): number {
  // Cicilan atau tagihan jatuh tempo lebih dulu, lalu urutkan periode SPP kronologis
  if (a.status !== b.status) {
    return a.status === "partial" ? -1 : 1;
  }
  if (a.due_date && b.due_date && a.due_date !== b.due_date) {
    return a.due_date.localeCompare(b.due_date);
  }
  if (a.type === "spp" && b.type === "spp" && a.period_year && b.period_year) {
    const yd = a.period_year - b.period_year;
    if (yd !== 0) return yd;
    return (a.period_month ?? 0) - (b.period_month ?? 0);
  }
  return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
}

export function ParentBerandaView() {
  const navigate = useNavigate();
  const {
    students,
    filteredStudents,
    filteredInvoices,
    filteredRecentPayments,
    selectedStudentId,
    setSelectedStudentId,
    activeStudent,
    pendingPaymentsCount,
    isMobileLayout,
    isLoading,
    isFetching,
    refetch,
  } = useParentPortal();

  const semester = currentSemester();
  const [sppSemester, setSppSemester] = useState<"ganjil" | "genap">(semester.type);
  const [sppStudentId, setSppStudentId] = useState<string>("");
  const [detailInvoice, setDetailInvoice] = useState<ParentInvoice | null>(null);

  useEffect(() => {
    if (filteredStudents.length === 0) return;
    if (!sppStudentId || !filteredStudents.some((s) => s.id === sppStudentId)) {
      setSppStudentId(filteredStudents[0]!.id);
    }
  }, [filteredStudents, sppStudentId]);

  const activeSppStudent =
    filteredStudents.find((s) => s.id === sppStudentId) ?? filteredStudents[0] ?? null;

  const recentPayments = filteredRecentPayments.slice(0, 3);

  const openInvoices = filteredInvoices
    .filter((inv) => inv.status === "unpaid" || inv.status === "partial")
    .sort(sortPriorityInvoices);

  const totalUnpaid = openInvoices.reduce(
    (sum, inv) => sum + Math.max(0, inv.amount - inv.paid_amount),
    0,
  );
  const unpaidSpp = openInvoices
    .filter((inv) => inv.type === "spp")
    .reduce((sum, inv) => sum + Math.max(0, inv.amount - inv.paid_amount), 0);
  const unpaidOther = Math.max(0, totalUnpaid - unpaidSpp);

  const studentNameMap = new Map(students.map((s) => [s.id, s]));
  const nowYear = new Date().getFullYear();

  const goPay = (studentId: string, inv?: ParentInvoice) => {
    const search: { studentId: string; sppKey?: string; invoiceId?: string } = { studentId };
    if (inv) {
      if (inv.type === "spp" && inv.period_year && inv.period_month) {
        search.sppKey = `${inv.period_year}-${inv.period_month}`;
      } else {
        search.invoiceId = inv.id;
      }
    }
    void navigate({ to: "/bayar", search });
  };

  const monthsToShow = sppSemester === "ganjil" ? GANJIL : GENAP;

  return (
    <div className="w-full min-w-0 space-y-5">
      {/* Compact Header Bar */}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            Beranda
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">Semester {semester.label}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => void refetch()}
          disabled={isFetching}
          aria-label="Muat ulang data beranda"
          className="h-11 w-11 shrink-0 rounded-xl border-slate-200/80 bg-white"
        >
          <RefreshCw className={cn("h-4 w-4 text-slate-600", isFetching && "animate-spin")} />
        </Button>
      </div>

      {/* Desktop Grid 2 kolom / Mobile 1 kolom */}
      <div
        className={cn("grid gap-5", !isMobileLayout && "lg:grid-cols-[1.05fr_1fr] lg:items-start")}
      >
        {/* Hero Card Tagihan Aktif */}
        <section className="min-w-0 rounded-2xl bg-emerald-primary p-5 text-white shadow-sm">
          <div className="flex items-center justify-between gap-2 text-xs text-emerald-100/90">
            <span className="font-medium">Total Tagihan Aktif</span>
            <span className="truncate font-medium text-white/95">
              {activeStudent
                ? activeStudent.full_name
                : students.length > 1
                  ? `${students.length} Santri`
                  : students[0]?.full_name || ""}
            </span>
          </div>

          <div className="mt-2">
            {isLoading ? (
              <div className="space-y-2 py-0.5">
                <div className="h-9 w-44 animate-pulse rounded-lg bg-white/15" />
                <div className="h-3.5 w-52 animate-pulse rounded bg-white/15" />
              </div>
            ) : (
              <>
                <p className="font-sans text-[28px] font-bold leading-tight tracking-tight num sm:text-3xl">
                  {rupiah(totalUnpaid)}
                </p>
                <p className="mt-1.5 text-xs text-emerald-100/90">
                  {totalUnpaid === 0
                    ? "Semua tagihan aktif sudah lunas"
                    : `SPP ${rupiah(unpaidSpp)} · Non-SPP & Event ${rupiah(unpaidOther)}`}
                </p>
              </>
            )}
          </div>

          {!isLoading && pendingPaymentsCount > 0 && (
            <Link
              to="/pembayaran"
              className="mt-4 flex min-h-[44px] items-center justify-between gap-2 rounded-xl bg-white/12 px-3.5 py-2.5 text-xs text-white transition-colors hover:bg-white/20"
            >
              <span className="flex items-center gap-2 font-medium">
                <Clock className="h-4 w-4 shrink-0 text-gold-light" />
                <span>{pendingPaymentsCount} pembayaran menunggu konfirmasi</span>
              </span>
              <ChevronRight className="h-4 w-4 shrink-0 opacity-80" />
            </Link>
          )}

          {/* Primary Action: pada mobile cukup 1 aksi utama karena bottom nav sudah menyediakan Tagihan & History */}
          {isMobileLayout ? (
            !isLoading &&
            students.length > 0 && (
              <div className="mt-4 border-t border-white/15 pt-4">
                <Link
                  to="/bayar"
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-emerald-dark shadow-xs transition-transform active:scale-[0.98]"
                >
                  <CreditCard className="h-4 w-4 shrink-0 text-emerald-primary" />
                  <span>{totalUnpaid > 0 ? "Bayar Tagihan" : "Bayar SPP Bulan Depan"}</span>
                </Link>
              </div>
            )
          ) : (
            <div className="mt-5 grid grid-cols-3 gap-2.5 border-t border-white/15 pt-4">
              <Link
                to="/bayar"
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white py-2.5 text-xs font-semibold text-emerald-dark shadow-xs transition-transform active:scale-95"
              >
                <QrCode className="h-4 w-4 shrink-0 text-emerald-primary" />
                <span>Bayar</span>
              </Link>
              <Link
                to="/tagihan"
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white/12 py-2.5 text-xs font-medium text-white transition-colors hover:bg-white/20 active:scale-95"
              >
                <FileText className="h-4 w-4 shrink-0" />
                <span>Tagihan</span>
              </Link>
              <Link
                to="/pembayaran"
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white/12 py-2.5 text-xs font-medium text-white transition-colors hover:bg-white/20 active:scale-95"
              >
                <History className="h-4 w-4 shrink-0" />
                <span>History</span>
              </Link>
            </div>
          )}
        </section>

        {/* Loading Skeleton saat data pertama kali diambil */}
        {isLoading && (
          <section className="space-y-2.5">
            <div className="h-4 w-32 animate-pulse rounded bg-slate-200" />
            <div className="h-24 animate-pulse rounded-2xl border border-slate-200/70 bg-white" />
            <div className="h-24 animate-pulse rounded-2xl border border-slate-200/70 bg-white" />
          </section>
        )}

        {/* Empty State jika belum ada santri */}
        {!isLoading && students.length === 0 && (
          <EmptyState
            icon={GraduationCap}
            title="Belum ada santri terhubung"
            description="Akun Anda belum dikaitkan dengan data santri. Hubungi bagian Tata Usaha."
          />
        )}

        {/* Tagihan Perlu Segera Dibayar (Top 3) */}
        {!isLoading && students.length > 0 && (
          <section className="min-w-0 space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h2 className="font-heading text-sm font-bold text-slate-900">
                Perlu Dibayar
                {openInvoices.length > 0 ? ` (${openInvoices.length})` : ""}
              </h2>
              <Link
                to="/tagihan"
                className="inline-flex min-h-[40px] items-center gap-0.5 px-1 text-xs font-semibold text-emerald-primary hover:underline"
              >
                <span>Semua</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {openInvoices.length === 0 ? (
              <div className="flex items-center gap-3 rounded-2xl border border-emerald-200/80 bg-white p-4">
                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-primary" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900">Semua Tagihan Lunas</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Anda tetap dapat membayar SPP bulan berikutnya melalui menu Bayar.
                  </p>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
                {openInvoices.slice(0, 3).map((inv) => {
                  const st = studentNameMap.get(inv.student_id);
                  const remaining = Math.max(0, inv.amount - inv.paid_amount);
                  return (
                    <div
                      key={inv.id}
                      className="flex items-center justify-between gap-3 p-4 transition-colors hover:bg-slate-50/70"
                    >
                      <button
                        type="button"
                        onClick={() => setDetailInvoice(inv)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <p className="text-[11px] font-medium text-slate-500 truncate">
                          {typeLabel[inv.type]}
                          {students.length > 1 && selectedStudentId === "all" && st
                            ? ` · ${st.full_name}`
                            : ""}
                        </p>
                        <p className="mt-0.5 truncate text-sm font-semibold text-slate-900">
                          {inv.title}
                        </p>
                        <p className="mt-1 font-sans text-sm font-bold text-slate-900 num">
                          {rupiah(remaining)}
                          {inv.status === "partial" && (
                            <span className="ml-1.5 text-[11px] font-semibold text-gold-dark">
                              (Cicilan)
                            </span>
                          )}
                        </p>
                      </button>
                      <Button
                        size="sm"
                        onClick={() => goPay(inv.student_id, inv)}
                        className="h-11 min-w-[72px] shrink-0 rounded-xl px-4 text-xs font-semibold"
                      >
                        Bayar
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Ringkasan per Santri (jika > 1 anak & mode Semua Anak) — nama lengkap tidak terpotong */}
      {!isLoading && students.length > 1 && selectedStudentId === "all" && (
        <section className="min-w-0 space-y-2.5">
          <h2 className="px-0.5 font-heading text-sm font-bold text-slate-900">
            Tagihan per Santri
          </h2>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
            {students.map((st) => {
              const stOpen = filteredInvoices.filter(
                (i) => i.student_id === st.id && (i.status === "unpaid" || i.status === "partial"),
              );
              const stDue = stOpen.reduce(
                (sum, i) => sum + Math.max(0, i.amount - i.paid_amount),
                0,
              );
              return (
                <div key={st.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-heading text-sm font-bold text-slate-900 leading-snug">
                        {st.full_name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        NIS <span className="font-mono">{st.nis}</span>
                        {st.class_name ? ` · Kelas ${st.class_name}` : ""}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 font-sans text-sm font-bold num",
                        stDue > 0 ? "text-slate-900" : "text-emerald-primary",
                      )}
                    >
                      {stDue > 0 ? rupiah(stDue) : "Lunas"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setSelectedStudentId(st.id)}
                      className="h-10 flex-1 rounded-xl border-slate-200 text-xs font-semibold text-slate-700"
                    >
                      Fokus Santri
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => goPay(st.id)}
                      className="h-10 flex-1 rounded-xl text-xs font-semibold"
                    >
                      Bayar
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Peta Status SPP Ringkas (1 anak + 1 semester = 6 kotak per tampilan, 1-tap toggle) */}
      {!isLoading && activeSppStudent && (
        <section className="min-w-0 space-y-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-heading text-sm font-bold text-slate-900">
                Status SPP {nowYear}
              </h2>
              <p className="text-[11px] text-slate-500">Ketuk bulan untuk langsung bayar</p>
            </div>

            {/* Semester Toggle */}
            <div className="inline-flex shrink-0 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setSppSemester("ganjil")}
                className={cn(
                  "min-h-[40px] min-w-[60px] rounded-lg px-2.5 text-[11px] font-semibold transition-all cursor-pointer",
                  sppSemester === "ganjil"
                    ? "bg-white text-emerald-primary shadow-xs"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                Jul–Des
              </button>
              <button
                type="button"
                onClick={() => setSppSemester("genap")}
                className={cn(
                  "min-h-[40px] min-w-[60px] rounded-lg px-2.5 text-[11px] font-semibold transition-all cursor-pointer",
                  sppSemester === "genap"
                    ? "bg-white text-emerald-primary shadow-xs"
                    : "text-slate-600 hover:text-slate-900",
                )}
              >
                Jan–Jun
              </button>
            </div>
          </div>

          {/* Child Switcher Pills jika lebih dari 1 anak */}
          {filteredStudents.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {filteredStudents.map((st) => {
                const active = activeSppStudent.id === st.id;
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSppStudentId(st.id)}
                    className={cn(
                      "min-h-[40px] rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                      active
                        ? "border-emerald-primary bg-emerald-light/70 text-emerald-dark"
                        : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100",
                    )}
                  >
                    {st.full_name}
                  </button>
                );
              })}
            </div>
          )}

          {/* 6-Month Compact Grid */}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {monthsToShow.map((m) => {
              const sppInvoices = filteredInvoices.filter(
                (i) =>
                  i.student_id === activeSppStudent.id &&
                  (!i.type || i.type === "spp") &&
                  (i.period_year === null || i.period_year === nowYear),
              );
              const inv = sppInvoices.find((i) => i.period_month === m);
              const isPaid = inv?.status === "paid";
              const isPartial = inv?.status === "partial";
              const isUnpaid = inv && !isPaid && !isPartial;

              return (
                <button
                  key={m}
                  type="button"
                  disabled={Boolean(isPaid)}
                  onClick={() => {
                    if (!isPaid) {
                      void navigate({
                        to: "/bayar",
                        search: { studentId: activeSppStudent.id, sppKey: `${nowYear}-${m}` },
                      });
                    }
                  }}
                  className={cn(
                    "flex min-h-[56px] min-w-0 flex-col items-center justify-center rounded-xl border px-2 py-2 text-center transition-colors",
                    isPaid
                      ? "border-emerald-primary/30 bg-emerald-light/60 text-emerald-primary cursor-default"
                      : isPartial
                        ? "border-gold-accent/40 bg-gold-bg text-gold-dark cursor-pointer active:scale-[0.98]"
                        : isUnpaid
                          ? "border-rose-danger/30 bg-rose-light text-rose-dark cursor-pointer active:scale-[0.98]"
                          : "border-slate-200/80 bg-slate-50/70 text-slate-500 hover:bg-white cursor-pointer active:scale-[0.98]",
                  )}
                >
                  <span className="text-xs font-bold">{BULAN[m - 1]?.slice(0, 3)}</span>
                  <span className="mt-0.5 text-[11px] font-medium">
                    {isPaid ? "Lunas" : isPartial ? "Cicil" : isUnpaid ? "Belum" : "Siap"}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* History Terbaru */}
      {!isLoading && students.length > 0 && (
        <section className="min-w-0 space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h2 className="font-heading text-sm font-bold text-slate-900">History Terbaru</h2>
            <Link
              to="/pembayaran"
              className="inline-flex min-h-[40px] items-center gap-0.5 px-1 text-xs font-semibold text-emerald-primary hover:underline"
            >
              <span>Semua</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {recentPayments.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-5 text-center text-xs text-slate-500">
              Belum ada transaksi pembayaran tercatat.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
              {recentPayments.map((p) => {
                const receipt = p.batch_receipt_number ?? p.receipt_number;
                const isConfirmed = p.status === "confirmed";
                const canOpenReceipt = isConfirmed && Boolean(receipt);

                const rowContent = (
                  <div className="flex items-center justify-between gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {p.invoice_title || "Pembayaran Tagihan"}
                      </p>
                      <p className="mt-0.5 truncate text-xs text-slate-500">
                        {students.length > 1 && p.student_name ? `${p.student_name} · ` : ""}
                        {paymentChannelShortLabel(p.method)} · {tanggal(p.created_at)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right">
                        <p className="font-sans text-sm font-bold text-slate-900 num">
                          {rupiah((p.amount ?? 0) + (p.infaq_amount ?? 0))}
                        </p>
                        <div className="mt-1 flex justify-end">
                          <PaymentStatusBadge
                            status={
                              p.status === "confirmed"
                                ? "paid"
                                : p.status === "rejected"
                                  ? "failed"
                                  : p.status === "voided"
                                    ? "cancelled"
                                    : "pending"
                            }
                          />
                        </div>
                      </div>
                      {canOpenReceipt && (
                        <Receipt className="h-4 w-4 shrink-0 text-emerald-primary" />
                      )}
                    </div>
                  </div>
                );

                return canOpenReceipt ? (
                  <Link
                    key={p.id}
                    to="/kuitansi/$nomor"
                    params={{ nomor: receipt! }}
                    className="block transition-colors hover:bg-slate-50 active:bg-slate-100"
                  >
                    {rowContent}
                  </Link>
                ) : (
                  <div key={p.id}>{rowContent}</div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Detail Invoice Sheet */}
      <ParentInvoiceDetailSheet
        invoice={detailInvoice}
        student={detailInvoice ? (studentNameMap.get(detailInvoice.student_id) ?? null) : null}
        isOpen={detailInvoice !== null}
        onClose={() => setDetailInvoice(null)}
        isMobile={isMobileLayout}
      />
    </div>
  );
}
