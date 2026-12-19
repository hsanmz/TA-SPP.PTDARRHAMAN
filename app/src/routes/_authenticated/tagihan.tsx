import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  Archive,
  Banknote,
  CalendarHeart,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  Plus,
  Receipt,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  listGroupedInvoices,
  listInvoicePayments,
  createNonSppInvoice,
  archiveInvoice,
  type GroupedInvoiceRow,
} from "@/lib/api/invoices";
import { listBillCategories } from "@/lib/api/entities";
import { createEvent } from "@/lib/api/events";
import { listStudentsMin } from "@/lib/api/students";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import PageHeaderCard from "@/components/shared/PageHeaderCard";
import ToolbarCard from "@/components/shared/ToolbarCard";
import PaginationControls from "@/components/shared/PaginationControls";
import PaymentStatusBadge from "@/components/shared/PaymentStatusBadge";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/tagihan")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Tagihan — PayPTD" },
      {
        name: "description",
        content: "Tagihan SPP otomatis dan tagihan non-SPP yang dibuat manual.",
      },
      { property: "og:title", content: "Tagihan — PayPTD" },
      { property: "og:description", content: "Tagihan SPP otomatis dan tagihan non-SPP manual." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TagihanRouteShell,
});

function TagihanRouteShell() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname !== "/tagihan" && pathname !== "/tagihan/") {
    return <Outlet />;
  }
  return <Tagihan />;
}

const PAGE_SIZE = 15;

const statusLabel: Record<string, string> = {
  unpaid: "Belum Bayar",
  partial: "Sebagian (Cicilan)",
  paid: "Lunas",
  cancelled: "Dibatalkan",
  archived: "Diarsipkan",
};

type TypeFilter = "all" | "non_spp" | "event";
type StatusFilter = "all" | "unpaid" | "partial" | "paid" | "cancelled";

const typeFilters: [TypeFilter, string][] = [
  ["all", "Semua Jenis"],
  ["non_spp", "Non-SPP"],
  ["event", "Kegiatan / Event"],
];

const statusFilters: [StatusFilter, string][] = [
  ["all", "Semua Status"],
  ["unpaid", "Belum Bayar"],
  ["partial", "Cicilan"],
  ["paid", "Lunas"],
  ["cancelled", "Dibatalkan"],
];

function Tagihan() {
  const { role, isAdmin, user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(false);
  const [openEvent, setOpenEvent] = useState(false);
  const [studentPickSearch, setStudentPickSearch] = useState("");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [archiveId, setArchiveId] = useState<string | null>(null);

  const [form, setForm] = useState({
    category_id: "",
    student_ids: [] as string[],
    title: "",
    amount: "",
    description: "",
    allow_installment: false,
    min_installment: "",
  });

  const [eventForm, setEventForm] = useState({
    category_id: "",
    name: "",
    description: "",
    total_amount: "",
    deadline: "",
    target: "all" as "all" | "class",
    class_names: [] as string[],
    allow_installment: true,
    min_installment: "",
  });

  const { data: students = [] } = useQuery({
    queryKey: ["students-min"],
    queryFn: () => listStudentsMin(),
  });

  const classOptions = Array.from(
    students.reduce((map, s) => {
      const cls = s.class_name?.trim();
      if (!cls) return map;
      const list = map.get(cls);
      if (list) list.push(s.id);
      else map.set(cls, [s.id]);
      return map;
    }, new Map<string, string[]>()),
  )
    .sort(([a], [b]) => a.localeCompare(b, "id", { numeric: true }))
    .map(([className, ids]) => ({ className, ids }));

  const { data: billCategories = [] } = useQuery({
    queryKey: ["bill-categories"],
    queryFn: () => listBillCategories(),
  });
  const activeCategories = billCategories.filter((c) => c.is_active);

  const { data, isPending, refetch, isFetching } = useQuery({
    queryKey: ["invoices", page, typeFilter, statusFilter, search],
    queryFn: () =>
      listGroupedInvoices({
        data: {
          page,
          pageSize: PAGE_SIZE,
          type: typeFilter,
          excludeSpp: true,
          status: statusFilter,
          search: search || undefined,
        },
      }),
  });

  const { data: detailPayments = [] } = useQuery({
    queryKey: ["invoice-payments", detailId],
    queryFn: () => (detailId ? listInvoicePayments({ data: { invoiceId: detailId } }) : []),
    enabled: detailId !== null,
  });

  const create = useMutation({
    mutationFn: () =>
      createNonSppInvoice({
        data: {
          student_ids: form.student_ids,
          title: form.title.trim(),
          amount: Number(form.amount) || 0,
          description: form.description.trim() || undefined,
          allow_installment: form.allow_installment,
          min_installment:
            form.allow_installment && Number(form.min_installment) > 0
              ? Number(form.min_installment)
              : null,
        },
      }),
    onSuccess: (res) => {
      toast.success(`Tagihan non-SPP berhasil dibuat untuk ${res.count} santri`);
      setOpen(false);
      setStudentPickSearch("");
      setForm({
        category_id: "",
        student_ids: [],
        title: "",
        amount: "",
        description: "",
        allow_installment: false,
        min_installment: "",
      });
      void qc.invalidateQueries({ queryKey: ["invoices"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const createEv = useMutation({
    mutationFn: () =>
      createEvent({
        data: {
          name: eventForm.name.trim(),
          description: eventForm.description.trim() || undefined,
          total_amount: Number(eventForm.total_amount) || 0,
          deadline: eventForm.deadline || null,
          target: eventForm.target,
          class_names: eventForm.target === "class" ? eventForm.class_names : undefined,
          allow_installment: eventForm.allow_installment,
          min_installment:
            eventForm.allow_installment && Number(eventForm.min_installment) > 0
              ? Number(eventForm.min_installment)
              : null,
        },
      }),
    onSuccess: (res) => {
      toast.success(`Event berhasil dibuat untuk ${res.count} santri aktif`);
      setOpenEvent(false);
      setEventForm({
        category_id: "",
        name: "",
        description: "",
        total_amount: "",
        deadline: "",
        target: "all",
        class_names: [],
        allow_installment: true,
        min_installment: "",
      });
      void qc.invalidateQueries({ queryKey: ["invoices"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const archive = useMutation({
    mutationFn: (id: string) => archiveInvoice({ data: { id } }),
    onSuccess: (res) => {
      toast.success(
        res.deleted
          ? "Tagihan dihapus permanen (belum ada uang masuk)"
          : "Tagihan diarsipkan (soft delete) ke menu Arsip",
      );
      setArchiveId(null);
      void qc.invalidateQueries({ queryKey: ["invoices"] });
      void qc.invalidateQueries({ queryKey: ["invoices-archived"] });
      void qc.invalidateQueries({ queryKey: ["student-invoices"] });
      void qc.invalidateQueries({ queryKey: ["payments"] });
      void qc.invalidateQueries({ queryKey: ["payments-voided"] });
      void qc.invalidateQueries({ queryKey: ["beranda-admin"] });
      void qc.invalidateQueries({ queryKey: ["laporan"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const nama = (id: string) => {
    const s = students.find((st) => st.id === id);
    return s ? `${s.full_name} (${s.nis})` : id.slice(0, 8);
  };

  const getStudent = (id: string) => students.find((st) => st.id === id);

  const rows = data?.rows ?? [];
  const totalInvoices = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(totalInvoices / PAGE_SIZE));

  const unpaidCount = data?.summary.unpaidOrPartialCount ?? 0;
  const paidCount = data?.summary.paidCount ?? 0;
  const totalNominal = data?.summary.totalTarget ?? 0;

  if (role && !isAdmin) {
    return (
      <AppShell role="parent" title="Tagihan" user={user}>
        <EmptyState
          icon={FileText}
          title="Halaman ini hanya untuk admin"
          description="Anda masuk sebagai orang tua. Tagihan anak Anda dapat dilihat langsung di halaman Beranda."
        />
      </AppShell>
    );
  }

  return (
    <AppShell role={role === "superadmin" ? "superadmin" : "admin"} title="Tagihan" user={user}>
      <div className="space-y-6 animate-fade-in">
        {/* PageHeaderCard ala project-ppdb */}
        <PageHeaderCard
          title="Manajemen Tagihan"
          description="Monitoring tagihan SPP bulanan otomatis, tagihan non-SPP, dan kegiatan santri."
          loading={isPending}
          docKey="spp-tagihan"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                onClick={() => setOpenEvent(true)}
                className="h-10 rounded-full px-4 text-xs sm:text-sm font-semibold gap-1.5 bg-white shadow-sm"
              >
                <CalendarHeart className="h-4 w-4 text-purple-600" />
                <span>Buat Event</span>
              </Button>
              <Button
                onClick={() => setOpen(true)}
                className="h-10 rounded-full px-4 text-xs sm:text-sm font-semibold gap-1.5 shadow-sm"
              >
                <Plus className="h-4 w-4" />
                <span>Tagihan Non-SPP</span>
              </Button>
            </div>
          }
          blocks={[
            {
              icon: FileText,
              label: "Total Tagihan",
              value: `${totalInvoices} tagihan`,
              active: true,
            },
            {
              icon: Clock,
              label: "Belum Lunas",
              value: `${unpaidCount} tagihan`,
              active: unpaidCount > 0,
              pulse: unpaidCount > 0,
            },
            {
              icon: CheckCircle2,
              label: "Lunas",
              value: `${paidCount} tagihan`,
              active: paidCount > 0,
            },
            {
              icon: Banknote,
              label: "Total Target",
              value: rupiah(totalNominal),
              active: true,
            },
          ]}
        />

        {/* Filter Bar Kategori & Status */}
        <div className="flex flex-col gap-3">
          {/* Status Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-500 mr-1">Status:</span>
            {statusFilters.map(([key, label]) => (
              <Button
                key={key}
                size="sm"
                variant={statusFilter === key ? "default" : "outline"}
                className={cn(
                  "h-8 rounded-full text-xs px-3 font-semibold transition-all cursor-pointer",
                  statusFilter === key
                    ? "bg-emerald-primary text-white shadow-xs"
                    : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50",
                )}
                onClick={() => {
                  setStatusFilter(key);
                  setPage(1);
                }}
              >
                {label}
              </Button>
            ))}
          </div>

          {/* Kategori Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-500 mr-1">Jenis:</span>
            {typeFilters.map(([key, label]) => (
              <Button
                key={key}
                size="sm"
                variant={typeFilter === key ? "default" : "outline"}
                className={cn(
                  "h-8 rounded-full text-xs px-3 font-semibold transition-all cursor-pointer",
                  typeFilter === key
                    ? "bg-slate-900 text-white shadow-xs"
                    : "bg-white border-slate-200 text-slate-700 hover:bg-slate-50",
                )}
                onClick={() => {
                  setTypeFilter(key);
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
          searchPlaceholder="Cari nama siswa, NIS, atau judul tagihan..."
          onRefresh={() => void refetch()}
          refreshing={isFetching}
        />

        {/* Table Data Tagihan — Tanpa scroll horizontal di desktop & mobile */}
        <Card className="overflow-hidden rounded-2xl border-slate-100 bg-white shadow-sm">
          <CardContent className="p-0">
            <div className="hidden md:block">
              <table className="w-full text-sm">
                <thead className="bg-emerald-primary/5 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Tagihan</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Jenis</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Target & Progres</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Status</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Dibuat</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isPending ? (
                    Array.from({ length: 6 }).map((_, idx) => (
                      <tr key={idx} className="animate-pulse">
                        <td colSpan={5} className="py-4 px-4 h-14 bg-slate-50/50" />
                      </tr>
                    ))
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-12">
                        <EmptyState
                          icon={FileText}
                          title={search ? "Tidak ada tagihan yang cocok" : "Belum ada data tagihan"}
                          description={
                            search
                              ? "Coba kata kunci pencarian lain atau sesuaikan filter status dan jenis."
                              : "Tagihan SPP bulanan dibuat otomatis di Beranda atau buat tagihan non-SPP manual."
                          }
                          actionLabel={search ? undefined : "Buat Tagihan Non-SPP"}
                          onAction={search ? undefined : () => setOpen(true)}
                        />
                      </td>
                    </tr>
                  ) : (
                    rows.map((i) => {
                      const openRowDetail = () => {
                        if (i.type === "spp") {
                          setDetailId(i.id);
                        } else {
                          void navigate({
                            to: "/tagihan/$tagihanId",
                            params: { tagihanId: i.id },
                          });
                        }
                      };

                      return (
                        <tr
                          key={`${i.type}-${i.id}`}
                          className="hover:bg-slate-50/80 cursor-pointer transition-colors group"
                          onClick={openRowDetail}
                        >
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors">
                                {i.title}
                              </span>
                              {i.isGroup && (
                                <ChevronRight className="h-3.5 w-3.5 text-slate-300 group-hover:text-emerald-600 transition-colors" />
                              )}
                            </div>
                            {i.isGroup ? (
                              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground mt-0.5">
                                <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                                  <Users className="h-3 w-3 text-slate-400" />
                                  {i.studentCount} santri
                                </span>
                                <span>· {rupiah(i.unitAmount)} / santri</span>
                                {i.paidCount > 0 && (
                                  <span className="text-emerald-700 font-medium">
                                    · {i.paidCount}/{i.studentCount} lunas
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="text-xs text-muted-foreground mt-0.5">
                                {i.student_name ?? (i.student_id ? nama(i.student_id) : "Santri")}
                                {i.student_nis && (
                                  <span className="font-mono text-slate-500 ml-1">
                                    · NIS {i.student_nis}
                                  </span>
                                )}
                                {i.class_name && (
                                  <span className="text-slate-400 ml-1">
                                    · Kelas {i.class_name}
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <Badge
                              variant="outline"
                              className={cn(
                                "text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full",
                                i.type === "spp"
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                  : i.type === "event"
                                    ? "border-purple-200 bg-purple-50 text-purple-800"
                                    : "border-blue-200 bg-blue-50 text-blue-800",
                              )}
                            >
                              {i.type === "spp"
                                ? "SPP Bulanan"
                                : i.type === "event"
                                  ? "Kegiatan"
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
                            <PaymentStatusBadge status={i.status} label={statusLabel[i.status]} />
                          </td>

                          <td className="py-3.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                            <div>{tanggal(i.created_at)}</div>
                            {i.allow_installment && (
                              <span className="inline-block mt-0.5 text-[10px] text-amber-700 font-medium">
                                Cicilan
                                {i.min_installment ? ` min. ${rupiah(i.min_installment)}` : ""}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Card View */}
            <div className="divide-y divide-slate-100 md:hidden">
              {isPending ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="p-4 h-24 animate-pulse bg-slate-50/50" />
                ))
              ) : rows.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={FileText}
                    title={search ? "Tidak ada tagihan yang cocok" : "Belum ada data tagihan"}
                    description={
                      search
                        ? "Coba kata kunci pencarian lain."
                        : "Buat tagihan Non-SPP atau Event baru."
                    }
                    actionLabel={search ? undefined : "Buat Tagihan Non-SPP"}
                    onAction={search ? undefined : () => setOpen(true)}
                  />
                </div>
              ) : (
                rows.map((i) => (
                  <button
                    key={`${i.type}-${i.id}`}
                    type="button"
                    onClick={() =>
                      i.type === "spp"
                        ? setDetailId(i.id)
                        : void navigate({ to: "/tagihan/$tagihanId", params: { tagihanId: i.id } })
                    }
                    className="w-full text-left p-4 space-y-2.5 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">{i.title}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {i.isGroup
                            ? `${i.studentCount} santri · ${rupiah(i.unitAmount)}/santri`
                            : (i.student_name ?? "Santri")}
                        </div>
                      </div>
                      <PaymentStatusBadge status={i.status} label={statusLabel[i.status]} />
                    </div>
                    <div className="space-y-1">
                      <Progress value={i.progressPct} className="h-1.5" />
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-600">
                        <span>Terkumpul {rupiah(i.totalPaid)}</span>
                        <span>
                          {rupiah(i.totalTarget)} ({i.progressPct}%)
                        </span>
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>

            {!isPending && rows.length > 0 && (
              <PaginationControls page={page} totalPages={totalPages} onPageChange={setPage} />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal Buat Tagihan Non-SPP (1 atau Beberapa Siswa) */}
      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Buat Tagihan Non-SPP"
        footer={
          <>
            <Button
              variant="ghost"
              className="rounded-full"
              onClick={() => setOpen(false)}
              disabled={create.isPending}
            >
              Batal
            </Button>
            <Button
              className="rounded-full px-5"
              onClick={() => create.mutate()}
              disabled={
                create.isPending ||
                form.student_ids.length === 0 ||
                !form.title.trim() ||
                Number(form.amount) <= 0 ||
                Number(form.amount) > MAX_AMOUNT
              }
            >
              {create.isPending
                ? "Menyimpan..."
                : `Simpan Tagihan (${form.student_ids.length} santri)`}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs font-semibold text-slate-700">
                Pilih Santri ({form.student_ids.length} dipilih)
              </Label>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                  onClick={() => setForm({ ...form, student_ids: students.map((s) => s.id) })}
                >
                  Pilih Semua
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  className="font-semibold text-slate-500 hover:underline cursor-pointer"
                  onClick={() => setForm({ ...form, student_ids: [] })}
                >
                  Kosongkan
                </button>
              </div>
            </div>
            {classOptions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-500 font-medium mr-0.5">Per Kelas:</span>
                {classOptions.map(({ className, ids }) => {
                  const selectedSet = new Set(form.student_ids);
                  const allInClassSelected =
                    ids.length > 0 && ids.every((id) => selectedSet.has(id));
                  return (
                    <button
                      key={className}
                      type="button"
                      onClick={() => {
                        const next = new Set(form.student_ids);
                        if (allInClassSelected) {
                          for (const id of ids) next.delete(id);
                        } else {
                          for (const id of ids) next.add(id);
                        }
                        setForm({ ...form, student_ids: Array.from(next) });
                      }}
                      className={cn(
                        "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer",
                        allInClassSelected
                          ? "border-emerald-primary bg-emerald-primary text-white"
                          : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/60",
                      )}
                    >
                      Kelas {className} ({ids.length})
                    </button>
                  );
                })}
              </div>
            )}
            <Input
              placeholder="Cari nama atau NIS santri..."
              className="rounded-xl h-9 text-xs"
              value={studentPickSearch}
              onChange={(e) => setStudentPickSearch(e.target.value)}
            />
            <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-slate-50/40">
              {students
                .filter((s) => {
                  const q = studentPickSearch.toLowerCase();
                  return (
                    !q ||
                    s.full_name.toLowerCase().includes(q) ||
                    s.nis.toLowerCase().includes(q) ||
                    (s.class_name ?? "").toLowerCase().includes(q)
                  );
                })
                .map((s) => {
                  const checked = form.student_ids.includes(s.id);
                  return (
                    <label
                      key={s.id}
                      className="flex items-center gap-2.5 px-3 py-2 text-xs cursor-pointer hover:bg-white transition-colors"
                    >
                      <input
                        type="checkbox"
                        className="rounded border-slate-300 text-emerald-primary focus:ring-emerald-primary h-4 w-4"
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...form.student_ids, s.id]
                            : form.student_ids.filter((id) => id !== s.id);
                          setForm({ ...form, student_ids: next });
                        }}
                      />
                      <span className="font-medium text-slate-900">{s.full_name}</span>
                      <span className="font-mono text-slate-500 ml-auto text-[11px]">
                        {s.nis} {s.class_name ? `· ${s.class_name}` : ""}
                      </span>
                    </label>
                  );
                })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs font-semibold text-slate-700">
                Kategori Tagihan (Opsional)
              </Label>
              <Link
                to="/pengaturan"
                className="text-[11px] font-medium text-emerald-700 hover:underline"
              >
                Kelola Kategori
              </Link>
            </div>
            <Select
              value={form.category_id || "manual"}
              onValueChange={(val) => {
                if (val === "manual") {
                  setForm({ ...form, category_id: "" });
                  return;
                }
                const cat = activeCategories.find((c) => c.id === val);
                setForm({
                  ...form,
                  category_id: val,
                  title: cat ? cat.name : form.title,
                  amount:
                    cat?.default_amount && cat.default_amount > 0
                      ? String(cat.default_amount)
                      : form.amount,
                });
              }}
            >
              <SelectTrigger className="rounded-xl">
                <SelectValue placeholder="Pilih dari kategori pengaturan atau isi manual" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">Input Manual (Custom)</SelectItem>
                {activeCategories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    [{cat.code}] {cat.name}
                    {cat.default_amount ? ` — ${rupiah(cat.default_amount)}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="title" className="text-xs font-semibold text-slate-700">
              Nama Tagihan
            </Label>
            <Input
              id="title"
              placeholder="Contoh: Seragam Santri Baru, Kitab Kuning, dll."
              className="rounded-xl"
              maxLength={MAX_TITLE}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="amount" className="text-xs font-semibold text-slate-700">
              Nominal Tagihan per Santri
            </Label>
            <CurrencyInput
              id="amount"
              placeholder="0"
              className="rounded-xl font-mono"
              maxLength={9}
              value={Number(form.amount) || 0}
              onValueChange={(val) => setForm({ ...form, amount: val > 0 ? String(val) : "" })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description" className="text-xs font-semibold text-slate-700">
              Keterangan / Catatan (Opsional)
            </Label>
            <Input
              id="description"
              placeholder="Catatan tambahan untuk wali murid..."
              className="rounded-xl"
              maxLength={MAX_NOTE}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-700 font-medium cursor-pointer pt-1">
            <input
              type="checkbox"
              className="rounded border-slate-300 text-emerald-primary focus:ring-emerald-primary h-4 w-4"
              checked={form.allow_installment}
              onChange={(e) => setForm({ ...form, allow_installment: e.target.checked })}
            />
            Boleh dibayar secara cicilan / bertahap
          </label>

          {form.allow_installment && (
            <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
              <Label htmlFor="min_installment" className="text-xs font-semibold text-slate-700">
                Minimal Cicilan per Bayar (Opsional)
              </Label>
              <CurrencyInput
                id="min_installment"
                placeholder="50.000"
                className="rounded-xl font-mono bg-white"
                maxLength={9}
                value={Number(form.min_installment) || 0}
                onValueChange={(val) =>
                  setForm({ ...form, min_installment: val > 0 ? String(val) : "" })
                }
              />
              <p className="text-[11px] text-amber-800">
                Jika sisa tagihan di bawah atau sama dengan minimal cicilan, wajib dilunasi
                sekaligus.
              </p>
            </div>
          )}
        </div>
      </Modal>

      {/* Modal Buat Tagihan Event */}
      <Modal
        isOpen={openEvent}
        onClose={() => setOpenEvent(false)}
        title="Buat Tagihan Event"
        footer={
          <>
            <Button
              variant="ghost"
              className="rounded-full"
              onClick={() => setOpenEvent(false)}
              disabled={createEv.isPending}
            >
              Batal
            </Button>
            <Button
              className="rounded-full px-5"
              onClick={() => createEv.mutate()}
              disabled={
                createEv.isPending ||
                !eventForm.name.trim() ||
                Number(eventForm.total_amount) <= 0 ||
                Number(eventForm.total_amount) > MAX_AMOUNT ||
                (eventForm.target === "class" && eventForm.class_names.length === 0)
              }
            >
              {createEv.isPending ? "Membuat Event..." : "Buat Tagihan Event"}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-xs font-semibold text-slate-700">Target Santri Aktif</Label>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant={eventForm.target === "all" ? "default" : "outline"}
                className={cn(
                  "h-8 rounded-full text-xs font-semibold",
                  eventForm.target === "all" ? "bg-emerald-primary text-white" : "bg-white",
                )}
                onClick={() => setEventForm({ ...eventForm, target: "all", class_names: [] })}
              >
                Seluruh Santri Aktif
              </Button>
              <Button
                type="button"
                size="sm"
                variant={eventForm.target === "class" ? "default" : "outline"}
                className={cn(
                  "h-8 rounded-full text-xs font-semibold",
                  eventForm.target === "class" ? "bg-emerald-primary text-white" : "bg-white",
                )}
                onClick={() => setEventForm({ ...eventForm, target: "class" })}
              >
                Pilih per Kelas
              </Button>
            </div>
            {eventForm.target === "class" && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                {classOptions.length === 0 ? (
                  <p className="text-xs text-slate-500">Belum ada data kelas pada santri.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {classOptions.map(({ className, ids }) => {
                      const active = eventForm.class_names.includes(className);
                      return (
                        <button
                          key={className}
                          type="button"
                          onClick={() => {
                            const next = active
                              ? eventForm.class_names.filter((c) => c !== className)
                              : [...eventForm.class_names, className];
                            setEventForm({ ...eventForm, class_names: next });
                          }}
                          className={cn(
                            "rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer",
                            active
                              ? "border-emerald-primary bg-emerald-primary text-white"
                              : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300",
                          )}
                        >
                          Kelas {className} ({ids.length})
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label className="text-xs font-semibold text-slate-700">
                Kategori Tagihan (Opsional)
              </Label>
              <Link
                to="/pengaturan"
                className="text-[11px] font-medium text-emerald-700 hover:underline"
              >
                Kelola Kategori
              </Link>
            </div>
            <Select
              value={eventForm.category_id || "manual"}
              onValueChange={(val) => {
                if (val === "manual") {
                  setEventForm({ ...eventForm, category_id: "" });
                  return;
                }
                const cat = activeCategories.find((c) => c.id === val);
                setEventForm({
                  ...eventForm,
                  category_id: val,
                  name: cat ? cat.name : eventForm.name,
                  total_amount:
                    cat?.default_amount && cat.default_amount > 0
                      ? String(cat.default_amount)
                      : eventForm.total_amount,
                });
              }}
            >
              <SelectTrigger className="rounded-xl">
                <SelectValue placeholder="Pilih dari kategori pengaturan atau isi manual" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="manual">Input Manual (Custom)</SelectItem>
                {activeCategories.map((cat) => (
                  <SelectItem key={cat.id} value={cat.id}>
                    [{cat.code}] {cat.name}
                    {cat.default_amount ? ` — ${rupiah(cat.default_amount)}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ev-name" className="text-xs font-semibold text-slate-700">
              Nama Event / Kegiatan
            </Label>
            <Input
              id="ev-name"
              placeholder="Contoh: Rihlah Akhir Tahun, Wisuda Santri, dll."
              className="rounded-xl"
              maxLength={MAX_TITLE}
              value={eventForm.name}
              onChange={(e) => setEventForm({ ...eventForm, name: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="ev-amount" className="text-xs font-semibold text-slate-700">
                Biaya per Santri
              </Label>
              <CurrencyInput
                id="ev-amount"
                placeholder="0"
                className="rounded-xl font-mono"
                maxLength={9}
                value={Number(eventForm.total_amount) || 0}
                onValueChange={(val) =>
                  setEventForm({ ...eventForm, total_amount: val > 0 ? String(val) : "" })
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="ev-deadline" className="text-xs font-semibold text-slate-700">
                Batas Waktu (Opsional)
              </Label>
              <Input
                id="ev-deadline"
                type="date"
                className="rounded-xl"
                value={eventForm.deadline}
                onChange={(e) => setEventForm({ ...eventForm, deadline: e.target.value })}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ev-desc" className="text-xs font-semibold text-slate-700">
              Keterangan (Opsional)
            </Label>
            <Input
              id="ev-desc"
              placeholder="Rincian kegiatan untuk wali santri..."
              className="rounded-xl"
              maxLength={MAX_NOTE}
              value={eventForm.description}
              onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-700 font-medium cursor-pointer pt-1">
            <input
              type="checkbox"
              className="rounded border-slate-300 text-emerald-primary focus:ring-emerald-primary h-4 w-4"
              checked={eventForm.allow_installment}
              onChange={(e) => setEventForm({ ...eventForm, allow_installment: e.target.checked })}
            />
            Boleh dibayar secara cicilan / bertahap
          </label>

          {eventForm.allow_installment && (
            <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50/50 p-3">
              <Label htmlFor="ev-min" className="text-xs font-semibold text-slate-700">
                Minimal Cicilan per Bayar (Opsional)
              </Label>
              <CurrencyInput
                id="ev-min"
                placeholder="50.000"
                className="rounded-xl font-mono bg-white"
                maxLength={9}
                value={Number(eventForm.min_installment) || 0}
                onValueChange={(val) =>
                  setEventForm({
                    ...eventForm,
                    min_installment: val > 0 ? String(val) : "",
                  })
                }
              />
              <p className="text-[11px] text-amber-800">
                Jika sisa tagihan di bawah atau sama dengan minimal cicilan, wajib dilunasi
                sekaligus.
              </p>
            </div>
          )}
        </div>
      </Modal>

      {/* Modal Detail Tagihan & Riwayat Pembayaran (SPP) */}
      {detailId && (
        <DetailDialog
          invoice={rows.find((i) => i.id === detailId) ?? null}
          payments={detailPayments}
          onArchive={(id) => {
            setDetailId(null);
            setArchiveId(id);
          }}
          onOpenChange={(open) => !open && setDetailId(null)}
        />
      )}

      {/* Dialog Konfirmasi Arsipkan */}
      <ConfirmDialog
        isOpen={archiveId !== null}
        onClose={() => setArchiveId(null)}
        onConfirm={() => archiveId && archive.mutate(archiveId)}
        title="Hapus / Arsipkan Tagihan?"
        message="Jika belum ada uang masuk (confirmed) maupun pembayaran dibatalkan (voided), tagihan akan dihapus permanen. Jika sudah ada, tagihan akan diarsipkan (soft delete) ke menu Arsip."
        confirmLabel="Hapus / Arsipkan"
        variant="destructive"
        loading={archive.isPending}
      />
    </AppShell>
  );
}

function DetailDialog({
  invoice,
  payments,
  onArchive,
  onOpenChange,
}: {
  invoice: GroupedInvoiceRow | null;
  payments: {
    id: string;
    amount: number;
    infaq_amount: number;
    status: string;
    method: string;
    created_at: Date;
    receipt_number: string | null;
    reject_reason: string | null;
    void_reason: string | null;
  }[];
  onArchive: (id: string) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const pct = invoice?.progressPct ?? 0;

  return (
    <Modal
      isOpen
      onClose={() => onOpenChange(false)}
      title={invoice?.title ?? "Detail Tagihan"}
      size="lg"
      footer={
        <div className="flex items-center justify-between w-full gap-2">
          {invoice ? (
            <Button
              variant="outline"
              className="rounded-full text-rose-danger border-rose-200 hover:bg-rose-50 gap-1.5"
              onClick={() => onArchive(invoice.id)}
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Arsipkan</span>
            </Button>
          ) : (
            <span />
          )}
          <Button variant="outline" className="rounded-full" onClick={() => onOpenChange(false)}>
            Tutup
          </Button>
        </div>
      }
    >
      {!invoice ? (
        <p className="text-sm text-muted-foreground">Tagihan tidak ditemukan pada halaman ini.</p>
      ) : (
        <div className="space-y-5">
          {/* Status & Ringkasan Nominal */}
          <div className="rounded-2xl border border-slate-150 bg-slate-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <PaymentStatusBadge status={invoice.status} label={statusLabel[invoice.status]} />
              <span className="text-xs text-muted-foreground">
                Dibuat: {tanggal(invoice.created_at)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-1">
              <div>
                <p className="text-xs text-muted-foreground font-medium">Total Tagihan</p>
                <p className="text-xl font-bold font-mono text-slate-900 mt-0.5">
                  {rupiah(invoice.totalTarget)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted-foreground font-medium">Sudah Dibayar</p>
                <p className="text-xl font-bold font-mono text-emerald-primary mt-0.5">
                  {rupiah(invoice.totalPaid)}
                </p>
              </div>
            </div>

            <div className="space-y-1 pt-1">
              <Progress value={pct} className="h-2" />
              <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                <span>Progres Pelunasan</span>
                <span>{pct}%</span>
              </div>
            </div>

            {invoice.description && (
              <p className="text-xs text-slate-600 border-t border-slate-200/60 pt-2.5">
                <span className="font-semibold text-slate-700">Keterangan:</span>{" "}
                {invoice.description}
              </p>
            )}
          </div>

          {/* Riwayat Pembayaran */}
          <div className="space-y-2.5">
            <h4 className="font-heading font-bold text-sm text-slate-900 flex items-center gap-1.5">
              <Receipt className="h-4 w-4 text-emerald-primary" />
              <span>Riwayat Transaksi Masuk</span>
            </h4>

            {payments.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center text-xs text-slate-400">
                Belum ada transaksi pembayaran untuk tagihan ini.
              </div>
            ) : (
              <div className="space-y-2">
                {payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-xl border border-slate-150 bg-white p-3 shadow-xs hover:border-emerald-200 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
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
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5">
                        {tanggalJam(p.created_at)} · Status:{" "}
                        <span className="font-semibold">{statusLabel[p.status] ?? p.status}</span>
                      </p>
                      {(p.reject_reason || p.void_reason) && (
                        <p className="text-[11px] text-rose-danger mt-0.5">
                          Alasan: {p.reject_reason || p.void_reason}
                        </p>
                      )}
                    </div>

                    {p.receipt_number && p.status === "confirmed" ? (
                      <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs rounded-full gap-1 text-emerald-700 border-emerald-200 hover:bg-emerald-50 shrink-0"
                      >
                        <Link to="/kuitansi/$nomor" params={{ nomor: p.receipt_number }}>
                          <Receipt className="h-3.5 w-3.5" />
                          <span>Kuitansi {p.receipt_number}</span>
                        </Link>
                      </Button>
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
      )}
    </Modal>
  );
}
