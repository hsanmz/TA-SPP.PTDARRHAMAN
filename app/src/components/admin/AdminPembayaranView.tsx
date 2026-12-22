import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  Plus,
  Receipt,
  RotateCcw,
  Upload,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  listPayments,
  recordBatchPayment,
  confirmPayment,
  rejectPayment,
  voidPayment,
} from "@/lib/api/payments";
import { detailStudentInvoices, getStudentSppAmount } from "@/lib/api/invoices";
import { listStudentsMin } from "@/lib/api/students";
import { fileToDataUrl } from "@/lib/proof";
import { useAuth } from "@/lib/useAuth";
import { BULAN, rupiah, tanggal } from "@/lib/format";
import {
  MANUAL_PAYMENT_CHANNELS,
  paymentChannelBadgeClass,
  paymentChannelShortLabel,
  type PaymentChannel,
} from "@/lib/payment-channel";
import { MAX_AMOUNT, MAX_NOTE } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import PaymentStatusBadge from "@/components/shared/PaymentStatusBadge";
import PageHeaderCard from "@/components/shared/PageHeaderCard";
import ToolbarCard from "@/components/shared/ToolbarCard";
import PaginationControls from "@/components/shared/PaginationControls";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 15;

type PayStatus = "all" | "pending" | "confirmed" | "rejected" | "voided";
type ChannelFilter = "all" | PaymentChannel;

type PaymentRow = {
  id: string;
  student_id: string | null;
  amount: number;
  infaq_amount: number;
  status: "pending" | "confirmed" | "rejected" | "voided";
  method: string;
  created_at: Date;
  note: string | null;
  proof_url: string | null;
  rejected_at: Date | null;
  voided_at: Date | null;
  reject_reason: string | null;
  void_reason: string | null;
  receipt_number: string | null;
  batch_receipt_number?: string | null;
  student_name?: string | null;
  student_nis?: string | null;
  student_class?: string | null;
};

const emptyForm = {
  student_id: "",
  method: "cash" as "cash" | "transfer",
  note: "",
};

type StudentInvoice = {
  id: string;
  student_id: string;
  type: "spp" | "non_spp" | "event";
  title: string;
  period_month: number | null;
  period_year: number | null;
  amount: number;
  paid_amount: number;
  status: "unpaid" | "partial" | "paid" | "cancelled";
  allow_installment: boolean;
  min_installment?: number | null;
};

const statusFilters: [PayStatus, string][] = [
  ["all", "Semua Status"],
  ["pending", "Menunggu Verifikasi"],
  ["confirmed", "Dikonfirmasi (Lunas)"],
  ["rejected", "Ditolak"],
  ["voided", "Dibatalkan"],
];

const channelFilters: [ChannelFilter, string][] = [
  ["all", "Semua Metode"],
  ["cash", "Tunai"],
  ["transfer", "Transfer"],
  ["payment_gateway", "Payment Gateway"],
];

export function AdminPembayaranView({ initialStatus }: { initialStatus?: PayStatus } = {}) {
  const navigate = useNavigate();
  const { role, isAdmin, user } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<PayStatus>(initialStatus ?? "all");
  const [channel, setChannel] = useState<ChannelFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ...emptyForm });
  const [proof, setProof] = useState<File | null>(null);
  const [infaq, setInfaq] = useState("");
  const [periodYear, setPeriodYear] = useState(new Date().getFullYear());
  const [sppMonths, setSppMonths] = useState<string[]>([]);
  const [selectedItems, setSelectedItems] = useState<string[]>([]);
  const [itemAmounts, setItemAmounts] = useState<Record<string, string>>({});
  const [rejectTarget, setRejectTarget] = useState<{ id: string; reason: string } | null>(null);
  const [voidTarget, setVoidTarget] = useState<{ id: string; reason: string } | null>(null);
  const [viewProof, setViewProof] = useState<string | null>(null);

  const { data: students = [] } = useQuery({
    queryKey: ["students-min"],
    queryFn: () => listStudentsMin(),
    enabled: isAdmin && open,
  });

  const { data: studentInvoices = [], isFetching: invoicesLoading } = useQuery<StudentInvoice[]>({
    queryKey: ["student-invoices", form.student_id],
    queryFn: () => detailStudentInvoices({ data: { studentId: form.student_id } }),
    enabled: isAdmin && open && !!form.student_id,
  });

  const { data: sppPreview } = useQuery({
    queryKey: ["spp-amount", form.student_id],
    queryFn: () => getStudentSppAmount({ data: { studentId: form.student_id } }),
    enabled: isAdmin && open && !!form.student_id,
  });

  const { data, isPending, refetch, isFetching } = useQuery({
    queryKey: ["payments", tab, channel, page, search, isAdmin],
    enabled: isAdmin,
    queryFn: () =>
      listPayments({
        data: {
          admin: isAdmin,
          status: tab === "all" ? undefined : tab,
          channel,
          page,
          pageSize: PAGE_SIZE,
          search: search || undefined,
        },
      }),
  });

  const nama = (id: string | null) => {
    if (!id) return "Umum";
    const s = students.find((st) => st.id === id);
    return s ? `${s.full_name} (${s.nis})` : id.slice(0, 8);
  };

  const getStudent = (id: string | null) => {
    if (!id) return null;
    return students.find((st) => st.id === id);
  };

  const resetPaymentForm = () => {
    setForm({ ...emptyForm });
    setProof(null);
    setInfaq("");
    setSppMonths([]);
    setSelectedItems([]);
    setItemAmounts({});
    setPeriodYear(new Date().getFullYear());
  };

  const record = useMutation({
    mutationFn: async () => {
      let proofUrl: string | undefined;
      if (proof) {
        proofUrl = await fileToDataUrl(proof);
      }
      const spp_periods = sppMonths.map((key) => {
        const [year, month] = key.split("-").map(Number);
        return { year: year!, month: month! };
      });
      const items = selectedItems.map((invoiceId) => ({
        invoice_id: invoiceId,
        amount: Number(itemAmounts[invoiceId] || 0),
        infaq_amount: 0,
      }));
      return recordBatchPayment({
        data: {
          student_id: form.student_id,
          method: form.method,
          note: form.note || undefined,
          proof_url: proofUrl,
          infaq_amount: Number(infaq) || 0,
          spp_periods,
          items,
        },
      });
    },
    onSuccess: (result) => {
      const targetReceipt = result.primaryReceiptNumber;
      toast.success(`${result.count} tagihan berhasil dibayar. Total ${rupiah(result.total)}.`, {
        action: targetReceipt
          ? {
              label: result.batchReceiptNumber ? "Kuitansi Gabungan" : "Lihat Kuitansi",
              onClick: () =>
                void navigate({
                  to: "/kuitansi/$nomor",
                  params: { nomor: targetReceipt },
                }),
            }
          : undefined,
      });
      setOpen(false);
      resetPaymentForm();
      void qc.invalidateQueries({ queryKey: ["payments"] });
      void qc.invalidateQueries({ queryKey: ["invoices"] });
      void qc.invalidateQueries({ queryKey: ["student-invoices"] });
      void qc.invalidateQueries({ queryKey: ["beranda-admin"] });
      void qc.invalidateQueries({ queryKey: ["laporan"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const sppByPeriod = new Map<string, StudentInvoice>();
  for (const invoice of studentInvoices) {
    if (invoice.type === "spp" && invoice.period_year && invoice.period_month) {
      sppByPeriod.set(`${invoice.period_year}-${invoice.period_month}`, invoice);
    }
  }
  const otherInvoices = studentInvoices.filter(
    (invoice) =>
      invoice.type !== "spp" &&
      (invoice.status === "unpaid" || invoice.status === "partial") &&
      invoice.amount > invoice.paid_amount,
  );
  const generalSppAmount = sppPreview?.amount ?? null;

  const monthRows = BULAN.map((label, index) => {
    const month = index + 1;
    const key = `${periodYear}-${month}`;
    const existing = sppByPeriod.get(key);
    const remaining = existing ? existing.amount - existing.paid_amount : null;
    const disabled =
      Boolean(existing && remaining !== null && remaining <= 0) ||
      (!existing && generalSppAmount === null);
    const amount = existing ? (remaining ?? 0) : generalSppAmount;
    return { label, month, key, existing, disabled, amount };
  });

  const sppTotal = sppMonths.reduce((sum, key) => {
    const row = monthRows.find((item) => item.key === key);
    return sum + (row?.amount ?? 0);
  }, 0);
  const itemsTotal = selectedItems.reduce(
    (sum, invoiceId) => sum + (Number(itemAmounts[invoiceId] || 0) || 0),
    0,
  );
  const infaqNumber = Number(infaq || 0);
  const grandTotal = sppTotal + itemsTotal + infaqNumber;

  const invalidItem = selectedItems.some((invoiceId) => {
    const invoice = studentInvoices.find((item) => item.id === invoiceId);
    if (!invoice) return true;
    const remaining = invoice.amount - invoice.paid_amount;
    const amount = Number(itemAmounts[invoiceId] || 0);
    if (!Number.isFinite(amount) || amount <= 0 || amount > remaining) return true;
    if (!invoice.allow_installment && amount !== remaining) return true;
    const minInst = invoice.min_installment ?? 0;
    if (invoice.allow_installment && minInst > 0) {
      if (remaining <= minInst && amount !== remaining) return true;
      if (remaining > minInst && amount < minInst) return true;
    }
    return false;
  });

  const canSubmit =
    form.student_id.length > 0 &&
    (sppMonths.length > 0 || selectedItems.length > 0) &&
    !invalidItem &&
    infaqNumber <= MAX_AMOUNT &&
    grandTotal > 0;

  const toggleSppMonth = (key: string) => {
    setSppMonths((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  };

  const selectNextSppMonths = (count: number) => {
    if (generalSppAmount === null && studentInvoices.length === 0) return;
    const now = new Date();
    const picked: string[] = [];
    let year = now.getFullYear();
    let month = now.getMonth() + 1;
    let safety = 0;
    while (picked.length < count && safety < 24) {
      const key = `${year}-${month}`;
      const existing = sppByPeriod.get(key);
      const remaining = existing ? existing.amount - existing.paid_amount : null;
      const isPaid = Boolean(existing && remaining !== null && remaining <= 0);
      const canPay = existing ? !isPaid : generalSppAmount !== null;
      if (canPay) {
        picked.push(key);
      }
      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
      safety += 1;
    }
    setSppMonths((current) => [...new Set([...current, ...picked])]);
  };

  const toggleItem = (invoice: StudentInvoice) => {
    const remaining = invoice.amount - invoice.paid_amount;
    setSelectedItems((current) => {
      if (current.includes(invoice.id)) {
        return current.filter((item) => item !== invoice.id);
      }
      setItemAmounts((amounts) => ({ ...amounts, [invoice.id]: String(remaining) }));
      return [...current, invoice.id];
    });
  };

  const confirm = useMutation({
    mutationFn: (id: string) => confirmPayment({ data: { paymentId: id } }),
    onSuccess: () => {
      toast.success("Pembayaran dikonfirmasi, kuitansi telah terbit");
      void qc.invalidateQueries({ queryKey: ["payments"] });
      void qc.invalidateQueries({ queryKey: ["archive-counts"] });
      void qc.invalidateQueries({ queryKey: ["payments-voided"] });
      void qc.invalidateQueries({ queryKey: ["invoices"] });
      void qc.invalidateQueries({ queryKey: ["student-invoices"] });
      void qc.invalidateQueries({ queryKey: ["invoice-group-detail"] });
      void qc.invalidateQueries({ queryKey: ["beranda-admin"] });
      void qc.invalidateQueries({ queryKey: ["laporan"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reject = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      rejectPayment({ data: { paymentId: id, reason: reason || "Bukti pembayaran tidak sesuai" } }),
    onSuccess: () => {
      toast.success("Pembayaran ditolak");
      setRejectTarget(null);
      void qc.invalidateQueries({ queryKey: ["payments"] });
      void qc.invalidateQueries({ queryKey: ["archive-counts"] });
      void qc.invalidateQueries({ queryKey: ["payments-voided"] });
      void qc.invalidateQueries({ queryKey: ["invoices"] });
      void qc.invalidateQueries({ queryKey: ["student-invoices"] });
      void qc.invalidateQueries({ queryKey: ["invoice-group-detail"] });
      void qc.invalidateQueries({ queryKey: ["beranda-admin"] });
      void qc.invalidateQueries({ queryKey: ["laporan"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const voidPay = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      voidPayment({
        data: { paymentId: id, reason: reason || "Pembayaran dibatalkan oleh admin" },
      }),
    onSuccess: () => {
      toast.success("Pembayaran dibatalkan dan saldo tagihan dikembalikan");
      setVoidTarget(null);
      void qc.invalidateQueries({ queryKey: ["payments"] });
      void qc.invalidateQueries({ queryKey: ["archive-counts"] });
      void qc.invalidateQueries({ queryKey: ["payments-voided"] });
      void qc.invalidateQueries({ queryKey: ["invoices"] });
      void qc.invalidateQueries({ queryKey: ["student-invoices"] });
      void qc.invalidateQueries({ queryKey: ["invoice-group-detail"] });
      void qc.invalidateQueries({ queryKey: ["beranda-admin"] });
      void qc.invalidateQueries({ queryKey: ["laporan"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const rows = (data?.rows ?? []) as PaymentRow[];
  const totalItems = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));

  const summary = data?.summary;
  const totalAll = summary?.totalAll ?? totalItems;
  const pendingCount = summary?.pendingCount ?? rows.filter((r) => r.status === "pending").length;
  const confirmedCount =
    summary?.confirmedCount ?? rows.filter((r) => r.status === "confirmed").length;
  const totalRevenue =
    summary?.confirmedTotal ??
    rows
      .filter((r) => r.status === "confirmed")
      .reduce((sum, r) => sum + (r.amount || 0) + (r.infaq_amount || 0), 0);

  return (
    <AppShell role={role === "superadmin" ? "superadmin" : "admin"} title="Pembayaran" user={user}>
      <div className="space-y-6 animate-fade-in">
        {/* PageHeaderCard ala project-ppdb */}
        <PageHeaderCard
          title={isAdmin ? "Monitoring Pembayaran" : "Riwayat Pembayaran"}
          description={
            isAdmin
              ? "Verifikasi bukti transfer & payment gateway, catat pembayaran tunai atau transfer rekening, dan terbitkan kuitansi resmi."
              : "Riwayat seluruh transaksi pembayaran santri beserta kuitansi digital sah."
          }
          loading={isPending}
          docKey="spp-pembayaran"
          action={
            isAdmin ? (
              <Button
                onClick={() => {
                  resetPaymentForm();
                  setOpen(true);
                }}
                className="h-10 rounded-full px-4 text-xs sm:text-sm font-semibold gap-1.5 shadow-sm"
              >
                <Plus className="h-4 w-4" />
                <span>Catat Pembayaran</span>
              </Button>
            ) : undefined
          }
          blocks={[
            {
              icon: CreditCard,
              label: "Total Transaksi",
              value: `${totalAll} transaksi`,
              active: true,
            },
            {
              icon: Clock,
              label: "Perlu Verifikasi",
              value: `${pendingCount} transaksi`,
              active: pendingCount > 0,
              pulse: pendingCount > 0,
            },
            {
              icon: CheckCircle2,
              label: "Dikonfirmasi Sah",
              value: `${confirmedCount} transaksi`,
              active: confirmedCount > 0,
            },
            {
              icon: Banknote,
              label: isAdmin ? "Penerimaan Terverifikasi" : "Total Terbayar",
              value: rupiah(totalRevenue),
              active: true,
            },
          ]}
        />

        {/* Filter Status & Metode Pembayaran */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-500 mr-1">Status:</span>
            {statusFilters.map(([key, label]) => (
              <Button
                key={key}
                size="sm"
                variant={tab === key ? "default" : "outline"}
                className={cn(
                  "h-8 rounded-full text-xs px-3 font-semibold transition-all cursor-pointer",
                  tab === key
                    ? "bg-emerald-primary text-white shadow-xs"
                    : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50",
                )}
                onClick={() => {
                  setTab(key);
                  setPage(1);
                }}
              >
                {label}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-500 mr-1">Kanal Dana:</span>
            {channelFilters.map(([key, label]) => (
              <Button
                key={key}
                size="sm"
                variant={channel === key ? "default" : "outline"}
                className={cn(
                  "h-8 rounded-full text-xs px-3 font-semibold transition-all cursor-pointer",
                  channel === key
                    ? "bg-slate-900 text-white shadow-xs"
                    : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50",
                )}
                onClick={() => {
                  setChannel(key);
                  setPage(1);
                }}
              >
                {label}
              </Button>
            ))}
          </div>
        </div>

        {/* Toolbar Pencarian & Refresh */}
        <ToolbarCard
          searchValue={search}
          onSearchChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          onSearchSubmit={(e) => e.preventDefault()}
          searchPlaceholder="Cari no. kuitansi, nama santri, atau NIS..."
          onRefresh={() => void refetch()}
          refreshing={isFetching}
        />

        {/* Daftar Pembayaran — Desktop Tabel Rapi & Mobile Card Bersih */}
        <Card className="overflow-hidden rounded-2xl border-slate-100 bg-white shadow-sm">
          <CardContent className="p-0">
            {/* Desktop Table */}
            <div className="hidden md:block">
              <table className="w-full text-sm">
                <thead className="bg-emerald-primary/5 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Santri & Kuitansi</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Nominal</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Kanal Dana</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Waktu</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isPending ? (
                    Array.from({ length: 6 }).map((_, idx) => (
                      <tr key={idx} className="animate-pulse">
                        <td colSpan={6} className="py-4 px-4 h-14 bg-slate-50/50" />
                      </tr>
                    ))
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12">
                        <EmptyState
                          icon={Receipt}
                          title={
                            isAdmin
                              ? "Tidak ada transaksi pembayaran pada filter ini"
                              : "Belum ada riwayat pembayaran"
                          }
                          description={
                            isAdmin
                              ? "Coba ubah filter status/metode atau catat pembayaran baru secara manual."
                              : "Riwayat pembayaran Anda akan otomatis tampil di sini segera setelah dikonfirmasi pihak tata usaha."
                          }
                          actionLabel={isAdmin ? "Catat Pembayaran" : undefined}
                          onAction={isAdmin ? () => setOpen(true) : undefined}
                        />
                      </td>
                    </tr>
                  ) : (
                    rows.map((p) => {
                      const st = getStudent(p.student_id);
                      const studentName = p.student_name ?? st?.full_name ?? nama(p.student_id);
                      const studentNis = p.student_nis ?? st?.nis;

                      return (
                        <tr
                          key={p.id}
                          onClick={() => {
                            const target = p.batch_receipt_number ?? p.receipt_number;
                            if (target && p.status === "confirmed") {
                              void navigate({
                                to: "/kuitansi/$nomor",
                                params: { nomor: target },
                              });
                            }
                          }}
                          className={cn(
                            "transition-colors group",
                            (p.batch_receipt_number || p.receipt_number) && p.status === "confirmed"
                              ? "hover:bg-slate-50/80 cursor-pointer"
                              : "hover:bg-slate-50/60",
                          )}
                        >
                          {/* Santri & Kuitansi */}
                          <td className="py-3 px-4 max-w-[260px]">
                            <div className="font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors truncate">
                              {studentName}
                            </div>
                            <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground mt-0.5">
                              {p.batch_receipt_number && p.status === "confirmed" && (
                                <span
                                  title="Kuitansi gabungan 1 transaksi"
                                  className="font-mono text-[10.5px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.2 inline-flex items-center gap-1"
                                >
                                  <Receipt className="h-2.5 w-2.5 shrink-0" />
                                  {p.batch_receipt_number}
                                </span>
                              )}
                              {p.receipt_number && p.status === "confirmed" ? (
                                <span className="font-mono text-[11px] font-semibold text-emerald-700 inline-flex items-center gap-1">
                                  {!p.batch_receipt_number && (
                                    <Receipt className="h-3 w-3 shrink-0" />
                                  )}
                                  {p.receipt_number}
                                </span>
                              ) : p.receipt_number ? (
                                <span className="font-mono text-[11px] text-slate-400 line-through">
                                  {p.receipt_number}
                                </span>
                              ) : (
                                <span className="font-mono text-[11px] text-slate-400">
                                  #{p.id.slice(0, 8)}
                                </span>
                              )}
                              {studentNis && (
                                <span className="font-mono text-[11px] text-slate-500">
                                  · NIS {studentNis}
                                </span>
                              )}
                            </div>
                            {p.note && (
                              <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                {p.note}
                              </div>
                            )}
                          </td>

                          {/* Nominal */}
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-mono font-bold text-slate-900">
                              {rupiah(p.amount + p.infaq_amount)}
                            </div>
                            {p.infaq_amount > 0 && (
                              <div className="text-[10px] text-emerald-700 font-medium">
                                Pokok {rupiah(p.amount)} + Infaq {rupiah(p.infaq_amount)}
                              </div>
                            )}
                          </td>

                          {/* Metode */}
                          <td className="py-3 px-4 whitespace-nowrap">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] uppercase font-mono px-2.5 py-0.5 rounded-full",
                                paymentChannelBadgeClass(p.method),
                              )}
                            >
                              {paymentChannelShortLabel(p.method)}
                            </Badge>
                          </td>

                          {/* Status */}
                          <td className="py-3 px-4 whitespace-nowrap">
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
                            {(p.reject_reason || p.void_reason) && (
                              <p
                                className="text-[10px] text-rose-danger mt-1 max-w-[140px] truncate"
                                title={p.reject_reason || p.void_reason || undefined}
                              >
                                {p.reject_reason || p.void_reason}
                              </p>
                            )}
                          </td>

                          {/* Waktu */}
                          <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                            <div>{tanggal(p.created_at)}</div>
                            <div className="text-[10px] text-slate-400">
                              {new Date(p.created_at).toLocaleTimeString("id-ID", {
                                hour: "2-digit",
                                minute: "2-digit",
                              })}{" "}
                              WIB
                            </div>
                          </td>

                          {/* Aksi Eksplisit */}
                          <td
                            className="py-3 px-4 whitespace-nowrap text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {p.proof_url && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2 rounded-lg text-[11px] gap-1"
                                  onClick={() => setViewProof(p.proof_url!)}
                                  title="Lihat bukti pembayaran"
                                >
                                  <Eye className="h-3 w-3" />
                                  <span>Bukti</span>
                                </Button>
                              )}
                              {isAdmin && p.status === "pending" && (
                                <>
                                  <Button
                                    type="button"
                                    size="sm"
                                    className="h-7 px-2.5 rounded-lg text-[11px] gap-1 bg-emerald-primary hover:bg-emerald-dark text-white"
                                    disabled={confirm.isPending}
                                    onClick={() => confirm.mutate(p.id)}
                                  >
                                    <Check className="h-3 w-3" />
                                    <span>Konfirmasi</span>
                                  </Button>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 px-2 rounded-lg text-[11px] text-rose-danger border-rose-200 hover:bg-rose-50"
                                    disabled={reject.isPending}
                                    onClick={() => setRejectTarget({ id: p.id, reason: "" })}
                                    title="Tolak pembayaran"
                                  >
                                    <X className="h-3 w-3" />
                                  </Button>
                                </>
                              )}
                              {p.batch_receipt_number && p.status === "confirmed" ? (
                                <>
                                  <Link
                                    to="/kuitansi/$nomor"
                                    params={{ nomor: p.batch_receipt_number }}
                                  >
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-7 px-2.5 rounded-lg text-[11px] gap-1 text-emerald-800 bg-emerald-50/70 border-emerald-300 hover:bg-emerald-100"
                                      title="Buka kuitansi gabungan 1 transaksi"
                                    >
                                      <Receipt className="h-3 w-3" />
                                      <span>Gabungan</span>
                                    </Button>
                                  </Link>
                                  {p.receipt_number && (
                                    <Link
                                      to="/kuitansi/$nomor"
                                      params={{ nomor: p.receipt_number }}
                                    >
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-7 px-2 rounded-lg text-[11px] text-slate-600 border-slate-200 hover:bg-slate-50"
                                        title="Buka kuitansi per tagihan"
                                      >
                                        <span>Per Item</span>
                                      </Button>
                                    </Link>
                                  )}
                                </>
                              ) : (
                                p.receipt_number &&
                                p.status === "confirmed" && (
                                  <Link to="/kuitansi/$nomor" params={{ nomor: p.receipt_number }}>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="h-7 px-2.5 rounded-lg text-[11px] gap-1 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                                    >
                                      <Receipt className="h-3 w-3" />
                                      <span>Kuitansi</span>
                                    </Button>
                                  </Link>
                                )
                              )}
                              {isAdmin && p.status === "confirmed" && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  className="h-7 px-2 rounded-lg text-[11px] text-slate-400 hover:text-rose-danger hover:bg-rose-50"
                                  disabled={voidPay.isPending}
                                  onClick={() => setVoidTarget({ id: p.id, reason: "" })}
                                  title="Batalkan transaksi (Void)"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View — Bersih, tanpa gestur rahasia tekan-tahan */}
            <div className="divide-y divide-slate-100 md:hidden">
              {isPending ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="p-4 h-24 animate-pulse bg-slate-50/50" />
                ))
              ) : rows.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={Receipt}
                    title={
                      isAdmin
                        ? "Tidak ada transaksi pembayaran pada filter ini"
                        : "Belum ada riwayat pembayaran"
                    }
                    description={
                      isAdmin
                        ? "Coba ubah filter status/metode atau catat pembayaran baru secara manual."
                        : "Riwayat pembayaran Anda akan otomatis tampil di sini."
                    }
                    actionLabel={isAdmin ? "Catat Pembayaran" : undefined}
                    onAction={isAdmin ? () => setOpen(true) : undefined}
                  />
                </div>
              ) : (
                rows.map((p) => {
                  const st = getStudent(p.student_id);
                  const studentName = p.student_name ?? st?.full_name ?? nama(p.student_id);
                  const studentNis = p.student_nis ?? st?.nis;
                  return (
                    <div key={p.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{studentName}</div>
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                            {p.receipt_number && p.status === "confirmed" ? (
                              <span className="text-emerald-700 font-semibold">
                                {p.receipt_number}
                              </span>
                            ) : p.receipt_number ? (
                              <span className="text-slate-400 line-through">
                                {p.receipt_number}
                              </span>
                            ) : (
                              `#${p.id.slice(0, 8)}`
                            )}
                            {studentNis ? ` · NIS ${studentNis}` : ""}
                          </div>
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

                      <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50/80 px-3 py-2">
                        <div>
                          <div className="font-mono text-sm font-bold text-slate-900">
                            {rupiah(p.amount + p.infaq_amount)}
                          </div>
                          {p.infaq_amount > 0 && (
                            <div className="text-[10px] text-emerald-700 font-medium">
                              Pokok {rupiah(p.amount)} + Infaq {rupiah(p.infaq_amount)}
                            </div>
                          )}
                        </div>
                        <div className="text-right">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] uppercase font-mono px-2 py-0.5 rounded-full",
                              paymentChannelBadgeClass(p.method),
                            )}
                          >
                            {paymentChannelShortLabel(p.method)}
                          </Badge>
                          <div className="text-[10px] text-slate-400 mt-1">
                            {tanggal(p.created_at)}
                          </div>
                        </div>
                      </div>

                      {p.note && <p className="text-xs text-slate-500">{p.note}</p>}
                      {(p.reject_reason || p.void_reason) && (
                        <p className="text-[11px] text-rose-danger">
                          Alasan: {p.reject_reason || p.void_reason}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {p.batch_receipt_number && p.status === "confirmed" ? (
                          <>
                            <Link
                              to="/kuitansi/$nomor"
                              params={{ nomor: p.batch_receipt_number }}
                              className="flex-1 min-w-[130px]"
                            >
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-8 w-full rounded-xl text-xs gap-1.5 text-emerald-800 bg-emerald-50/70 border-emerald-300 hover:bg-emerald-100"
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                <span>Kuitansi Gabungan</span>
                              </Button>
                            </Link>
                            {p.receipt_number && (
                              <Link to="/kuitansi/$nomor" params={{ nomor: p.receipt_number }}>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-8 rounded-xl text-xs text-slate-600 border-slate-200 hover:bg-slate-50"
                                >
                                  <span>Per Item</span>
                                </Button>
                              </Link>
                            )}
                          </>
                        ) : (
                          p.receipt_number &&
                          p.status === "confirmed" && (
                            <Link
                              to="/kuitansi/$nomor"
                              params={{ nomor: p.receipt_number }}
                              className="flex-1 min-w-[120px]"
                            >
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-8 w-full rounded-xl text-xs gap-1.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                <span>Kuitansi</span>
                              </Button>
                            </Link>
                          )
                        )}
                        {p.proof_url && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-8 rounded-xl text-xs gap-1.5"
                            onClick={() => setViewProof(p.proof_url!)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Bukti</span>
                          </Button>
                        )}
                        {isAdmin && p.status === "pending" && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              className="h-8 flex-1 rounded-xl text-xs gap-1 bg-emerald-primary hover:bg-emerald-dark text-white"
                              disabled={confirm.isPending}
                              onClick={() => confirm.mutate(p.id)}
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Konfirmasi</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-8 rounded-xl text-xs gap-1 text-rose-danger border-rose-200 hover:bg-rose-50"
                              disabled={reject.isPending}
                              onClick={() => setRejectTarget({ id: p.id, reason: "" })}
                            >
                              <X className="h-3.5 w-3.5" />
                              <span>Tolak</span>
                            </Button>
                          </>
                        )}
                        {isAdmin && p.status === "confirmed" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-8 rounded-xl text-xs gap-1 text-slate-500 hover:text-rose-danger hover:bg-rose-50"
                            disabled={voidPay.isPending}
                            onClick={() => setVoidTarget({ id: p.id, reason: "" })}
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>Void</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {!isPending && rows.length > 0 && (
              <PaginationControls page={page} totalPages={totalPages} onPageChange={setPage} />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal Catat Pembayaran Baru */}
      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Catat Pembayaran Manual"
        description="Pilih siswa, lalu pilih tagihan SPP beberapa bulan atau tagihan non-SPP/event yang akan dibayar."
        size="2xl"
        footer={
          <>
            <Button
              variant="ghost"
              className="rounded-full"
              onClick={() => setOpen(false)}
              disabled={record.isPending}
            >
              Batal
            </Button>
            <Button
              className="rounded-full px-5"
              onClick={() => record.mutate()}
              disabled={record.isPending || !canSubmit}
            >
              {record.isPending
                ? "Menyimpan..."
                : `Simpan Pembayaran${grandTotal > 0 ? ` (${rupiah(grandTotal)})` : ""}`}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold text-slate-700">
              Kanal / Metode Pembayaran <span className="text-rose-danger">*</span>
            </Label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {MANUAL_PAYMENT_CHANNELS.map((ch) => {
                const active = form.method === ch.key;
                const Icon = ch.key === "cash" ? Banknote : Building2;
                return (
                  <button
                    key={ch.key}
                    type="button"
                    onClick={() => setForm({ ...form, method: ch.key })}
                    className={cn(
                      "rounded-xl border p-3 text-left transition-all cursor-pointer",
                      active
                        ? "border-emerald-primary bg-emerald-light/50 ring-2 ring-emerald-primary/20"
                        : "border-slate-200 bg-white hover:bg-slate-50",
                    )}
                  >
                    <div className="flex items-center justify-center gap-2 py-0.5">
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          active ? "text-emerald-primary" : "text-slate-400",
                        )}
                      />
                      <span className="font-heading text-xs font-bold text-slate-900">
                        {ch.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="student" className="text-xs font-semibold text-slate-700">
              Pilih Siswa <span className="text-rose-danger">*</span>
            </Label>
            <Select
              value={form.student_id}
              onValueChange={(value) => {
                setForm({ ...form, student_id: value });
                setSppMonths([]);
                setSelectedItems([]);
                setItemAmounts({});
              }}
            >
              <SelectTrigger id="student" className="rounded-xl">
                <SelectValue placeholder="Cari dan pilih siswa..." />
              </SelectTrigger>
              <SelectContent className="max-h-60">
                {students.map((student) => (
                  <SelectItem key={student.id} value={student.id}>
                    {student.full_name} — NIS {student.nis}
                    {student.class_name ? ` (${student.class_name})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {!form.student_id ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-4 text-center text-xs text-slate-500">
              Pilih siswa terlebih dahulu untuk melihat tagihan yang terbuka.
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <p className="text-sm font-semibold text-slate-900">
                  {getStudent(form.student_id)?.full_name}
                </p>
                <p className="text-xs text-slate-500">
                  NIS {getStudent(form.student_id)?.nis}
                  {getStudent(form.student_id)?.class_name
                    ? ` · Kelas ${getStudent(form.student_id)?.class_name}`
                    : ""}
                </p>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-700">Tagihan SPP</p>
                    <p className="text-[11px] text-slate-500">
                      Pilih bulan yang dibayar. Bulan tanpa tagihan akan dibuat otomatis sesuai
                      tarif SPP siswa.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="flex items-center gap-1 mr-2">
                      {[1, 3, 5].map((n) => (
                        <Button
                          key={n}
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={generalSppAmount === null}
                          className="h-7 px-2 text-[11px] text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                          onClick={() => selectNextSppMonths(n)}
                        >
                          +{n} Bln
                        </Button>
                      ))}
                      {sppMonths.length > 0 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2 text-[11px] text-slate-500"
                          onClick={() => setSppMonths([])}
                        >
                          Reset
                        </Button>
                      )}
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => setPeriodYear((year) => year - 1)}
                    >
                      {periodYear - 1}
                    </Button>
                    <span className="min-w-12 text-center text-xs font-semibold text-slate-700">
                      {periodYear}
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => setPeriodYear((year) => year + 1)}
                    >
                      {periodYear + 1}
                    </Button>
                  </div>
                </div>

                {sppPreview && sppPreview.amount === null && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
                    Tarif SPP siswa ini belum diatur. Atur dulu di menu Pengaturan.
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {monthRows.map((row) => {
                    const active = sppMonths.includes(row.key);
                    const paid =
                      row.existing && row.existing.amount - row.existing.paid_amount <= 0;
                    return (
                      <button
                        key={row.key}
                        type="button"
                        disabled={row.disabled}
                        onClick={() => toggleSppMonth(row.key)}
                        className={cn(
                          "rounded-xl border p-2 text-left text-xs transition-colors",
                          active
                            ? "border-emerald-primary bg-emerald-light/70 ring-1 ring-emerald-primary/30"
                            : "border-slate-200 bg-white hover:bg-slate-50",
                          row.disabled && "cursor-not-allowed opacity-50",
                        )}
                      >
                        <span className="block font-semibold text-slate-800">{row.label}</span>
                        <span className="block text-[10px] text-slate-500">
                          {paid
                            ? "Lunas"
                            : row.amount !== null
                              ? rupiah(row.amount)
                              : "Tarif belum ada"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {(invoicesLoading || otherInvoices.length > 0) && (
                <div className="space-y-2">
                  <div>
                    <p className="text-xs font-semibold text-slate-700">Tagihan Non-SPP / Event</p>
                    <p className="text-[11px] text-slate-500">
                      Tagihan yang mengizinkan cicilan bisa dibayar sebagian.
                    </p>
                  </div>

                  {invoicesLoading ? (
                    <div className="h-16 animate-pulse rounded-xl bg-slate-100" />
                  ) : (
                    <div className="space-y-1.5">
                      {otherInvoices.map((invoice) => {
                        const selected = selectedItems.includes(invoice.id);
                        const remaining = invoice.amount - invoice.paid_amount;
                        const minInst = invoice.min_installment ?? 0;
                        const mustPayAll =
                          !invoice.allow_installment || (minInst > 0 && remaining <= minInst);
                        const amountValue = mustPayAll
                          ? String(remaining)
                          : (itemAmounts[invoice.id] ?? String(remaining));
                        const amountNumber = Number(amountValue || 0);
                        const invalid =
                          selected &&
                          (amountNumber <= 0 ||
                            amountNumber > remaining ||
                            (mustPayAll && amountNumber !== remaining) ||
                            (!mustPayAll && minInst > 0 && amountNumber < minInst));
                        return (
                          <div
                            key={invoice.id}
                            className={cn(
                              "rounded-xl border p-2.5 transition-colors",
                              selected
                                ? "border-emerald-primary bg-emerald-light/40"
                                : "border-slate-200 bg-white",
                            )}
                          >
                            <label className="flex cursor-pointer items-start gap-2">
                              <input
                                type="checkbox"
                                checked={selected}
                                onChange={() => toggleItem(invoice)}
                                className="mt-0.5 h-4 w-4 accent-emerald-600"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block text-xs font-semibold text-slate-800">
                                  {invoice.title}
                                </span>
                                <span className="block text-[11px] text-slate-500">
                                  Sisa {rupiah(remaining)} dari {rupiah(invoice.amount)}
                                  {invoice.allow_installment
                                    ? minInst > 0
                                      ? remaining <= minInst
                                        ? " · sisa ≤ min. cicilan, wajib lunas semua"
                                        : ` · cicil min. ${rupiah(minInst)}`
                                      : " · boleh dicicil"
                                    : " · lunas sekaligus"}
                                </span>
                              </span>
                            </label>
                            {selected && (
                              <div className="mt-2 flex items-center gap-2">
                                <Label
                                  htmlFor={`item-${invoice.id}`}
                                  className="text-[11px] text-slate-500 shrink-0"
                                >
                                  Nominal bayar
                                </Label>
                                <CurrencyInput
                                  id={`item-${invoice.id}`}
                                  className="h-8 rounded-lg font-mono text-xs"
                                  value={amountNumber}
                                  maxLength={9}
                                  disabled={mustPayAll}
                                  onValueChange={(val) =>
                                    setItemAmounts((amounts) => ({
                                      ...amounts,
                                      [invoice.id]: val > 0 ? String(val) : "",
                                    }))
                                  }
                                />
                              </div>
                            )}
                            {invalid && (
                              <p className="mt-1 text-[11px] text-rose-danger">
                                {mustPayAll
                                  ? "Tagihan ini harus dibayar lunas sejumlah sisa tagihan."
                                  : minInst > 0
                                    ? `Nominal cicilan minimal ${rupiah(minInst)} dan maksimal ${rupiah(remaining)}.`
                                    : "Nominal harus lebih dari 0 dan tidak melebihi sisa tagihan."}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="infaq" className="text-xs font-semibold text-slate-700">
                  Infaq Sukarela
                </Label>
                <CurrencyInput
                  id="infaq"
                  className="rounded-xl font-mono"
                  placeholder="0"
                  value={infaqNumber}
                  maxLength={9}
                  onValueChange={(val) => setInfaq(val > 0 ? String(val) : "")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="note" className="text-xs font-semibold text-slate-700">
                  Catatan Transaksi (opsional)
                </Label>
                <Input
                  id="note"
                  placeholder="Contoh: Diterima langsung oleh staf TU..."
                  className="rounded-xl"
                  value={form.note}
                  maxLength={MAX_NOTE}
                  onChange={(e) => setForm({ ...form, note: e.target.value })}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="proof" className="text-xs font-semibold text-slate-700">
                  Unggah Bukti Bayar (opsional)
                </Label>
                <label className="flex h-11 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 px-3 text-xs text-slate-600 transition-colors hover:border-emerald-primary hover:text-emerald-primary">
                  <Upload className="h-4 w-4" strokeWidth={1.8} />
                  <span className="truncate">
                    {proof ? proof.name : "Pilih gambar bukti transfer..."}
                  </span>
                  <input
                    id="proof"
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => setProof(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <div className="flex items-center justify-between">
                  <span>SPP dipilih ({sppMonths.length} bulan)</span>
                  <span className="font-mono font-semibold">{rupiah(sppTotal)}</span>
                </div>
                <div className="mt-1 flex items-center justify-between">
                  <span>Tagihan lain ({selectedItems.length})</span>
                  <span className="font-mono font-semibold">{rupiah(itemsTotal)}</span>
                </div>
                <div className="mt-1 flex items-center justify-between">
                  <span>Infaq</span>
                  <span className="font-mono font-semibold">{rupiah(infaqNumber)}</span>
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-emerald-200 pt-2 text-sm font-bold">
                  <span>Total Pembayaran</span>
                  <span className="font-mono">{rupiah(grandTotal)}</span>
                </div>
              </div>
            </>
          )}
        </div>
      </Modal>

      {/* Modal Tolak Pembayaran */}
      <Modal
        isOpen={rejectTarget !== null}
        onClose={() => setRejectTarget(null)}
        title="Tolak Pembayaran"
        footer={
          <>
            <Button
              variant="ghost"
              className="rounded-full"
              onClick={() => setRejectTarget(null)}
              disabled={reject.isPending}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              className="rounded-full"
              disabled={reject.isPending || !rejectTarget}
              onClick={() => rejectTarget && reject.mutate(rejectTarget)}
            >
              {reject.isPending ? "Memproses..." : "Tolak Pembayaran"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            Sampaikan alasan penolakan agar orang tua santri mengetahui kekeliruan dokumen bukti
            bayar.
          </p>
          <div className="space-y-1.5">
            <Label htmlFor="reject-reason" className="text-xs font-semibold text-slate-700">
              Alasan Penolakan
            </Label>
            <Input
              id="reject-reason"
              className="rounded-xl"
              value={rejectTarget?.reason ?? ""}
              onChange={(e) => setRejectTarget((t) => (t ? { ...t, reason: e.target.value } : t))}
              placeholder="Misal: Bukti buram, nominal tidak sesuai, rekening tujuan keliru"
            />
          </div>
        </div>
      </Modal>

      {/* Modal Batalkan Pembayaran */}
      <Modal
        isOpen={voidTarget !== null}
        onClose={() => setVoidTarget(null)}
        title="Batalkan Pembayaran (Void)"
        footer={
          <>
            <Button
              variant="ghost"
              className="rounded-full"
              onClick={() => setVoidTarget(null)}
              disabled={voidPay.isPending}
            >
              Batal
            </Button>
            <Button
              variant="destructive"
              className="rounded-full"
              disabled={voidPay.isPending || !voidTarget}
              onClick={() => voidTarget && voidPay.mutate(voidTarget)}
            >
              {voidPay.isPending ? "Memproses..." : "Batalkan Transaksi"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="flex items-start gap-2.5 rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
            <span>
              Pembayaran akan dibatalkan, saldo tagihan santri dikembalikan, dan nomor kuitansi
              dinyatakan tidak berlaku lagi di sistem.
            </span>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="void-reason" className="text-xs font-semibold text-slate-700">
              Alasan Pembatalan
            </Label>
            <Input
              id="void-reason"
              className="rounded-xl"
              value={voidTarget?.reason ?? ""}
              onChange={(e) => setVoidTarget((t) => (t ? { ...t, reason: e.target.value } : t))}
              placeholder="Misal: Salah input nominal, double transaksi"
            />
          </div>
        </div>
      </Modal>

      {/* Modal Pratinjau Bukti Bayar */}
      <Modal
        isOpen={viewProof !== null}
        onClose={() => setViewProof(null)}
        title="Bukti Transfer Pembayaran"
        size="lg"
        footer={
          <Button variant="outline" className="rounded-full" onClick={() => setViewProof(null)}>
            Tutup
          </Button>
        }
      >
        {viewProof && (
          <div className="flex flex-col items-center justify-center space-y-3 p-2">
            <img
              src={viewProof}
              alt="Bukti Transfer"
              className="max-h-[65vh] w-auto max-w-full rounded-2xl border border-slate-200 object-contain shadow-sm"
            />
            <p className="text-center text-xs text-slate-500">
              Pastikan tanggal transaksi, nama pemilik rekening pengirim, dan nominal transfer
              sesuai sebelum menyetujui.
            </p>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
