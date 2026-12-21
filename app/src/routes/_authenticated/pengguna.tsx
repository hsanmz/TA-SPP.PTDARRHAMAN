import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Mail,
  Phone,
  Plus,
  Shield,
  ShieldCheck,
  UserCog,
  UserMinus,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/lib/useAuth";
import {
  createAdminUser,
  removeAdminUser,
  resetAdminPassword,
  toggleStaffActive,
} from "@/lib/auth-functions";
import { listStaff } from "@/lib/api/staff";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Modal } from "@/components/ui/modal";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import PageHero from "@/components/shared/PageHero";
import ToolbarCard from "@/components/shared/ToolbarCard";
import { cn } from "@/lib/utils";
import { MAX_EMAIL, MAX_NAME, isValidPhone, onlyPhoneChars } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/pengguna")({
  ssr: false,
  loader: ({ context }) => {
    if (context.user?.isSuperadmin) {
      void context.queryClient.prefetchQuery({
        queryKey: ["staff-users"],
        queryFn: () => listStaff(),
      });
    }
  },
  head: () => ({
    meta: [
      { title: "Pengguna — PayPTD" },
      { name: "description", content: "Kelola user admin oleh superadmin." },
      { property: "og:title", content: "Pengguna — PayPTD" },
      { property: "og:description", content: "Kelola user admin oleh superadmin." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Pengguna,
});

type StaffWithProfile = {
  user_id: string;
  role: "superadmin" | "admin";
  username: string | null;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string | null;
  updated_at: string | null;
};

type CredentialResult = {
  username: string;
  delivery: {
    sent: boolean;
    channel: "whatsapp" | "email" | null;
    reason?: string;
    waLink?: string;
  };
  tempPassword?: string;
  saved?: {
    full_name: string;
    phone: string | null;
    email: string | null;
    role: "admin";
  };
};

function formatDateTime(iso: string | null): string {
  if (!iso) return "Belum pernah";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

function CopyTextButton({
  value,
  label,
  className,
}: {
  value: string;
  label: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard.writeText(value);
    setCopied(true);
    toast.success(`${label} disalin`);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handleCopy}
      className={cn("h-7 gap-1.5 rounded-lg px-2.5 text-xs", className)}
      title={`Salin ${label.toLowerCase()}`}
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-600" />
          <span>Disalin</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" />
          <span>Salin</span>
        </>
      )}
    </Button>
  );
}

function Pengguna() {
  const { role, user } = useAuth();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [detailTarget, setDetailTarget] = useState<StaffWithProfile | null>(null);
  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    email: "",
  });
  const [createResult, setCreateResult] = useState<CredentialResult | null>(null);
  const [resetTarget, setResetTarget] = useState<StaffWithProfile | null>(null);
  const [resetResult, setResetResult] = useState<CredentialResult | null>(null);
  const [removeTarget, setRemoveTarget] = useState<{ id: string; username: string } | null>(null);

  const {
    data: staff = [],
    isPending,
    refetch,
    isFetching,
  } = useQuery<StaffWithProfile[]>({
    queryKey: ["staff-users"],
    queryFn: () => listStaff(),
  });

  const activeDetail = detailTarget
    ? (staff.find((s) => s.user_id === detailTarget.user_id && s.role === detailTarget.role) ??
      detailTarget)
    : null;

  const closeCreateModal = () => {
    setOpen(false);
    setCreateResult(null);
    setForm({ full_name: "", phone: "", email: "" });
  };

  const create = useMutation({
    mutationFn: async () =>
      createAdminUser({
        data: {
          full_name: form.full_name.trim(),
          phone: form.phone.trim(),
          email: form.email.trim() || null,
        },
      }),
    onSuccess: (result) => {
      toast.success(
        result.delivery.sent
          ? "Akun admin berhasil dibuat & terkirim"
          : "Akun admin berhasil dibuat (kirim manual)",
      );
      setCreateResult({
        username: result.username,
        delivery: result.delivery,
        tempPassword: result.tempPassword ?? undefined,
        saved: result.saved ?? {
          full_name: form.full_name.trim(),
          phone: form.phone.trim() || null,
          email: form.email.trim() || null,
          role: "admin",
        },
      });
      void qc.invalidateQueries({ queryKey: ["staff-users"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: async (userId: string) => removeAdminUser({ data: { userId } }),
    onSuccess: () => {
      toast.success("Akses admin dicabut");
      if (detailTarget?.user_id === removeTarget?.id) {
        setDetailTarget(null);
      }
      setRemoveTarget(null);
      void qc.invalidateQueries({ queryKey: ["staff-users"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const resetPw = useMutation({
    mutationFn: async (userId: string) => resetAdminPassword({ data: { userId } }),
    onSuccess: (result) => {
      toast.success(
        result.delivery.sent
          ? "Kata sandi baru dibuat & dikirim"
          : "Kata sandi baru dibuat (kirim manual)",
      );
      setResetResult({
        username: result.username,
        delivery: result.delivery,
        tempPassword: result.tempPassword ?? undefined,
      });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleToggleStaff = async (userId: string, active: boolean) => {
    try {
      await toggleStaffActive({ data: { userId, active } });
      toast.success(active ? "Akun staf diaktifkan" : "Akun staf dinonaktifkan");
      void qc.invalidateQueries({ queryKey: ["staff-users"] });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Gagal mengubah status staf");
    }
  };

  const openResetModal = (target: StaffWithProfile) => {
    setResetResult(null);
    setResetTarget(target);
  };

  const closeResetModal = () => {
    setResetTarget(null);
    setResetResult(null);
  };

  if (role && role !== "superadmin") {
    return (
      <AppShell role="parent" title="Pengguna" user={user}>
        <EmptyState
          icon={UserCog}
          title="Halaman ini hanya untuk superadmin"
          description="Kelola user admin hanya bisa dilakukan oleh superadmin sekolah."
        />
      </AppShell>
    );
  }

  const filteredStaff = staff.filter((s) =>
    [s.full_name ?? "", s.username ?? "", s.email ?? "", s.phone ?? ""]
      .join(" ")
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  const superadminCount = staff.filter((s) => s.role === "superadmin").length;
  const adminCount = staff.filter((s) => s.role === "admin").length;

  const formPhoneValid = !form.phone.trim() || isValidPhone(form.phone);
  const formEmailValid = !form.email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
  const canCreate = form.full_name.trim().length > 0 && formPhoneValid && formEmailValid;

  const createShowingResult = createResult !== null;
  const resetShowingResult = resetResult !== null;

  return (
    <AppShell role="superadmin" title="Kelola Pengguna" user={user}>
      <div className="space-y-5 animate-fade-in">
        {/* PageHero ala Superadmin */}
        <PageHero
          eyebrow="Akses & Keamanan Sekolah"
          title="Manajemen Pengguna & Staf"
          description="Kelola akun pengguna, hak akses staf tata usaha, dan kredensial administratif sekolah."
          chips={[
            { icon: Users, label: `${staff.length} Pengguna Terdaftar` },
            { icon: ShieldCheck, label: `${superadminCount} Superadmin` },
            { icon: Shield, label: `${adminCount} Admin Aktif` },
          ]}
          actions={
            <Button
              onClick={() => setOpen(true)}
              className="gap-1.5 rounded-full bg-white text-emerald-900 shadow-md hover:bg-emerald-50"
            >
              <Plus className="h-4 w-4" />
              Admin Baru
            </Button>
          }
        />

        {/* Toolbar Pencarian */}
        <ToolbarCard
          searchValue={search}
          onSearchChange={setSearch}
          onSearchSubmit={(e) => e.preventDefault()}
          searchPlaceholder="Cari username, nama, email, atau nomor HP..."
          onRefresh={() => void refetch()}
          refreshing={isFetching}
        />

        {/* Tabel Data Staf */}
        <Card className="overflow-hidden rounded-2xl border-slate-100 bg-white shadow-sm">
          {isPending ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-12 w-full animate-pulse rounded-xl bg-slate-100" />
              ))}
            </div>
          ) : filteredStaff.length === 0 ? (
            <div className="p-8">
              <EmptyState
                icon={UserCog}
                title={search ? "Tidak ada pengguna yang cocok" : "Belum ada user staf"}
                description="Buat user admin baru untuk membantu mengelola operasional SPP sekolah."
                actionLabel={search ? undefined : "Buat User Admin"}
                onAction={search ? undefined : () => setOpen(true)}
              />
            </div>
          ) : (
            <>
              {/* Desktop View */}
              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader className="bg-emerald-primary/5 border-b border-slate-100 [&_tr]:border-slate-200">
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="h-11 text-[11px] font-bold uppercase tracking-wider text-slate-500 w-[320px]">
                        Staf / Pengguna
                      </TableHead>
                      <TableHead className="h-11 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Username
                      </TableHead>
                      <TableHead className="h-11 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Peran Akses
                      </TableHead>
                      <TableHead className="h-11 text-[11px] font-bold uppercase tracking-wider text-slate-500 text-right">
                        Aksi
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody className="divide-y divide-slate-100">
                    {filteredStaff.map((s) => {
                      const initials = (s.full_name ?? s.username ?? "?").slice(0, 2).toUpperCase();
                      const isSuperadmin = s.role === "superadmin";
                      return (
                        <TableRow
                          key={`${s.user_id}-${s.role}`}
                          onClick={() => setDetailTarget(s)}
                          className="hover:bg-slate-50/80 cursor-pointer transition-colors group"
                        >
                          <TableCell className="py-3 px-4">
                            <div className="flex items-center gap-3">
                              <Avatar className="h-10 w-10 text-xs">
                                <AvatarFallback className="bg-emerald-primary/10 font-bold text-emerald-primary">
                                  {initials}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-900 group-hover:text-emerald-700 transition-colors">
                                  {s.full_name || "—"}
                                </p>
                                <p className="text-[11px] text-slate-400">
                                  {s.phone || s.email || `ID: ${s.user_id.slice(0, 8)}...`}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="py-3 px-4">
                            <span className="font-mono text-xs font-semibold text-slate-700">
                              @{s.username || "—"}
                            </span>
                          </TableCell>
                          <TableCell className="py-3 px-4">
                            {isSuperadmin ? (
                              <Badge className="gap-1 border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-50 rounded-full px-2.5 py-0.5">
                                <ShieldCheck className="h-3 w-3" /> Superadmin
                              </Badge>
                            ) : (
                              <div className="flex items-center gap-1.5">
                                <Badge
                                  variant="success"
                                  className="gap-1 rounded-full px-2.5 py-0.5"
                                >
                                  <Shield className="h-3 w-3" /> Admin
                                </Badge>
                                {s.is_active === false ? (
                                  <Badge className="border-rose-200 bg-rose-50 text-rose-700 rounded-full text-[10px] px-2 py-0.5">
                                    Nonaktif
                                  </Badge>
                                ) : (
                                  <Badge className="border-emerald-200 bg-emerald-50 text-emerald-700 rounded-full text-[10px] px-2 py-0.5">
                                    Aktif
                                  </Badge>
                                )}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="py-3 px-4 text-right">
                            {!isSuperadmin ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className={cn(
                                    "h-8 gap-1 px-2.5 text-xs rounded-lg",
                                    s.is_active === false
                                      ? "border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                      : "border-slate-200 text-slate-600 hover:bg-slate-50",
                                  )}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void handleToggleStaff(s.user_id, s.is_active === false);
                                  }}
                                >
                                  {s.is_active === false ? "Aktifkan" : "Nonaktifkan"}
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-8 gap-1 px-2.5 text-xs text-slate-600 hover:text-emerald-primary rounded-lg"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openResetModal(s);
                                  }}
                                >
                                  <KeyRound className="h-3.5 w-3.5" />
                                  Reset Sandi
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-8 gap-1 border-rose-200 px-2.5 text-xs text-rose-600 hover:bg-rose-50 hover:text-rose-700 rounded-lg"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setRemoveTarget({ id: s.user_id, username: s.username ?? "-" });
                                  }}
                                >
                                  <UserMinus className="h-3.5 w-3.5" />
                                  Cabut Akses
                                </Button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400 italic pr-2">
                                Akses Utama
                              </span>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Mobile View */}
              <div className="divide-y divide-slate-100 md:hidden">
                {filteredStaff.map((s) => {
                  const initials = (s.full_name ?? s.username ?? "?").slice(0, 2).toUpperCase();
                  const isSuperadmin = s.role === "superadmin";
                  return (
                    <div
                      key={`${s.user_id}-${s.role}`}
                      onClick={() => setDetailTarget(s)}
                      className="p-4 space-y-3 cursor-pointer hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar className="h-10 w-10 text-xs">
                            <AvatarFallback className="bg-emerald-primary/10 font-bold text-emerald-primary">
                              {initials}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {s.full_name || "—"}
                            </p>
                            <p className="font-mono text-xs text-slate-500">@{s.username || "—"}</p>
                          </div>
                        </div>
                        {isSuperadmin ? (
                          <Badge className="border-purple-200 bg-purple-50 text-purple-700">
                            SA
                          </Badge>
                        ) : (
                          <Badge variant={s.is_active === false ? "destructive" : "success"}>
                            {s.is_active === false ? "Nonaktif" : "Admin"}
                          </Badge>
                        )}
                      </div>
                      {!isSuperadmin && (
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1 text-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleToggleStaff(s.user_id, s.is_active === false);
                            }}
                          >
                            {s.is_active === false ? "Aktifkan" : "Nonaktifkan"}
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1 text-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              openResetModal(s);
                            }}
                          >
                            <KeyRound className="mr-1 h-3.5 w-3.5" />
                            Reset Sandi
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1 text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
                            onClick={(e) => {
                              e.stopPropagation();
                              setRemoveTarget({ id: s.user_id, username: s.username ?? "-" });
                            }}
                          >
                            <UserMinus className="mr-1 h-3.5 w-3.5" />
                            Cabut Akses
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Modal Detail Akun Pengguna */}
      <Modal
        isOpen={activeDetail !== null}
        onClose={() => setDetailTarget(null)}
        title="Detail Akun Pengguna"
        description="Informasi lengkap profil, kontak, dan aktivitas login."
        footer={
          activeDetail && (
            <>
              <Button variant="ghost" onClick={() => setDetailTarget(null)}>
                Tutup
              </Button>
              {activeDetail.role !== "superadmin" && (
                <>
                  <Button
                    variant="outline"
                    onClick={() =>
                      void handleToggleStaff(activeDetail.user_id, activeDetail.is_active === false)
                    }
                  >
                    {activeDetail.is_active === false ? "Aktifkan Akun" : "Nonaktifkan"}
                  </Button>
                  <Button
                    onClick={() => {
                      const target = activeDetail;
                      setDetailTarget(null);
                      openResetModal(target);
                    }}
                    className="gap-1.5"
                  >
                    <KeyRound className="h-4 w-4" />
                    Reset Sandi
                  </Button>
                </>
              )}
            </>
          )
        }
      >
        {activeDetail && (
          <div className="space-y-4">
            <div className="flex items-center gap-3.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
              <Avatar className="h-12 w-12 text-sm">
                <AvatarFallback className="bg-emerald-primary/10 font-bold text-emerald-primary">
                  {(activeDetail.full_name ?? activeDetail.username ?? "?")
                    .slice(0, 2)
                    .toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-900 truncate">
                  {activeDetail.full_name || "—"}
                </p>
                <p className="font-mono text-xs text-slate-500">@{activeDetail.username || "—"}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {activeDetail.role === "superadmin" ? (
                    <Badge className="gap-1 border-purple-200 bg-purple-50 text-purple-700 rounded-full px-2.5 py-0.5 text-[11px]">
                      <ShieldCheck className="h-3 w-3" /> Superadmin
                    </Badge>
                  ) : (
                    <Badge
                      variant="success"
                      className="gap-1 rounded-full px-2.5 py-0.5 text-[11px]"
                    >
                      <Shield className="h-3 w-3" /> Admin
                    </Badge>
                  )}
                  <Badge
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[11px]",
                      activeDetail.is_active === false
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-emerald-200 bg-emerald-50 text-emerald-700",
                    )}
                  >
                    {activeDetail.is_active === false ? "Nonaktif" : "Aktif"}
                  </Badge>
                </div>
              </div>
            </div>

            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="flex items-center gap-2 text-xs text-slate-500">
                  <UserCog className="h-3.5 w-3.5" /> Username
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-slate-900">
                    {activeDetail.username || "—"}
                  </span>
                  {activeDetail.username && (
                    <CopyTextButton value={activeDetail.username} label="Username" />
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="flex items-center gap-2 text-xs text-slate-500">
                  <Phone className="h-3.5 w-3.5" /> No. WhatsApp
                </span>
                <span className="font-mono text-xs text-slate-800">
                  {activeDetail.phone || <span className="italic text-slate-400">Belum diisi</span>}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="flex items-center gap-2 text-xs text-slate-500">
                  <Mail className="h-3.5 w-3.5" /> Email
                </span>
                <span className="text-xs text-slate-800 truncate max-w-[210px]">
                  {activeDetail.email || <span className="italic text-slate-400">Belum diisi</span>}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="flex items-center gap-2 text-xs text-slate-500">
                  <Clock className="h-3.5 w-3.5" /> Login Terakhir
                </span>
                <span className="text-xs text-slate-800">
                  {formatDateTime(activeDetail.last_login_at)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="flex items-center gap-2 text-xs text-slate-500">
                  <Calendar className="h-3.5 w-3.5" /> Dibuat
                </span>
                <span className="text-xs text-slate-800">
                  {formatDateTime(activeDetail.created_at)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="text-xs text-slate-500">ID Pengguna</span>
                <span className="font-mono text-[11px] text-slate-500 truncate max-w-[210px]">
                  {activeDetail.user_id}
                </span>
              </div>
            </div>

            {!activeDetail.phone && !activeDetail.email && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  Akun ini belum memiliki nomor WhatsApp maupun email, sehingga pengiriman kata
                  sandi otomatis tidak akan terkirim saat reset password.
                </span>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Slide Modal Admin Baru (Form → Hasil Data Masuk, Kredensial & Status Kirim) */}
      <Modal
        isOpen={open}
        onClose={closeCreateModal}
        title={createShowingResult ? "Akun Admin Berhasil Dibuat" : "Buat Akun Staf Admin"}
        description={
          createShowingResult
            ? "Ringkasan data yang masuk ke sistem, kredensial hasil generate, dan status pengiriman."
            : "Username & kata sandi sementara dibuat otomatis oleh sistem saat akun dibuat."
        }
        footer={
          createShowingResult ? (
            <Button className="rounded-full px-6" onClick={closeCreateModal}>
              Selesai
            </Button>
          ) : (
            <>
              <Button variant="ghost" onClick={closeCreateModal} disabled={create.isPending}>
                Batal
              </Button>
              <Button onClick={() => create.mutate()} disabled={create.isPending || !canCreate}>
                {create.isPending ? "Membuat..." : "Buat Akun Admin"}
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
              <div className="min-h-0 overflow-hidden grid gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sa-name" className="text-xs">
                    Nama Lengkap Staf <span className="text-rose-danger">*</span>
                  </Label>
                  <Input
                    id="sa-name"
                    placeholder="Contoh: Ahmad Fauzi, S.Pd"
                    value={form.full_name}
                    maxLength={MAX_NAME}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sa-phone" className="text-xs">
                    Nomor WhatsApp / HP (opsional)
                  </Label>
                  <Input
                    id="sa-phone"
                    type="tel"
                    inputMode="tel"
                    placeholder="081234567890"
                    className="font-mono"
                    value={form.phone}
                    maxLength={16}
                    onChange={(e) => setForm({ ...form, phone: onlyPhoneChars(e.target.value) })}
                    aria-invalid={form.phone.length > 0 && !formPhoneValid}
                  />
                  <p className="text-[11px] text-muted-foreground">
                    10–15 digit. Kredensial akun dicoba dikirim ke nomor ini.
                  </p>
                  {form.phone.length > 0 && !formPhoneValid && (
                    <p className="text-[11px] text-rose-danger">Nomor WhatsApp/HP tidak valid.</p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sa-email" className="text-xs">
                    Email (opsional)
                  </Label>
                  <Input
                    id="sa-email"
                    type="email"
                    placeholder="staf@sekolah.sch.id"
                    value={form.email}
                    maxLength={MAX_EMAIL}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    aria-invalid={!formEmailValid}
                  />
                  {!formEmailValid && (
                    <p className="text-[11px] text-rose-danger">Format email tidak valid.</p>
                  )}
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                  Username dan kata sandi sementara dibuat otomatis oleh sistem, lalu ditampilkan
                  bersama ringkasan data setelah akun dibuat.
                </div>
              </div>
            </div>

            {/* Slide 2: Ringkasan Data Masuk, Kredensial & Status Kirim */}
            <div
              className="grid w-1/2 shrink-0 px-1 transition-[grid-template-rows] duration-300 ease-out"
              style={{ gridTemplateRows: createShowingResult ? "1fr" : "0fr" }}
              aria-hidden={!createShowingResult}
              inert={!createShowingResult ? true : undefined}
            >
              <div className="min-h-0 overflow-hidden">
                {createResult && (
                  <div className="space-y-3">
                    {createResult.delivery.sent ? (
                      <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <div>
                          <p className="font-semibold">Status Pengiriman: Terkirim otomatis</p>
                          <p className="mt-0.5">
                            Kredensial berhasil dikirim melalui{" "}
                            {createResult.delivery.channel === "email" ? "email" : "WhatsApp"}.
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
                            {createResult.delivery.reason ||
                              "Provider WhatsApp/email belum dikonfigurasi."}{" "}
                            Akun tetap aktif dan dapat langsung digunakan.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Ringkasan Data yang Masuk ke Sistem */}
                    <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3 text-xs">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Data yang Masuk ke Sistem
                      </p>
                      <div className="divide-y divide-slate-100">
                        <div className="flex items-center justify-between gap-2 py-1.5">
                          <span className="text-slate-500">Nama Lengkap</span>
                          <span className="font-semibold text-slate-900 text-right">
                            {createResult.saved?.full_name || "—"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 py-1.5">
                          <span className="text-slate-500">Peran</span>
                          <Badge variant="success" className="rounded-full text-[10px]">
                            Admin
                          </Badge>
                        </div>
                        <div className="flex items-center justify-between gap-2 py-1.5">
                          <span className="text-slate-500">WhatsApp / HP</span>
                          <span className="font-mono text-slate-800 text-right">
                            {createResult.saved?.phone || "—"}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 py-1.5">
                          <span className="text-slate-500">Email</span>
                          <span className="text-slate-800 text-right break-all">
                            {createResult.saved?.email || "—"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Kredensial Hasil Generate Sistem */}
                    <div className="space-y-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-800">
                        Kredensial Hasil Generate Sistem
                      </p>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-600">Username</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-slate-900">
                            {createResult.username}
                          </span>
                          <CopyTextButton value={createResult.username} label="Username" />
                        </div>
                      </div>
                      {createResult.tempPassword && (
                        <div className="flex items-center justify-between gap-2 border-t border-emerald-200/60 pt-2.5">
                          <span className="text-xs text-slate-600">Kata sandi sementara</span>
                          <div className="flex items-center gap-2">
                            <span className="rounded-md bg-white px-2 py-0.5 font-mono text-sm font-bold text-slate-900 ring-1 ring-slate-200 select-all">
                              {createResult.tempPassword}
                            </span>
                            <CopyTextButton value={createResult.tempPassword} label="Kata sandi" />
                          </div>
                        </div>
                      )}
                    </div>

                    {createResult.delivery.waLink && (
                      <Button
                        asChild
                        className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700"
                      >
                        <a href={createResult.delivery.waLink} target="_blank" rel="noreferrer">
                          Kirim Manual via WhatsApp
                        </a>
                      </Button>
                    )}

                    <p className="text-[11px] text-muted-foreground">
                      Staf dianjurkan segera mengganti kata sandi setelah login pertama melalui menu
                      Profil.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </Modal>

      {/* Slide Modal Reset Sandi (Konfirmasi → Hasil Kredensial & Status Kirim) */}
      <Modal
        isOpen={resetTarget !== null}
        onClose={closeResetModal}
        title={
          resetShowingResult
            ? `Kata Sandi Baru @${resetResult.username}`
            : `Reset Kata Sandi @${resetTarget?.username ?? ""}`
        }
        description={
          resetShowingResult
            ? "Simpan atau sampaikan kata sandi sementara ini kepada staf yang bersangkutan."
            : "Sistem akan membuat kata sandi baru secara otomatis."
        }
        footer={
          resetShowingResult ? (
            <Button onClick={closeResetModal}>Tutup</Button>
          ) : (
            <>
              <Button variant="ghost" onClick={closeResetModal} disabled={resetPw.isPending}>
                Batal
              </Button>
              <Button
                disabled={resetPw.isPending || !resetTarget}
                onClick={() => resetTarget && resetPw.mutate(resetTarget.user_id)}
              >
                {resetPw.isPending ? "Memproses..." : "Buat & Kirim Sandi"}
              </Button>
            </>
          )
        }
      >
        <div className="-mx-1 overflow-hidden">
          <div
            className="flex w-[200%] transition-transform duration-300 ease-out"
            style={{ transform: resetShowingResult ? "translateX(-50%)" : "translateX(0)" }}
          >
            {/* Slide 1: Konfirmasi */}
            <div
              className="grid w-1/2 shrink-0 px-1 transition-[grid-template-rows] duration-300 ease-out"
              style={{ gridTemplateRows: resetShowingResult ? "0fr" : "1fr" }}
              aria-hidden={resetShowingResult}
              inert={resetShowingResult ? true : undefined}
            >
              <div className="min-h-0 overflow-hidden space-y-3 text-sm text-slate-600">
                <p>
                  Kata sandi lama akan langsung tidak berlaku dan semua sesi login staf ini
                  diakhiri.
                </p>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                  <p className="font-semibold text-slate-700">Tujuan Pengiriman</p>
                  <p className="text-slate-600">
                    WhatsApp:{" "}
                    <span className="font-mono">{resetTarget?.phone || "Belum diisi"}</span>
                  </p>
                  <p className="text-slate-600">
                    Email: <span className="font-mono">{resetTarget?.email || "Belum diisi"}</span>
                  </p>
                </div>
                {resetTarget && !resetTarget.phone && !resetTarget.email && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      Kontak WhatsApp dan email kosong — kata sandi tetap akan dibuat dan
                      ditampilkan di langkah berikutnya untuk disalin manual.
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Slide 2: Hasil Password & Status Pengiriman */}
            <div
              className="grid w-1/2 shrink-0 px-1 transition-[grid-template-rows] duration-300 ease-out"
              style={{ gridTemplateRows: resetShowingResult ? "1fr" : "0fr" }}
              aria-hidden={!resetShowingResult}
              inert={!resetShowingResult ? true : undefined}
            >
              <div className="min-h-0 overflow-hidden">
                {resetResult && (
                  <div className="space-y-3">
                    {resetResult.delivery.sent ? (
                      <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        <div>
                          <p className="font-semibold">Status: Berhasil terkirim otomatis</p>
                          <p className="mt-0.5">
                            Dikirim melalui{" "}
                            {resetResult.delivery.channel === "email" ? "email" : "WhatsApp"} staf
                            yang terdaftar.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                        <div className="space-y-1">
                          <p className="font-semibold">Status: Tidak terkirim otomatis</p>
                          <p>
                            <span className="font-medium">Alasan:</span>{" "}
                            {resetResult.delivery.reason ||
                              "Provider WhatsApp/email belum dikonfigurasi. Salin dan kirim kata sandi secara manual."}
                          </p>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-500">Username</span>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-semibold text-slate-900">
                            {resetResult.username}
                          </span>
                          <CopyTextButton value={resetResult.username} label="Username" />
                        </div>
                      </div>
                      {resetResult.tempPassword && (
                        <div className="flex items-center justify-between gap-2 border-t border-slate-200 pt-2.5">
                          <span className="text-xs text-slate-500">Kata sandi baru</span>
                          <div className="flex items-center gap-2">
                            <span className="rounded-md bg-white px-2 py-0.5 font-mono text-sm font-bold text-slate-900 ring-1 ring-slate-200 select-all">
                              {resetResult.tempPassword}
                            </span>
                            <CopyTextButton value={resetResult.tempPassword} label="Kata sandi" />
                          </div>
                        </div>
                      )}
                    </div>

                    {resetResult.delivery.waLink && (
                      <Button
                        asChild
                        className="w-full rounded-full bg-emerald-600 hover:bg-emerald-700"
                      >
                        <a href={resetResult.delivery.waLink} target="_blank" rel="noreferrer">
                          Kirim Manual via WhatsApp
                        </a>
                      </Button>
                    )}

                    <p className="text-[11px] text-muted-foreground">
                      Staf wajib segera mengganti kata sandi setelah login melalui menu Profil.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </Modal>

      {/* Dialog Konfirmasi Cabut Akses */}
      <ConfirmDialog
        isOpen={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => removeTarget && remove.mutate(removeTarget.id)}
        title={`Cabut akses admin @${removeTarget?.username ?? ""}?`}
        message="User tersebut akan kehilangan hak akses administratif dan hanya berstatus sebagai pengguna reguler."
        confirmLabel="Cabut Akses Admin"
        variant="destructive"
        loading={remove.isPending}
      />
    </AppShell>
  );
}
