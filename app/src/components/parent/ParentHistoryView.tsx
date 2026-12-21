import { useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ExternalLink, Receipt, RefreshCw, Search, SlidersHorizontal, X } from "lucide-react";
import { useParentPortal } from "@/contexts/ParentPortalContext";
import { listPayments, syncParentGatewayPayment } from "@/lib/api/payments";
import { useAuth } from "@/lib/useAuth";
import { rupiah, tanggal } from "@/lib/format";
import {
  paymentChannelBadgeClass,
  paymentChannelShortLabel,
  type PaymentChannel,
} from "@/lib/payment-channel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MobileSheet } from "@/components/ui/mobile-sheet";
import { EmptyState } from "@/components/ui/empty-state";
import PaymentStatusBadge from "@/components/shared/PaymentStatusBadge";
import PaginationControls from "@/components/shared/PaginationControls";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 15;

type PayStatus = "all" | "confirmed" | "pending" | "rejected" | "voided";
type ChannelFilter = "all" | PaymentChannel;

const STATUS_TABS: ReadonlyArray<{ key: PayStatus; label: string }> = [
  { key: "all", label: "Semua" },
  { key: "confirmed", label: "Lunas" },
  { key: "pending", label: "Menunggu" },
  { key: "rejected", label: "Ditolak" },
  { key: "voided", label: "Batal" },
];

const CHANNEL_TABS: ReadonlyArray<{ key: ChannelFilter; label: string }> = [
  { key: "all", label: "Semua" },
  { key: "payment_gateway", label: "Payment Gateway" },
  { key: "transfer", label: "Transfer" },
  { key: "cash", label: "Tunai" },
];

type ParentPaymentRow = {
  id: string;
  student_id: string | null;
  amount: number;
  infaq_amount: number;
  status: "pending" | "confirmed" | "rejected" | "voided";
  method: string;
  created_at: Date;
  note: string | null;
  reject_reason: string | null;
  void_reason: string | null;
  receipt_number: string | null;
  batch_receipt_number: string | null;
  student_name: string | null;
  student_nis: string | null;
  invoice_title: string | null;
  invoice_type: string | null;
};

export function ParentHistoryView({
  gatewayStatus,
  gatewayRef,
}: {
  gatewayStatus?: string;
  gatewayRef?: string;
}) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { user } = useAuth();
  const { students, selectedStudentId, isMobileLayout, refetch: refetchPortal } = useParentPortal();
  const [status, setStatus] = useState<PayStatus>("all");
  const [channel, setChannel] = useState<ChannelFilter>("all");
  const [draftStatus, setDraftStatus] = useState<PayStatus>("all");
  const [draftChannel, setDraftChannel] = useState<ChannelFilter>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [syncedRef, setSyncedRef] = useState<string>("");

  const { data, isPending, isFetching, refetch } = useQuery({
    queryKey: ["payments", "parent", selectedStudentId, status, channel, page, search, user?.id],
    enabled: Boolean(user?.id),
    queryFn: () =>
      listPayments({
        data: {
          admin: false,
          studentId: selectedStudentId,
          status: status === "all" ? undefined : status,
          channel,
          page,
          pageSize: PAGE_SIZE,
          search: search || undefined,
        },
      }),
  });

  const rows = (data?.rows ?? []) as ParentPaymentRow[];
  const totalItems = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
  const summary = data?.summary;
  const activeFilterCount = (status !== "all" ? 1 : 0) + (channel !== "all" ? 1 : 0);
  const hasAnyFilter = activeFilterCount > 0 || search.trim().length > 0;

  const syncMutation = useMutation({
    mutationFn: (externalId: string) => syncParentGatewayPayment({ data: { externalId } }),
    onSuccess: async (res) => {
      if (res.status === "PAID") {
        await Promise.all([
          refetch(),
          refetchPortal(),
          qc.invalidateQueries({ queryKey: ["parent-recent-payments"] }),
        ]);
        toast.success("Pembayaran berhasil dikonfirmasi!", {
          action: res.receiptNumber
            ? {
                label: "Lihat Kuitansi",
                onClick: () =>
                  void navigate({
                    to: "/kuitansi/$nomor",
                    params: { nomor: res.receiptNumber! },
                  }),
              }
            : undefined,
        });
      } else if (res.status === "EXPIRED") {
        await Promise.all([refetch(), refetchPortal()]);
        toast.error("Tagihan pembayaran telah kedaluwarsa.");
      } else if (res.invoiceUrl) {
        window.location.href = res.invoiceUrl;
      } else {
        toast.info("Pembayaran masih menunggu penyelesaian.");
      }
    },
    onError: (err: Error) => toast.error(err.message),
  });

  useEffect(() => {
    if (gatewayStatus === "success" && gatewayRef && syncedRef !== gatewayRef) {
      setSyncedRef(gatewayRef);
      syncMutation.mutate(gatewayRef);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gatewayStatus, gatewayRef, syncedRef]);

  const openFilterModal = () => {
    setDraftStatus(status);
    setDraftChannel(channel);
    setFilterOpen(true);
  };

  const applyFilter = () => {
    setStatus(draftStatus);
    setChannel(draftChannel);
    setPage(1);
    setFilterOpen(false);
  };

  const resetFilter = () => {
    setDraftStatus("all");
    setDraftChannel("all");
    setStatus("all");
    setChannel("all");
    setSearch("");
    setPage(1);
    setFilterOpen(false);
  };

  return (
    <div className="w-full min-w-0 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-heading text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            History Pembayaran
          </h1>
          <p className="mt-0.5 text-xs text-slate-500">
            {isMobileLayout
              ? "Riwayat transaksi & kuitansi resmi"
              : "Transaksi pembayaran online & pembayaran yang dicatat admin"}
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="icon"
          onClick={() => void refetch()}
          disabled={isFetching}
          aria-label="Muat ulang riwayat"
          className="h-11 w-11 shrink-0 rounded-xl border-slate-200/80 bg-white"
        >
          <RefreshCw className={cn("h-4 w-4 text-slate-600", isFetching && "animate-spin")} />
        </Button>
      </div>

      {/* Ringkasan Compact */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5">
        <div className="min-w-0">
          <p className="text-[11px] font-medium text-slate-500">Total Terbayar</p>
          <p className="mt-0.5 font-sans text-lg font-bold text-emerald-primary num">
            {rupiah(summary?.confirmedTotal ?? 0)}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] font-medium text-slate-500">Transaksi</p>
          <p className="mt-0.5 font-heading text-sm font-bold text-slate-900">
            {summary?.confirmedCount ?? 0} sah
            {(summary?.pendingCount ?? 0) > 0 ? ` · ${summary?.pendingCount} pending` : ""}
          </p>
        </div>
      </div>

      {/* Search + Tombol Filter (44px touch targets) */}
      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Cari kuitansi atau nama..."
              className="h-11 rounded-xl bg-white pl-10 text-xs sm:text-sm"
            />
          </div>

          <Button
            type="button"
            variant="outline"
            onClick={openFilterModal}
            className={cn(
              "relative h-11 min-w-[84px] shrink-0 rounded-xl bg-white px-3.5 text-xs font-semibold gap-1.5",
              activeFilterCount > 0 && "border-emerald-primary text-emerald-primary bg-emerald-50",
            )}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-primary px-1 text-[10px] font-bold text-white">
                {activeFilterCount}
              </span>
            )}
          </Button>
        </div>

        {/* Active Filter Chips */}
        {activeFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {status !== "all" && (
              <button
                type="button"
                onClick={() => {
                  setStatus("all");
                  setPage(1);
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 cursor-pointer"
              >
                <span>Status: {STATUS_TABS.find((t) => t.key === status)?.label}</span>
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            {channel !== "all" && (
              <button
                type="button"
                onClick={() => {
                  setChannel("all");
                  setPage(1);
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 cursor-pointer"
              >
                <span>Metode: {CHANNEL_TABS.find((t) => t.key === channel)?.label}</span>
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* List Transaksi */}
      {isPending ? (
        <div className={cn("grid gap-3", !isMobileLayout && "md:grid-cols-2")}>
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-32 animate-pulse rounded-2xl border border-slate-200/60 bg-white"
            />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title={hasAnyFilter ? "Tidak ada transaksi cocok" : "Belum ada history pembayaran"}
          description={
            hasAnyFilter
              ? "Ubah kata kunci pencarian atau reset filter untuk melihat semua transaksi."
              : "Pembayaran online maupun yang dicatat admin akan muncul di sini."
          }
          actionLabel={hasAnyFilter ? "Reset Filter" : undefined}
          onAction={hasAnyFilter ? resetFilter : undefined}
        />
      ) : (
        <div className="space-y-4">
          <div className={cn("grid gap-3", !isMobileLayout && "md:grid-cols-2")}>
            {rows.map((p) => {
              const total = (p.amount ?? 0) + (p.infaq_amount ?? 0);
              const isConfirmed = p.status === "confirmed";
              const pendingXndRef =
                p.status === "pending" && p.batch_receipt_number?.startsWith("XND-")
                  ? p.batch_receipt_number
                  : null;
              const codeLabel =
                isConfirmed && p.receipt_number
                  ? p.receipt_number
                  : pendingXndRef
                    ? pendingXndRef
                    : p.receipt_number || `#${p.id.slice(0, 8)}`;

              return (
                <div
                  key={p.id}
                  className="min-w-0 space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-heading text-sm font-bold leading-snug text-slate-900">
                        {p.invoice_title || "Pembayaran Tagihan"}
                      </p>
                      {students.length > 1 && p.student_name && (
                        <p className="mt-0.5 truncate text-xs font-medium text-slate-600">
                          {p.student_name}
                        </p>
                      )}
                      <p className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                        {codeLabel}
                      </p>
                    </div>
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

                  <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50/90 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <p className="font-sans text-base font-bold text-slate-900 num">
                        {rupiah(total)}
                      </p>
                      {p.infaq_amount > 0 && (
                        <p className="mt-0.5 text-[11px] font-medium text-emerald-700 num">
                          Pokok {rupiah(p.amount)} + Infaq {rupiah(p.infaq_amount)}
                        </p>
                      )}
                    </div>
                    <div className="shrink-0 text-right">
                      <Badge
                        variant="outline"
                        className={cn(
                          "rounded-md px-2 py-0.5 text-[10px] font-semibold",
                          paymentChannelBadgeClass(p.method),
                        )}
                      >
                        {paymentChannelShortLabel(p.method)}
                      </Badge>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {tanggal(p.created_at)}{" "}
                        {new Date(p.created_at).toLocaleTimeString("id-ID", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>

                  {p.note && <p className="text-xs text-slate-600">{p.note}</p>}
                  {(p.reject_reason || p.void_reason) && (
                    <div className="rounded-xl border border-rose-200 bg-rose-light/60 px-3 py-2 text-xs font-medium text-rose-dark">
                      Alasan: {p.reject_reason || p.void_reason}
                    </div>
                  )}

                  {pendingXndRef && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={syncMutation.isPending}
                      onClick={() => syncMutation.mutate(pendingXndRef)}
                      className="h-11 w-full rounded-xl border-gold-accent/40 bg-gold-bg text-xs font-semibold text-gold-dark hover:bg-gold-bg/80 gap-1.5"
                    >
                      <ExternalLink className="h-4 w-4" />
                      <span>
                        {syncMutation.isPending
                          ? "Memeriksa Status..."
                          : "Cek Status / Lanjutkan Bayar"}
                      </span>
                    </Button>
                  )}

                  {isConfirmed && (p.batch_receipt_number || p.receipt_number) && (
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {p.batch_receipt_number ? (
                        <>
                          <Link
                            to="/kuitansi/$nomor"
                            params={{ nomor: p.batch_receipt_number }}
                            className="flex-1 min-w-[140px]"
                          >
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-11 w-full rounded-xl border-emerald-300 bg-emerald-50/70 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 gap-1.5"
                            >
                              <Receipt className="h-4 w-4" />
                              <span>Kuitansi Gabungan</span>
                            </Button>
                          </Link>
                          {p.receipt_number && (
                            <Link to="/kuitansi/$nomor" params={{ nomor: p.receipt_number }}>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-11 rounded-xl border-slate-200 px-3.5 text-xs text-slate-600 hover:bg-slate-50"
                              >
                                Per Item
                              </Button>
                            </Link>
                          )}
                        </>
                      ) : (
                        p.receipt_number && (
                          <Link
                            to="/kuitansi/$nomor"
                            params={{ nomor: p.receipt_number }}
                            className="w-full"
                          >
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-11 w-full rounded-xl border-emerald-200 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 gap-1.5"
                            >
                              <Receipt className="h-4 w-4" />
                              <span>Lihat Kuitansi</span>
                            </Button>
                          </Link>
                        )
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {totalPages > 1 && (
            <PaginationControls page={page} totalPages={totalPages} onPageChange={setPage} />
          )}
        </div>
      )}

      {/* Bottom Sheet / Modal Filter Status & Metode */}
      <MobileSheet
        isOpen={filterOpen}
        onClose={() => setFilterOpen(false)}
        isMobile={isMobileLayout}
        title="Filter History"
        size="md"
        footer={
          <div className="flex w-full items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              className="h-11 flex-1 rounded-xl font-semibold"
              onClick={resetFilter}
            >
              Reset
            </Button>
            <Button
              type="button"
              className="h-11 flex-[1.5] rounded-xl font-semibold"
              onClick={applyFilter}
            >
              Terapkan
            </Button>
          </div>
        }
      >
        <div className="space-y-5">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">Status Transaksi</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {STATUS_TABS.map((tab) => {
                const active = draftStatus === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setDraftStatus(tab.key)}
                    className={cn(
                      "min-h-[44px] rounded-xl border px-3 text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "border-emerald-primary bg-emerald-50 font-semibold text-emerald-800"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-700">Metode Pembayaran</p>
            <div className="grid grid-cols-2 gap-2">
              {CHANNEL_TABS.map((tab) => {
                const active = draftChannel === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setDraftChannel(tab.key)}
                    className={cn(
                      "min-h-[44px] rounded-xl border px-3 text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "border-slate-900 bg-slate-900 font-semibold text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50",
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </MobileSheet>
    </div>
  );
}
