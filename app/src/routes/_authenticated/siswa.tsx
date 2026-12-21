import { createFileRoute, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "sonner";
import {
  Download,
  FileSpreadsheet,
  GraduationCap,
  Plus,
  Upload,
  UserCheck,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { listStudents, saveStudent, importStudents } from "@/lib/api/students";
import { useAuth } from "@/lib/useAuth";
import { downloadStudentTemplate, exportStudents, parseStudentFile } from "@/lib/excel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Modal } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import PageHeaderCard from "@/components/shared/PageHeaderCard";
import ToolbarCard from "@/components/shared/ToolbarCard";
import PaginationControls from "@/components/shared/PaginationControls";
import {
  MAX_NAME,
  PHONE_MAX_INPUT,
  isValidPhone,
  onlyDigits,
  onlyPhoneChars,
} from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/siswa")({
  ssr: false,
  loader: ({ context }) => {
    if (context.user?.isAdmin) {
      void context.queryClient.prefetchQuery({
        queryKey: ["students"],
        queryFn: () => listStudents(),
      });
    }
  },
  head: () => ({
    meta: [
      { title: "Data Siswa — PayPTD" },
      { name: "description", content: "Kelola data siswa, impor dan ekspor lewat Excel." },
      { property: "og:title", content: "Data Siswa — PayPTD" },
      { property: "og:description", content: "Kelola data siswa, impor dan ekspor lewat Excel." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: SiswaRouteShell,
});

function SiswaRouteShell() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  if (pathname !== "/siswa" && pathname !== "/siswa/") {
    return <Outlet />;
  }
  return <Siswa />;
}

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

const empty = {
  nis: "",
  full_name: "",
  gender: "",
  class_name: "",
  grade_level: "",
  cohort: "",
  status: "active",
  guardian_phone: "",
};

const PAGE_SIZE = 15;

function Siswa() {
  const navigate = useNavigate();
  const { role, isAdmin, user } = useAuth();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ ...empty });

  const {
    data: students = [],
    isPending,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["students"],
    queryFn: () => listStudents(),
  });

  const save = useMutation({
    mutationFn: () =>
      saveStudent({
        data: {
          nis: form.nis.trim(),
          full_name: form.full_name.trim(),
          gender: form.gender === "L" || form.gender === "P" ? form.gender : null,
          class_name: form.class_name || null,
          grade_level: form.grade_level ? Number(form.grade_level) : null,
          cohort: form.cohort || null,
          status: form.status as Student["status"],
          guardian_phone: form.guardian_phone || null,
        },
      }),
    onSuccess: () => {
      toast.success("Siswa ditambahkan");
      setOpen(false);
      setForm({ ...empty });
      void qc.invalidateQueries({ queryKey: ["students"] });
      void qc.invalidateQueries({ queryKey: ["students-min"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const onImport = async (file: File) => {
    try {
      const rows = await parseStudentFile(file);
      if (!rows.length) {
        toast.error("Tidak ada data yang terbaca dari file");
        return;
      }
      const normalizedRows = rows.map((r) => ({
        ...r,
        gender: (r.gender === "L" || r.gender === "P" ? r.gender : null) as "L" | "P" | null,
      }));
      await importStudents({ data: normalizedRows });
      toast.success(`${rows.length} baris siswa diimpor`);
      void qc.invalidateQueries({ queryKey: ["students"] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const filtered = students.filter((s) =>
    [s.nis, s.full_name, s.class_name ?? ""].join(" ").toLowerCase().includes(search.toLowerCase()),
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const shown = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const openDetail = (id: string) => {
    void navigate({ to: "/siswa/$studentId", params: { studentId: id } });
  };

  if (role && !isAdmin) {
    return (
      <AppShell role="parent" title="Data Siswa" user={user}>
        <EmptyState
          icon={Users}
          title="Halaman ini hanya untuk admin"
          description="Anda masuk sebagai orang tua. Data siswa hanya bisa dikelola oleh admin sekolah."
        />
      </AppShell>
    );
  }

  const activeCount = students.filter((s) => s.status === "active").length;
  const graduatedCount = students.filter((s) => s.status === "graduated").length;

  return (
    <AppShell role={role === "superadmin" ? "superadmin" : "admin"} title="Data Siswa" user={user}>
      <div className="space-y-5 animate-fade-in">
        {/* Header ala project-ppdb */}
        <PageHeaderCard
          title="Data Siswa"
          description={`${students.length} siswa terdaftar. Impor massal lewat Excel atau tambah satu per satu.`}
          loading={isPending}
          action={
            <Button
              onClick={() => {
                setForm({ ...empty });
                setOpen(true);
              }}
              className="gap-1.5 rounded-full shadow-sm"
            >
              <Plus className="h-4 w-4" />
              Tambah Siswa
            </Button>
          }
          blocks={[
            {
              icon: Users,
              label: "Total Siswa",
              value: `${students.length} santri`,
              active: true,
            },
            {
              icon: UserCheck,
              label: "Siswa Aktif",
              value: `${activeCount} santri`,
              active: true,
              pulse: true,
            },
            {
              icon: GraduationCap,
              label: "Alumni / Lulus",
              value: `${graduatedCount} santri`,
              active: false,
            },
          ]}
        />

        {/* Toolbar Pencarian & Aksi Impor / Ekspor */}
        <ToolbarCard
          searchValue={search}
          onSearchChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          onSearchSubmit={(e) => e.preventDefault()}
          searchPlaceholder="Cari NIS, nama siswa, atau kelas..."
          onRefresh={() => void refetch()}
          refreshing={isFetching}
          searchActions={
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 rounded-full px-3 text-xs"
                onClick={() => downloadStudentTemplate()}
              >
                <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                Template
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 rounded-full px-3 text-xs"
                onClick={() => fileRef.current?.click()}
              >
                <Upload className="mr-1.5 h-3.5 w-3.5" />
                Impor
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-10 rounded-full px-3 text-xs"
                onClick={() => void exportStudents(filtered)}
              >
                <Download className="mr-1.5 h-3.5 w-3.5" />
                Ekspor
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void onImport(f);
                  e.target.value = "";
                }}
              />
            </div>
          }
        />

        {/* Tabel Data Siswa */}
        <Card className="overflow-hidden rounded-2xl border-slate-100 bg-white shadow-sm">
          {isPending ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : shown.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={Users}
                title={search ? "Tidak ada siswa yang cocok" : "Belum ada data siswa"}
                description={
                  search
                    ? "Coba kata kunci pencarian lain atau kosongkan kolom pencarian."
                    : "Tambahkan data siswa satu per satu atau unduh template Excel lalu impor secara massal."
                }
                actionLabel={search ? undefined : "Tambah siswa"}
                onAction={
                  search
                    ? undefined
                    : () => {
                        setForm({ ...empty });
                        setOpen(true);
                      }
                }
              />
            </div>
          ) : (
            <>
              {/* Desktop Table View — Tanpa scroll horizontal & tanpa kolom aksi */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader className="bg-emerald-primary/5 border-b border-slate-100 [&_tr]:border-slate-200">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="h-11 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Siswa
                      </TableHead>
                      <TableHead className="h-11 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        NIS
                      </TableHead>
                      <TableHead className="h-11 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Kelas & Tingkat
                      </TableHead>
                      <TableHead className="h-11 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Angkatan
                      </TableHead>
                      <TableHead className="h-11 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Kontak Wali
                      </TableHead>
                      <TableHead className="h-11 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Status
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-slate-100">
                    {shown.map((s) => (
                      <TableRow
                        key={s.id}
                        onClick={() => openDetail(s.id)}
                        className="hover:bg-slate-50/80 cursor-pointer transition-colors group"
                      >
                        <TableCell className="py-3 px-4">
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar className="h-9 w-9 text-xs shrink-0">
                              <AvatarFallback className="bg-emerald-primary/10 font-bold text-emerald-primary">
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
                        </TableCell>
                        <TableCell className="py-3 px-4 whitespace-nowrap">
                          <span className="font-mono text-xs font-semibold text-slate-700">
                            {s.nis}
                          </span>
                        </TableCell>
                        <TableCell className="py-3 px-4">
                          <span className="text-xs font-medium text-slate-800">
                            {s.class_name ? `Kelas ${s.class_name}` : "—"}
                            {s.grade_level ? ` (Tk. ${s.grade_level})` : ""}
                          </span>
                        </TableCell>
                        <TableCell className="py-3 px-4 whitespace-nowrap">
                          <span className="text-xs text-slate-600">{s.cohort || "—"}</span>
                        </TableCell>
                        <TableCell className="py-3 px-4 whitespace-nowrap">
                          <span className="text-xs text-slate-600">{s.guardian_phone || "—"}</span>
                        </TableCell>
                        <TableCell className="py-3 px-4 whitespace-nowrap">
                          {s.status === "active" ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200">
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                              Aktif
                            </span>
                          ) : s.status === "graduated" ? (
                            <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-200">
                              <span className="h-1.5 w-1.5 rounded-full bg-blue-500 shrink-0" />
                              Alumni
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold bg-slate-50 text-slate-600 ring-1 ring-inset ring-slate-200">
                              <span className="h-1.5 w-1.5 rounded-full bg-slate-400 shrink-0" />
                              Nonaktif
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile Card View — Tap kartu untuk detail/profil siswa */}
              <div className="divide-y divide-slate-100 md:hidden">
                {shown.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => openDetail(s.id)}
                    className="w-full text-left p-4 space-y-2.5 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Avatar className="h-9 w-9 text-xs shrink-0">
                          <AvatarFallback className="bg-emerald-primary/10 font-bold text-emerald-primary">
                            {s.full_name?.[0]?.toUpperCase() ?? "S"}
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <div className="truncate font-semibold text-slate-900">{s.full_name}</div>
                          <p className="text-xs font-mono text-slate-500">NIS {s.nis}</p>
                        </div>
                      </div>
                      {s.status === "active" ? (
                        <Badge variant="success" className="shrink-0">
                          Aktif
                        </Badge>
                      ) : s.status === "graduated" ? (
                        <Badge variant="secondary" className="shrink-0">
                          Alumni
                        </Badge>
                      ) : (
                        <Badge variant="destructive" className="shrink-0">
                          Nonaktif
                        </Badge>
                      )}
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
                  </button>
                ))}
              </div>
            </>
          )}

          {/* Pagination Controls */}
          {!isPending && filtered.length > PAGE_SIZE && (
            <div className="border-t border-slate-100 p-4">
              <PaginationControls page={page} totalPages={totalPages} onPageChange={setPage} />
            </div>
          )}
        </Card>
      </div>

      {/* Modal Tambah Siswa Baru */}
      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title="Tambah Siswa Baru"
        description="Lengkapi informasi biodata dan kelas siswa sekolah."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={save.isPending}>
              Batal
            </Button>
            <Button
              onClick={() => save.mutate()}
              disabled={
                save.isPending ||
                form.nis.trim().length < 3 ||
                form.full_name.trim().length < 1 ||
                (Boolean(form.grade_level) &&
                  (Number(form.grade_level) < 1 || Number(form.grade_level) > 12)) ||
                (Boolean(form.cohort) && !/^\d{4}$/.test(form.cohort)) ||
                (Boolean(form.guardian_phone.trim()) && !isValidPhone(form.guardian_phone))
              }
            >
              {save.isPending ? "Menyimpan..." : "Simpan Data"}
            </Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="nis" className="text-xs">
              NIS / Nomor Induk Siswa *
            </Label>
            <Input
              id="nis"
              inputMode="numeric"
              maxLength={20}
              placeholder="Contoh: 2024001"
              value={form.nis}
              onChange={(e) => setForm({ ...form, nis: onlyDigits(e.target.value, 20) })}
            />
            {form.nis && form.nis.length < 3 && (
              <p className="text-[11px] text-rose-danger">NIS minimal 3 digit.</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="full_name" className="text-xs">
              Nama Lengkap *
            </Label>
            <Input
              id="full_name"
              maxLength={MAX_NAME}
              placeholder="Nama lengkap siswa"
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="gender" className="text-xs">
              Jenis Kelamin
            </Label>
            <Select
              value={form.gender || "none"}
              onValueChange={(v) => setForm({ ...form, gender: v === "none" ? "" : v })}
            >
              <SelectTrigger id="gender">
                <SelectValue placeholder="Pilih jenis kelamin" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Belum dipilih</SelectItem>
                <SelectItem value="L">Laki-laki (L)</SelectItem>
                <SelectItem value="P">Perempuan (P)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="class_name" className="text-xs">
              Kelas (contoh: 7A, 10-IPA)
            </Label>
            <Input
              id="class_name"
              maxLength={50}
              placeholder="7A"
              value={form.class_name}
              onChange={(e) => setForm({ ...form, class_name: e.target.value })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="grade_level" className="text-xs">
              Tingkat (1–12)
            </Label>
            <Input
              id="grade_level"
              inputMode="numeric"
              maxLength={2}
              placeholder="7"
              value={form.grade_level}
              onChange={(e) => setForm({ ...form, grade_level: onlyDigits(e.target.value, 2) })}
            />
            {form.grade_level &&
              (Number(form.grade_level) < 1 || Number(form.grade_level) > 12) && (
                <p className="text-[11px] text-rose-danger">Tingkat harus antara 1 sampai 12.</p>
              )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cohort" className="text-xs">
              Tahun Angkatan (4 digit)
            </Label>
            <Input
              id="cohort"
              inputMode="numeric"
              maxLength={4}
              placeholder="2024"
              value={form.cohort}
              onChange={(e) => setForm({ ...form, cohort: onlyDigits(e.target.value, 4) })}
            />
            {form.cohort && !/^\d{4}$/.test(form.cohort) && (
              <p className="text-[11px] text-rose-danger">Tahun angkatan harus 4 digit.</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="guardian_phone" className="text-xs">
              Nomor WhatsApp Wali (opsional)
            </Label>
            <Input
              id="guardian_phone"
              type="tel"
              inputMode="tel"
              maxLength={PHONE_MAX_INPUT}
              placeholder="081234567890"
              value={form.guardian_phone}
              onChange={(e) => setForm({ ...form, guardian_phone: onlyPhoneChars(e.target.value) })}
            />
            {form.guardian_phone.trim() && !isValidPhone(form.guardian_phone) && (
              <p className="text-[11px] text-rose-danger">
                Nomor WhatsApp harus 10–15 digit, contoh: 081234567890.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="status" className="text-xs">
              Status Siswa
            </Label>
            <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
              <SelectTrigger id="status">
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
    </AppShell>
  );
}
