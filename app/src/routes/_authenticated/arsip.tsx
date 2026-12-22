import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  Archive,
  ArchiveRestore,
  Ban,
  ChevronRight,
  Eye,
  FileText,
  History,
  Receipt,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  getArchiveCounts,
  getInvoiceGroupDetail,
  listGroupedInvoices,
  restoreInvoiceGroup,
  type GroupedInvoiceRow,
} from "@/lib/api/invoices";
import { listArchivedParents, restoreParent } from "@/lib/api/parents";
import { deleteVoidedPayment, listPayments, restoreVoidedPayment } from "@/lib/api/payments";
import { getArchivedStudentDetail, listArchivedStudents, restoreStudent } from "@/lib/api/students";
import { useAuth } from "@/lib/useAuth";
import { rupiah, tanggal, tanggalJam } from "@/lib/format";
import { paymentChannelBadgeClass, paymentChannelShortLabel } from "@/lib/payment-channel";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Spinner } from "@/components/ui/spinner";
import PageHeaderCard from "@/components/shared/PageHeaderCard";
import ToolbarCard from "@/components/shared/ToolbarCard";
import PaginationControls from "@/components/shared/PaginationControls";
import PaymentStatusBadge from "@/components/shared/PaymentStatusBadge";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/arsip")({
  ssr: false,
  loader: ({ context }) => {
    if (context.user?.isAdmin) {
      void context.queryClient.prefetchQuery({
        queryKey: ["archive-counts"],
        queryFn: () => getArchiveCounts(),
      });
      void context.queryClient.prefetchQuery({
        queryKey: ["invoices-archived", 1, ""],
        queryFn: () =>
          listGroupedInvoices({
            data: {
              page: 1,
              pageSize: PAGE_SIZE,
              type: "all",
              excludeSpp: false,
              status: "archived",
              search: undefined,
            },
          }),
      });
    }
  },
  head: () => ({
    meta: [{ title: "Arsip Data — PayPTD" }],
  }),
  component: ArsipPage,
});

const PAGE_SIZE = 15;

type ArsipTab = "invoices" | "students" | "parents" | "voided_payments";

const statusLabel: Record<string, string> = {
  unpaid: "Belum Bayar",
  partial: "Sebagian (Cicilan)",
  paid: "Lunas",
  cancelled: "Dibatalkan",
  confirmed: "Terkonfirmasi",
  pending: "Menunggu",
  rejected: "Ditolak",
  voided: "Dibatalkan",
};

type RestoreTarget = {
  type: "invoice" | "student" | "parent" | "payment";
  id: string;
  label: string;
};

function ArsipPage() {
  const qc = useQueryClient();
  const { role, isAdmin, user } = useAuth();
  const [tab, setTab] = useState<ArsipTab>("invoices");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);

  const [selectedInvoice, setSelectedInvoice] = useState<GroupedInvoiceRow | null>(null);
  const [invoiceModalTab, setInvoiceModalTab] = useState<"students" | "payments">("students");
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<RestoreTarget | null>(null);
  const [deletePaymentTarget, setDeletePaymentTarget] = useState<{
    id: string;
    label: string;
  } | null>(null);

  const { data: counts } = useQuery({
    queryKey: ["archive-counts"],
    queryFn: () => getArchiveCounts(),
    enabled: isAdmin,
  });

  const {
    data: invData,
    isPending: invPending,
    refetch: refetchInv,
    isFetching: invFetching,
  } = useQuery({
    queryKey: ["invoices-archived", page, search],
    queryFn: () =>
      listGroupedInvoices({
        data: {
          page,
          pageSize: PAGE_SIZE,
          type: "all",
          excludeSpp: false,
          status: "archived",
          search: search || undefined,
        },
      }),
    enabled: isAdmin && tab === "invoices",
  });

  const {
    data: archivedStudents = [],
    isPending: studPending,
    refetch: refetchStud,
    isFetching: studFetching,
  } = useQuery({
    queryKey: ["students-archived"],
    queryFn: () => listArchivedStudents(),
    enabled: isAdmin && tab === "students",
  });

  const {
    data: archivedParents = [],
    isPending: parentPending,
    refetch: refetchParent,
    isFetching: parentFetching,
  } = useQuery({
    queryKey: ["parents-archived"],
    queryFn: () => listArchivedParents(),
    enabled: isAdmin && tab === "parents",
  });

  const {
    data: voidedData,
    isPending: voidedPending,
    refetch: refetchVoided,
    isFetching: voidedFetching,
  } = useQuery({
    queryKey: ["payments-voided", page, search],
    queryFn: () =>
      listPayments({
        data: {
          admin: true,
          status: "voided",
          page,
          pageSize: PAGE_SIZE,
          search: search || undefined,
        },
      }),
    enabled: isAdmin && tab === "voided_payments",
  });

  const { data: invoiceDetail, isPending: invoiceDetailPending } = useQuery({
    queryKey: ["archived-invoice-detail", selectedInvoice?.id],
    queryFn: () => getInvoiceGroupDetail({ data: { id: selectedInvoice!.id } }),
    enabled: isAdmin && selectedInvoice !== null,
  });

  const { data: studentDetail, isPending: studentDetailPending } = useQuery({
    queryKey: ["archived-student-detail", selectedStudentId],
    queryFn: () => getArchivedStudentDetail({ data: { id: selectedStudentId! } }),
    enabled: isAdmin && selectedStudentId !== null,
  });

  const restoreMut = useMutation({
    mutationFn: async (target: RestoreTarget) => {
      if (target.type === "invoice") {
        return restoreInvoiceGroup({ data: { id: target.id } });
      }
      if (target.type === "student") {
        return restoreStudent({ data: { id: target.id } });
      }
      if (target.type === "parent") {
        return restoreParent({ data: { id: target.id } });
      }
      return restoreVoidedPayment({ data: { paymentId: target.id } });
    },
    onSuccess: (_, target) => {
      const messages: Record<RestoreTarget["type"], string> = {
        invoice: "Tagihan berhasil dipulihkan ke daftar aktif",
        student: "Data siswa berhasil dipulihkan ke daftar aktif",
        parent: "Data orang tua berhasil dipulihkan ke daftar aktif",
        payment: "Pembayaran berhasil dipulihkan ke status terkonfirmasi",
      };
      toast.success(messages[target.type]);
      setRestoreTarget(null);
      if (target.type === "invoice") setSelectedInvoice(null);
      if (target.type === "student") setSelectedStudentId(null);
      void qc.invalidateQueries({ queryKey: ["archive-counts"] });
      void qc.invalidateQueries({ queryKey: ["invoices-archived"] });
      void qc.invalidateQueries({ queryKey: ["archived-invoice-detail"] });
      void qc.invalidateQueries({ queryKey: ["invoices"] });
      void qc.invalidateQueries({ queryKey: ["invoice-group-detail"] });
      void qc.invalidateQueries({ queryKey: ["student-invoices"] });
      void qc.invalidateQueries({ queryKey: ["students-archived"] });
      void qc.invalidateQueries({ queryKey: ["archived-student-detail"] });
      void qc.invalidateQueries({ queryKey: ["students"] });
      void qc.invalidateQueries({ queryKey: ["students-min"] });
      void qc.invalidateQueries({ queryKey: ["parents-archived"] });
      void qc.invalidateQueries({ queryKey: ["parents"] });
      void qc.invalidateQueries({ queryKey: ["parent-students"] });
      void qc.invalidateQueries({ queryKey: ["payments-voided"] });
      void qc.invalidateQueries({ queryKey: ["payments"] });
      void qc.invalidateQueries({ queryKey: ["beranda-admin"] });
      void qc.invalidateQueries({ queryKey: ["laporan"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const deletePaymentMut = useMutation({
    mutationFn: (paymentId: string) => deleteVoidedPayment({ data: { paymentId } }),
    onSuccess: () => {
      toast.success("Transaksi dibatalkan berhasil dihapus permanen");
      setDeletePaymentTarget(null);
      void qc.invalidateQueries({ queryKey: ["archive-counts"] });
      void qc.invalidateQueries({ queryKey: ["payments-voided"] });
      void qc.invalidateQueries({ queryKey: ["payments"] });
      void qc.invalidateQueries({ queryKey: ["beranda-admin"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (role && !isAdmin) {
    return (
      <AppShell role="parent" title="Arsip" user={user}>
        <EmptyState
          icon={Archive}
          title="Halaman ini hanya untuk admin"
          description="Arsip data hanya dapat dilihat oleh admin sekolah."
        />
      </AppShell>
    );
  }

  const invRows = invData?.rows ?? [];
  const invTotal = invData?.total ?? counts?.invoicesCount ?? 0;
  const invTotalPages = Math.max(1, Math.ceil(invTotal / PAGE_SIZE));

  const voidedRows = voidedData?.rows ?? [];
  const voidedTotal = voidedData?.total ?? counts?.voidedPaymentsCount ?? 0;
  const voidedTotalPages = Math.max(1, Math.ceil(voidedTotal / PAGE_SIZE));

  const studCount = tab === "students" ? archivedStudents.length : (counts?.studentsCount ?? 0);
  const parentCount = tab === "parents" ? archivedParents.length : (counts?.parentsCount ?? 0);
  const invBadgeCount =
    tab === "invoices" && !search ? invTotal : (counts?.invoicesCount ?? invTotal);
  const voidedBadgeCount =
    tab === "voided_payments" && !search
      ? voidedTotal
      : (counts?.voidedPaymentsCount ?? voidedTotal);

  const q = search.trim().toLowerCase();
  const filteredStudents = archivedStudents.filter(
    (s) =>
      !q ||
      [s.nis, s.full_name, s.class_name ?? "", s.guardian_phone ?? ""]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );
  const studTotalPages = Math.max(1, Math.ceil(filteredStudents.length / PAGE_SIZE));
  const shownStudents = filteredStudents.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const filteredParents = archivedParents.filter(
    (p) =>
      !q ||
      [
        p.full_name,
        p.username ?? "",
        p.phone ?? "",
        p.email ?? "",
        ...p.students.map((s) => `${s.full_name} ${s.nis}`),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q),
  );
  const parentTotalPages = Math.max(1, Math.ceil(filteredParents.length / PAGE_SIZE));
  const shownParents = filteredParents.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleRefresh = () => {
    if (tab === "invoices") void refetchInv();
    else if (tab === "students") void refetchStud();
    else if (tab === "parents") void refetchParent();
    else void refetchVoided();
  };

  const isLoadingHeader =
    tab === "invoices"
      ? invPending
      : tab === "students"
        ? studPending
        : tab === "parents"
          ? parentPending
          : voidedPending;

  const isRefreshing =
    tab === "invoices"
      ? invFetching
      : tab === "students"
        ? studFetching
        : tab === "parents"
          ? parentFetching
          : voidedFetching;

  const searchPlaceholder =
    tab === "invoices"
      ? "Cari judul tagihan, nama santri, atau NIS..."
      : tab === "students"
        ? "Cari nama, NIS, atau kelas siswa..."
        : tab === "parents"
          ? "Cari nama wali, username, HP, atau nama santri..."
          : "Cari no. kuitansi, nama santri, atau NIS...";

  const switchTab = (next: ArsipTab) => {
    setTab(next);
    setPage(1);
  };

  const confirmCopy: Record<RestoreTarget["type"], { title: string; message: string }> = {
    invoice: {
      title: "Pulihkan Tagihan dari Arsip?",
      message: `Tagihan "${restoreTarget?.label ?? ""}" akan dikembalikan ke halaman Tagihan aktif.`,
    },
    student: {
      title: "Pulihkan Siswa dari Arsip?",
      message: `Data siswa "${restoreTarget?.label ?? ""}" akan dikembalikan ke daftar Siswa aktif.`,
    },
    parent: {
      title: "Pulihkan Orang Tua dari Arsip?",
      message: `Data orang tua "${restoreTarget?.label ?? ""}" beserta akses loginnya akan dikembalikan ke daftar aktif.`,
    },
    payment: {
      title: "Pulihkan Status Pembayaran?",
      message: `Pembayaran "${restoreTarget?.label ?? ""}" akan dikembalikan menjadi Terkonfirmasi (kuitansi aktif kembali dan saldo tagihan diperbarui).`,
    },
  };

  return (
    <AppShell role={role === "superadmin" ? "superadmin" : "admin"} title="Arsip" user={user}>
      <div className="space-y-6 animate-fade-in">
        <PageHeaderCard
          title="Arsip Data (Read-Only)"
          description="Menyimpan tagihan yang sudah memiliki uang masuk/transaksi dibatalkan, siswa & orang tua yang sudah terkait kuitansi, serta pembayaran yang dibatalkan. Data arsip dapat ditinjau atau dipulihkan."
          loading={isLoadingHeader}
          blocks={[
            {
              icon: FileText,
              label: "Tagihan",
              value: `${invBadgeCount} grup`,
              active: tab === "invoices",
            },
            {
              icon: Users,
              label: "Siswa",
              value: `${studCount} santri`,
              active: tab === "students",
            },
            {
              icon: UserCheck,
              label: "Orang Tua",
              value: `${parentCount} wali`,
              active: tab === "parents",
            },
            {
              icon: Ban,
              label: "Dibatalkan",
              value: `${voidedBadgeCount} trx`,
              active: tab === "voided_payments",
            },
          ]}
        />

        {/* Tab Switcher Arsip */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={tab === "invoices" ? "default" : "outline"}
            className={cn(
              "h-9 rounded-full px-4 text-xs font-semibold gap-1.5 cursor-pointer",
              tab === "invoices" ? "bg-emerald-primary text-white shadow-xs" : "bg-white",
            )}
            onClick={() => switchTab("invoices")}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Tagihan ({invBadgeCount})</span>
          </Button>
          <Button
            size="sm"
            variant={tab === "students" ? "default" : "outline"}
            className={cn(
              "h-9 rounded-full px-4 text-xs font-semibold gap-1.5 cursor-pointer",
              tab === "students" ? "bg-emerald-primary text-white shadow-xs" : "bg-white",
            )}
            onClick={() => switchTab("students")}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Siswa ({studCount})</span>
          </Button>
          <Button
            size="sm"
            variant={tab === "parents" ? "default" : "outline"}
            className={cn(
              "h-9 rounded-full px-4 text-xs font-semibold gap-1.5 cursor-pointer",
              tab === "parents" ? "bg-emerald-primary text-white shadow-xs" : "bg-white",
            )}
            onClick={() => switchTab("parents")}
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span>Orang Tua ({parentCount})</span>
          </Button>
          <Button
            size="sm"
            variant={tab === "voided_payments" ? "default" : "outline"}
            className={cn(
              "h-9 rounded-full px-4 text-xs font-semibold gap-1.5 cursor-pointer",
              tab === "voided_payments" ? "bg-emerald-primary text-white shadow-xs" : "bg-white",
            )}
            onClick={() => switchTab("voided_payments")}
          >
            <Ban className="h-3.5 w-3.5" />
            <span>Pembayaran Dibatalkan ({voidedBadgeCount})</span>
          </Button>
        </div>

        <ToolbarCard
          searchValue={search}
          onSearchChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          onSearchSubmit={(e) => e.preventDefault()}
          searchPlaceholder={searchPlaceholder}
          onRefresh={handleRefresh}
          refreshing={isRefreshing}
        />

        {tab === "invoices" ? (
          <Card className="overflow-hidden rounded-2xl border-slate-100 bg-white shadow-sm">
            <CardContent className="p-0">
              {/* Desktop Table */}
              <div className="hidden md:block">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="py-3 px-4 text-left whitespace-nowrap">Tagihan</th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">Jenis</th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">
                        Target &amp; Terbayar
                      </th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">Status Terakhir</th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">Diarsipkan</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invPending ? (
                      Array.from({ length: 4 }).map((_, idx) => (
                        <tr key={idx} className="animate-pulse">
                          <td colSpan={6} className="py-4 px-4 h-14 bg-slate-50/50" />
                        </tr>
                      ))
                    ) : invRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12">
                          <EmptyState
                            icon={Archive}
                            title="Belum ada tagihan yang diarsipkan"
                            description="Tagihan yang dihapus sebelum ada uang masuk (confirmed) maupun pembayaran dibatalkan (voided) akan terhapus permanen."
                          />
                        </td>
                      </tr>
                    ) : (
                      invRows.map((i) => (
                        <tr
                          key={`${i.type}-${i.id}`}
                          className="hover:bg-slate-50/80 cursor-pointer transition-colors group"
                          onClick={() => {
                            setInvoiceModalTab("students");
                            setSelectedInvoice(i);
                          }}
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors">
                                {i.title}
                              </span>
                              <ChevronRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-emerald-600 transition-colors" />
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground mt-0.5">
                              {i.isGroup ? (
                                <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                                  <Users className="h-3 w-3 text-slate-400" />
                                  {i.studentCount} santri
                                </span>
                              ) : (
                                <span className="font-medium text-slate-600">
                                  {i.student_name ?? "—"}
                                  {i.student_nis ? ` (${i.student_nis})` : ""}
                                </span>
                              )}
                              <span>· {rupiah(i.unitAmount)} / santri</span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full",
                                i.type === "event"
                                  ? "border-purple-200 bg-purple-50 text-purple-800"
                                  : i.type === "spp"
                                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                    : "border-blue-200 bg-blue-50 text-blue-800",
                              )}
                            >
                              {i.type === "event"
                                ? "Kegiatan"
                                : i.type === "spp"
                                  ? "SPP"
                                  : "Non-SPP"}
                            </Badge>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="font-semibold font-mono text-slate-900">
                              {rupiah(i.totalTarget)}
                            </div>
                            <div className="w-40 mt-1.5 space-y-1">
                              <Progress value={i.progressPct} className="h-1.5" />
                              <div className="flex items-center justify-between text-[10px] text-slate-500">
                                <span>{rupiah(i.totalPaid)}</span>
                                <span className="font-semibold">{i.progressPct}%</span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <PaymentStatusBadge
                              status={i.status}
                              label={statusLabel[i.status] ?? i.status}
                            />
                          </td>

                          <td className="py-3.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                            {i.deleted_at ? tanggal(i.deleted_at) : tanggal(i.created_at)}
                          </td>

                          <td
                            className="py-3.5 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 rounded-lg text-[11px] gap-1"
                                onClick={() => {
                                  setInvoiceModalTab("students");
                                  setSelectedInvoice(i);
                                }}
                              >
                                <Eye className="h-3 w-3" />
                                <span>Detail</span>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 rounded-lg text-[11px] gap-1 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                                onClick={() =>
                                  setRestoreTarget({
                                    type: "invoice",
                                    id: i.id,
                                    label: i.title,
                                  })
                                }
                              >
                                <ArchiveRestore className="h-3 w-3" />
                                <span>Pulihkan</span>
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="divide-y divide-slate-100 md:hidden">
                {invPending ? (
                  Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="p-4 h-24 animate-pulse bg-slate-50/50" />
                  ))
                ) : invRows.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      icon={Archive}
                      title="Belum ada tagihan yang diarsipkan"
                      description="Hanya tagihan yang sudah memiliki uang masuk (confirmed) atau transaksi dibatalkan (voided) yang masuk ke sini."
                    />
                  </div>
                ) : (
                  invRows.map((i) => (
                    <div key={`${i.type}-${i.id}`} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{i.title}</div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {i.isGroup ? `${i.studentCount} santri` : (i.student_name ?? "—")} ·
                            Diarsipkan{" "}
                            {i.deleted_at ? tanggal(i.deleted_at) : tanggal(i.created_at)}
                          </div>
                        </div>
                        <PaymentStatusBadge
                          status={i.status}
                          label={statusLabel[i.status] ?? i.status}
                        />
                      </div>
                      <div className="space-y-1">
                        <Progress value={i.progressPct} className="h-1.5" />
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-600">
                          <span>Terbayar {rupiah(i.totalPaid)}</span>
                          <span>
                            {rupiah(i.totalTarget)} ({i.progressPct}%)
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 pt-0.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 flex-1 rounded-xl text-xs gap-1.5"
                          onClick={() => {
                            setInvoiceModalTab("students");
                            setSelectedInvoice(i);
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Lihat Arsip</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 rounded-xl text-xs gap-1.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                          onClick={() =>
                            setRestoreTarget({
                              type: "invoice",
                              id: i.id,
                              label: i.title,
                            })
                          }
                        >
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          <span>Pulihkan</span>
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {!invPending && invRows.length > 0 && (
                <PaginationControls page={page} totalPages={invTotalPages} onPageChange={setPage} />
              )}
            </CardContent>
          </Card>
        ) : tab === "students" ? (
          <Card className="overflow-hidden rounded-2xl border-slate-100 bg-white shadow-sm">
            <CardContent className="p-0">
              {/* Desktop Table */}
              <div className="hidden md:block">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="py-3 px-4 text-left whitespace-nowrap">Siswa</th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">NIS</th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">Kelas &amp; Tingkat</th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">Kontak Wali</th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">Diarsipkan</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {studPending ? (
                      Array.from({ length: 4 }).map((_, idx) => (
                        <tr key={idx} className="animate-pulse">
                          <td colSpan={6} className="py-4 px-4 h-14 bg-slate-50/50" />
                        </tr>
                      ))
                    ) : shownStudents.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12">
                          <EmptyState
                            icon={Archive}
                            title="Belum ada siswa yang diarsipkan"
                            description="Siswa yang belum punya kuitansi sah maupun transaksi dibatalkan (voided) akan terhapus permanen saat dihapus."
                          />
                        </td>
                      </tr>
                    ) : (
                      shownStudents.map((s) => (
                        <tr
                          key={s.id}
                          onClick={() => setSelectedStudentId(s.id)}
                          className="hover:bg-slate-50/80 cursor-pointer transition-colors group"
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar className="h-9 w-9 text-xs shrink-0">
                                <AvatarFallback className="bg-slate-100 font-bold text-slate-600">
                                  {s.full_name?.[0]?.toUpperCase() ?? "S"}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <div className="truncate font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors">
                                  {s.full_name}
                                </div>
                                <div className="text-[11px] text-slate-400">
                                  {s.gender === "L"
                                    ? "Laki-laki"
                                    : s.gender === "P"
                                      ? "Perempuan"
                                      : "—"}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                            {s.nis}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">
                            {s.class_name ? `Kelas ${s.class_name}` : "—"}
                            {s.grade_level ? ` (Tk. ${s.grade_level})` : ""}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                            {s.guardian_phone || "—"}
                          </td>
                          <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                            {s.deleted_at ? tanggal(s.deleted_at) : "—"}
                          </td>
                          <td
                            className="py-3 px-4 text-right whitespace-nowrap"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 rounded-lg text-[11px] gap-1"
                                onClick={() => setSelectedStudentId(s.id)}
                              >
                                <Eye className="h-3 w-3" />
                                <span>Detail</span>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 rounded-lg text-[11px] gap-1 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                                onClick={() =>
                                  setRestoreTarget({
                                    type: "student",
                                    id: s.id,
                                    label: s.full_name,
                                  })
                                }
                              >
                                <ArchiveRestore className="h-3 w-3" />
                                <span>Pulihkan</span>
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="divide-y divide-slate-100 md:hidden">
                {studPending ? (
                  Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="p-4 h-24 animate-pulse bg-slate-50/50" />
                  ))
                ) : shownStudents.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      icon={Archive}
                      title="Belum ada siswa yang diarsipkan"
                      description="Hanya siswa yang sudah memiliki kuitansi sah atau transaksi dibatalkan (voided) yang masuk ke sini."
                    />
                  </div>
                ) : (
                  shownStudents.map((s) => (
                    <div key={s.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{s.full_name}</div>
                          <div className="text-xs font-mono text-slate-500">NIS {s.nis}</div>
                        </div>
                        <Badge variant="outline" className="text-[10px] shrink-0">
                          {s.deleted_at ? tanggal(s.deleted_at) : "Diarsipkan"}
                        </Badge>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl">
                        <div className="min-w-0">
                          <span className="text-slate-400 block text-[10px]">Kelas</span>
                          <span className="font-medium text-slate-800 truncate block">
                            {s.class_name || "—"}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-slate-400 block text-[10px]">Wali</span>
                          <span className="font-medium text-slate-800 truncate block">
                            {s.guardian_phone || "—"}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 flex-1 rounded-xl text-xs gap-1.5"
                          onClick={() => setSelectedStudentId(s.id)}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>Lihat Riwayat</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-8 rounded-xl text-xs gap-1.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                          onClick={() =>
                            setRestoreTarget({
                              type: "student",
                              id: s.id,
                              label: s.full_name,
                            })
                          }
                        >
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          <span>Pulihkan</span>
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {!studPending && filteredStudents.length > PAGE_SIZE && (
                <PaginationControls
                  page={page}
                  totalPages={studTotalPages}
                  onPageChange={setPage}
                />
              )}
            </CardContent>
          </Card>
        ) : tab === "parents" ? (
          <Card className="overflow-hidden rounded-2xl border-slate-100 bg-white shadow-sm">
            <CardContent className="p-0">
              {/* Desktop Table */}
              <div className="hidden md:block">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="py-3 px-4 text-left whitespace-nowrap">Orang Tua / Wali</th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">Kontak</th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">Santri Terhubung</th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">Diarsipkan</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {parentPending ? (
                      Array.from({ length: 4 }).map((_, idx) => (
                        <tr key={idx} className="animate-pulse">
                          <td colSpan={5} className="py-4 px-4 h-14 bg-slate-50/50" />
                        </tr>
                      ))
                    ) : shownParents.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-12">
                          <EmptyState
                            icon={UserCheck}
                            title="Belum ada orang tua yang diarsipkan"
                            description="Orang tua yang tidak terhubung ke santri berkuitansi sah/dibatalkan akan terhapus permanen saat dihapus."
                          />
                        </td>
                      </tr>
                    ) : (
                      shownParents.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar className="h-9 w-9 text-xs shrink-0">
                                <AvatarFallback className="bg-slate-100 font-bold text-slate-600">
                                  {p.full_name?.[0]?.toUpperCase() ?? "W"}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <div className="truncate font-semibold text-slate-900">
                                  {p.full_name}
                                </div>
                                <div className="text-[11px] font-mono text-slate-400">
                                  {p.username ? `@${p.username}` : "Tanpa akun login"}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            <div>{p.phone || "—"}</div>
                            {p.email && <div className="text-[11px] text-slate-400">{p.email}</div>}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap gap-1">
                              {p.students.length === 0 ? (
                                <span className="text-xs text-slate-400">—</span>
                              ) : (
                                p.students.map((st) => (
                                  <Badge
                                    key={st.id}
                                    variant="outline"
                                    className="rounded-full text-[10px] font-medium"
                                  >
                                    {st.full_name} ({st.nis})
                                  </Badge>
                                ))
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                            {p.deleted_at ? tanggal(p.deleted_at) : "—"}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2.5 rounded-lg text-[11px] gap-1 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                              onClick={() =>
                                setRestoreTarget({
                                  type: "parent",
                                  id: p.id,
                                  label: p.full_name,
                                })
                              }
                            >
                              <ArchiveRestore className="h-3 w-3" />
                              <span>Pulihkan</span>
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="divide-y divide-slate-100 md:hidden">
                {parentPending ? (
                  Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="p-4 h-24 animate-pulse bg-slate-50/50" />
                  ))
                ) : shownParents.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      icon={UserCheck}
                      title="Belum ada orang tua yang diarsipkan"
                      description="Hanya orang tua yang terhubung ke santri berkuitansi sah/dibatalkan yang masuk ke sini."
                    />
                  </div>
                ) : (
                  shownParents.map((p) => (
                    <div key={p.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{p.full_name}</div>
                          <div className="text-xs font-mono text-slate-500">
                            {p.username ? `@${p.username}` : "Tanpa akun"} · {p.phone || "—"}
                          </div>
                        </div>
                        <Badge variant="outline" className="text-[10px] shrink-0">
                          {p.deleted_at ? tanggal(p.deleted_at) : "Diarsipkan"}
                        </Badge>
                      </div>
                      {p.students.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {p.students.map((st) => (
                            <Badge
                              key={st.id}
                              variant="outline"
                              className="rounded-full text-[10px]"
                            >
                              {st.full_name} ({st.nis})
                            </Badge>
                          ))}
                        </div>
                      )}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 w-full rounded-xl text-xs gap-1.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                        onClick={() =>
                          setRestoreTarget({
                            type: "parent",
                            id: p.id,
                            label: p.full_name,
                          })
                        }
                      >
                        <ArchiveRestore className="h-3.5 w-3.5" />
                        <span>Pulihkan Orang Tua</span>
                      </Button>
                    </div>
                  ))
                )}
              </div>

              {!parentPending && filteredParents.length > PAGE_SIZE && (
                <PaginationControls
                  page={page}
                  totalPages={parentTotalPages}
                  onPageChange={setPage}
                />
              )}
            </CardContent>
          </Card>
        ) : (
          <Card className="overflow-hidden rounded-2xl border-slate-100 bg-white shadow-sm">
            <CardContent className="p-0">
              {/* Desktop Table */}
              <div className="hidden md:block">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="py-3 px-4 text-left whitespace-nowrap">
                        Santri &amp; Kuitansi
                      </th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">Tagihan</th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">
                        Nominal &amp; Metode
                      </th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">Alasan Pembatalan</th>
                      <th className="py-3 px-4 text-left whitespace-nowrap">Dibatalkan</th>
                      <th className="py-3 px-4 text-right whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {voidedPending ? (
                      Array.from({ length: 4 }).map((_, idx) => (
                        <tr key={idx} className="animate-pulse">
                          <td colSpan={6} className="py-4 px-4 h-14 bg-slate-50/50" />
                        </tr>
                      ))
                    ) : voidedRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-12">
                          <EmptyState
                            icon={Ban}
                            title="Belum ada pembayaran yang dibatalkan"
                            description="Pembayaran terkonfirmasi yang dibatalkan (void) akan tersimpan di sini untuk jejak audit dan dapat dipulihkan kembali statusnya."
                          />
                        </td>
                      </tr>
                    ) : (
                      voidedRows.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">
                              {p.student_name ?? "—"}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-slate-500">
                              {p.receipt_number && (
                                <span className="line-through text-slate-400">
                                  {p.receipt_number}
                                </span>
                              )}
                              {p.student_nis && <span>· NIS {p.student_nis}</span>}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-700">
                            {p.invoice_title ?? "—"}
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-mono text-xs font-bold text-slate-900">
                              {rupiah(p.amount + p.infaq_amount)}
                            </div>
                            <div className="mt-1 flex items-center gap-1.5">
                              <Badge
                                variant="outline"
                                className={cn(
                                  "text-[10px] uppercase font-mono px-2 py-0 rounded-full",
                                  paymentChannelBadgeClass(p.method),
                                )}
                              >
                                {paymentChannelShortLabel(p.method)}
                              </Badge>
                              {p.infaq_amount > 0 && (
                                <span className="text-[10px] text-slate-500">
                                  (Infaq {rupiah(p.infaq_amount)})
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600 max-w-[220px]">
                            {p.void_reason || "—"}
                          </td>
                          <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                            {p.voided_at ? tanggalJam(p.voided_at) : tanggalJam(p.created_at)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 rounded-lg text-[11px] gap-1 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                                onClick={() =>
                                  setRestoreTarget({
                                    type: "payment",
                                    id: p.id,
                                    label: p.receipt_number ?? p.student_name ?? p.id,
                                  })
                                }
                              >
                                <ArchiveRestore className="h-3 w-3" />
                                <span>Pulihkan</span>
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="h-7 px-2.5 rounded-lg text-[11px] gap-1 text-rose-danger border-rose-200 hover:bg-rose-50"
                                onClick={() =>
                                  setDeletePaymentTarget({
                                    id: p.id,
                                    label: p.receipt_number ?? p.student_name ?? p.id,
                                  })
                                }
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Hapus</span>
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="divide-y divide-slate-100 md:hidden">
                {voidedPending ? (
                  Array.from({ length: 4 }).map((_, idx) => (
                    <div key={idx} className="p-4 h-24 animate-pulse bg-slate-50/50" />
                  ))
                ) : voidedRows.length === 0 ? (
                  <div className="p-6">
                    <EmptyState
                      icon={Ban}
                      title="Belum ada pembayaran yang dibatalkan"
                      description="Transaksi yang dibatalkan akan tersimpan di sini dan dapat dipulihkan statusnya."
                    />
                  </div>
                ) : (
                  voidedRows.map((p) => (
                    <div key={p.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {p.student_name ?? "—"}
                          </div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {p.receipt_number ? (
                              <span className="line-through text-slate-400">
                                {p.receipt_number}
                              </span>
                            ) : (
                              `#${p.id.slice(0, 8)}`
                            )}
                            {p.student_nis ? ` · NIS ${p.student_nis}` : ""}
                          </div>
                        </div>
                        <PaymentStatusBadge status="cancelled" label="Dibatalkan" />
                      </div>
                      <div className="rounded-xl bg-slate-50 p-2.5 text-xs space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-slate-600 truncate">{p.invoice_title ?? "—"}</span>
                          <span className="font-mono font-bold text-slate-900 shrink-0">
                            {rupiah(p.amount + p.infaq_amount)}
                          </span>
                        </div>
                        <div className="text-[11px] text-rose-danger">
                          Alasan: {p.void_reason || "—"}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {p.voided_at ? tanggalJam(p.voided_at) : tanggalJam(p.created_at)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-9 flex-1 rounded-xl text-xs gap-1.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                          onClick={() =>
                            setRestoreTarget({
                              type: "payment",
                              id: p.id,
                              label: p.receipt_number ?? p.student_name ?? p.id,
                            })
                          }
                        >
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          <span>Pulihkan</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-9 flex-1 rounded-xl text-xs gap-1.5 text-rose-danger border-rose-200 hover:bg-rose-50"
                          onClick={() =>
                            setDeletePaymentTarget({
                              id: p.id,
                              label: p.receipt_number ?? p.student_name ?? p.id,
                            })
                          }
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus Permanen</span>
                        </Button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {!voidedPending && voidedRows.length > 0 && (
                <PaginationControls
                  page={page}
                  totalPages={voidedTotalPages}
                  onPageChange={setPage}
                />
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Modal Detail Arsip Tagihan (Read-Only, tetap di /arsip) */}
      <Modal
        isOpen={selectedInvoice !== null}
        onClose={() => setSelectedInvoice(null)}
        title={selectedInvoice ? `Arsip Tagihan: ${selectedInvoice.title}` : "Detail Arsip Tagihan"}
        description={
          selectedInvoice
            ? `Mode Arsip Read-Only · Diarsipkan ${
                selectedInvoice.deleted_at
                  ? tanggal(selectedInvoice.deleted_at)
                  : tanggal(selectedInvoice.created_at)
              }`
            : undefined
        }
        size="2xl"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            {selectedInvoice && (
              <Button
                type="button"
                variant="outline"
                className="rounded-full gap-1.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                onClick={() =>
                  setRestoreTarget({
                    type: "invoice",
                    id: selectedInvoice.id,
                    label: selectedInvoice.title,
                  })
                }
              >
                <ArchiveRestore className="h-4 w-4" />
                <span>Pulihkan ke Tagihan Aktif</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              className="rounded-full ml-auto"
              onClick={() => setSelectedInvoice(null)}
            >
              Tutup
            </Button>
          </div>
        }
      >
        {invoiceDetailPending || !invoiceDetail ? (
          <div className="grid place-items-center py-12">
            <Spinner size="lg" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 flex items-center gap-2">
              <Archive className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                Data ini berada di <strong>Arsip (Read-Only)</strong>. Anda dapat memeriksa daftar
                santri, riwayat pembayaran, dan kuitansi tanpa mengubah data aktif.
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <span className="block text-[10px] font-semibold uppercase text-slate-400">
                  Santri
                </span>
                <span className="font-mono text-sm font-bold text-slate-900">
                  {invoiceDetail.meta.totalStudents} santri
                </span>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <span className="block text-[10px] font-semibold uppercase text-slate-400">
                  Target
                </span>
                <span className="font-mono text-sm font-bold text-slate-900">
                  {rupiah(invoiceDetail.meta.totalTarget)}
                </span>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <span className="block text-[10px] font-semibold uppercase text-slate-400">
                  Terbayar
                </span>
                <span className="font-mono text-sm font-bold text-emerald-700">
                  {rupiah(invoiceDetail.meta.totalPaid)}
                </span>
              </div>
              <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <span className="block text-[10px] font-semibold uppercase text-slate-400">
                  Sisa
                </span>
                <span className="font-mono text-sm font-bold text-slate-700">
                  {rupiah(invoiceDetail.meta.totalRemaining)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant={invoiceModalTab === "students" ? "default" : "outline"}
                className="rounded-full text-xs gap-1.5"
                onClick={() => setInvoiceModalTab("students")}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Santri ({invoiceDetail.students.length})</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant={invoiceModalTab === "payments" ? "default" : "outline"}
                className="rounded-full text-xs gap-1.5"
                onClick={() => setInvoiceModalTab("payments")}
              >
                <History className="h-3.5 w-3.5" />
                <span>Riwayat Pembayaran ({invoiceDetail.payments.length})</span>
              </Button>
            </div>

            {invoiceModalTab === "students" ? (
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {invoiceDetail.students.map((s) => (
                  <div
                    key={s.invoice_id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-slate-900">{s.student_name}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        NIS {s.student_nis} · Kelas {s.class_name}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right font-mono">
                        <div className="font-semibold text-emerald-700">
                          {rupiah(s.paid_amount)}
                        </div>
                        <div className="text-[10px] text-slate-400">dari {rupiah(s.amount)}</div>
                      </div>
                      <PaymentStatusBadge
                        status={s.status}
                        label={statusLabel[s.status] ?? s.status}
                      />
                    </div>
                  </div>
                ))}
              </div>
            ) : invoiceDetail.payments.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                Belum ada riwayat pembayaran pada tagihan arsip ini.
              </p>
            ) : (
              <div className="space-y-2">
                {invoiceDetail.payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">{p.student_name}</span>
                        <Badge
                          variant="outline"
                          className={cn(
                            "text-[10px] uppercase font-mono px-2 py-0 rounded-full",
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
                      <div className="font-mono text-slate-700">
                        {rupiah(p.amount)}
                        {p.infaq_amount > 0 ? ` + Infaq ${rupiah(p.infaq_amount)}` : ""} ·{" "}
                        <span className="text-slate-400">{tanggalJam(p.created_at)}</span>
                      </div>
                    </div>
                    {p.receipt_number && p.status === "confirmed" ? (
                      <Link to="/kuitansi/$nomor" params={{ nomor: p.receipt_number }}>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="h-8 rounded-full text-xs gap-1.5 text-emerald-700 border-emerald-200"
                        >
                          <Receipt className="h-3.5 w-3.5" />
                          <span className="font-mono">{p.receipt_number}</span>
                        </Button>
                      </Link>
                    ) : p.receipt_number ? (
                      <span className="font-mono text-[11px] text-slate-400 line-through">
                        {p.receipt_number}
                      </span>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal Detail Arsip Siswa (Read-Only, tetap di /arsip) */}
      <Modal
        isOpen={selectedStudentId !== null}
        onClose={() => setSelectedStudentId(null)}
        title={
          studentDetail?.student
            ? `Arsip Siswa: ${studentDetail.student.full_name}`
            : "Detail Arsip Siswa"
        }
        description={
          studentDetail?.student
            ? `NIS ${studentDetail.student.nis} · Diarsipkan ${
                studentDetail.student.deleted_at ? tanggal(studentDetail.student.deleted_at) : "—"
              }`
            : undefined
        }
        size="xl"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            {studentDetail?.student && (
              <Button
                type="button"
                variant="outline"
                className="rounded-full gap-1.5 text-emerald-700 border-emerald-200 hover:bg-emerald-50"
                onClick={() =>
                  setRestoreTarget({
                    type: "student",
                    id: studentDetail.student.id,
                    label: studentDetail.student.full_name,
                  })
                }
              >
                <ArchiveRestore className="h-4 w-4" />
                <span>Pulihkan Siswa</span>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              className="rounded-full ml-auto"
              onClick={() => setSelectedStudentId(null)}
            >
              Tutup
            </Button>
          </div>
        }
      >
        {studentDetailPending || !studentDetail ? (
          <div className="grid place-items-center py-12">
            <Spinner size="lg" />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs">
              <div>
                <span className="block text-[10px] text-slate-400">NIS</span>
                <span className="font-mono font-semibold text-slate-800">
                  {studentDetail.student.nis}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-400">Kelas</span>
                <span className="font-semibold text-slate-800">
                  {studentDetail.student.class_name || "—"}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-400">Angkatan</span>
                <span className="font-semibold text-slate-800">
                  {studentDetail.student.cohort || "—"}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-slate-400">Kontak Wali</span>
                <span className="font-semibold text-slate-800">
                  {studentDetail.student.guardian_phone || "—"}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <h4 className="font-heading text-sm font-bold text-slate-900">
                Riwayat Transaksi ({studentDetail.payments.length})
              </h4>
              {studentDetail.payments.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada transaksi pembayaran.</p>
              ) : (
                <div className="space-y-2">
                  {studentDetail.payments.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3 text-xs"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-slate-900">
                            {rupiah(p.amount + p.infaq_amount)}
                          </span>
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-[10px] uppercase font-mono px-2 py-0 rounded-full",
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
                        <p className="text-[11px] text-slate-500 mt-1">
                          {tanggalJam(p.created_at)}
                        </p>
                      </div>
                      {p.receipt_number && p.status === "confirmed" ? (
                        <Link to="/kuitansi/$nomor" params={{ nomor: p.receipt_number }}>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-8 rounded-full text-xs gap-1.5 text-emerald-700 border-emerald-200"
                          >
                            <Receipt className="h-3.5 w-3.5" />
                            <span className="font-mono">{p.receipt_number}</span>
                          </Button>
                        </Link>
                      ) : p.receipt_number ? (
                        <span className="font-mono text-[11px] text-slate-400 line-through">
                          {p.receipt_number}
                        </span>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Dialog Konfirmasi Pulihkan Arsip */}
      <ConfirmDialog
        isOpen={restoreTarget !== null}
        onClose={() => setRestoreTarget(null)}
        onConfirm={() => restoreTarget && restoreMut.mutate(restoreTarget)}
        title={restoreTarget ? confirmCopy[restoreTarget.type].title : "Pulihkan Data?"}
        message={restoreTarget ? confirmCopy[restoreTarget.type].message : ""}
        confirmLabel="Pulihkan"
        loading={restoreMut.isPending}
      />

      {/* Dialog Konfirmasi Hapus Permanen Pembayaran Dibatalkan */}
      <ConfirmDialog
        isOpen={deletePaymentTarget !== null}
        onClose={() => setDeletePaymentTarget(null)}
        onConfirm={() => deletePaymentTarget && deletePaymentMut.mutate(deletePaymentTarget.id)}
        title="Hapus Permanen Transaksi Dibatalkan?"
        message={
          deletePaymentTarget
            ? `Transaksi "${deletePaymentTarget.label}" beserta lampiran bukti pembayarannya (jika ada) akan dihapus permanen dari database dan tidak dapat dipulihkan kembali.`
            : ""
        }
        confirmLabel="Hapus Permanen"
        variant="danger"
        loading={deletePaymentMut.isPending}
      />
    </AppShell>
  );
}
