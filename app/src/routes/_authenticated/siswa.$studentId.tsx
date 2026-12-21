import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  ArrowLeft,
  CalendarDays,
  FileText,
  GraduationCap,
  Pencil,
  Phone,
  School,
  Trash2,
  UserCheck,
  UserRound,
  Wallet,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { archiveStudent, getStudent, saveStudent } from "@/lib/api/students";
import { detailStudentInvoices } from "@/lib/api/invoices";
import { useAuth } from "@/lib/useAuth";
import { rupiah, tanggal, BULAN } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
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
import { Spinner } from "@/components/ui/spinner";
import PageHeaderCard from "@/components/shared/PageHeaderCard";
import PaymentStatusBadge from "@/components/shared/PaymentStatusBadge";
import {
  MAX_NAME,
  PHONE_MAX_INPUT,
  isValidPhone,
  onlyDigits,
  onlyPhoneChars,
} from "@/lib/validation";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/siswa/$studentId")({
  ssr: false,
  head: ({ params }) => ({
    meta: [
      { title: `Detail Siswa — PayPTD` },
      { name: "description", content: `Riwayat SPP dan tagihan santri ${params.studentId}.` },
      { property: "og:title", content: "Detail Siswa — PayPTD" },
      { property: "og:description", content: "Riwayat SPP dan tagihan santri." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SiswaDetail,
});

type Student = {
  id: string;
  nis: string;
  full_name: string;
  gender: string | null;
  class_name: string | null;
  grade_level: number | null;
  cohort: string | null;
  status: "active" | "graduated" | "inactive";
  guardian_phone: string | null;
};

type Invoice = {
  id: string;
  type: "spp" | "non_spp" | "event";
  title: string;
  event_id: string | null;
  period_month: number | null;
  period_year: number | null;
  amount: number;
  paid_amount: number;
  status: "unpaid" | "partial" | "paid" | "cancelled";
  created_at: Date;
};

const GANJIL = [7, 8, 9, 10, 11, 12];
const GENAP = [1, 2, 3, 4, 5, 6];

const STATUS_LABEL: Record<Invoice["status"], string> = {
  unpaid: "Belum Bayar",
  partial: "Cicilan",
  paid: "Lunas",
  cancelled: "Dibatalkan",
};

const TYPE_LABEL: Record<Invoice["type"], string> = {
  spp: "SPP Bulanan",
  non_spp: "Non-SPP",
  event: "Kegiatan / Event",
};

function SiswaDetail() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { role, isAdmin, user } = useAuth();
  const { studentId } = Route.useParams();
  const currentYear = new Date().getFullYear();
  const [year, setYear] = useState(currentYear);
  const [editOpen, setEditOpen] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [form, setForm] = useState({
    nis: "",
    full_name: "",
    gender: "",
    class_name: "",
    grade_level: "",
    cohort: "",
    status: "active" as Student["status"],
    guardian_phone: "",
  });

  const { data: student, isLoading } = useQuery({
    queryKey: ["student", studentId],
    queryFn: () => getStudent({ data: { id: studentId } }),
  });

  const { data: invoices = [] } = useQuery({
    queryKey: ["student-invoices", studentId],
    queryFn: () => detailStudentInvoices({ data: { studentId } }),
  });

  const saveEdit = useMutation({
    mutationFn: () =>
      saveStudent({
        data: {
          id: studentId,
          nis: form.nis.trim(),
          full_name: form.full_name.trim(),
          gender: form.gender === "L" || form.gender === "P" ? form.gender : null,
          class_name: form.class_name || null,
          grade_level: form.grade_level ? Number(form.grade_level) : null,
          cohort: form.cohort || null,
          status: form.status,
          guardian_phone: form.guardian_phone || null,
        },
      }),
    onSuccess: () => {
      toast.success("Data siswa diperbarui");
      setEditOpen(false);
      void qc.invalidateQueries({ queryKey: ["student", studentId] });
      void qc.invalidateQueries({ queryKey: ["students"] });
      void qc.invalidateQueries({ queryKey: ["students-min"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeStudent = useMutation({
    mutationFn: () => archiveStudent({ data: { id: studentId } }),
    onSuccess: (res) => {
      toast.success(
        res.deleted
          ? "Siswa dihapus permanen (belum ada transaksi)"
          : "Siswa diarsipkan (soft delete) ke menu Arsip",
      );
      void qc.invalidateQueries({ queryKey: ["students"] });
      void qc.invalidateQueries({ queryKey: ["students-min"] });
      void qc.invalidateQueries({ queryKey: ["archive-counts"] });
      void qc.invalidateQueries({ queryKey: ["students-archived"] });
      void qc.invalidateQueries({ queryKey: ["parents"] });
      void qc.invalidateQueries({ queryKey: ["parent-students"] });
      void qc.invalidateQueries({ queryKey: ["invoices"] });
      void qc.invalidateQueries({ queryKey: ["invoices-archived"] });
      void qc.invalidateQueries({ queryKey: ["payments"] });
      void qc.invalidateQueries({ queryKey: ["payments-voided"] });
      void qc.invalidateQueries({ queryKey: ["beranda-admin"] });
      void qc.invalidateQueries({ queryKey: ["laporan"] });
      void navigate({ to: res.deleted ? "/siswa" : "/arsip" });
    },
    onError: (e: Error) => {
      toast.error(e.message);
      setConfirmArchive(false);
    },
  });

  const openEditModal = (s: Student) => {
    setForm({
      nis: s.nis,
      full_name: s.full_name,
      gender: s.gender ?? "",
      class_name: s.class_name ?? "",
      grade_level: s.grade_level ? String(s.grade_level) : "",
      cohort: s.cohort ?? "",
      status: s.status,
      guardian_phone: s.guardian_phone ?? "",
    });
    setEditOpen(true);
  };

  const yearInvoices = invoices.filter((i) => i.period_year === null || i.period_year === year);

  const availableYears = [
    ...new Set([
      currentYear,
      currentYear - 1,
      ...invoices.map((i) => i.period_year).filter((y): y is number => typeof y === "number"),
    ]),
  ].sort((a, b) => b - a);

  const sppByMonth = (m: number) =>
    yearInvoices.find((i) => i.type === "spp" && i.period_month === m && i.period_year === year);

  const cell = (m: number) => {
    const inv = sppByMonth(m);
    if (!inv) {
      return (
        <div className="flex flex-col items-center gap-1 rounded-xl border border-slate-100 bg-slate-50/60 p-3 text-center">
          <p className="text-xs font-semibold text-slate-500">{BULAN[m - 1]}</p>
          <p className="text-xs text-slate-400 font-mono">—</p>
        </div>
      );
    }
    const isPaid = inv.status === "paid";
    const isPartial = inv.status === "partial";
    const isCancelled = inv.status === "cancelled";

    return (
      <div
        className={cn(
          "flex flex-col items-center gap-1 rounded-xl border p-3 text-center transition-all",
          isPaid
            ? "border-emerald-200 bg-emerald-50/50 text-emerald-800"
            : isPartial
              ? "border-amber-200 bg-amber-50/50 text-amber-800"
              : isCancelled
                ? "border-slate-200 bg-slate-50 text-slate-400"
                : "border-slate-150 bg-white text-slate-700 shadow-2xs",
        )}
      >
        <p className="text-xs font-semibold">{BULAN[m - 1]}</p>
        <span
          className={cn(
            "text-xs font-bold font-mono",
            isPaid
              ? "text-emerald-700"
              : isPartial
                ? "text-amber-700"
                : isCancelled
                  ? "text-rose-500 line-through"
                  : "text-slate-500",
          )}
        >
          {isPaid ? "Lunas" : isPartial ? "Cicilan" : isCancelled ? "Batal" : "Belum"}
        </span>
        <p className="text-[10px] tabular-nums font-mono text-slate-500">
          {rupiah(inv.paid_amount)}
        </p>
      </div>
    );
  };

  if (isLoading) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Spinner size="lg" />
      </div>
    );
  }

  if (role && !isAdmin) {
    return (
      <AppShell role="parent" title="Detail Siswa" user={user}>
        <EmptyState
          icon={UserRound}
          title="Halaman ini hanya untuk admin"
          description="Anda masuk sebagai orang tua. Detail data siswa hanya bisa diakses oleh admin sekolah."
        />
      </AppShell>
    );
  }

  if (!student) return null;

  const s = student as Student;
  const tagihanLain = yearInvoices.filter((i) => i.type !== "spp");

  return (
    <AppShell role={role === "superadmin" ? "superadmin" : "admin"} title={s.full_name} user={user}>
      <div className="space-y-6 animate-fade-in">
        {/* PageHeaderCard ala project-ppdb */}
        <PageHeaderCard
          title={s.full_name}
          description={`Biodata lengkap santri, status akademik, pemetaan tagihan SPP 12 bulan, dan riwayat tagihan kegiatan.`}
          docKey="spp-detail-siswa"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => openEditModal(s)}
                className="h-9 rounded-full px-3.5 text-xs font-semibold gap-1.5 bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmArchive(true)}
                className="h-9 rounded-full px-3.5 text-xs font-semibold gap-1.5 bg-white text-rose-600 border-rose-200 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Hapus / Arsip</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                asChild
                className="h-9 rounded-full px-3.5 text-xs font-semibold gap-1.5 bg-white"
              >
                <Link to="/siswa">
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Kembali</span>
                </Link>
              </Button>
            </div>
          }
          blocks={[
            {
              icon: UserRound,
              label: "Nomor Induk (NIS)",
              value: s.nis,
              active: true,
            },
            {
              icon: School,
              label: "Kelas & Tingkat",
              value: s.class_name ? `Kelas ${s.class_name}` : "Belum ditentukan",
              active: !!s.class_name,
            },
            {
              icon: UserCheck,
              label: "Status Santri",
              value:
                s.status === "active"
                  ? "Aktif Belajar"
                  : s.status === "graduated"
                    ? "Alumni"
                    : "Nonaktif",
              active: s.status === "active",
              pulse: s.status === "active",
            },
          ]}
        />

        {/* Info Grid Cards */}
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
          {[
            {
              label: "Kelas Akademik",
              value: s.class_name ? `Kelas ${s.class_name}` : "—",
              icon: School,
            },
            {
              label: "Tingkat Pendidikan",
              value: s.grade_level ? `Tingkat ${s.grade_level}` : "—",
              icon: GraduationCap,
            },
            { label: "Tahun Angkatan", value: s.cohort || "—", icon: CalendarDays },
            {
              label: "Jenis Kelamin",
              value: s.gender ? (s.gender.toUpperCase() === "L" ? "Laki-laki" : "Perempuan") : "—",
              icon: UserRound,
            },
            { label: "Kontak HP Wali", value: s.guardian_phone || "—", icon: Phone },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Card
                key={item.label}
                className="rounded-2xl border-slate-100 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center gap-2 text-slate-500 mb-1">
                  <Icon className="h-4 w-4 text-emerald-primary" />
                  <span className="text-[11px] font-medium uppercase tracking-wide">
                    {item.label}
                  </span>
                </div>
                <p className="truncate text-sm font-bold text-slate-900">{item.value}</p>
              </Card>
            );
          })}
        </div>

        {/* Peta Tagihan SPP 12 Bulan */}
        <Card className="rounded-2xl border-slate-100 bg-white p-5 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-light text-emerald-primary ring-1 ring-emerald-primary/10">
                <Wallet className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-heading text-base font-bold text-slate-900">
                  Peta Tagihan SPP Bulanan
                </h3>
                <p className="text-xs text-muted-foreground">
                  Status pelunasan SPP santri per bulan untuk tahun kalender {year}
                </p>
              </div>
            </div>

            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
              <SelectTrigger className="h-9 w-36 rounded-full border-slate-200 text-xs font-semibold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {availableYears.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    Tahun {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-5 lg:grid-cols-2">
            {/* Semester Ganjil */}
            <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Semester Ganjil (Juli – Desember)
                </span>
                <Badge variant="outline" className="text-[10px] font-mono">
                  Semester I
                </Badge>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {GANJIL.map((m) => (
                  <div key={m}>{cell(m)}</div>
                ))}
              </div>
            </div>

            {/* Semester Genap */}
            <div className="rounded-xl border border-slate-100 bg-slate-50/50 p-4">
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Semester Genap (Januari – Juni)
                </span>
                <Badge variant="outline" className="text-[10px] font-mono">
                  Semester II
                </Badge>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                {GENAP.map((m) => (
                  <div key={m}>{cell(m)}</div>
                ))}
              </div>
            </div>
          </div>
        </Card>

        {/* Tagihan Lain (Non-SPP dan Event) */}
        <Card className="rounded-2xl border-slate-100 bg-white p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-3 border-b border-slate-100 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-50 text-purple-700 ring-1 ring-purple-200">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-heading text-base font-bold text-slate-900">
                Tagihan Non-SPP & Kegiatan Santri
              </h3>
              <p className="text-xs text-muted-foreground">
                Rincian tagihan seragam, kitab kuning, wisuda, atau rihlah santri
              </p>
            </div>
          </div>

          {tagihanLain.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {tagihanLain.map((inv) => (
                <div
                  key={inv.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900">{inv.title}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {TYPE_LABEL[inv.type]} · Dibuat: {tanggal(inv.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <p className="font-mono text-sm font-bold text-slate-900">
                      {rupiah(inv.amount)}
                    </p>
                    <PaymentStatusBadge status={inv.status} label={STATUS_LABEL[inv.status]} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-slate-400">
              Tidak ada tagihan non-SPP atau kegiatan untuk santri ini.
            </div>
          )}
        </Card>
      </div>

      {/* Modal Edit Biodata Siswa */}
      <Modal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        title="Ubah Data Siswa"
        description="Perbarui biodata, kelas, atau status santri."
        size="lg"
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setEditOpen(false)}
              disabled={saveEdit.isPending}
            >
              Batal
            </Button>
            <Button
              onClick={() => saveEdit.mutate()}
              disabled={
                saveEdit.isPending ||
                form.nis.trim().length < 3 ||
                form.full_name.trim().length < 1 ||
                (Boolean(form.grade_level) &&
                  (Number(form.grade_level) < 1 || Number(form.grade_level) > 12)) ||
                (Boolean(form.cohort) && !/^\d{4}$/.test(form.cohort)) ||
                (Boolean(form.guardian_phone.trim()) && !isValidPhone(form.guardian_phone))
              }
            >
              {saveEdit.isPending ? "Menyimpan..." : "Simpan Perubahan"}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="edit-nis" className="text-xs">
              NIS *
            </Label>
            <Input
              id="edit-nis"
              inputMode="numeric"
              maxLength={20}
              value={form.nis}
              onChange={(e) => setForm({ ...form, nis: onlyDigits(e.target.value, 20) })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-name" className="text-xs">
              Nama Lengkap *
            </Label>
            <Input
              id="edit-name"
              maxLength={MAX_NAME}
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-gender" className="text-xs">
              Jenis Kelamin
            </Label>
            <Select
              value={form.gender || "none"}
              onValueChange={(v) => setForm({ ...form, gender: v === "none" ? "" : v })}
            >
              <SelectTrigger id="edit-gender">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Belum dipilih</SelectItem>
                <SelectItem value="L">Laki-laki (L)</SelectItem>
                <SelectItem value="P">Perempuan (P)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-class" className="text-xs">
              Kelas
            </Label>
            <Input
              id="edit-class"
              maxLength={50}
              value={form.class_name}
              onChange={(e) => setForm({ ...form, class_name: e.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-grade" className="text-xs">
              Tingkat (1–12)
            </Label>
            <Input
              id="edit-grade"
              inputMode="numeric"
              maxLength={2}
              value={form.grade_level}
              onChange={(e) => setForm({ ...form, grade_level: onlyDigits(e.target.value, 2) })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-cohort" className="text-xs">
              Tahun Angkatan (4 digit)
            </Label>
            <Input
              id="edit-cohort"
              inputMode="numeric"
              maxLength={4}
              value={form.cohort}
              onChange={(e) => setForm({ ...form, cohort: onlyDigits(e.target.value, 4) })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-phone" className="text-xs">
              Nomor WhatsApp Wali
            </Label>
            <Input
              id="edit-phone"
              type="tel"
              maxLength={PHONE_MAX_INPUT}
              value={form.guardian_phone}
              onChange={(e) => setForm({ ...form, guardian_phone: onlyPhoneChars(e.target.value) })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-status" className="text-xs">
              Status Siswa
            </Label>
            <Select
              value={form.status}
              onValueChange={(v) => setForm({ ...form, status: v as Student["status"] })}
            >
              <SelectTrigger id="edit-status">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="active">Aktif</SelectItem>
                <SelectItem value="graduated">Lulus</SelectItem>
                <SelectItem value="inactive">Nonaktif</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </Modal>

      {/* Dialog Konfirmasi Hapus / Arsipkan Siswa */}
      <ConfirmDialog
        isOpen={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        onConfirm={() => removeStudent.mutate()}
        title="Hapus / Arsipkan Siswa Ini?"
        message="Jika santri belum memiliki kuitansi sah (confirmed) maupun pembayaran dibatalkan (voided), data akan dihapus permanen. Jika sudah ada, data akan diarsipkan (soft delete) ke menu Arsip."
        confirmLabel="Hapus / Arsipkan"
        variant="destructive"
        loading={removeStudent.isPending}
      />
    </AppShell>
  );
}
