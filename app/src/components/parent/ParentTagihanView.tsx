import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Calendar,
  Check,
  ChevronDown,
  ChevronRight,
  FileText,
  SlidersHorizontal,
} from "lucide-react";
import { useParentPortal, type ParentInvoice } from "@/contexts/ParentPortalContext";
import { rupiah, tanggal } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import { Progress } from "@/components/ui/progress";
import { EmptyState } from "@/components/ui/empty-state";
import { ParentInvoiceDetailSheet } from "@/components/parent/ParentInvoiceDetailSheet";
import PaymentStatusBadge from "@/components/shared/PaymentStatusBadge";
import { cn } from "@/lib/utils";

type CategoryTab = "all" | "spp" | "non_spp" | "event";
type StatusFilter = "all" | "open" | "paid";

const CATEGORY_TABS: ReadonlyArray<{ key: CategoryTab; label: string }> = [
  { key: "all", label: "Semua" },
  { key: "spp", label: "SPP" },
  { key: "non_spp", label: "Non-SPP" },
  { key: "event", label: "Event" },
];

const STATUS_FILTERS: ReadonlyArray<{ key: StatusFilter; label: string; hint: string }> = [
  { key: "all", label: "Semua Status", hint: "Seluruh tagihan pada kategori ini" },
  { key: "open", label: "Belum Lunas", hint: "Tagihan belum dibayar dan cicilan" },
  { key: "paid", label: "Lunas", hint: "Tagihan yang sudah selesai dibayar" },
];

const typeMeta: Record<ParentInvoice["type"], { label: string; badgeCls: string }> = {
  spp: { label: "SPP", badgeCls: "border-emerald-200 bg-emerald-50 text-emerald-800" },
  non_spp: { label: "Non-SPP", badgeCls: "border-blue-200 bg-blue-50 text-blue-800" },
  event: { label: "Event", badgeCls: "border-purple-200 bg-purple-50 text-purple-800" },
};

const statusPriority: Record<ParentInvoice["status"], number> = {
  partial: 0,
  unpaid: 1,
  paid: 2,
  cancelled: 3,
};

function matchesStatus(inv: ParentInvoice, statusFilter: StatusFilter): boolean {
  if (statusFilter === "open") return inv.status === "unpaid" || inv.status === "partial";
  if (statusFilter === "paid") return inv.status === "paid";
  return true;
}

function getDistinctDescription(inv: ParentInvoice): string | null {
  if (inv.type === "spp") return null;
  const desc = inv.description?.trim();
  if (!desc || desc.toLowerCase() === inv.title.trim().toLowerCase()) {
    return null;
  }
  return desc;
}

export function ParentTagihanView() {
  const navigate = useNavigate();
  const { students, filteredInvoices, selectedStudentId, isLoading, isMobileLayout } =
    useParentPortal();
  const [category, setCategory] = useState<CategoryTab>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [statusSheetOpen, setStatusSheetOpen] = useState(false);
  const [detailInvoice, setDetailInvoice] = useState<ParentInvoice | null>(null);

  const studentMap = new Map(students.map((s) => [s.id, s]));

  const categoryFiltered = filteredInvoices.filter((inv) =>
    category === "all" ? true : inv.type === category,
  );

  const visibleInvoices = categoryFiltered
    .filter((inv) => matchesStatus(inv, statusFilter))
    .sort((a, b) => {
      const pDiff = statusPriority[a.status] - statusPriority[b.status];
      if (pDiff !== 0) return pDiff;
      if (a.type === "spp" && b.type === "spp" && a.period_year && b.period_year) {
        const yd = a.period_year - b.period_year;
        if (yd !== 0) return yd;
        return (a.period_month ?? 0) - (b.period_month ?? 0);
      }
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

  const statusCounts: Record<StatusFilter, number> = {
    all: categoryFiltered.length,
    open: categoryFiltered.filter((inv) => matchesStatus(inv, "open")).length,
    paid: categoryFiltered.filter((inv) => matchesStatus(inv, "paid")).length,
  };

  const openBalance = categoryFiltered
    .filter((inv) => inv.status === "unpaid" || inv.status === "partial")
    .reduce((sum, inv) => sum + Math.max(0, inv.amount - inv.paid_amount), 0);

  const activeStatusMeta =
    STATUS_FILTERS.find((sf) => sf.key === statusFilter) ?? STATUS_FILTERS[0]!;
  const hasActiveFilter = category !== "all" || statusFilter !== "all";

  const goPayInvoice = (inv: ParentInvoice) => {
    const search: { studentId: string; sppKey?: string; invoiceId?: string } = {
      studentId: inv.student_id,
    };
    if (inv.type === "spp" && inv.period_year && inv.period_month) {
      search.sppKey = `${inv.period_year}-${inv.period_month}`;
    } else {
      search.invoiceId = inv.id;
    }
    void navigate({ to: "/bayar", search });
  };

  return (
    <div className={cn("w-full min-w-0", isMobileLayout ? "space-y-2.5" : "space-y-4")}>
      {/* Header: Judul + Trigger Bottom Sheet Status di Mobile */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="font-heading text-lg font-bold tracking-tight text-slate-900 sm:text-2xl">
            Tagihan
          </h1>
          {!isMobileLayout && (
            <p className="mt-0.5 text-sm text-slate-500">
              Rincian tagihan SPP, non-SPP, dan kegiatan santri
            </p>
          )}
        </div>

        {isMobileLayout && (
          <button
            type="button"
            data-testid="status-filter-trigger"
            onClick={() => setStatusSheetOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={statusSheetOpen}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors cursor-pointer",
              statusFilter === "all"
                ? "border-slate-200 bg-white font-medium text-slate-700 hover:bg-slate-50"
                : "border-emerald-primary/30 bg-emerald-light font-semibold text-emerald-primary",
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            <span>{activeStatusMeta.label}</span>
            <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-70" />
          </button>
        )}
      </div>

      {/* Filter Kategori 1 Baris (Segmented Control) + Status Inline di Desktop */}
      <div className={cn(!isMobileLayout && "flex flex-wrap items-center justify-between gap-3")}>
        <div
          role="tablist"
          aria-label="Filter jenis tagihan"
          className={cn(
            "grid grid-cols-4 gap-1 rounded-xl bg-slate-200/75 p-1",
            isMobileLayout ? "w-full" : "w-full sm:w-[360px]",
          )}
        >
          {CATEGORY_TABS.map((tab) => {
            const active = category === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(tab.key)}
                className={cn(
                  "min-w-0 truncate rounded-lg px-1.5 text-xs transition-all cursor-pointer",
                  isMobileLayout ? "min-h-[34px]" : "min-h-[36px]",
                  active
                    ? "bg-white font-semibold text-emerald-primary shadow-xs"
                    : "font-medium text-slate-600 hover:text-slate-900",
                )}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {!isMobileLayout && (
          <div className="flex items-center gap-1.5">
            {STATUS_FILTERS.map((sf) => {
              const active = statusFilter === sf.key;
              return (
                <button
                  key={sf.key}
                  type="button"
                  onClick={() => setStatusFilter(sf.key)}
                  className={cn(
                    "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                    active
                      ? "border-emerald-primary bg-emerald-primary text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                  )}
                >
                  {sf.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Ringkasan Compact Proporsional */}
      <div
        data-testid="tagihan-summary"
        className={cn(
          "flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white",
          isMobileLayout ? "px-3.5 py-2" : "px-4 py-2.5",
        )}
      >
        <div className="flex min-w-0 items-baseline gap-2">
          <span className="shrink-0 text-xs text-slate-500">Belum Dibayar</span>
          <span className="truncate font-sans text-sm font-bold text-slate-900 num sm:text-base">
            {rupiah(openBalance)}
          </span>
        </div>
        <span className="shrink-0 text-xs font-semibold text-slate-600">
          {visibleInvoices.length} tagihan
        </span>
      </div>

      {/* List Tagihan */}
      {isLoading ? (
        <div className={cn("grid gap-2", !isMobileLayout && "md:grid-cols-2 md:gap-3")}>
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className="h-24 animate-pulse rounded-xl border border-slate-200/60 bg-white"
            />
          ))}
        </div>
      ) : visibleInvoices.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Tidak ada tagihan pada filter ini"
          description="Pilih kategori atau status lain untuk melihat daftar tagihan."
          actionLabel={hasActiveFilter ? "Reset Filter" : undefined}
          onAction={
            hasActiveFilter
              ? () => {
                  setCategory("all");
                  setStatusFilter("all");
                }
              : undefined
          }
        />
      ) : (
        <div className={cn("grid gap-2", !isMobileLayout && "md:grid-cols-2 md:gap-3")}>
          {visibleInvoices.map((inv) => {
            const st = studentMap.get(inv.student_id);
            const meta = typeMeta[inv.type] ?? typeMeta.non_spp;
            const remaining = Math.max(0, inv.amount - inv.paid_amount);
            const isPaid = inv.status === "paid";
            const isCancelled = inv.status === "cancelled";
            const pct =
              inv.amount > 0 ? Math.min(100, Math.round((inv.paid_amount / inv.amount) * 100)) : 0;
            const distinctDesc = getDistinctDescription(inv);

            return (
              <div
                key={inv.id}
                data-testid="tagihan-item"
                className="min-w-0 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2.5 sm:p-4"
              >
                <button
                  type="button"
                  onClick={() => setDetailInvoice(inv)}
                  className="w-full text-left cursor-pointer"
                >
                  {/* Baris 1: Kategori + Nama Santri + Status */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-1.5">
                      <Badge
                        variant="outline"
                        className={cn(
                          "shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                          meta.badgeCls,
                        )}
                      >
                        {meta.label}
                      </Badge>
                      {students.length > 1 && selectedStudentId === "all" && st && (
                        <span className="truncate text-[11px] font-medium text-slate-500">
                          {st.full_name}
                        </span>
                      )}
                    </div>

                    <PaymentStatusBadge
                      status={inv.status}
                      label={
                        isPaid
                          ? "Lunas"
                          : inv.status === "partial"
                            ? "Cicilan"
                            : isCancelled
                              ? "Batal"
                              : "Belum"
                      }
                      className="shrink-0"
                    />
                  </div>

                  {/* Baris 2: Judul + Info Unik */}
                  <h3 className="mt-1.5 font-heading text-sm font-semibold leading-snug text-slate-900 line-clamp-1 sm:line-clamp-2">
                    {inv.title}
                  </h3>

                  {(distinctDesc || inv.due_date) && (
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500">
                      {distinctDesc && <span className="line-clamp-1">{distinctDesc}</span>}
                      {inv.due_date && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3 shrink-0" />
                          Tempo {tanggal(inv.due_date)}
                        </span>
                      )}
                    </div>
                  )}

                  {inv.status === "partial" && (
                    <div className="mt-1.5 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500">
                          Terbayar{" "}
                          <strong className="font-sans font-semibold text-slate-700 num">
                            {rupiah(inv.paid_amount)}
                          </strong>
                        </span>
                        <span className="font-semibold text-gold-dark num">{pct}%</span>
                      </div>
                      <Progress value={pct} className="h-1" />
                    </div>
                  )}
                </button>

                {/* Baris 3: Nominal & Tombol Aksi */}
                <div className="mt-2 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setDetailInvoice(inv)}
                    className="min-w-0 text-left cursor-pointer"
                  >
                    <span
                      className={cn(
                        "font-sans text-[15px] font-bold num",
                        isPaid ? "text-emerald-primary" : "text-slate-900",
                      )}
                    >
                      {rupiah(isPaid ? inv.amount : remaining)}
                    </span>
                    {inv.status === "partial" && (
                      <span className="ml-1.5 text-[11px] text-slate-500 num">
                        dari {rupiah(inv.amount)}
                      </span>
                    )}
                  </button>

                  {!isPaid && !isCancelled ? (
                    <Button
                      size="sm"
                      onClick={() => goPayInvoice(inv)}
                      className="h-8 shrink-0 rounded-lg px-3.5 text-xs font-semibold"
                    >
                      Bayar
                    </Button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDetailInvoice(inv)}
                      className="inline-flex h-7 shrink-0 items-center gap-0.5 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <span>Rincian</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bottom Sheet Status Filter (Mobile Drawer / Desktop Modal) */}
      <MobileSheet
        isOpen={statusSheetOpen}
        onClose={() => setStatusSheetOpen(false)}
        isMobile={isMobileLayout}
        size="sm"
        title="Filter Status Tagihan"
        description="Pilih status tagihan yang ingin ditampilkan"
      >
        <div className="space-y-2 pb-1">
          {STATUS_FILTERS.map((sf) => {
            const active = statusFilter === sf.key;
            const count = statusCounts[sf.key];
            return (
              <button
                key={sf.key}
                type="button"
                onClick={() => {
                  setStatusFilter(sf.key);
                  setStatusSheetOpen(false);
                }}
                className={cn(
                  "flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer",
                  active
                    ? "border-emerald-primary bg-emerald-light/70 text-emerald-primary"
                    : "border-slate-200 bg-white text-slate-800 hover:bg-slate-50",
                )}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold">{sf.label}</span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[11px] font-semibold num",
                        active ? "bg-emerald-primary text-white" : "bg-slate-100 text-slate-600",
                      )}
                    >
                      {count}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">{sf.hint}</p>
                </div>

                {active && <Check className="h-4 w-4 shrink-0 text-emerald-primary" />}
              </button>
            );
          })}
        </div>
      </MobileSheet>

      {/* Detail Invoice Bottom Sheet */}
      <ParentInvoiceDetailSheet
        invoice={detailInvoice}
        student={detailInvoice ? (studentMap.get(detailInvoice.student_id) ?? null) : null}
        isOpen={detailInvoice !== null}
        onClose={() => setDetailInvoice(null)}
        isMobile={isMobileLayout}
      />
    </div>
  );
}
