import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  Banknote,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  History,
  Pencil,
  Receipt,
  Search,
  Trash2,
  User,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { archiveInvoiceGroup, getInvoiceGroupDetail, updateInvoiceGroup } from "@/lib/api/invoices";
import { useAuth } from "@/lib/useAuth";
import { rupiah, tanggal, tanggalJam } from "@/lib/format";
import { paymentChannelBadgeClass, paymentChannelShortLabel } from "@/lib/payment-channel";
import { MAX_AMOUNT, MAX_NOTE, MAX_TITLE } from "@/lib/validation";
import { Button } from "@/components/ui/button";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import PaymentStatusBadge from "@/components/shared/PaymentStatusBadge";
import PageHeaderCard from "@/components/shared/PageHeaderCard";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/tagihan/$tagihanId")({
  ssr: false,
  head: () => ({
    meta: [{ title: "Monitoring Tagihan — PayPTD" }],
  }),
  component: TagihanMonitoringPage,
});

const statusLabel: Record<string, string> = {
  unpaid: "Belum Bayar",
  partial: "Cicilan",
  paid: "Lunas",
  cancelled: "Dibatalkan",
  confirmed: "Terkonfirmasi",
  pending: "Menunggu",
  rejected: "Ditolak",
  voided: "Dibatalkan",
};

function TagihanMonitoringPage() {
  const { tagihanId } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { role, isAdmin, user } = useAuth();
  const [tab, setTab] = useState<"students" | "payments">("students");
  const [studentSearch, setStudentSearch] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({
    title: "",
    amount: "",
    due_date: "",
    description: "",
    allow_installment: false,
    min_installment: "",
  });

  const { data, isPending, error } = useQuery({
    queryKey: ["invoice-group-detail", tagihanId],
    queryFn: () => getInvoiceGroupDetail({ data: { id: tagihanId } }),
  });

  const openEditModal = () => {
    if (!data?.meta) return;
    setEditForm({
      title: data.meta.title,
      amount: String(data.meta.amount),
      due_date: data.meta.due_date ?? "",
      description: data.meta.description ?? "",
      allow_installment: data.meta.allow_installment,
      min_installment: data.meta.min_installment ? String(data.meta.min_installment) : "",
    });
    setEditOpen(true);
  };

  const updateGroup = useMutation({
    mutationFn: () =>
      updateInvoiceGroup({
        data: {
          id: tagihanId,
          title: editForm.title.trim(),
          amount: Number(editForm.amount) || 0,
          due_date: editForm.due_date || null,
          description: editForm.description.trim() || null,
          allow_installment: editForm.allow_installment,
          min_installment:
            editForm.allow_installment && Number(editForm.min_installment) > 0
              ? Number(editForm.min_installment)
              : null,
        },
      }),
    onSuccess: () => {
      toast.success("Tagihan berhasil diperbarui");
      setEditOpen(false);
      void qc.invalidateQueries({ queryKey: ["invoice-group-detail", tagihanId] });
      void qc.invalidateQueries({ queryKey: ["invoices"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const archiveGroup = useMutation({
    mutationFn: () => archiveInvoiceGroup({ data: { id: tagihanId } }),
    onSuccess: (res) => {
      toast.success(
        res.deleted
          ? "Tagihan dihapus permanen (belum ada pembayaran)"
          : "Tagihan dihapus (soft delete) dan dipindahkan ke Arsip",
      );
      void qc.invalidateQueries({ queryKey: ["invoices"] });
      void qc.invalidateQueries({ queryKey: ["archive-counts"] });
      void qc.invalidateQueries({ queryKey: ["invoices-archived"] });
      void qc.invalidateQueries({ queryKey: ["invoice-group-detail", tagihanId] });
      void qc.invalidateQueries({ queryKey: ["student-invoices"] });
      void qc.invalidateQueries({ queryKey: ["payments"] });
      void qc.invalidateQueries({ queryKey: ["payments-voided"] });
      void qc.invalidateQueries({ queryKey: ["beranda-admin"] });
      void qc.invalidateQueries({ queryKey: ["laporan"] });
      void navigate({ to: res.deleted ? "/tagihan" : "/arsip" });
    },
    onError: (e: Error) => {
      toast.error(e.message);
      setConfirmArchive(false);
    },
  });

  if (!isAdmin) {
    return (
      <AppShell role="parent" title="Monitoring Tagihan" user={user}>
        <EmptyState
          icon={FileText}
          title="Halaman khusus admin"
          description="Halaman monitoring tagihan hanya tersedia untuk pengelola keuangan."
        />
      </AppShell>
    );
  }

  const meta = data?.meta;
  const studentsList = (data?.students ?? []).filter((s) => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      s.student_name.toLowerCase().includes(q) ||
      s.student_nis.toLowerCase().includes(q) ||
      s.class_name.toLowerCase().includes(q)
    );
  });
  const paymentsList = data?.payments ?? [];
  const selectedStudent = selectedStudentId
    ? ((data?.students ?? []).find((s) => s.invoice_id === selectedStudentId) ?? null)
    : null;
  const selectedStudentPayments = selectedStudent
    ? paymentsList.filter((p) => p.invoice_id === selectedStudent.invoice_id)
    : [];

  return (
    <AppShell
      role={role === "superadmin" ? "superadmin" : "admin"}
      title="Monitoring Tagihan"
      user={user}
    >
      <div className="space-y-6 animate-fade-in">
        <div>
          <Link to={meta?.deleted_at ? "/arsip" : "/tagihan"}>
            <Button variant="ghost" size="sm" className="rounded-full gap-1.5 text-slate-600">
              <ArrowLeft className="h-4 w-4" />
              <span>
                {meta?.deleted_at ? "Kembali ke Arsip Data" : "Kembali ke Daftar Tagihan"}
              </span>
            </Button>
          </Link>
        </div>

        {error ? (
          <EmptyState
            icon={FileText}
            title="Tagihan tidak ditemukan"
            description={(error as Error).message}
          />
        ) : (
          <>
            <PageHeaderCard
              title={meta?.title ?? "Memuat Tagihan..."}
              description={
                meta
                  ? `${meta.type === "event" ? "Tagihan Event" : "Tagihan Non-SPP"} · ${rupiah(meta.amount)} / santri${
                      meta.allow_installment
                        ? meta.min_installment
                          ? ` · Bisa dicicil (min. ${rupiah(meta.min_installment)})`
                          : " · Bisa dicicil"
                        : " · Bayar lunas sekaligus"
                    }${meta.due_date ? ` · Batas: ${tanggal(meta.due_date)}` : ""}`
                  : "Memuat rincian tagihan..."
              }
              loading={isPending}
              action={
                meta && !meta.deleted_at ? (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={openEditModal}
                      className="h-9 rounded-full px-3.5 text-xs font-semibold gap-1.5 text-slate-700 border-slate-200 bg-white hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmArchive(true)}
                      className="h-9 rounded-full px-3.5 text-xs font-semibold gap-1.5 text-rose-600 border-rose-200 bg-white hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Hapus</span>
                    </Button>
                  </div>
                ) : undefined
              }
              blocks={[
                {
                  icon: Users,
                  label: "Santri Ditagih",
                  value: `${meta?.totalStudents ?? 0} santri`,
                  active: true,
                },
                {
                  icon: CheckCircle2,
                  label: "Lunas / Cicilan",
                  value: `${meta?.paidCount ?? 0} lunas · ${meta?.partialCount ?? 0} cicil`,
                  active: (meta?.paidCount ?? 0) > 0,
                },
                {
                  icon: Banknote,
                  label: "Terkumpul",
                  value: rupiah(meta?.totalPaid ?? 0),
                  active: (meta?.totalPaid ?? 0) > 0,
                },
                {
                  icon: Clock,
                  label: "Sisa Tagihan",
                  value: rupiah(meta?.totalRemaining ?? 0),
                  active: (meta?.totalRemaining ?? 0) > 0,
                },
              ]}
            />

            {meta && (
              <Card className="rounded-2xl border-slate-200 shadow-xs">
                <CardContent className="p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div className="flex items-center gap-2 font-semibold text-slate-800">
                      <span>Progres Pelunasan Keseluruhan</span>
                      <Badge
                        variant="outline"
                        className="rounded-full text-xs bg-emerald-50 text-emerald-800 border-emerald-200"
                      >
                        {meta.progressPct}%
                      </Badge>
                    </div>
                    <div className="text-xs text-slate-600 font-mono">
                      {rupiah(meta.totalPaid)} / {rupiah(meta.totalTarget)}
                    </div>
                  </div>
                  <Progress value={meta.progressPct} className="h-2.5" />
                  {meta.description && (
                    <p className="text-xs text-slate-500 pt-1">{meta.description}</p>
                  )}
                </CardContent>
              </Card>
            )}

            {/* Tabs Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant={tab === "students" ? "default" : "outline"}
                  className={cn(
                    "rounded-full gap-1.5 text-xs font-semibold",
                    tab === "students" ? "bg-emerald-primary text-white" : "bg-white",
                  )}
                  onClick={() => setTab("students")}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Tracking Per Siswa ({data?.students.length ?? 0})</span>
                </Button>
                <Button
                  size="sm"
                  variant={tab === "payments" ? "default" : "outline"}
                  className={cn(
                    "rounded-full gap-1.5 text-xs font-semibold",
                    tab === "payments" ? "bg-emerald-primary text-white" : "bg-white",
                  )}
                  onClick={() => setTab("payments")}
                >
                  <History className="h-3.5 w-3.5" />
                  <span>Semua Riwayat Pembayaran ({paymentsList.length})</span>
                </Button>
              </div>

              {tab === "students" && (
                <div className="relative w-full sm:w-72">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    placeholder="Filter nama, NIS, atau kelas..."
                    className="pl-9 rounded-full h-9 text-xs bg-white"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                  />
                </div>
              )}
            </div>

            {tab === "students" ? (
              <Card className="rounded-2xl border-slate-200 overflow-hidden shadow-xs">
                <CardContent className="p-0">
                  {/* Desktop Table */}
                  <div className="overflow-x-auto hidden md:block">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                        <tr>
                          <th className="py-3 px-4 text-left font-semibold">Santri</th>
                          <th className="py-3 px-4 text-left font-semibold">Tagihan</th>
                          <th className="py-3 px-4 text-left font-semibold">Terbayar</th>
                          <th className="py-3 px-4 text-left font-semibold">Sisa</th>
                          <th className="py-3 px-4 text-left font-semibold">Progres</th>
                          <th className="py-3 px-4 text-left font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {studentsList.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                              Tidak ada data santri yang cocok.
                            </td>
                          </tr>
                        ) : (
                          studentsList.map((s) => (
                            <tr
                              key={s.invoice_id}
                              onClick={() => setSelectedStudentId(s.invoice_id)}
                              className="hover:bg-emerald-50/40 cursor-pointer transition-colors group"
                            >
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-1.5 font-semibold text-slate-900 group-hover:text-emerald-700">
                                  <span>{s.student_name}</span>
                                  <ChevronRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-emerald-600" />
                                </div>
                                <div className="text-[11px] text-slate-500 font-mono">
                                  NIS {s.student_nis} · Kelas {s.class_name}
                                </div>
                              </td>
                              <td className="py-3 px-4 font-mono font-medium">
                                {rupiah(s.amount)}
                              </td>
                              <td className="py-3 px-4 font-mono text-emerald-700 font-semibold">
                                {rupiah(s.paid_amount)}
                              </td>
                              <td className="py-3 px-4 font-mono text-slate-700">
                                {rupiah(s.remaining)}
                              </td>
                              <td className="py-3 px-4 w-36">
                                <Progress value={s.progressPct} className="h-1.5" />
                                <span className="text-[10px] text-slate-500 font-mono">
                                  {s.progressPct}%
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <PaymentStatusBadge
                                  status={s.status}
                                  label={statusLabel[s.status] ?? s.status}
                                />
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Mobile Card View */}
                  <div className="divide-y divide-slate-100 md:hidden">
                    {studentsList.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-500">
                        Tidak ada data santri yang cocok.
                      </div>
                    ) : (
                      studentsList.map((s) => (
                        <button
                          key={s.invoice_id}
                          type="button"
                          onClick={() => setSelectedStudentId(s.invoice_id)}
                          className="w-full text-left p-4 space-y-2.5 hover:bg-slate-50 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">
                                {s.student_name}
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono">
                                NIS {s.student_nis} · Kelas {s.class_name}
                              </div>
                            </div>
                            <PaymentStatusBadge
                              status={s.status}
                              label={statusLabel[s.status] ?? s.status}
                            />
                          </div>
                          <div className="space-y-1">
                            <Progress value={s.progressPct} className="h-1.5" />
                            <div className="flex items-center justify-between text-[11px] font-mono text-slate-600">
                              <span>Terbayar: {rupiah(s.paid_amount)}</span>
                              <span>Sisa: {rupiah(s.remaining)}</span>
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card className="rounded-2xl border-slate-200 overflow-hidden shadow-xs">
                <CardContent className="p-0">
                  <div className="hidden md:block">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
                        <tr>
                          <th className="py-3 px-4 text-left font-semibold">Waktu Bayar</th>
                          <th className="py-3 px-4 text-left font-semibold">Santri</th>
                          <th className="py-3 px-4 text-left font-semibold">Nominal</th>
                          <th className="py-3 px-4 text-left font-semibold">Metode</th>
                          <th className="py-3 px-4 text-left font-semibold">Status</th>
                          <th className="py-3 px-4 text-right font-semibold">Kuitansi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {paymentsList.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                              Belum ada pembayaran masuk untuk tagihan ini.
                            </td>
                          </tr>
                        ) : (
                          paymentsList.map((p) => (
                            <tr
                              key={p.id}
                              onClick={() => {
                                if (p.receipt_number && p.status === "confirmed") {
                                  void navigate({
                                    to: "/kuitansi/$nomor",
                                    params: { nomor: p.receipt_number },
                                  });
                                }
                              }}
                              className={cn(
                                "transition-colors",
                                p.receipt_number && p.status === "confirmed"
                                  ? "hover:bg-emerald-50/40 cursor-pointer"
                                  : "hover:bg-slate-50/70",
                              )}
                            >
                              <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                                  <span>{tanggalJam(p.created_at)}</span>
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-900">{p.student_name}</div>
                                <div className="text-[11px] text-slate-500 font-mono">
                                  NIS {p.student_nis} · Kelas {p.class_name}
                                </div>
                              </td>
                              <td className="py-3 px-4 font-mono">
                                <div className="font-semibold text-slate-900">
                                  {rupiah(p.amount)}
                                </div>
                                {p.infaq_amount > 0 && (
                                  <div className="text-[11px] text-emerald-700">
                                    + Infaq {rupiah(p.infaq_amount)}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "text-[10px] uppercase font-mono px-2 py-0.5 rounded-full",
                                    paymentChannelBadgeClass(p.method),
                                  )}
                                >
                                  {paymentChannelShortLabel(p.method)}
                                </Badge>
                              </td>
                              <td className="py-3 px-4">
                                <PaymentStatusBadge
                                  status={p.status}
                                  label={statusLabel[p.status] ?? p.status}
                                />
                              </td>
                              <td className="py-3 px-4 text-right">
                                {p.receipt_number && p.status === "confirmed" ? (
                                  <Link to="/kuitansi/$nomor" params={{ nomor: p.receipt_number }}>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      className="h-8 px-2.5 text-xs rounded-lg gap-1"
                                    >
                                      <Receipt className="h-3.5 w-3.5" />
                                      <span className="font-mono">{p.receipt_number}</span>
                                    </Button>
                                  </Link>
                                ) : p.receipt_number ? (
                                  <span className="font-mono text-xs text-slate-400 line-through">
                                    {p.receipt_number}
                                  </span>
                                ) : (
                                  <span className="text-xs text-slate-400">-</span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  <div className="divide-y divide-slate-100 md:hidden">
                    {paymentsList.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-500">
                        Belum ada pembayaran masuk untuk tagihan ini.
                      </div>
                    ) : (
                      paymentsList.map((p) => (
                        <div key={p.id} className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">
                                {p.student_name}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500">
                                NIS {p.student_nis} · {tanggalJam(p.created_at)}
                              </div>
                            </div>
                            <PaymentStatusBadge
                              status={p.status}
                              label={statusLabel[p.status] ?? p.status}
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-mono text-sm font-bold text-slate-900">
                                {rupiah(p.amount)}
                              </span>
                              {p.infaq_amount > 0 && (
                                <span className="ml-1.5 text-[11px] font-medium text-emerald-700">
                                  + Infaq {rupiah(p.infaq_amount)}
                                </span>
                              )}
                            </div>
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] uppercase font-mono px-2 py-0.5 rounded-full",
                                paymentChannelBadgeClass(p.method),
                              )}
                            >
                              {paymentChannelShortLabel(p.method)}
                            </Badge>
                          </div>
                          {p.receipt_number && p.status === "confirmed" ? (
                            <Link
                              to="/kuitansi/$nomor"
                              params={{ nomor: p.receipt_number }}
                              className="block"
                            >
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 w-full rounded-xl text-xs gap-1.5"
                              >
                                <Receipt className="h-3.5 w-3.5" />
                                <span className="font-mono">Kuitansi {p.receipt_number}</span>
                              </Button>
                            </Link>
                          ) : p.receipt_number ? (
                            <p className="text-[11px] font-mono text-slate-400 line-through">
                              {p.receipt_number}
                            </p>
                          ) : null}
                        </div>
                      ))
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>

      {/* Modal Riwayat Pembayaran Santri untuk Tagihan Ini */}
      {selectedStudent && (
        <Modal
          isOpen
          onClose={() => setSelectedStudentId(null)}
          title={`Riwayat Pembayaran — ${selectedStudent.student_name}`}
          description={`NIS ${selectedStudent.student_nis} · Kelas ${selectedStudent.class_name} · ${meta?.title ?? ""}`}
          size="lg"
          footer={
            <div className="flex items-center justify-between w-full gap-2">
              <Link to="/siswa/$studentId" params={{ studentId: selectedStudent.student_id }}>
                <Button variant="outline" size="sm" className="rounded-full gap-1.5 text-xs">
                  <User className="h-3.5 w-3.5" />
                  <span>Profil Santri</span>
                </Button>
              </Link>
              <Button
                variant="outline"
                className="rounded-full"
                onClick={() => setSelectedStudentId(null)}
              >
                Tutup
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <PaymentStatusBadge
                  status={selectedStudent.status}
                  label={statusLabel[selectedStudent.status] ?? selectedStudent.status}
                />
                <span className="text-xs font-mono font-semibold text-slate-600">
                  Progres: {selectedStudent.progressPct}%
                </span>
              </div>
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div>
                  <span className="text-slate-500 block">Tagihan</span>
                  <span className="font-mono font-bold text-slate-900">
                    {rupiah(selectedStudent.amount)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Terbayar</span>
                  <span className="font-mono font-bold text-emerald-700">
                    {rupiah(selectedStudent.paid_amount)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Sisa</span>
                  <span className="font-mono font-bold text-slate-800">
                    {rupiah(selectedStudent.remaining)}
                  </span>
                </div>
              </div>
              <Progress value={selectedStudent.progressPct} className="h-2" />
            </div>

            <div className="space-y-2">
              <h4 className="font-heading font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <History className="h-4 w-4 text-emerald-primary" />
                <span>Riwayat Transaksi ({selectedStudentPayments.length})</span>
              </h4>

              {selectedStudentPayments.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                  Belum ada transaksi pembayaran santri ini untuk tagihan tersebut.
                </div>
              ) : (
                <div className="space-y-2">
                  {selectedStudentPayments.map((p) => (
                    <div
                      key={p.id}
                      onClick={() => {
                        if (p.receipt_number && p.status === "confirmed") {
                          void navigate({
                            to: "/kuitansi/$nomor",
                            params: { nomor: p.receipt_number },
                          });
                        }
                      }}
                      className={cn(
                        "flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-slate-200 bg-white p-3 transition-colors",
                        p.receipt_number &&
                          p.status === "confirmed" &&
                          "hover:border-emerald-300 hover:bg-emerald-50/30 cursor-pointer",
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-slate-900">
                            {rupiah(p.amount)}
                          </span>
                          {p.infaq_amount > 0 && (
                            <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                              + Infaq {rupiah(p.infaq_amount)}
                            </span>
                          )}
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] uppercase font-mono px-2 py-0.5 rounded-full",
                              paymentChannelBadgeClass(p.method),
                            )}
                          >
                            {paymentChannelShortLabel(p.method)}
                          </Badge>
                          <PaymentStatusBadge
                            status={p.status}
                            label={statusLabel[p.status] ?? p.status}
                          />
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-1">
                          {tanggalJam(p.created_at)}
                          {p.note ? ` · ${p.note}` : ""}
                        </p>
                      </div>

                      {p.receipt_number && p.status === "confirmed" ? (
                        <Link to="/kuitansi/$nomor" params={{ nomor: p.receipt_number }}>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 px-2.5 text-xs rounded-full gap-1 text-emerald-700 border-emerald-200 hover:bg-emerald-50 shrink-0"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            <span className="font-mono">{p.receipt_number}</span>
                          </Button>
                        </Link>
                      ) : p.receipt_number ? (
                        <span className="font-mono text-[11px] text-slate-400 line-through shrink-0">
                          {p.receipt_number}
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Modal Edit Tagihan Grup / Event */}
      <Modal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Tagihan"
        description="Perubahan diterapkan ke seluruh santri dalam tagihan ini."
        footer={
          <>
            <Button
              variant="ghost"
              className="rounded-full"
              onClick={() => setEditOpen(false)}
              disabled={updateGroup.isPending}
            >
              Batal
            </Button>
            <Button
              className="rounded-full px-5"
              onClick={() => updateGroup.mutate()}
              disabled={
                updateGroup.isPending ||
                !editForm.title.trim() ||
                Number(editForm.amount) <= 0 ||
                Number(editForm.amount) > MAX_AMOUNT
              }
            >
              {updateGroup.isPending ? "Menyimpan..." : "Simpan Perubahan"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="edit-title" className="text-xs font-semibold text-slate-700">
              Judul Tagihan
            </Label>
            <Input
              id="edit-title"
              className="rounded-xl"
              maxLength={MAX_TITLE}
              value={editForm.title}
              onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-amount" className="text-xs font-semibold text-slate-700">
                Nominal per Santri
              </Label>
              <CurrencyInput
                id="edit-amount"
                className="rounded-xl font-mono"
                maxLength={9}
                value={Number(editForm.amount) || 0}
                onValueChange={(val) =>
                  setEditForm({ ...editForm, amount: val > 0 ? String(val) : "" })
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-due" className="text-xs font-semibold text-slate-700">
                Batas Waktu (Opsional)
              </Label>
              <Input
                id="edit-due"
                type="date"
                className="rounded-xl"
                value={editForm.due_date}
                onChange={(e) => setEditForm({ ...editForm, due_date: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-desc" className="text-xs font-semibold text-slate-700">
              Keterangan (Opsional)
            </Label>
            <Input
              id="edit-desc"
              className="rounded-xl"
              maxLength={MAX_NOTE}
              value={editForm.description}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-700 font-medium cursor-pointer pt-1">
            <input
              type="checkbox"
              className="rounded border-slate-300 text-emerald-primary focus:ring-emerald-primary h-4 w-4"
              checked={editForm.allow_installment}
              onChange={(e) => setEditForm({ ...editForm, allow_installment: e.target.checked })}
            />
            Boleh dibayar secara cicilan / bertahap
          </label>

          {editForm.allow_installment && (
            <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
              <Label htmlFor="edit-min" className="text-xs font-semibold text-slate-700">
                Minimal Cicilan per Bayar (Opsional)
              </Label>
              <CurrencyInput
                id="edit-min"
                placeholder="50.000"
                className="rounded-xl font-mono bg-white"
                maxLength={9}
                value={Number(editForm.min_installment) || 0}
                onValueChange={(val) =>
                  setEditForm({ ...editForm, min_installment: val > 0 ? String(val) : "" })
                }
              />
            </div>
          )}
        </div>
      </Modal>

      {/* Konfirmasi Hapus Grup Tagihan */}
      <ConfirmDialog
        isOpen={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        onConfirm={() => archiveGroup.mutate()}
        title="Hapus Tagihan Ini?"
        message="Jika belum ada uang masuk (confirmed) maupun pembayaran dibatalkan (voided), tagihan ini (beserta event-nya) akan dihapus permanen. Jika sudah ada, tagihan akan di-soft delete dan masuk ke menu Arsip."
        confirmLabel="Hapus Tagihan"
        variant="destructive"
        loading={archiveGroup.isPending}
      />
    </AppShell>
  );
}
