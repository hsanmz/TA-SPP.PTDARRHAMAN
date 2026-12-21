import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  KeyRound,
  Link2,
  Mail,
  Phone,
  Plus,
  Trash2,
  UserCheck,
  Users,
  UserSquare2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  addParentStudentLink,
  createParent,
  deleteParent,
  linkParentAccount,
  listParentsPortalData,
  removeParentStudentLink,
  resetParentPassword,
  toggleParentUserActive,
  updateParent,
} from "@/lib/api/parents";
import { listStudentsMin } from "@/lib/api/students";
import { useAuth } from "@/lib/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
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
import { cn } from "@/lib/utils";
import { MAX_ADDRESS, MAX_EMAIL, MAX_NAME, onlyPhoneChars, isValidPhone } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/orang-tua")({
  ssr: false,
  loader: ({ context }) => {
    if (context.user?.isAdmin) {
      void context.queryClient.prefetchQuery({
        queryKey: ["parents-portal"],
        queryFn: () => listParentsPortalData(),
      });
    }
  },
  head: () => ({
    meta: [
      { title: "Orang Tua — PayPTD" },
      {
        name: "description",
        content: "Daftar orang tua dan hubungkan satu akun ke beberapa siswa.",
      },
      { property: "og:title", content: "Orang Tua — PayPTD" },
      { property: "og:description", content: "Daftar orang tua dan hubungkan ke beberapa siswa." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: OrangTua,
});

const empty = {
  full_name: "",
  phone: "",
  email: "",
  address: "",
  student_ids: [] as string[],
};
const PAGE_SIZE = 15;

type CredentialResult = {
  username: string;
  delivery: {
    sent: boolean;
    channel: "whatsapp" | "email" | null;
    reason?: string;
    waLink?: string;
  };
  tempPassword?: string;
};

type CreatedParentSummary = CredentialResult & {
  saved: {
    full_name: string;
    phone: string | null;
    email: string | null;
    address: string | null;
    student_ids: string[];
  };
};

function OrangTua() {
  const { role, isAdmin, user } = useAuth();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ...empty });
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [linkFor, setLinkFor] = useState<string | null>(null);
  const [studentId, setStudentId] = useState("");
  const [linkUserFor, setLinkUserFor] = useState<string | null>(null);
  const [linkUsername, setLinkUsername] = useState("");
  const [deleteParentId, setDeleteParentId] = useState<string | null>(null);
  const [studentSearch, setStudentSearch] = useState("");
  const [credential, setCredential] = useState<CredentialResult | null>(null);
  const [createdParent, setCreatedParent] = useState<CreatedParentSummary | null>(null);
  const [resetParentId, setResetParentId] = useState<string | null>(null);
  const [manageParentId, setManageParentId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({
    full_name: "",
    phone: "",
    email: "",
    address: "",
  });

  const {
    data: portalData,
    isPending,
    refetch,
    isFetching,
  } = useQuery({
    queryKey: ["parents-portal"],
    queryFn: () => listParentsPortalData(),
    enabled: isAdmin,
  });

  const parents = portalData?.parents ?? [];
  const students = portalData?.students ?? [];
  const links = portalData?.links ?? [];

  const closeCreateModal = () => {
    setOpen(false);
    setCreatedParent(null);
    setForm({ ...empty });
    setStudentSearch("");
  };

  const save = useMutation({
    mutationFn: () =>
      createParent({
        data: {
          full_name: form.full_name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || null,
          address: form.address.trim() || null,
          student_ids: form.student_ids,
        },
      }),
    onSuccess: (result) => {
      toast.success(
        result.delivery.sent
          ? "Data orang tua tersimpan & kredensial terkirim"
          : "Data orang tua tersimpan (kirim kredensial manual)",
      );
      setCreatedParent({
        username: result.username,
        delivery: result.delivery,
        tempPassword: result.tempPassword ?? undefined,
        saved: result.saved ?? {
          full_name: form.full_name.trim(),
          phone: form.phone.trim() || null,
          email: form.email.trim() || null,
          address: form.address.trim() || null,
          student_ids: form.student_ids,
        },
      });
      void qc.invalidateQueries({ queryKey: ["parents-portal"] });
      void qc.invalidateQueries({ queryKey: ["parents"] });
      void qc.invalidateQueries({ queryKey: ["parent-students"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const saveEdit = useMutation({
    mutationFn: () => {
      if (!manageParentId) throw new Error("Wali tidak dipilih.");
      return updateParent({
        data: {
          id: manageParentId,
          full_name: editForm.full_name.trim(),
          phone: editForm.phone.trim() || null,
          email: editForm.email.trim() || null,
          address: editForm.address.trim() || null,
        },
      });
    },
    onSuccess: () => {
      toast.success("Data orang tua diperbarui");
      setManageParentId(null);
      void qc.invalidateQueries({ queryKey: ["parents-portal"] });
      void qc.invalidateQueries({ queryKey: ["parents"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const resetPassword = useMutation({
    mutationFn: (parentId: string) => resetParentPassword({ data: { parentId } }),
    onSuccess: (result) => {
      toast.success("Kata sandi baru dibuat");
      setResetParentId(null);
      setCredential({
        username: result.username,
        delivery: result.delivery,
        tempPassword: result.tempPassword ?? undefined,
      });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const addLink = useMutation({
    mutationFn: async () => {
      if (!linkFor || !studentId) throw new Error("Pilih siswa terlebih dahulu");
      await addParentStudentLink({ data: { parentId: linkFor, studentId } });
    },
    onSuccess: () => {
      toast.success("Siswa berhasil dihubungkan ke wali");
      setLinkFor(null);
      setStudentId("");
      void qc.invalidateQueries({ queryKey: ["parents-portal"] });
      void qc.invalidateQueries({ queryKey: ["parent-students"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const removeLink = async (linkId: string) => {
    try {
      await removeParentStudentLink({ data: { id: linkId } });
      toast.success("Hubungan siswa dilepas");
      void qc.invalidateQueries({ queryKey: ["parents-portal"] });
      void qc.invalidateQueries({ queryKey: ["parent-students"] });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Gagal melepas");
    }
  };

  const removeParent = async (id: string) => {
    try {
      const res = await deleteParent({ data: { id } });
      toast.success(
        res.deleted
          ? "Data orang tua dihapus permanen (santri terkait belum punya kuitansi)"
          : "Data orang tua diarsipkan (soft delete) ke menu Arsip",
      );
      setDeleteParentId(null);
      void qc.invalidateQueries({ queryKey: ["parents-portal"] });
      void qc.invalidateQueries({ queryKey: ["parents"] });
      void qc.invalidateQueries({ queryKey: ["archive-counts"] });
      void qc.invalidateQueries({ queryKey: ["parents-archived"] });
      void qc.invalidateQueries({ queryKey: ["parent-students"] });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Gagal menghapus");
    }
  };

  const handleToggleActive = async (parentId: string, active: boolean) => {
    try {
      await toggleParentUserActive({ data: { parentId, active } });
      toast.success(active ? "Akun wali diaktifkan" : "Akun wali dinonaktifkan");
      void qc.invalidateQueries({ queryKey: ["parents-portal"] });
      void qc.invalidateQueries({ queryKey: ["parents"] });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Gagal mengubah status akun");
    }
  };

  const linkAccount = useMutation({
    mutationFn: async () => {
      if (!linkUserFor || !linkUsername.trim()) throw new Error("Username harus diisi");
      await linkParentAccount({
        data: { parentId: linkUserFor, username: linkUsername.trim().toLowerCase() },
      });
    },
    onSuccess: () => {
      toast.success("Akun login berhasil ditautkan");
      setLinkUserFor(null);
      setLinkUsername("");
      void qc.invalidateQueries({ queryKey: ["parents-portal"] });
      void qc.invalidateQueries({ queryKey: ["parents"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (role && !isAdmin) {
    return (
      <AppShell role="parent" title="Orang Tua" user={user}>
        <EmptyState
          icon={UserSquare2}
          title="Halaman ini hanya untuk admin"
          description="Anda masuk sebagai orang tua. Data orang tua hanya bisa dikelola oleh admin sekolah."
        />
      </AppShell>
    );
  }

  const filteredParents = parents.filter((p) => {
    const q = search.toLowerCase();
    const ownLinks = links.filter((l) => l.parent_id === p.id);
    const studentMatch = ownLinks.some((l) => {
      const s = students.find((st) => st.id === l.student_id);
      return s?.full_name?.toLowerCase().includes(q) || s?.nis?.toLowerCase().includes(q);
    });
    return (
      p.full_name.toLowerCase().includes(q) ||
      (p.username && p.username.toLowerCase().includes(q)) ||
      p.phone.toLowerCase().includes(q) ||
      (p.email && p.email.toLowerCase().includes(q)) ||
      studentMatch
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredParents.length / PAGE_SIZE));
  const shownParents = filteredParents.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const linkedUsersCount = parents.filter((p) => !!p.user_id).length;
  const totalStudentLinks = links.length;

  const formPhoneValid = !form.phone.trim() || isValidPhone(form.phone);
  const formEmailValid = !form.email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
  const canSaveParent =
    form.full_name.trim().length > 0 &&
    formPhoneValid &&
    formEmailValid &&
    form.student_ids.length > 0;
  const createShowingResult = createdParent !== null;

  const studentResults = students.filter((student) => {
    const q = studentSearch.toLowerCase();
    return (
      student.full_name.toLowerCase().includes(q) ||
      student.nis.toLowerCase().includes(q) ||
      (student.class_name ?? "").toLowerCase().includes(q)
    );
  });

  const openManageModal = (p: (typeof parents)[number]) => {
    setManageParentId(p.id);
    setEditForm({
      full_name: p.full_name,
      phone: p.phone ?? "",
      email: p.email ?? "",
      address: p.address ?? "",
    });
  };

  const managedParent = manageParentId
    ? (parents.find((p) => p.id === manageParentId) ?? null)
    : null;
  const managedOwnLinks = managedParent
    ? links.filter((l) => l.parent_id === managedParent.id)
    : [];
  const editPhoneValid = !editForm.phone.trim() || isValidPhone(editForm.phone.trim());
  const editEmailValid =
    !editForm.email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editForm.email.trim());
  const canSaveEditParent =
    editForm.full_name.trim().length > 0 && editPhoneValid && editEmailValid;

  const toggleStudent = (studentId: string) => {
    setForm((current) => ({
      ...current,
      student_ids: current.student_ids.includes(studentId)
        ? current.student_ids.filter((id) => id !== studentId)
        : [...current.student_ids, studentId],
    }));
  };

  return (
    <AppShell role={role === "superadmin" ? "superadmin" : "admin"} title="Orang Tua" user={user}>
      <div className="space-y-6 animate-fade-in">
        {/* PageHeaderCard ala project-ppdb */}
        <PageHeaderCard
          title="Data Wali Murid & Orang Tua"
          description="Kelola akun wali santri, pantau keterhubungan login, dan kaitkan santri ke akun keluarga masing-masing."
          loading={isPending}
          docKey="spp-orang-tua"
          action={
            <Button
              onClick={() => {
                setForm({ ...empty });
                setOpen(true);
              }}
              className="h-10 rounded-full px-4 text-xs sm:text-sm font-semibold gap-1.5 shadow-sm"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Orang Tua</span>
            </Button>
          }
          blocks={[
            {
              icon: UserSquare2,
              label: "Total Wali Terdaftar",
              value: `${parents.length} wali murid`,
              active: true,
            },
            {
              icon: UserCheck,
              label: "Akun Login Aktif",
              value: `${linkedUsersCount} akun tersambung`,
              active: true,
            },
            {
              icon: Users,
              label: "Santri Terhubung",
              value: `${totalStudentLinks} santri`,
              active: true,
              pulse: true,
            },
          ]}
        />

        {/* Toolbar Pencarian & Refresh */}
        <ToolbarCard
          searchValue={search}
          onSearchChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          onSearchSubmit={(e) => e.preventDefault()}
          searchPlaceholder="Cari nama orang tua, username, nomor WhatsApp, atau nama anak..."
          onRefresh={() => void refetch()}
          refreshing={isFetching}
        />

        {/* Tabel Data Orang Tua — Tanpa scroll horizontal & tanpa kolom aksi */}
        <Card className="overflow-hidden rounded-2xl border-slate-100 bg-white shadow-sm">
          <CardContent className="p-0">
            {/* Desktop Table */}
            <div className="hidden md:block">
              <table className="w-full text-sm">
                <thead className="bg-emerald-primary/5 border-b border-slate-100 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Wali Murid</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Kontak</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Santri Terhubung</th>
                    <th className="py-3 px-4 text-left whitespace-nowrap">Status Akun</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {isPending ? (
                    Array.from({ length: 6 }).map((_, idx) => (
                      <tr key={idx} className="animate-pulse">
                        <td colSpan={4} className="py-4 px-4 h-14 bg-slate-50/50" />
                      </tr>
                    ))
                  ) : shownParents.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-12">
                        <EmptyState
                          icon={UserSquare2}
                          title={
                            search ? "Tidak ada orang tua yang cocok" : "Belum ada data orang tua"
                          }
                          description={
                            search
                              ? "Coba kata kunci pencarian lain atau kosongkan kolom pencarian."
                              : "Tambahkan data orang tua santri agar dapat login untuk melihat tagihan dan kuitansi."
                          }
                          actionLabel={search ? undefined : "Tambah Orang Tua"}
                          onAction={search ? undefined : () => setOpen(true)}
                        />
                      </td>
                    </tr>
                  ) : (
                    shownParents.map((p) => {
                      const own = links.filter((l) => l.parent_id === p.id);
                      const initials = (p.full_name || "W").slice(0, 2).toUpperCase();

                      return (
                        <tr
                          key={p.id}
                          onClick={() => openManageModal(p)}
                          className="hover:bg-slate-50/80 cursor-pointer transition-colors group"
                        >
                          {/* Nama & Username */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3 min-w-0">
                              <Avatar className="h-9 w-9 text-xs shrink-0">
                                <AvatarFallback className="bg-emerald-primary/10 font-bold text-emerald-primary">
                                  {initials}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors truncate">
                                  {p.full_name}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {p.username ? (
                                    <span className="font-mono text-emerald-700">
                                      @{p.username}
                                    </span>
                                  ) : (
                                    <span className="text-slate-400 italic">
                                      Belum ada username
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Kontak */}
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                              <Phone className="h-3 w-3 text-emerald-600 shrink-0" />
                              <span className="truncate">{p.phone || "—"}</span>
                            </div>
                            {p.email && (
                              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mt-0.5">
                                <Mail className="h-3 w-3 text-slate-400 shrink-0" />
                                <span className="truncate max-w-[180px]">{p.email}</span>
                              </div>
                            )}
                          </td>

                          {/* Santri Terhubung */}
                          <td className="py-3 px-4">
                            {own.length === 0 ? (
                              <span className="text-xs text-slate-400">Belum ada santri</span>
                            ) : (
                              <div className="flex flex-wrap items-center gap-1">
                                {own.slice(0, 2).map((l) => {
                                  const s = students.find((st) => st.id === l.student_id);
                                  return (
                                    <span
                                      key={l.id}
                                      className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] text-slate-700 font-medium"
                                    >
                                      <span className="truncate max-w-[110px]">
                                        {s?.full_name ?? "Santri"}
                                      </span>
                                    </span>
                                  );
                                })}
                                {own.length > 2 && (
                                  <span className="text-[11px] font-semibold text-emerald-700">
                                    +{own.length - 2} lainnya
                                  </span>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Status Akun */}
                          <td className="py-3 px-4 whitespace-nowrap">
                            {p.user_id ? (
                              p.user_is_active === false ? (
                                <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold bg-rose-50 text-rose-700 ring-1 ring-inset ring-rose-200">
                                  <span className="h-1.5 w-1.5 rounded-full bg-rose-500 shrink-0" />
                                  Nonaktif
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200">
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shrink-0" />
                                  Akun Aktif
                                </span>
                              )
                            ) : (
                              <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-200">
                                <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
                                Belum Login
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

            {/* Mobile Card View — Tap kartu untuk edit/kelola */}
            <div className="divide-y divide-slate-100 md:hidden">
              {isPending ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <div key={idx} className="p-4 h-24 animate-pulse bg-slate-50/50" />
                ))
              ) : shownParents.length === 0 ? (
                <div className="p-6">
                  <EmptyState
                    icon={UserSquare2}
                    title={search ? "Tidak ada orang tua yang cocok" : "Belum ada data orang tua"}
                    description={
                      search
                        ? "Coba kata kunci pencarian lain."
                        : "Tambahkan data orang tua santri agar dapat login untuk melihat tagihan dan kuitansi."
                    }
                    actionLabel={search ? undefined : "Tambah Orang Tua"}
                    onAction={search ? undefined : () => setOpen(true)}
                  />
                </div>
              ) : (
                shownParents.map((p) => {
                  const own = links.filter((l) => l.parent_id === p.id);
                  const initials = (p.full_name || "W").slice(0, 2).toUpperCase();
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => openManageModal(p)}
                      className="w-full text-left p-4 space-y-2.5 hover:bg-slate-50 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar className="h-9 w-9 text-xs shrink-0">
                            <AvatarFallback className="bg-emerald-primary/10 font-bold text-emerald-primary">
                              {initials}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <div className="truncate font-semibold text-slate-900">
                              {p.full_name}
                            </div>
                            <p className="text-xs font-mono text-emerald-700 truncate">
                              {p.username ? `@${p.username}` : "Belum ada akun"}
                            </p>
                          </div>
                        </div>
                        {p.user_id ? (
                          p.user_is_active === false ? (
                            <Badge variant="destructive" className="shrink-0">
                              Nonaktif
                            </Badge>
                          ) : (
                            <Badge variant="success" className="shrink-0">
                              Aktif
                            </Badge>
                          )
                        ) : (
                          <Badge variant="secondary" className="shrink-0">
                            Belum Login
                          </Badge>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl">
                        <div className="min-w-0">
                          <span className="text-slate-400 block text-[10px]">Kontak</span>
                          <span className="font-medium text-slate-800 truncate block">
                            {p.phone || p.email || "—"}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <span className="text-slate-400 block text-[10px]">Santri Terhubung</span>
                          <span className="font-medium text-slate-800 truncate block">
                            {own.length > 0 ? `${own.length} santri` : "Belum ada"}
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {!isPending && filteredParents.length > 0 && (
              <PaginationControls page={page} totalPages={totalPages} onPageChange={setPage} />
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal Edit & Kelola Orang Tua (Dibuka dari Klik Baris / Kartu) */}
      {managedParent && (
        <Modal
          isOpen
          onClose={() => setManageParentId(null)}
          title={`Edit & Kelola — ${managedParent.full_name}`}
          description={
            managedParent.username
              ? `Akun login: @${managedParent.username}`
              : "Belum terhubung ke akun login"
          }
          size="lg"
          footer={
            <div className="flex flex-wrap items-center justify-between w-full gap-2">
              <Button
                variant="outline"
                className="rounded-full text-rose-600 border-rose-200 hover:bg-rose-50 hover:text-rose-700 gap-1.5"
                onClick={() => {
                  const id = managedParent.id;
                  setManageParentId(null);
                  setDeleteParentId(id);
                }}
                disabled={saveEdit.isPending}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Hapus / Arsip</span>
              </Button>
              <div className="flex items-center gap-2 ml-auto">
                <Button
                  variant="ghost"
                  className="rounded-full"
                  onClick={() => setManageParentId(null)}
                  disabled={saveEdit.isPending}
                >
                  Batal
                </Button>
                <Button
                  className="rounded-full px-5"
                  onClick={() => saveEdit.mutate()}
                  disabled={saveEdit.isPending || !canSaveEditParent}
                >
                  {saveEdit.isPending ? "Menyimpan..." : "Simpan Perubahan"}
                </Button>
              </div>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  Nama Lengkap Wali <span className="text-rose-danger">*</span>
                </Label>
                <Input
                  className="rounded-xl"
                  value={editForm.full_name}
                  maxLength={MAX_NAME}
                  onChange={(e) => setEditForm({ ...editForm, full_name: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Nomor WhatsApp / HP</Label>
                <Input
                  type="tel"
                  placeholder="081234567890"
                  className="rounded-xl font-mono"
                  value={editForm.phone}
                  maxLength={16}
                  onChange={(e) =>
                    setEditForm({ ...editForm, phone: onlyPhoneChars(e.target.value) })
                  }
                  aria-invalid={!editPhoneValid}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Alamat Email</Label>
                <Input
                  type="email"
                  className="rounded-xl"
                  value={editForm.email}
                  maxLength={MAX_EMAIL}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  aria-invalid={!editEmailValid}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Alamat Domisili</Label>
                <Input
                  className="rounded-xl"
                  value={editForm.address}
                  maxLength={MAX_ADDRESS}
                  onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
                />
              </div>
            </div>

            {/* Santri Terhubung */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800">
                  Santri Terhubung ({managedOwnLinks.length})
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 text-xs rounded-full px-2.5 gap-1 bg-white"
                  onClick={() => setLinkFor(managedParent.id)}
                >
                  <Plus className="h-3 w-3" />
                  <span>Kaitkan Santri</span>
                </Button>
              </div>
              {managedOwnLinks.length === 0 ? (
                <p className="text-xs text-slate-400">Belum ada santri yang dihubungkan.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {managedOwnLinks.map((l) => {
                    const s = students.find((st) => st.id === l.student_id);
                    return (
                      <span
                        key={l.id}
                        className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-700 font-medium"
                      >
                        <span>{s?.full_name ?? "Santri"}</span>
                        <button
                          type="button"
                          onClick={() => void removeLink(l.id)}
                          className="text-slate-400 hover:text-rose-danger cursor-pointer"
                          title="Lepas hubungan santri"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Pengaturan Akun Login */}
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-slate-800">Status Akun Login</div>
                <div className="text-[11px] text-slate-500">
                  {managedParent.user_id
                    ? managedParent.user_is_active === false
                      ? "Akun saat ini dinonaktifkan."
                      : "Akun aktif dan bisa login."
                    : "Belum ada akun login terhubung."}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {managedParent.user_id ? (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs rounded-full gap-1"
                      onClick={() =>
                        void handleToggleActive(
                          managedParent.id,
                          managedParent.user_is_active === false,
                        )
                      }
                    >
                      {managedParent.user_is_active === false
                        ? "Aktifkan Akun"
                        : "Nonaktifkan Akun"}
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs rounded-full gap-1"
                      onClick={() => setResetParentId(managedParent.id)}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      <span>Reset Sandi</span>
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs rounded-full gap-1"
                    onClick={() => {
                      setLinkUserFor(managedParent.id);
                      setLinkUsername(managedParent.username || "");
                    }}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>Tautkan Akun</span>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Modal>
      )}

      {/* Slide Modal Tambah Orang Tua (Form → Hasil Data Tersimpan & Kredensial) */}
      <Modal
        isOpen={open}
        onClose={closeCreateModal}
        title={createShowingResult ? "Data Orang Tua Tersimpan" : "Tambah Orang Tua Baru"}
        description={
          createShowingResult
            ? "Ringkasan data yang masuk ke sistem, kredensial hasil generate, dan status pengiriman."
            : "Username & kata sandi sementara dibuat otomatis oleh sistem saat data disimpan."
        }
        footer={
          createShowingResult ? (
            <Button className="rounded-full px-6" onClick={closeCreateModal}>
              Selesai
            </Button>
          ) : (
            <>
              <Button
                variant="ghost"
                className="rounded-full"
                onClick={closeCreateModal}
                disabled={save.isPending}
              >
                Batal
              </Button>
              <Button
                className="rounded-full px-5"
                onClick={() => save.mutate()}
                disabled={save.isPending || !canSaveParent}
              >
                {save.isPending ? "Menyimpan..." : "Simpan Data"}
              </Button>
            </>
          )
        }
      >
        <div className="-mx-1 overflow-hidden">
          <div
            className="flex w-[200%] transition-transform duration-300 ease-out"
            style={{ transform: createShowingResult ? "translateX(-50%)" : "translateX(0)" }}
          >
            {/* Slide 1: Form Input */}
            <div
              className="grid w-1/2 shrink-0 px-1 transition-[grid-template-rows] duration-300 ease-out"
              style={{ gridTemplateRows: createShowingResult ? "0fr" : "1fr" }}
              aria-hidden={createShowingResult}
              inert={createShowingResult ? true : undefined}
            >
              <div className="min-h-0 overflow-hidden space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="full_name" className="text-xs font-semibold text-slate-700">
                    Nama Lengkap Wali <span className="text-rose-danger">*</span>
                  </Label>
                  <Input
                    id="full_name"
                    placeholder="Contoh: H. Ahmad Subardjo"
                    className="rounded-xl"
                    value={form.full_name}
                    maxLength={MAX_NAME}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="phone" className="text-xs font-semibold text-slate-700">
                    Nomor WhatsApp / HP (opsional)
                  </Label>
                  <Input
                    id="phone"
                    type="tel"
                    inputMode="tel"
                    placeholder="081234567890"
                    className="rounded-xl font-mono"
                    value={form.phone}
                    maxLength={16}
                    onChange={(e) => setForm({ ...form, phone: onlyPhoneChars(e.target.value) })}
                    aria-invalid={form.phone.length > 0 && !formPhoneValid}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    10–15 digit, contoh 081234567890. Hanya angka dan tanda +.
                  </p>
                  {form.phone.length > 0 && !formPhoneValid && (
                    <p className="text-[11px] text-rose-danger">Nomor WhatsApp/HP tidak valid.</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-xs font-semibold text-slate-700">
                    Alamat Email (opsional)
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="orangtua@gmail.com"
                    className="rounded-xl"
                    value={form.email}
                    maxLength={MAX_EMAIL}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    aria-invalid={!formEmailValid}
                  />
                  {!formEmailValid && (
                    <p className="text-[11px] text-rose-danger">Format email tidak valid.</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="address" className="text-xs font-semibold text-slate-700">
                    Alamat Domisili (opsional)
                  </Label>
                  <Input
                    id="address"
                    placeholder="Jl. Pesantren No. 10, Jakarta"
                    className="rounded-xl"
                    value={form.address}
                    maxLength={MAX_ADDRESS}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label className="text-xs font-semibold text-slate-700">
                      Santri Terhubung <span className="text-rose-danger">*</span>
                    </Label>
                    <span className="text-[11px] text-slate-500">
                      {form.student_ids.length} dipilih
                    </span>
                  </div>
                  <Input
                    placeholder="Cari nama atau NIS santri..."
                    className="rounded-xl"
                    value={studentSearch}
                    onChange={(e) => setStudentSearch(e.target.value)}
                  />
                  <div className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
                    {studentResults.length === 0 ? (
                      <p className="py-3 text-center text-xs text-slate-500">
                        Tidak ada santri yang cocok.
                      </p>
                    ) : (
                      studentResults.map((student) => {
                        const checked = form.student_ids.includes(student.id);
                        return (
                          <label
                            key={student.id}
                            className={cn(
                              "flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors",
                              checked ? "bg-emerald-light/60" : "hover:bg-slate-50",
                            )}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleStudent(student.id)}
                              className="h-4 w-4 accent-emerald-600"
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium text-slate-800">
                                {student.full_name}
                              </span>
                              <span className="block text-[11px] text-slate-500">
                                NIS {student.nis}
                                {student.class_name ? ` · Kelas ${student.class_name}` : ""}
                              </span>
                            </span>
                          </label>
                        );
                      })
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Wali harus terhubung ke minimal satu santri agar bisa melihat tagihan dan
                    kuitansi.
                  </p>
                  {form.student_ids.length === 0 && (
                    <p className="text-[11px] text-rose-danger">Pilih minimal satu santri.</p>
                  )}
                </div>

                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                  Username dan kata sandi sementara dibuat otomatis oleh sistem, lalu ditampilkan
                  bersama ringkasan data setelah disimpan.
                </div>
              </div>
            </div>

            {/* Slide 2: Hasil Data Masuk, Kredensial & Status Kirim */}
            <div
              className="grid w-1/2 shrink-0 px-1 transition-[grid-template-rows] duration-300 ease-out"
              style={{ gridTemplateRows: createShowingResult ? "1fr" : "0fr" }}
              aria-hidden={!createShowingResult}
              inert={!createShowingResult ? true : undefined}
            >
              <div className="min-h-0 overflow-hidden">
                {createdParent && (
                  <div className="space-y-3">
                    {createdParent.delivery.sent ? (
                      <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <div>
                          <p className="font-semibold">Status Pengiriman: Terkirim otomatis</p>
                          <p className="mt-0.5">
                            Kredensial berhasil dikirim melalui{" "}
                            {createdParent.delivery.channel === "email" ? "email" : "WhatsApp"}.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <div className="space-y-1">
                          <p className="font-semibold">
                            Status Pengiriman: Tidak terkirim otomatis
                          </p>
                          <p>
                            {createdParent.delivery.reason ||
                              "Provider WhatsApp/email belum dikonfigurasi."}{" "}
                            Akun tetap tersimpan dan dapat langsung digunakan.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Ringkasan Data Masuk ke Sistem */}
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-xs">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Data yang Masuk ke Sistem
                      </p>
                      <div className="divide-y divide-slate-100">
                        <div className="flex items-center justify-between gap-2 py-1.5">
                          <span className="text-slate-500">Nama Lengkap</span>
                          <span className="font-semibold text-slate-900 text-right">
                            {createdParent.saved.full_name}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 py-1.5">
                          <span className="text-slate-500">WhatsApp / HP</span>
                          <span className="font-mono text-slate-800 text-right">
                            {createdParent.saved.phone || "—"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 py-1.5">
                          <span className="text-slate-500">Email</span>
                          <span className="text-slate-800 text-right break-all">
                            {createdParent.saved.email || "—"}
                          </span>
                        </div>
                        <div className="flex items-start justify-between gap-2 py-1.5">
                          <span className="text-slate-500 shrink-0">Alamat</span>
                          <span className="text-slate-800 text-right">
                            {createdParent.saved.address || "—"}
                          </span>
                        </div>
                        <div className="flex items-start justify-between gap-2 py-1.5">
                          <span className="text-slate-500 shrink-0">Santri Terhubung</span>
                          <div className="flex flex-wrap justify-end gap-1">
                            {createdParent.saved.student_ids.map((sid) => {
                              const st = students.find((s) => s.id === sid);
                              return (
                                <Badge
                                  key={sid}
                                  variant="outline"
                                  className="rounded-full text-[10px]"
                                >
                                  {st ? `${st.full_name} (${st.nis})` : sid.slice(0, 8)}
                                </Badge>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Kredensial Hasil Generate Sistem */}
                    <div className="space-y-2 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                        Kredensial Hasil Generate Sistem
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-600">Username</span>
                        <span className="flex items-center gap-1.5 font-mono text-sm font-semibold text-slate-900">
                          {createdParent.username}
                          <button
                            type="button"
                            className="text-slate-400 hover:text-emerald-700"
                            onClick={() => {
                              void navigator.clipboard.writeText(createdParent.username);
                              toast.success("Username disalin");
                            }}
                            title="Salin username"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </span>
                      </div>
                      {createdParent.tempPassword && (
                        <div className="flex items-center justify-between gap-2 border-t border-emerald-200/60 pt-2">
                          <span className="text-xs text-slate-600">Kata sandi sementara</span>
                          <span className="flex items-center gap-1.5 font-mono text-sm font-bold text-slate-900">
                            <span className="rounded bg-white px-2 py-0.5 ring-1 ring-slate-200 select-all">
                              {createdParent.tempPassword}
                            </span>
                            <button
                              type="button"
                              className="text-slate-400 hover:text-emerald-700"
                              onClick={() => {
                                void navigator.clipboard.writeText(
                                  createdParent.tempPassword ?? "",
                                );
                                toast.success("Kata sandi disalin");
                              }}
                              title="Salin kata sandi"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          </span>
                        </div>
                      )}
                    </div>

                    {createdParent.delivery.waLink && (
                      <Button
                        asChild
                        className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700"
                      >
                        <a href={createdParent.delivery.waLink} target="_blank" rel="noreferrer">
                          Kirim Manual via WhatsApp
                        </a>
                      </Button>
                    )}

                    <p className="text-[11px] text-muted-foreground">
                      Wali dianjurkan mengganti kata sandi setelah login pertama melalui menu
                      Profil.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </Modal>

      {/* Modal Hubungkan Siswa */}
      <Modal
        isOpen={!!linkFor}
        onClose={() => setLinkFor(null)}
        title="Hubungkan Santri ke Wali"
        footer={
          <>
            <Button
              variant="ghost"
              className="rounded-full"
              onClick={() => setLinkFor(null)}
              disabled={addLink.isPending}
            >
              Batal
            </Button>
            <Button
              className="rounded-full px-5"
              onClick={() => addLink.mutate()}
              disabled={addLink.isPending || !studentId}
            >
              {addLink.isPending ? "Menghubungkan..." : "Hubungkan Santri"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Label className="text-xs font-semibold text-slate-700">Pilih Santri</Label>
          <Select value={studentId} onValueChange={setStudentId}>
            <SelectTrigger className="rounded-xl">
              <SelectValue placeholder="Cari dan pilih nama santri..." />
            </SelectTrigger>
            <SelectContent className="max-h-60">
              {students.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.full_name} — NIS {s.nis} {s.class_name ? `(${s.class_name})` : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Wali murid dapat mengakses seluruh tagihan SPP dan riwayat pembayaran santri yang
            terhubung.
          </p>
        </div>
      </Modal>

      {/* Modal Tautkan Akun Login */}
      <Modal
        isOpen={!!linkUserFor}
        onClose={() => setLinkUserFor(null)}
        title="Tautkan Akun Login Wali"
        footer={
          <>
            <Button
              variant="ghost"
              className="rounded-full"
              onClick={() => setLinkUserFor(null)}
              disabled={linkAccount.isPending}
            >
              Batal
            </Button>
            <Button
              className="rounded-full px-5"
              onClick={() => linkAccount.mutate()}
              disabled={linkAccount.isPending || !linkUsername.trim()}
            >
              {linkAccount.isPending ? "Menautkan..." : "Tautkan Akun"}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="link-username" className="text-xs font-semibold text-slate-700">
              Username Akun Pengguna
            </Label>
            <Input
              id="link-username"
              className="rounded-xl font-mono"
              value={linkUsername}
              autoCapitalize="none"
              onChange={(e) => setLinkUsername(e.target.value.toLowerCase())}
              placeholder="Contoh: ahmad_subardjo"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Pastikan akun wali sudah terdaftar di sistem. Data profil orang tua akan otomatis
            tersambung ke user tersebut.
          </p>
        </div>
      </Modal>

      {/* Modal Kredensial Akun */}
      <Modal
        isOpen={credential !== null}
        onClose={() => setCredential(null)}
        title="Kredensial Akun Wali"
        description="Sampaikan data ini hanya kepada wali yang bersangkutan."
        footer={
          <Button className="rounded-full" onClick={() => setCredential(null)}>
            Selesai
          </Button>
        }
      >
        {credential && (
          <div className="space-y-3">
            {credential.delivery.sent ? (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>
                  Kredensial berhasil dikirim via{" "}
                  {credential.delivery.channel === "email" ? "email" : "WhatsApp"}.
                </span>
              </div>
            ) : (
              <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <p className="font-semibold">Pengiriman otomatis belum berhasil.</p>
                <p>
                  {credential.delivery.reason ||
                    "Provider WhatsApp/email belum dikonfigurasi. Kirim kredensial berikut secara manual."}
                </p>
              </div>
            )}

            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500">Username</span>
                <span className="flex items-center gap-1.5 font-mono text-sm font-semibold text-slate-900">
                  {credential.username}
                  <button
                    type="button"
                    className="text-slate-400 hover:text-emerald-700"
                    onClick={() => {
                      void navigator.clipboard.writeText(credential.username);
                      toast.success("Username disalin");
                    }}
                    title="Salin username"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </span>
              </div>
              {credential.tempPassword && (
                <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2">
                  <span className="text-xs text-slate-500">Kata sandi sementara</span>
                  <span className="flex items-center gap-1.5 font-mono text-sm font-semibold text-slate-900">
                    {credential.tempPassword}
                    <button
                      type="button"
                      className="text-slate-400 hover:text-emerald-700"
                      onClick={() => {
                        void navigator.clipboard.writeText(credential.tempPassword ?? "");
                        toast.success("Kata sandi disalin");
                      }}
                      title="Salin kata sandi"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                  </span>
                </div>
              )}
            </div>

            {credential.delivery.waLink && (
              <Button asChild className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700">
                <a href={credential.delivery.waLink} target="_blank" rel="noreferrer">
                  Kirim via WhatsApp
                </a>
              </Button>
            )}

            <p className="text-[11px] text-muted-foreground">
              Wali wajib mengganti kata sandi setelah login pertama melalui menu Profil.
            </p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={resetParentId !== null}
        onClose={() => setResetParentId(null)}
        onConfirm={() => resetParentId && resetPassword.mutate(resetParentId)}
        title="Buat kata sandi baru?"
        message="Kata sandi lama tidak berlaku lagi dan semua sesi wali akan diakhiri. Kata sandi baru dibuat otomatis lalu dikirim ke WhatsApp/email."
        confirmLabel="Buat & Kirim"
        loading={resetPassword.isPending}
      />

      {/* Dialog Konfirmasi Hapus */}
      <ConfirmDialog
        isOpen={deleteParentId !== null}
        onClose={() => setDeleteParentId(null)}
        onConfirm={() => deleteParentId && void removeParent(deleteParentId)}
        title="Hapus / Arsipkan Data Orang Tua?"
        message="Jika tidak terhubung ke santri yang memiliki kuitansi sah (confirmed) maupun pembayaran dibatalkan (voided), data orang tua akan dihapus permanen. Jika sudah ada, data akan diarsipkan (soft delete) ke menu Arsip dan akses loginnya dinonaktifkan."
        confirmLabel="Hapus / Arsipkan"
        variant="destructive"
      />
    </AppShell>
  );
}
